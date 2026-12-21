"use client";

import { useEffect, useState } from "react";
import { useGame } from "@/lib/store";
import { grid, supplies, evacuation, UNIT } from "@/lib/world";
import {
  interaction,
  interact,
  reload,
  missionSummary,
} from "@/lib/simulation";
import { resetAI } from "@/lib/ai";
import { configureAudio, unlockAudio } from "@/lib/audio";
import { ALGORITHM_NAMES } from "./ui/shared";

/** The mini-map uses the same row/column grid as collision and Python pathfinding. */
function MiniMap() {
  const s = useGame();
  return (
    <div
      className="radar"
      aria-label="Mini-map: white player, red enemies, green supplies and extraction route, cyan extraction"
    >
      <div className="radar-grid">
        {grid.flatMap((row, r) =>
          row.map((terrain, c) => {
            const supply = supplies.some(
              (p, i) => !s.picked.includes(i) && p[0] === r && p[1] === c,
            );
            const zombie = s.zombies.some(
              (z) =>
                Math.round(z.z / UNIT) === r && Math.round(z.x / UNIT) === c,
            );
            const player = r === s.player[0] && c === s.player[1];
            const extraction = r === evacuation[0] && c === evacuation[1];
            const onPlayerPath =
              s.showPaths &&
              s.playerPath.some(
                ([pathRow, pathColumn]) => pathRow === r && pathColumn === c,
              );
            const color = player
              ? "#ffffff"
              : zombie
                ? "#ff7866"
                : supply
                  ? "#b4ff7a"
                  : extraction
                    ? "#6bdffb"
                    : onPlayerPath
                      ? "#b4ff7a"
                      : !terrain
                        ? "#455c67"
                        : "#172d39";
            return <i key={`${r}-${c}`} style={{ background: color }} />;
          }),
        )}
      </div>
      <span>
        WHITE: YOU · RED: HOSTILES
        <br />
        GREEN: SUPPLIES{s.showPaths ? " / ROUTE" : ""} · CYAN: EXIT
      </span>
    </div>
  );
}

function ControlReference() {
  return (
    <div className="briefing-controls">
      <div>
        <kbd>W A S D</kbd>
        <span>Move through the city</span>
      </div>
      <div>
        <kbd>DRAG / ARROWS</kbd>
        <span>Aim · mouse capture optional</span>
      </div>
      <div>
        <kbd>CLICK / HOLD F</kbd>
        <span>Fire · 2 body hits / 1 headshot</span>
      </div>
      <div>
        <kbd>R / E</kbd>
        <span>Reload / collect or evacuate</span>
      </div>
    </div>
  );
}

/** Count up a real final score once, without changing the score recorded by the rules. */
function AnimatedScore({ value }: { value: number }) {
  const [display, setDisplay] = useState(value);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(value);
      return;
    } // Respect reduced-motion preferences.
    const started = performance.now(); // Use display time only for the celebration, never for game metrics.
    let frame = 0;
    const update = (now: number) => {
      const progress = Math.min(1, (now - started) / 1050);
      setDisplay(Math.round(value * (1 - Math.pow(1 - progress, 3)))); // Ease toward the actual final value.
      if (progress < 1) frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame); // Replay and menu transitions must not leave animation callbacks running.
  }, [value]);
  return (
    <strong aria-label={`${value} points`}>
      <span aria-hidden="true">{display.toLocaleString("en-US")}</span>
    </strong>
  );
}

