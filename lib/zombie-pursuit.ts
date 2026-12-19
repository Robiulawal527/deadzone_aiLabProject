/** Zombie-to-player pursuit: prepare endpoints and accept current Python routes. */
import type { Cell, PathRequest, SearchResult } from "./ai";
import type { Zombie } from "./simulation";
import { cell } from "./world.ts";

export const ZOMBIE_REPLAN_INTERVAL = 0.85; // Simulation seconds between route requests.

export type PursuitBatch = {
  agents: Zombie[]; // Keep the exact living objects that requested these paths.
  starts: Cell[]; // Remember their route starts while Python is working.
  requests: PathRequest[]; // Send only grid cells, not game objects, to Python.
};

export function getPursuitStart(zombie: Zombie): Cell {
  const nextWaypoint = zombie.path[zombie.step];
  if (nextWaypoint) {
    // Finish the current segment before turning onto a new route.
    return [nextWaypoint[0], nextWaypoint[1]];
  }
  return cell(zombie.x, zombie.z);
}

export function createPursuitBatch(
  zombies: Zombie[],
  playerCell: Cell,
): PursuitBatch {
  const agents = zombies.slice();
  const starts = agents.map(getPursuitStart);
  const requests = starts.map<PathRequest>((start) => ({
    start: [start[0], start[1]],
    goal: [playerCell[0], playerCell[1]], // Every zombie targets the player.
  }));
  return { agents, starts, requests };
}

export function applyPursuitResults(
  batch: PursuitBatch,
  currentZombies: Zombie[],
  results: SearchResult[],
): void {
  if (results.length !== batch.agents.length) {
    throw new Error("Each zombie must receive exactly one Python search result.");
  }

  batch.agents.forEach((zombie, index) => {
    // A killed zombie, or one replaced by another wave, must not receive a path.
    if (!currentZombies.includes(zombie)) return;

    const currentStart = getPursuitStart(zombie);
    const requestedStart = batch.starts[index];
    if (
      currentStart[0] !== requestedStart[0] ||
      currentStart[1] !== requestedStart[1]
    ) {
      return; // The zombie has advanced; the next batch will plan its new route.
    }

    zombie.path = results[index].path; // Python chooses the route, including an empty failed route.
    zombie.step = 0; // Movement will follow it from the first waypoint.
  });
}
