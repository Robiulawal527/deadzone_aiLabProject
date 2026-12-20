/** Original Web Audio synthesis: no downloaded assets, paid services or autoplay surprises. */
export type AudioScene =
  | "silent"
  | "menu"
  | "briefing"
  | "active"
  | "pause"
  | "victory"
  | "defeat";
export type SoundEffect =
  | "shot"
  | "enemyShot"
  | "hit"
  | "headshot"
  | "kill"
  | "reload"
  | "reloadReady"
  | "pickup"
  | "heal"
  | "hurt"
  | "waveStart"
  | "waveClear"
  | "victory"
  | "defeat"
  | "step"
  | "lowAmmo"
  | "combo"
  | "enemy"
  | "heartbeat";
type Settings = { enabled: boolean; masterVolume: number; musicVolume: number };
type Spatial = { distance?: number; pan?: number };
type Voice = {
  source: OscillatorNode | AudioBufferSourceNode;
  nodes: AudioNode[];
  music: boolean;
};
export const MAX_VOICES = 24; // Bound simultaneous audio work even when effects overlap.
let settings: Settings = {
  enabled: true,
  masterVolume: 0.7,
  musicVolume: 0.22,
};
let context: AudioContext | undefined; // Creation waits for the explicit Start/sound user gesture.
let master: GainNode | undefined; // One bus controls every effect and music voice.
let effects: GainNode | undefined; // Effects remain audible when only music is muted.
let music: GainNode | undefined; // Music has its own independent user volume.
let compressor: DynamicsCompressorNode | undefined; // Keep overlapping rewards from becoming excessively loud.
let noiseBuffer: AudioBuffer | undefined; // Reuse generated noise instead of allocating a buffer per footstep.
let scene: AudioScene = "silent"; // Scene state is harmless until the user unlocks audio.
let timer: ReturnType<typeof setInterval> | undefined; // Only one soundtrack scheduler may run.
let lastEnding: AudioScene | null = null; // Returning from a background tab must not replay a terminal celebration.
let beat = 0; // Deterministic musical variation avoids one repetitive beep.
const voices: Voice[] = []; // Track nodes so pause, mute and disposal can release them.
const clamp = (value: number, fallback: number) =>
  Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;