/** Keep sound controls available while the game is safely paused or in its briefing. */
function AudioControls() {
  const s = useGame();
  return (
    <details className="sound-controls">
      <summary>
        Audio mix{" "}
        <span>
          {s.sound ? `${Math.round(s.masterVolume * 100)}%` : "Muted"}
        </span>
      </summary>
      <div className="audio-mix">
        <label className="check">
          <input
            type="checkbox"
            checked={s.sound}
            onChange={(event) => {
              s.set({ sound: event.target.checked });
              configureAudio({ enabled: event.target.checked });
              if (event.target.checked) void unlockAudio();
            }}
          />{" "}
          Enable game audio
        </label>
        <label>
          MASTER VOLUME <b>{Math.round(s.masterVolume * 100)}%</b>
          <input
            aria-label="Master volume"
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={s.masterVolume}
            onChange={(event) => {
              s.set({ masterVolume: Number(event.target.value) });
              configureAudio({ masterVolume: Number(event.target.value) });
              void unlockAudio();
            }}
          />
        </label>
        <label>
          MUSIC & ATMOSPHERE{" "}
          <b>
            {s.musicVolume === 0
              ? "Off"
              : `${Math.round(s.musicVolume * 100)}%`}
          </b>
          <input
            aria-label="Music and atmosphere volume"
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={s.musicVolume}
            onChange={(event) => {
              s.set({ musicVolume: Number(event.target.value) });
              configureAudio({ musicVolume: Number(event.target.value) });
              void unlockAudio();
            }}
          />
        </label>
        <p>
          Original generated sound effects and music. Music at zero leaves
          combat cues on.
        </p>
      </div>
    </details>
  );
}

/** A finished mission earns a measured debrief, not a made-up performance badge. */
function MissionDebrief() {
  const s = useGame();
  const result = missionSummary(s);
  const victory = s.screen === "victory";
  const rows = [
    ["Combat", result.breakdown.combat],
    ["Streak bonuses", result.breakdown.combo],
    ["Supplies secured", result.breakdown.supplies],
    ["Waves cleared", result.breakdown.waves],
    ["Successful extraction", result.breakdown.extraction],
    ["Performance bonus", result.breakdown.performance],
  ] as const;
  return (
    <div className={`mission-debrief ${victory ? "is-victory" : "is-defeat"}`}>
      {victory && (
        <div className="victory-confetti" aria-hidden="true">
          {Array.from({ length: 16 }, (_, index) => (
            <i
              key={index}
              style={{
                left: `${4 + index * 6}%`,
                animationDelay: `${(index % 5) * 0.12}s`,
                background:
                  index % 3 === 0
                    ? "#8ce9ed"
                    : index % 3 === 1
                      ? "#d3ff8f"
                      : "#ffcf7e",
              }}
            />
          ))}
        </div>
      )}
      <div className="debrief-rating">
        <div className={`rank-badge rank-${result.rank}`}>
          <span>MISSION RANK</span>
          <strong>{result.rank}</strong>
        </div>
        <div>
          <span className="tiny">
            {victory ? "EXTRACTION CONFIRMED" : "YOUR NEXT RUN STARTS HERE"}
          </span>
          <h2>{result.rankTitle}</h2>
          <p>
            {victory
              ? "You secured the supplies, ended the outbreak, and earned your way home."
              : s.wave >= 3
                ? "The final wave was within reach. Keep moving and reload in cover."
                : "Every run teaches you the city. Try a short burst, then reposition."}
          </p>
        </div>
      </div>
      <div className="final-score">
        <span>TOTAL MISSION SCORE</span>
        <AnimatedScore value={result.total} />
        <small>
          {victory
            ? "All rewards earned from this run"
            : "Your earned points still count"}
        </small>
      </div>
      {result.medals.length > 0 && (
        <div className="earned-medals" aria-label="Earned mission medals">
          {result.medals.map((medal) => (
            <span key={medal}>
              <i aria-hidden="true">✦</i>
              {medal}
            </span>
          ))}
        </div>
      )}
      <div className="debrief-stats reward-stats">
        <span>
          <b>{s.kills}</b>Eliminations
        </span>
        <span>
          <b>{s.shotsFired ? `${Math.round(result.accuracy)}%` : "—"}</b>
          Accuracy
        </span>
        <span>
          <b>{s.headshots}</b>Headshots
        </span>
        <span>
          <b>×{s.bestCombo}</b>Best streak
        </span>
      </div>
      <div className="score-breakdown" aria-label="Score breakdown">
        {rows.map(([label, points]) => (
          <div key={label}>
            <span>{label}</span>
            <b>+{points.toLocaleString("en-US")}</b>
          </div>
        ))}
      </div>
      <div className="replay-challenge">
        <span>YOUR NEXT CHALLENGE</span>
        <p>
          {!victory
            ? "Complete extraction with all three supplies. Choose Easy in Mission setup for a gentler run."
            : result.rank === "S"
              ? "Keep the S rank with more starting hostiles or a different search algorithm."
              : s.damage > 0
                ? "Try a clean extraction: keep your distance and take no damage."
                : "Aim for the S rank: land more shots and chain eliminations within six seconds."}
        </p>
      </div>
    </div>
  );
}

