import { create } from "zustand"; // Subscribe React components to shared game state.
import type { Algorithm, Cell } from "./ai"; // Restrict search selection to manually implemented Python algorithms.
import { createMission } from "./simulation.ts"; // Use the same initial rules as the headless acceptance tests.
import type { Mission } from "./simulation.ts"; // Separate game rules from browser presentation settings.
export type { Zombie } from "./simulation.ts"; // Preserve the renderer's simple type import.

type State = Mission & {
  runId: number; // A changed run ID rejects responses from an earlier restart.
  screen: string; // The menu or gameplay screen currently displayed.
  algorithm: Algorithm; // The Python search selected by the user.
  difficulty: string; // The selected zombie-speed preset.
  count: number; // The chosen initial enemy population.
  showPaths: boolean; // Whether the renderer should draw Python's returned routes.
  playerPath: Cell[]; // Optional Python route from the player to extraction.
  consent: boolean; // Logging is disabled until the user explicitly opts in.
  playing: boolean; // False during the briefing, pause or a terminal screen.
  locked: boolean; // Whether browser pointer capture is currently active.
  sound: boolean; // Whether synthesized effects may play.
  masterVolume: number; // Overall sound level, controlled from zero to one.
  musicVolume: number; // Ambient/music layer level, controlled separately from effects.
  sensitivity: number; // User-controlled multiplier for mouse aiming.
  aiStatus: string; // Readable worker startup or failure feedback.
  fps: number; // A rendering metric, separate from algorithm execution time.
  set: (values: Partial<State>) => void; // Publish a bounded collection of state changes.
  start: () => void; // Restart the mission while retaining the user's settings.
};

export const useGame = create<State>((set) => ({
  ...createMission(), // Populate all deterministic mission values from one source.
  runId: 0, // No playable session has been started yet.
  screen: "menu", // Open the main menu before entering the city.
  algorithm: "astar", // Use optimal weighted search by default.
  difficulty: "Normal", // Choose the balanced initial speed preset.
  count: 3, // Progress through three, four and five enemies by default.
  showPaths: false, // Keep the normal game view clear until visualization is requested.
  playerPath: [], // Do not display a route before Python has calculated it.
  consent: false, // Never collect research records without opt-in.
  playing: false, // The Start button must explicitly begin simulation.
  locked: false, // Mouse capture is optional and initially disabled.
  sound: true, // Audio still respects the browser's interaction policy.
  masterVolume: 0.7, // Start at a comfortable level rather than maximum volume.
  musicVolume: 0.22, // Keep the atmosphere quieter than the useful combat cues.
  sensitivity: 1, // Begin with the standard aiming multiplier.
  aiStatus: "Loading Python…", // Explain the first-run worker initialization.
  fps: 0, // Rendering updates will publish an actual value.
  set, // Expose Zustand's partial update method to controllers.
  start: () =>
    set((previous) => ({
      // Create a fresh mission instead of resetting fields in several places.
      ...createMission(previous.count), // Reset health, objectives, enemies and combat timers together.
      runId: previous.runId + 1, // Invalidate earlier asynchronous Python results.
      screen: "game", // Display the city and its deployment briefing.
      playing: false, // Freeze the simulation until Start is pressed.
      locked: false, // A restart must never assume the cursor is still captured.
      aiStatus: "Loading Python…", // Let the controller report actual readiness for this run.
      playerPath: [], // A route from a previous mission must never appear in a new run.
    })),
}));
