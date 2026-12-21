"use client"; // This component uses keyboard, pointer and WebGL browser APIs.
import { useEffect, useRef } from "react"; // Refs keep held inputs between animation frames.
import { useFrame, useThree } from "@react-three/fiber"; // The controller shares Three.js's render loop and camera.
import { useGame } from "@/lib/store"; // Zustand holds the current mission and menu state.
import { grid, cell, evacuation } from "@/lib/world"; // Both physics and Python search use this same grid.
import { paths } from "@/lib/ai"; // Search stays in Python; this function only sends asynchronous messages.
import {
  applyPursuitResults,
  createPursuitBatch,
  ZOMBIE_REPLAN_INTERVAL,
} from "@/lib/zombie-pursuit"; // Keep zombie-to-player endpoint and result rules readable outside the renderer.
import {
  interact,
  reload,
  shoot,
  tick,
  clearLine,
} from "@/lib/simulation"; // Pure rules are separately tested without WebGL; clearLine gives the "dekha matroi" sight check.
import { weaponSound } from "@/lib/audio"; // Audio is optional and procedurally synthesized.
import { appendGameplay, completeGameplay } from "@/lib/persistence"; // Consent and session ownership govern local data.

export default function GameController() {
  const { camera, gl } = useThree(); // Access the active first-person camera and canvas.
  const showPaths = useGame((state) => state.showPaths);
  const keys = useRef(new Set<string>()); // Track pressed keys rather than relying on repeat events.
  const look = useRef({ x: 0, y: 0 }); // Coalesce high-rate pointer events into one authoritative aim update per rendered frame.
  const planning = useRef(false); // Permit at most one outstanding zombie batch from this controller.
  const lastPlan = useRef(-1); // Request the initial paths before the player starts moving.
  const playerPlanning = useRef(false); // Optional extraction guidance shares the Python worker.
  const lastPlayerRoute = useRef(""); // The static exit needs a new route only when the player's cell or algorithm changes.
  const alive = useRef(true); // Ignore asynchronous work after the controller unmounts.
  const lastPublish = useRef(0); // Refresh the HUD at a lower rate than the renderer.
  const lastSample = useRef(0); // Sample consenting gameplay once every five simulation seconds.
  const completed = useRef(false); // Terminal labels and outcomes are recorded once per run.
  const session = useRef(""); // A UUID separates observations belonging to different missions.
  const pointer = useRef({ down: false, button: 0, x: 0, y: 0, distance: 0 }); // Distinguish a click from a look drag.

  useEffect(() => {
    lastPlayerRoute.current = ""; // Toggling guidance while paused must also invalidate its cached request.
  }, [showPaths]);

  useEffect(() => {
    alive.current = true; // React may remount effects during development checks.
    session.current = crypto.randomUUID(); // Assign this controller its own collection identity.
    camera.rotation.order = "YXZ"; // Yaw first, then pitch, avoids an unwanted camera roll.
    gl.domElement.tabIndex = 0; // A canvas click can receive keyboard focus.
    gl.domElement.setAttribute(
      "aria-label",
      "First-person game. WASD move; drag or arrows aim; F fires.",
    ); // Describe the canvas for assistive technology.
    const playShot = () => {
      const state = useGame.getState(); // Read current state instead of a stale React render.
      if (!state.playing || state.screen !== "game") return; // Menu clicks never consume ammunition.
      const result = shoot(state); // The pure rule enforces ammunition, cooldown and occlusion.
      weaponSound(result, state.lastKillHeadshot); // Every real shot retains the rifle layer plus its actual hit/reward feedback.
      state.set({ ...state }); // Publish combat changes immediately to the HUD.
    };
    const pause = () => {
      const state = useGame.getState(); // Find the active mission when focus changes.
      keys.current.clear(); // A missed key-up must never cause stuck movement.
      look.current = { x: 0, y: 0 };
      pointer.current.down = false; // A released canvas must never keep firing.
      if (state.screen === "game" && state.playing)
        state.set({ screen: "pause", playing: false, vx: 0, vz: 0 }); // Freeze the simulation outside active play.
      if (document.pointerLockElement) document.exitPointerLock(); // Release the cursor before showing the pause menu.
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const state = useGame.getState(); // Keyboard handlers must use the latest mission.
      if (!state.playing || state.screen !== "game") return; // Briefing and pause screens ignore movement.
      if (
        ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
          event.code,
        )
      )
        event.preventDefault(); // Do not scroll the page while aiming or jumping.
      keys.current.add(event.code); // Remember the key until key-up or loss of focus.
      if (event.code === "Escape" || event.code === "KeyP") pause(); // Both controls deliberately pause the mission.
      if (event.repeat) return; // Repeated key events must not collect a crate or restart reload.
      if (event.code === "KeyR" && reload(state)) {
        state.set({ reloading: state.reloading });
      } // Start a bounded reload once.
      if (event.code === "KeyE") {
        interact(state); // AudioDirector reacts to the actual collection or extraction transition.
        state.set({ ...state });
      } // Collect or evacuate only when the pure rule permits it.
      if (event.code === "KeyF") playShot(); // F works even when browser mouse capture is forbidden.
    };
    const onKeyUp = (event: KeyboardEvent) => {
      keys.current.delete(event.code);
    }; // Stop continuous actions as soon as their key is released.
    const onPointerDown = (event: PointerEvent) => {
      const state = useGame.getState(); // Pointer presses are accepted only by the canvas.
      if (!state.playing || state.screen !== "game") return; // An overlay cannot accidentally shoot.
      gl.domElement.focus({ preventScroll: true }); // Keep normal keyboard controls directed to the game.
      pointer.current = {
        down: true,
        button: event.button,
        x: event.clientX,
        y: event.clientY,
        distance: 0,
      }; // Begin either a click or a look drag.
      if (state.locked && event.button === 0) playShot(); // Captured-mouse mode fires immediately on press.
    };
    const onPointerMove = (event: PointerEvent) => {
      const state = useGame.getState(); // Read sensitivity changes without reinstalling the listeners.
      if (!state.playing || state.screen !== "game") return; // Paused cameras do not rotate.
      const locked = document.pointerLockElement === gl.domElement; // Browser policy determines whether capture actually succeeded.
      const p = pointer.current; // Retain the last pointer location for drag mode.
      if (!locked && !p.down) return; // A free cursor alone must not swing the camera.
      const dx = locked ? event.movementX : event.clientX - p.x; // Captured mode uses relative movement.
      const dy = locked ? event.movementY : event.clientY - p.y; // Drag mode uses differences between screen positions.
      p.x = event.clientX;
      p.y = event.clientY;
      p.distance += Math.abs(dx) + Math.abs(dy); // Remember travel to distinguish dragging from shooting.
      look.current.x += Number.isFinite(dx) ? dx : 0; // Preserve total motion without updating aim at inconsistent event rates.
      look.current.y += Number.isFinite(dy) ? dy : 0;
    };
    const onPointerUp = () => {
      const p = pointer.current; // Use the gesture that began on the canvas.
      if (
        p.down &&
        p.button === 0 &&
        p.distance < 8 &&
        !useGame.getState().locked
      )
        playShot(); // An ordinary click fires without capture.
      p.down = false; // Always end a drag or held trigger after release.
    };
    const onLockChange = () => {
      const state = useGame.getState(); // Reconcile requested capture with the browser's actual state.
      const locked = document.pointerLockElement === gl.domElement; // The HUD must not pretend capture succeeded.
      if (state.locked && !locked && state.playing) pause(); // Escape can be consumed by the browser rather than a keyboard listener.
      state.set({ locked }); // Update optional-control instructions.
      pointer.current.down = false;
      look.current = { x: 0, y: 0 };
      keys.current.clear(); // Discard held inputs when the control mode changes.
    };
    const onVisibility = () => {
      if (document.hidden) pause();
    }; // Background tabs cannot silently kill the player.
    const onContextMenu = (event: Event) => event.preventDefault(); // Right-drag aiming must not open a browser menu.
    window.addEventListener("keydown", onKeyDown); // Register keyboard presses once per mounted controller.
    window.addEventListener("keyup", onKeyUp); // Register key releases independently of focused elements.
    window.addEventListener("pointermove", onPointerMove); // Continue drags across the canvas boundary.
    window.addEventListener("pointerup", onPointerUp); // Catch release even outside the canvas.
    window.addEventListener("blur", pause); // Pause when the browser window loses focus.
    document.addEventListener("visibilitychange", onVisibility); // Pause when another tab becomes active.
    document.addEventListener("pointerlockchange", onLockChange); // Observe optional pointer capture.
    gl.domElement.addEventListener("pointerdown", onPointerDown); // UI buttons do not share the canvas's firing listener.
    gl.domElement.addEventListener("contextmenu", onContextMenu); // Preserve right-drag look control.
    return () => {
      alive.current = false; // Late worker responses must not modify a different run.
      window.removeEventListener("keydown", onKeyDown); // Remove every listener that this effect installed.
      window.removeEventListener("keyup", onKeyUp); // Avoid duplicate input after restarting.
      window.removeEventListener("pointermove", onPointerMove); // Avoid rotating an unmounted camera.
      window.removeEventListener("pointerup", onPointerUp); // Avoid shooting after returning to the menu.
      window.removeEventListener("blur", pause); // Leave no global pause callback behind.
      document.removeEventListener("visibilitychange", onVisibility); // Release this session's visibility callback.
      document.removeEventListener("pointerlockchange", onLockChange); // Release this session's capture callback.
      gl.domElement.removeEventListener("pointerdown", onPointerDown); // Release the canvas press handler.
      gl.domElement.removeEventListener("contextmenu", onContextMenu); // Restore the browser's normal cleanup behavior.
    };
  }, [camera, gl]); // The input installation depends only on the renderer objects.

  function finishMission(state: ReturnType<typeof useGame.getState>) {
    if (!completed.current && state.consent)
      completeGameplay(session.current, state.phase === "victory" ? 1 : 0); // Attach an outcome only to this controller's genuine observations.
    completed.current = true; // A completed mission must not label or award anything twice.
    state.set({ ...state, screen: state.phase, playing: false }); // Terminal screens take precedence over AI readiness and pause state.
    if (document.pointerLockElement) document.exitPointerLock(); // End-screen buttons require a free cursor.
  }

  useFrame((_, rawDelta) => {
    const state = useGame.getState(); // Simulation reads the authoritative mutable mission state.
    const dt = Math.min(0.05, rawDelta); // Bound one simulation step after a slow frame.
    camera.position.set(state.x, state.y, state.z); // Apply the collision-tested first-person position.
    camera.rotation.set(state.pitch, state.yaw, 0, "YXZ"); // Visual aiming must match the firing ray exactly.
    if (
      state.phase !== "active" &&
      (state.screen === "game" || state.screen === "pause")
    ) {
      finishMission(state);
      return;
    } // An E-triggered victory is finalized even if AI fails or play pauses before the next frame.
    if (state.screen !== "game") {
      look.current = { x: 0, y: 0 }; // Resuming never applies an old drag from the pause screen.
      return;
    } // Menus never advance a mission.
    if (
      !planning.current &&
      (lastPlan.current < 0 ||
        state.elapsed - lastPlan.current >= ZOMBIE_REPLAN_INTERVAL)
    ) {
      planning.current = true;
      lastPlan.current = state.elapsed; // Stagger requests instead of searching every frame.
      const runId = state.runId; // Associate this response with one mission instance.
      // Dekha matroi: যে জম্বি খেলোয়াড়কে দেখতে পায়, শুধু তার জন্যই নতুন পথ চাই।
      const dekhaJombi = state.zombies.filter((zombie) =>
        clearLine(zombie.x, zombie.z, state.x, state.z),
      );
      const batch = createPursuitBatch(dekhaJombi, cell(state.x, state.z)); // দেখা জম্বিগুলোর শুরু থেকে খেলোয়াড়ের ঘরকে লক্ষ্য ধরে ব্যাচ বানাই।
      if (!batch.agents.length) {
        planning.current = false; // কেউ দেখছে না তাই Python-কে ডাকার দরকার নেই।
      } else {
        paths(grid, batch.requests, "astar") // gameplay-এ সবসময় A*: weighted shortest-cost path.
          .then((results) => {
            const current = useGame.getState(); // The player may have restarted while Python was working.
            if (!alive.current || current.runId !== runId) return; // Reject responses for an old scene or run.
            applyPursuitResults(batch, current.zombies, results); // ফল এখনও উপযুক্ত হলে সঠিক জম্বির পথে বসাই।
            current.set({ aiStatus: "Python AI online" }); // The briefing can now offer an honest ready state.
          })
          .catch(() => {
            if (!alive.current || useGame.getState().runId !== runId) return; // Ignore failures belonging to an abandoned scene.
            keys.current.clear();
            look.current = { x: 0, y: 0 };
            pointer.current.down = false; // Failed AI must not leave movement or fire held in the briefing.
            useGame.getState().set({
              aiStatus: "Python unavailable · retry AI before playing",
              playing: false,
              vx: 0,
              vz: 0,
            }); // Freeze the real game until a deliberate retry succeeds.
            if (document.pointerLockElement) document.exitPointerLock(); // Return the cursor so Retry remains usable.
          })
          .finally(() => {
            planning.current = false;
          }); // Always release the outstanding-batch guard.
      }
    }
    const playerStart = cell(state.x, state.z);
    const playerRouteKey = `${state.runId}:${state.algorithm}:${playerStart[0]},${playerStart[1]}`;
    if (!state.showPaths) {
      lastPlayerRoute.current = ""; // Enabling guidance later requests a fresh route.
      if (state.playerPath.length) state.playerPath = [];
    } else {
      if (playerRouteKey !== lastPlayerRoute.current && state.playerPath.length)
        state.playerPath = []; // Hide an obsolete route at the next HUD publication without replacing the state tick mutates.
      if (!playerPlanning.current && playerRouteKey !== lastPlayerRoute.current) {
        playerPlanning.current = true;
        lastPlayerRoute.current = playerRouteKey;
        const runId = state.runId;
        const algorithm = state.algorithm;
        paths(grid, [{ start: playerStart, goal: evacuation }], algorithm)
          .then((results) => {
            const current = useGame.getState();
            const currentCell = cell(current.x, current.z);
            if (
              !alive.current ||
              current.runId !== runId ||
              !current.showPaths ||
              current.algorithm !== algorithm ||
              currentCell[0] !== playerStart[0] ||
              currentCell[1] !== playerStart[1]
            )
              return; // Late guidance must not overwrite a new mission, algorithm or player position.
            current.set({ playerPath: results[0].success ? results[0].path : [] });
          })
          .catch(() => {
            const current = useGame.getState();
            if (!alive.current || current.runId !== runId) return;
            current.set({ playerPath: [] }); // Guidance never fabricates a route when Python is unavailable.
          })
          .finally(() => {
            playerPlanning.current = false;
          });
      }
    }
    if (!state.playing || state.aiStatus !== "Python AI online") {
      look.current = { x: 0, y: 0 }; // Briefings and failed AI cannot queue a surprise camera turn.
      return;
    } // No survival time elapses before real Python AI is ready.
    state.yaw -= look.current.x * 0.0023 * state.sensitivity;
    state.pitch = Math.max(
      -1.25,
      Math.min(1.25, state.pitch - look.current.y * 0.0023 * state.sensitivity),
    ); // Camera and firing rays use exactly the same current aim.
    look.current = { x: 0, y: 0 };
    if (keys.current.has("ArrowLeft")) state.yaw += dt * 1.8; // Keyboard aiming remains available without a mouse.
    if (keys.current.has("ArrowRight")) state.yaw -= dt * 1.8; // Right arrow rotates in the opposite direction.
    if (keys.current.has("ArrowUp"))
      state.pitch = Math.min(1.2, state.pitch + dt); // Clamp upward keyboard aiming.
    if (keys.current.has("ArrowDown"))
      state.pitch = Math.max(-1.2, state.pitch - dt); // Clamp downward keyboard aiming.
    tick(
      state,
      dt,
      {
        forward:
          Number(keys.current.has("KeyW")) - Number(keys.current.has("KeyS")),
        right:
          Number(keys.current.has("KeyD")) - Number(keys.current.has("KeyA")),
        sprint: keys.current.has("ShiftLeft") || keys.current.has("ShiftRight"),
        jump: keys.current.has("Space"),
      },
      state.difficulty,
      state.count,
    ); // Advance the shared, headlessly tested rules.
    camera.position.set(state.x, state.y, state.z); // Render the position after this frame's smoothed collision-tested movement, avoiding a frame of camera lag.
    camera.rotation.set(state.pitch, state.yaw, 0, "YXZ");
    if (
      keys.current.has("KeyF") ||
      (pointer.current.down && pointer.current.button === 0 && state.locked)
    ) {
      const result = shoot(state); // Holding fire still obeys the same weapon cooldown.
      weaponSound(result, state.lastKillHeadshot); // Holding fire layers the same shot/impact cues as clicking.
    }
    if (
      state.consent &&
      state.phase === "active" &&
      state.elapsed - lastSample.current >= 5
    ) {
      lastSample.current = state.elapsed; // Sampling is independent of display FPS.
      appendGameplay({
        session: session.current,
        elapsed: state.elapsed,
        health: state.health,
        stamina: state.stamina,
        distance: state.distance,
        supplies: state.collected,
        nearby: state.zombies.filter(
          (z) => Math.hypot(z.x - state.x, z.z - state.z) < 10,
        ).length,
        damage: state.damage,
        collisions: state.collisions,
        kills: state.kills,
        difficulty: state.difficulty,
        algorithm: state.algorithm,
      }); // Record genuine prediction-time features only.
    }
    if (state.phase !== "active") {
      finishMission(state); // Publish an outcome caused by this frame's combat or movement.
    } else if (state.elapsed - lastPublish.current > 0.06) {
      lastPublish.current = state.elapsed; // Reduce unnecessary React HUD renders.
      state.set({ ...state, fps: Math.round(1 / rawDelta) }); // The visual meshes still animate on every render frame.
    }
  });
  return null; // Input and simulation do not render their own geometry.
}