/** HUD actions call the same simulation functions as keyboard input and acceptance tests. */
export default function PlayHUD() {
  const s = useGame();
  const [captureError, setCaptureError] = useState("");
  const [ghostHealth, setGhostHealth] = useState(s.health); // ager health: damage-er trail ta dekhar jonno
  useEffect(() => {
    // Heal-e trail ta shabba shobuj bar-er sathe chole asbe; damage-e ek-tu pechone thakbe.
    if (s.health >= ghostHealth) {
      setGhostHealth(s.health);
      return;
    }
    const lag = setTimeout(() => setGhostHealth(s.health), 280);
    return () => clearTimeout(lag);
  }, [s.health, ghostHealth]);
  const target = interaction(s); // The prompt appears only when an interaction is actually in range.
  const ended = s.screen === "victory" || s.screen === "defeat";
  const paused = s.screen === "pause";
  const aiReady = s.aiStatus === "Python AI online";
  const aiLoading = s.aiStatus.toLowerCase().includes("loading");
  const extractionReady =
    s.collected === 3 && s.wave === 3 && s.zombies.length === 0;
  const title =
    s.collected < 3
      ? "Secure the supply crates"
      : !extractionReady
        ? "Clear the remaining hostiles"
        : "Get to extraction";
  const remaining = supplies
    .map((p, index) => ({ position: p, index }))
    .filter((item) => !s.picked.includes(item.index));
  const nearest = remaining.sort(
    (a, b) =>
      Math.hypot(a.position[1] * UNIT - s.x, a.position[0] * UNIT - s.z) -
      Math.hypot(b.position[1] * UNIT - s.x, b.position[0] * UNIT - s.z),
  )[0];
  const destination = nearest?.position ?? evacuation;
  const distance = Math.round(
    Math.hypot(destination[1] * UNIT - s.x, destination[0] * UNIT - s.z),
  );

  function start(): void {
    if (!aiReady) return; // Never start a survival timer with unavailable or stationary AI.
    void unlockAudio(); // A trusted Start/Resume gesture unlocks browser audio without delaying play.
    s.set({ playing: true, screen: "game" });
    document
      .querySelector<HTMLCanvasElement>("#game-canvas canvas, canvas")
      ?.focus(); // Send subsequent keyboard input to the game.
  }

  async function captureMouse(): Promise<void> {
    if (document.pointerLockElement) {
      document.exitPointerLock();
      return;
    }
    const canvas = document.querySelector<HTMLCanvasElement>(
      "#game-canvas canvas, canvas",
    );
    try {
      if (!canvas?.requestPointerLock)
        throw new Error("Pointer lock is unsupported.");
      await canvas.requestPointerLock(); // This browser-only feature is optional; shooting does not depend on it.
      setCaptureError("");
    } catch {
      setCaptureError(
        "Capture is unavailable here. Drag on the city or use arrow keys to aim; click or F still fires.",
      );
    }
  }

  function pause(): void {
    s.set({ playing: false, screen: "pause", vx: 0, vz: 0 });
    if (document.pointerLockElement) document.exitPointerLock();
  }

  function retryAI(): void {
    resetAI(); // A new worker gives a failed network/runtime initialization a clean retry.
    s.start(); // The labelled action explicitly starts a fresh mission and briefing.
  }

  function collect(): void {
    interact(s); // The audio director plays the actual collection or extraction cue once.
    s.set({ ...s }); // Publish the changed inventory, health or mission phase to React.
  }

  function reloadWeapon(): void {
    reload(s); // The shared audio director observes this timed reload, including keyboard-triggered reloads.
    s.set({ reloading: s.reloading }); // Reflect the reload timer immediately rather than waiting for the next HUD update.
  }

  return (
    <>
      <div className="game-top">
        <div className="mission-chip">
          <span className="tiny">OPERATION DEADZONE / SECTOR 07</span>
          <h2>{title}</h2>
          <div className="mission-checks">
            <span className={s.collected === 3 ? "done" : ""}>
              ◈ Supplies <b>{s.collected}/3</b>
            </span>
            <span className={s.wave === 3 && !s.zombies.length ? "done" : ""}>
              ⌁ Wave <b>{s.wave}/3</b>
            </span>
            <span>
              Hostiles <b>{s.zombies.length}</b>
            </span>
          </div>
          <div className="objective-distance">
            {nearest
              ? `NEXT SUPPLY 0${nearest.index + 1}`
              : extractionReady
                ? "EXTRACTION READY"
                : "EXTRACTION LOCKED"}
            <b>{distance} m</b>
          </div>
        </div>
        <div className="top-actions">
          <span>
            {Math.floor(s.elapsed / 60)
              .toString()
              .padStart(2, "0")}
            :
            {Math.floor(s.elapsed % 60)
              .toString()
              .padStart(2, "0")}
          </span>
          <button
            disabled={!s.playing}
            onClick={pause}
            aria-label="Pause mission"
          >
            Ⅱ Pause
          </button>
        </div>
      </div>
      <div className="score-ribbon" aria-label={`Mission score ${s.score}`}>
        <span>SCORE</span>
        <strong>{s.score.toLocaleString("en-US")}</strong>
        {s.combo > 1 && s.comboTime > 0 && (
          <div className="combo-meter">
            <b>STREAK ×{s.combo}</b>
            <div
              role="progressbar"
              aria-label="Streak time remaining"
              aria-valuemin={0}
              aria-valuemax={6}
              aria-valuenow={Math.max(0, s.comboTime)}
            >
              <i
                style={{ width: `${Math.min(100, (s.comboTime / 6) * 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>
      <MiniMap />
      <div
        className={`aim-reticle ${s.hit > 0 ? "confirmed" : ""}`}
        aria-hidden="true"
      >
        <i />
        <i />
        <i />
        <i />
        {s.hit > 0 && <b>×</b>}
      </div>
      {s.hitMark && s.playing && (
        <div
          key={s.shotsHit}
          className={`hit-number ${s.hitMark.headshot ? "head" : ""}`}
          aria-hidden="true"
        >
          <b>−{s.hitMark.amount}</b>
          <small>{s.hitMark.headshot ? "HEADSHOT" : "BODY"}</small>
        </div>
      )}
      {s.damageFlash > 0 && (
        <div className="hurt-overlay" style={{ opacity: s.damageFlash * 2 }} />
      )}
      {s.healthChange && s.playing && (
        <div
          key={s.healthSeq}
          className={`health-pop ${s.healthChange.kind}`}
          role="status"
        >
          <b>
            {s.healthChange.kind === "heal" ? "+" : "−"}
            {Math.round(s.healthChange.amount)} HP
          </b>
          <small>{s.healthChange.reason}</small>
        </div>
      )}
      {s.messageTime > 0 && s.rewardTime <= 0 && s.playing && (
        <div className="combat-toast" role="status">
          {s.message}
        </div>
      )}
      {s.rewardTime > 0 && s.playing && (
        <div
          key={`${s.kills}-${s.waveCleared}-${s.collected}`}
          className={`reward-toast ${s.rewardText.includes("WAVE") ? "wave-reward" : ""}`}
          role="status"
        >
          <strong>+{s.lastRewardPoints.toLocaleString("en-US")}</strong>
          <span>{s.rewardText}</span>
          {s.combo > 1 && !s.rewardText.includes("WAVE") && (
            <small>Keep the streak alive</small>
          )}
        </div>
      )}
      {s.grace > 0 && s.zombies.length > 0 && s.playing && (
        <div className="wave-toast">
          WAVE {s.wave} INCOMING · {Math.ceil(s.grace)}
          <small>Keep your distance. Two body shots or one headshot.</small>
        </div>
      )}
      {!s.zombies.length && s.wave < 3 && s.playing && s.rewardTime <= 0 && (
        <div className="wave-toast">
          WAVE {s.wave} CLEARED
          <small>
            Next wave in {Math.max(0, Math.ceil(4 - s.waveDelay))}s · reload and
            collect supplies
          </small>
        </div>
      )}
      {extractionReady && s.playing && s.rewardTime <= 0 && (
        <div className="extraction-banner">
          <span className="extraction-pulse" aria-hidden="true" />
          <strong>YOUR RIDE IS HERE</strong>
          <span>Follow the cyan marker · {distance}m to extraction</span>
        </div>
      )}
      {target && s.playing && (
        <button className="interact-prompt" onClick={collect}>
          <kbd>E</kbd> {target.label}
        </button>
      )}
      <div className="combat-bottom">
        <div className="vitals-card">
          <div>
            <span>HEALTH</span>
            <strong>
              {Math.ceil(s.health)}
              <small> /100</small>
            </strong>
          </div>
          <div
            className="vital-track"
            role="progressbar"
            aria-label="Health"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.ceil(s.health)}
          >
            <i
              style={{
                width: `${s.health}%`,
                background: s.health < 30 ? "#ff7f66" : "#b4f682",
              }}
            />
            {ghostHealth > s.health && (
              <i
                className="health-trail"
                style={{
                  left: `${s.health}%`,
                  width: `${ghostHealth - s.health}%`,
                }}
              />
            )}
          </div>
          <div
            className="stamina-track"
            role="progressbar"
            aria-label="Stamina"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.ceil(s.stamina)}
          >
            <i style={{ width: `${s.stamina}%` }} />
          </div>
          <small>STAMINA · {Math.ceil(s.stamina)}%</small>
        </div>
        <div className="key-guide">
          <span>
            <kbd>WASD</kbd> Move <kbd>DRAG / ARROWS</kbd> Aim{" "}
            <kbd>CLICK / F</kbd> Fire
          </span>
          <span>
            <kbd>R</kbd> Reload <kbd>E</kbd> Collect <kbd>SHIFT</kbd> Sprint{" "}
            <kbd>SPACE</kbd> Jump
          </span>
          <small>
            {ALGORITHM_NAMES[s.algorithm]} · {s.aiStatus} · {s.fps} FPS
          </small>
        </div>
        <div className="ammo-card">
          <span>MK-07 / SURVIVAL RIFLE</span>
          <div>
            <strong>
              {s.reloading ? "…" : s.ammo.toString().padStart(2, "0")}
            </strong>
            <small> / 18</small>
          </div>
          <button
            disabled={!s.playing || !!s.reloading || s.ammo === 18}
            onClick={reloadWeapon}
          >
            {s.reloading ? "Reloading…" : "R · Reload"}
          </button>
        </div>
      </div>
      {s.playing && (
        <div className="mouse-options">
          <button onClick={() => void captureMouse()}>
            {s.locked
              ? "Release mouse · pauses mission"
              : "Enable free mouse look"}
          </button>
          <button
            aria-pressed={s.sound}
            onClick={() => {
              s.set({ sound: !s.sound });
              configureAudio({ enabled: !s.sound });
              if (!s.sound) void unlockAudio();
            }}
          >
            {s.sound ? "Sound on" : "Sound off"}
          </button>
          {captureError && <p role="status">{captureError}</p>}
        </div>
      )}
      {(!s.playing || ended) && (
        <div className="mission-overlay">
          <div
            className={`briefing ${ended ? "debrief-panel" : ""} ${s.screen === "victory" ? "victory-panel" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="briefing-title"
          >
            <span className="eyebrow">
              {ended
                ? "MISSION DEBRIEF"
                : paused
                  ? "MISSION PAUSED"
                  : "DEPLOYMENT BRIEFING"}
            </span>
            <h1 id="briefing-title">
              {s.screen === "victory"
                ? "You made it out."
                : s.screen === "defeat"
                  ? "The city claimed you."
                  : paused
                    ? "Take a breath."
                    : "Stay sharp. Get out alive."}
            </h1>
            {ended ? (
              <MissionDebrief />
            ) : (
              <>
                <p>
                  Collect <b>3 glowing supply crates</b>, defeat <b>3 waves</b>,
                  then reach the cyan extraction pad and press <b>E</b>.
                </p>
                <ControlReference />
                <p className="briefing-tip">
                  Your rifle is equipped. Aim the crosshair at a zombie and
                  click or hold F to fire. Green crates restore health. Gameplay
                  remains frozen until you start.
                </p>
                <div
                  className={`ready-status ${!aiReady && !aiLoading ? "error" : ""}`}
                  role="status"
                >
                  <span
                    className={
                      aiLoading ? "loading-spinner" : "ready-indicator"
                    }
                    aria-hidden="true"
                  />
                  {s.aiStatus}
                  {aiLoading && (
                    <small>
                      First load downloads Python; keep this page open. No
                      survival time is running.
                    </small>
                  )}
                  {!aiReady && !aiLoading && (
                    <small>
                      Check network access to jsDelivr, then retry. The game
                      will not substitute a different search engine.
                    </small>
                  )}
                </div>
                {!aiReady && !aiLoading && (
                  <button className="retry-ai" onClick={retryAI}>
                    Retry AI · restart mission
                  </button>
                )}
              </>
            )}
            <div className="briefing-actions">
              {!ended && (
                <button className="primary" disabled={!aiReady} onClick={start}>
                  {!aiReady
                    ? "Waiting for Python AI…"
                    : paused
                      ? "Resume mission"
                      : "Start mission"}
                </button>
              )}
              {ended && (
                <button className="primary" onClick={s.start}>
                  {s.screen === "victory"
                    ? "Run it back · beat your score"
                    : "Try again · you’ve got this"}
                </button>
              )}
              {paused && <button onClick={s.start}>Restart</button>}
              <button
                onClick={() => {
                  if (document.pointerLockElement) document.exitPointerLock();
                  s.set({ screen: "menu", playing: false });
                }}
              >
                Main menu
              </button>
            </div>
            {!ended && (
              <div className="briefing-options">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={s.sound}
                    onChange={(event) => {
                      s.set({ sound: event.target.checked });
                      configureAudio({ enabled: event.target.checked });
                      if (event.target.checked) void unlockAudio();
                    }}
                  />{" "}
                  Game sounds
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={s.showPaths}
                    onChange={(event) =>
                      s.set({ showPaths: event.target.checked, playerPath: [] })
                    }
                  />{" "}
                  Show AI Paths
                </label>
                <label>
                  LOOK · {s.sensitivity.toFixed(1)}×
                  <input
                    type="range"
                    min="0.4"
                    max="2"
                    step="0.1"
                    value={s.sensitivity}
                    onChange={(event) =>
                      s.set({ sensitivity: Number(event.target.value) })
                    }
                  />
                </label>
              </div>
            )}
            <AudioControls />
            {!ended && (
              <p className="desktop-note">
                Keyboard and mouse required. Touch movement is not implemented.
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
