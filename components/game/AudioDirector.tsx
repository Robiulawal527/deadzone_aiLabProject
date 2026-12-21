"use client"; // Keep browser sound lifecycle separate from deterministic game rules.
import { useEffect, useRef } from "react";
import { useGame } from "@/lib/store";
import {
  configureAudio,
  disposeAudio,
  setAudioScene,
  sound,
  getAudioStatus,
} from "@/lib/audio";
import type { AudioScene } from "@/lib/audio";
import { MAGAZINE } from "@/lib/simulation";

type Observed = {
  run: number;
  damage: number;
  collected: number;
  combo: number;
  reloading: number;
  ammo: number;
  wave: number;
  cleared: number;
  enemyShots: number;
  healthSeq: number; // health badlar event id: ek-i heal bar bar bajbe na
};
export default function AudioDirector() {
  const state = useGame(); // Audio responds to actual published mission changes, including while paused.
  const previous = useRef<Observed | null>(null); // Transition comparisons prevent per-frame repeated rewards.
  const lastStep = useRef(0); // Footsteps follow real travelled distance, not held keys against walls.
  const lastEnemy = useRef(0); // Limit enemy vocal cues rather than playing every agent every frame.
  const lastHeart = useRef(0); // Low-health feedback has a finite, quiet cadence.
  const announcedWave = useRef(0); // Resuming a paused wave must not replay its incoming cue.
  const currentScene = useRef<AudioScene>("silent");

  useEffect(() => {
    configureAudio({
      enabled: state.sound,
      masterVolume: state.masterVolume,
      musicVolume: state.musicVolume,
    });
  }, [state.sound, state.masterVolume, state.musicVolume]); // Volume and mute take effect without advancing simulation.
  useEffect(() => {
    const scene: AudioScene =
      state.screen === "victory"
        ? "victory"
        : state.screen === "defeat"
          ? "defeat"
          : state.screen === "pause"
            ? "pause"
            : state.screen === "game"
              ? state.playing
                ? "active"
                : "briefing"
              : "menu";
    currentScene.current = scene;
    setAudioScene(document.hidden || !document.hasFocus() ? "silent" : scene); // Browser backgrounding never leaves a soundtrack running.
  }, [state.screen, state.playing, state.runId]);
  useEffect(() => {
    const visibility = () =>
      setAudioScene(
        document.hidden || !document.hasFocus()
          ? "silent"
          : currentScene.current,
      );
    const blur = () => setAudioScene("silent");
    const focus = () => {
      if (!document.hidden) setAudioScene(currentScene.current);
    };
    const close = () => disposeAudio();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("blur", blur);
    window.addEventListener("focus", focus);
    window.addEventListener("pagehide", close);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("blur", blur);
      window.removeEventListener("focus", focus);
      window.removeEventListener("pagehide", close);
      disposeAudio(); // Hot reload or page unmount must not leave nodes or schedulers behind.
    };
  }, []);

  useEffect(() => {
    const old = previous.current;
    const observed: Observed = {
      run: state.runId,
      damage: state.damage,
      collected: state.collected,
      combo: state.combo,
      reloading: state.reloading,
      ammo: state.ammo,
      wave: state.wave,
      cleared: state.waveCleared,
      enemyShots: state.enemyShots,
      healthSeq: state.healthSeq,
    };
    previous.current = observed; // Capture values, not a mutable reference to live mission state.
    if (!old || old.run !== state.runId) {
      lastStep.current = state.distance;
      lastEnemy.current = 0;
      lastHeart.current = 0;
      announcedWave.current = 0;
      return;
    }
    if (
      state.screen !== "game" ||
      !state.playing ||
      state.phase !== "active" ||
      !getAudioStatus().unlocked
    )
      return;
    if (announcedWave.current !== state.wave) {
      announcedWave.current = state.wave;
      sound("waveStart");
    }
    if (state.waveCleared > old.cleared) sound("waveClear"); // Reward only a real once-per-wave transition.
    if (state.enemyShots > old.enemyShots) {
      const nearest = state.zombies.reduce(
        (a, b) =>
          Math.hypot(a.x - state.x, a.z - state.z) <
          Math.hypot(b.x - state.x, b.z - state.z)
            ? a
            : b,
      );
      const dx = nearest.x - state.x,
        dz = nearest.z - state.z,
        distance = Math.hypot(dx, dz);
      sound("enemyShot", {
        distance,
        pan:
          (dx * Math.cos(state.yaw) - dz * Math.sin(state.yaw)) /
          Math.max(1, distance),
      }); // Hostile fire gets its own quiet, spatial cue instead of the player's rifle sound.
    }
    if (state.damage > old.damage) sound("hurt");
    // Heal shudhu takhon bajbe jokhon asole health bare (supply, wave, medicate).
    if (
      state.healthSeq > old.healthSeq &&
      state.healthChange?.kind === "heal"
    )
      sound("heal");
    if (state.collected > old.collected) sound("pickup"); // Boarding extraction now gets its own victory fanfare, not a crate tone.
    if (state.combo > old.combo && state.combo >= 2) sound("combo");
    if (old.reloading === 0 && state.reloading > 0) sound("reload");
    if (
      old.reloading > 0 &&
      state.reloading === 0 &&
      state.ammo === MAGAZINE &&
      state.wave === old.wave &&
      state.waveCleared === old.cleared
    )
      sound("reloadReady");
    if (state.ammo > 0 && state.ammo <= 3 && old.ammo > 3) sound("lowAmmo");
    if (state.y <= 1.72 && state.distance - lastStep.current > 1.65) {
      sound("step", {
        pan: Math.floor(state.distance / 1.65) % 2 ? -0.15 : 0.15,
      });
      lastStep.current = state.distance;
    }
    if (
      state.elapsed - lastEnemy.current > 3.2 &&
      state.zombies.length &&
      !state.grace
    ) {
      const nearest = state.zombies.reduce((a, b) =>
        Math.hypot(a.x - state.x, a.z - state.z) <
        Math.hypot(b.x - state.x, b.z - state.z)
          ? a
          : b,
      );
      const dx = nearest.x - state.x,
        dz = nearest.z - state.z,
        distance = Math.hypot(dx, dz);
      if (distance < 10) {
        sound("enemy", {
          distance,
          pan:
            (dx * Math.cos(state.yaw) - dz * Math.sin(state.yaw)) /
            Math.max(1, distance),
        });
        lastEnemy.current = state.elapsed;
      } // Distance attenuation and stereo direction help the player locate a threat.
    }
    if (state.health <= 30 && state.elapsed - lastHeart.current > 1.4) {
      sound("heartbeat");
      lastHeart.current = state.elapsed;
    }
  }, [state]);
  return null; // This director schedules feedback; it does not change score, enemy strength or AI paths.
}