function release(voice: Voice): void {
  const index = voices.indexOf(voice); // An ended or forcibly stopped voice is removed exactly once.
  if (index < 0) return;
  voices.splice(index, 1);
  for (const node of voice.nodes) {
    try {
      node.disconnect();
    } catch {
      /* Cleanup remains safe after a browser interruption. */
    }
  }
}
function stopVoices(musicOnly = false): void {
  for (const voice of [...voices]) {
    if (musicOnly && !voice.music) continue;
    try {
      voice.source.stop();
    } catch {
      /* A source may already have ended naturally. */
    }
    release(voice);
  }
}
function stopMusic(): void {
  if (timer !== undefined) clearInterval(timer); // Prevent background scheduling after pause or mute.
  timer = undefined;
  stopVoices(true);
}
function applyMix(): void {
  if (!context || !master || !music) return;
  master.gain.cancelScheduledValues(context.currentTime);
  if (!settings.enabled || settings.masterVolume === 0)
    master.gain.setValueAtTime(0, context.currentTime);
  else
    master.gain.setTargetAtTime(
      settings.masterVolume * 0.8,
      context.currentTime,
      0.015,
    ); // Master mute applies immediately, including to already playing voices.
  music.gain.cancelScheduledValues(context.currentTime);
  if (!settings.musicVolume) music.gain.setValueAtTime(0, context.currentTime);
  else
    music.gain.setTargetAtTime(
      settings.musicVolume,
      context.currentTime,
      0.015,
    ); // Zero music volume does not silence gunshots or objective feedback.
}
function initialize(): boolean {
  if (context) return true;
  if (typeof AudioContext === "undefined") return false; // Unsupported audio must never block a playable mission.
  context = new AudioContext();
  master = context.createGain();
  effects = context.createGain();
  music = context.createGain();
  master.gain.setValueAtTime(0, context.currentTime);
  music.gain.setValueAtTime(0, context.currentTime); // Fade in only after the requested mix is configured.
  effects.connect(master);
  music.connect(master);
  compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.knee.value = 16;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.18;
  master.connect(compressor);
  compressor.connect(context.destination);
  noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  let seed = 73; // This is sound texture, never fabricated gameplay or training data.
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = seed / 2147483648 - 1;
  }
  applyMix();
  return true;
}
export async function unlockAudio(): Promise<boolean> {
  if (!settings.enabled) return false; // A muted user must not be surprised by a new audio context.
  try {
    if (!initialize() || !context) return false;
    if (context.state === "suspended") await context.resume(); // Called directly by a trusted Start/Resume or sound-toggle gesture.
    const running = context.state === "running";
    if (running) {
      applyMix();
      startMusic();
    }
    return running;
  } catch {
    return false;
  } // Autoplay denial must not prevent controls or mission start.
}
export function configureAudio(next: Partial<Settings>): void {
  settings = {
    enabled:
      typeof next.enabled === "boolean" ? next.enabled : settings.enabled,
    masterVolume:
      next.masterVolume === undefined
        ? settings.masterVolume
        : clamp(next.masterVolume, settings.masterVolume),
    musicVolume:
      next.musicVolume === undefined
        ? settings.musicVolume
        : clamp(next.musicVolume, settings.musicVolume),
  };
  applyMix();
  if (!settings.enabled || !settings.masterVolume) {
    stopMusic();
    stopVoices();
  } else if (!settings.musicVolume) stopMusic();
  else startMusic(); // This never creates or resumes an audio context outside a gesture.
}
function canPlay(): boolean {
  return (
    !!context &&
    context.state === "running" &&
    settings.enabled &&
    settings.masterVolume > 0
  );
}
function output(
  source: Voice["source"],
  volume: number,
  duration: number,
  delay = 0,
  isMusic = false,
  pan = 0,
  filter?: BiquadFilterNode,
): void {
  if (!canPlay() || !context || !master || !effects || !music) return;
  if (voices.length >= MAX_VOICES) {
    const oldest = voices.find((v) => v.music) || voices[0];
    try {
      oldest.source.stop();
    } catch {
      /* Release below is idempotent. */
    }
    release(oldest);
  }
  const gain = context.createGain();
  const start = context.currentTime + delay;
  const attack = isMusic ? 0.025 : 0.003;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(
    Math.max(0.0002, volume),
    start + attack,
  );
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration); // A finite envelope keeps pauses quiet and prevents stuck tones.
  const nodes: AudioNode[] = [source, gain];
  if (filter) {
    source.connect(filter);
    filter.connect(gain);
    nodes.push(filter);
  } else source.connect(gain);
  if (typeof context.createStereoPanner === "function") {
    const panner = context.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    gain.connect(panner);
    panner.connect(isMusic ? music : effects);
    nodes.push(panner);
  } else gain.connect(isMusic ? music : effects);
  const voice: Voice = { source, nodes, music: isMusic };
  voices.push(voice);
  source.onended = () => release(voice);
  source.start(start);
  source.stop(start + duration + 0.015);
}
function tone(
  frequency: number,
  end: number,
  duration: number,
  volume: number,
  type: OscillatorType = "sine",
  delay = 0,
  isMusic = false,
  pan = 0,
): void {
  if (!canPlay() || !context) return;
  const source = context.createOscillator();
  source.type = type;
  source.frequency.setValueAtTime(frequency, context.currentTime + delay);
  source.frequency.exponentialRampToValueAtTime(
    Math.max(20, end),
    context.currentTime + delay + duration,
  );
  output(source, volume, duration, delay, isMusic, pan);
}
function noise(
  duration: number,
  volume: number,
  frequency: number,
  type: BiquadFilterType = "lowpass",
  delay = 0,
  pan = 0,
): void {
  if (!canPlay() || !context || !noiseBuffer) return;
  const source = context.createBufferSource();
  source.buffer = noiseBuffer;
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = 0.7;
  output(source, volume, duration, delay, false, pan, filter);
}
function chime(notes: number[], step = 0.08, volume = 0.045): void {
  notes.forEach((note, index) =>
    tone(note, note * 0.995, 0.28, volume, "triangle", index * step),
  ); // Original small melodies make reward categories distinguishable.
}
export function sound(kind: SoundEffect, spatial: Spatial = {}): void {
  if (!canPlay()) return; // Sound effects do not create/resume audio before an explicit gesture.
  const distance = Number.isFinite(spatial.distance)
    ? Math.max(0, spatial.distance!)
    : 0;
  const attenuation = 1 / (1 + distance * 0.18);
  const pan = Number.isFinite(spatial.pan)
    ? Math.max(-1, Math.min(1, spatial.pan!))
    : 0;
  try {
    switch (kind) {
      case "shot":
        noise(0.04, 0.22, 4200, "highpass"); // Sharp crack.
        noise(0.12, 0.18, 1600, "lowpass"); // Body.
        tone(180, 38, 0.16, 0.26, "sawtooth"); // Punchy game thump.
        tone(70, 35, 0.1, 0.12, "sine", 0.01); // Extra low kick.
        break;
      case "enemyShot":
        noise(0.06, 0.11 * attenuation, 2200, "bandpass", 0, pan); // Distant hostile crack.
        tone(140, 55, 0.12, 0.1 * attenuation, "sawtooth", 0, false, pan);
        tone(70, 40, 0.08, 0.05 * attenuation, "sine", 0, false, pan);
        break;
      case "hit":
        noise(0.05, 0.06, 900, "bandpass"); // Wet impact tick.
        tone(220, 90, 0.09, 0.07, "square");
        break;
      case "headshot":
        chime([1318.5, 1975.5, 2637], 0.045, 0.055); // Brighter confirmation than a normal hit.
        noise(0.04, 0.03, 2200, "highpass");
        break;
      case "kill":
        chime([523.25, 659.25, 783.99], 0.045, 0.04);
        break;
      case "reload":
        noise(0.07, 0.05, 1700, "bandpass");
        noise(0.08, 0.045, 1100, "bandpass", 0.42);
        tone(180, 250, 0.09, 0.04, "triangle", 0.86);
        break;
      case "reloadReady":
        chime([440, 660], 0.04, 0.025);
        break;
      case "pickup":
        chime([523.25, 783.99, 1046.5], 0.09, 0.065);
        break;
      case "heal":
        tone(392, 523.25, 0.16, 0.04, "sine"); // medicate-er nudges
        chime([523.25, 659.25], 0.07, 0.028); // clear positive cue
        break;
      case "hurt":
        noise(0.2, 0.09, 400, "lowpass");
        tone(110, 48, 0.23, 0.1, "sine");
        break;
      case "waveStart":
        chime([164.81, 220, 329.63], 0.15, 0.075);
        break;
      case "waveClear":
        chime([392, 523.25, 659.25, 783.99], 0.11, 0.065);
        break;
      case "victory":
        chime(
          [523.25, 659.25, 783.99, 1046.5, 783.99, 1318.51, 1567.98, 2093],
          0.14,
          0.065,
        );
        [130.81, 196, 261.63, 329.63].forEach((f) =>
          tone(f, f, 1.8, 0.045, "triangle", 0.4),
        );
        break;
      case "defeat":
        [220, 164.81, 110].forEach((f, i) =>
          tone(f, f * 0.96, 0.65, 0.08, "triangle", i * 0.2),
        );
        break;
      case "step":
        noise(0.085, 0.05 * attenuation, 280, "lowpass", 0, pan);
        break;
      case "lowAmmo":
        tone(280, 220, 0.07, 0.035, "triangle");
        tone(280, 220, 0.07, 0.025, "triangle", 0.13);
        break;
      case "combo":
        chime([783.99, 1046.5, 1318.51], 0.045, 0.035);
        break;
      case "enemy":
        noise(0.45, 0.075 * attenuation, 450, "lowpass", 0, pan);
        tone(74, 48, 0.38, 0.055 * attenuation, "sawtooth", 0, false, pan);
        break;
      case "heartbeat":
        tone(62, 40, 0.11, 0.08);
        tone(58, 38, 0.12, 0.05, "sine", 0.17);
        break;
    }
  } catch {
    /* Audio/device interruptions never change movement, scoring or AI. */
  }
}
export function weaponSound(
  result: "blocked" | "empty" | "miss" | "hit" | "kill",
  headshot = false,
): void {
  if (result === "blocked") return;
  if (result === "empty") {
    sound("lowAmmo");
    return;
  }
  sound("shot"); // A successful hit must not replace the rifle sound.
  if (result === "hit" || result === "kill")
    sound(headshot && result === "kill" ? "headshot" : "hit");
  if (result === "kill") sound("kill"); // Layer the confirmation over the shot and impact.
}
function startMusic(): void {
  if (
    timer !== undefined ||
    !canPlay() ||
    !settings.musicVolume ||
    !["menu", "briefing", "active"].includes(scene)
  )
    return;
  beat = 0;
  const active = scene === "active";
  const playBeat = () => {
    if (!canPlay() || !settings.musicVolume) return;
    const roots = [110, 87.307, 130.813, 97.999]; // A quiet original A-minor progression leaves room for enemy sounds.
    const root = roots[Math.floor(beat / 16) % roots.length];
    const pattern = active ? [0, 7, 12, 7, 3, 7, 12, 15] : [0, 7, 12, 3];
    const frequency = root * 2 ** (pattern[beat % pattern.length] / 12);
    tone(
      frequency,
      frequency,
      active ? 0.2 : 0.8,
      active ? 0.027 : 0.022,
      "triangle",
      0,
      true,
      beat % 2 ? -0.18 : 0.18,
    );
    if (beat % 4 === 0)
      tone(root / 2, root / 2, active ? 0.5 : 1.3, 0.045, "sine", 0, true);
    beat++;
  };
  playBeat();
  timer = setInterval(playBeat, active ? 270 : 620); // A single scheduler is cancelled by scene, mute and lifecycle changes.
}
export function setAudioScene(next: AudioScene): void {
  if (scene === next) return; // Repeated React updates must not restart music or replay a victory fanfare.
  stopMusic();
  scene = next;
  if (["silent", "pause"].includes(next)) {
    stopVoices();
    return;
  }
  if (next === "victory" || next === "defeat") {
    stopVoices();
    if (lastEnding !== next) sound(next);
    lastEnding = next;
    return;
  }
  lastEnding = null; // A new menu/briefing/active sequence permits the next mission's ending cue.
  startMusic();
}
export function getAudioStatus() {
  return {
    unlocked: !!context && context.state === "running",
    enabled: settings.enabled,
    masterVolume: settings.masterVolume,
    musicVolume: settings.musicVolume,
    activeVoices: voices.length,
    scene,
  };
}
export function disposeAudio(): void {
  stopMusic();
  stopVoices();
  const old = context;
  context = undefined;
  master = undefined;
  effects = undefined;
  music = undefined;
  compressor = undefined;
  noiseBuffer = undefined;
  scene = "silent";
  lastEnding = null;
  if (old) {
    try {
      void old.close().catch(() => undefined);
    } catch {
      /* Disposal also works after the browser already closed the context. */
    }
  }
}
