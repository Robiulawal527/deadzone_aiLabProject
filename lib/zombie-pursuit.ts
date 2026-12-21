import type { Cell, PathRequest, SearchResult } from "./ai";
import type { Zombie } from "./simulation";
import { cell } from "./world.ts";

// A smaller value requests paths more often. A larger one delays replanning.
export const ZOMBIE_REPLAN_INTERVAL = 0.85;

export type PursuitBatch = {
  agents: Zombie[];
  starts: Cell[];
  requests: PathRequest[];
};

export function getPursuitStart(zombie: Zombie): Cell {
  const nextWaypoint = zombie.path[zombie.step];

  if (nextWaypoint) {
    // Start from the next waypoint so the zombie finishes its current segment.
    // Using its current cell instead may cause it to turn before reaching the waypoint.
    return [nextWaypoint[0], nextWaypoint[1]];
  } else {
    // With no remaining waypoint, convert the actual x and z position to a cell.
    return cell(zombie.x, zombie.z);
  }
}

export function createPursuitBatch(
  zombies: Zombie[],
  playerCell: Cell,
): PursuitBatch {
  // Copy the list to keep request order even if the live list changes.
  // Keep the same zombie objects so results can be applied to the real agents.
  const agents = zombies.slice();
  const starts: Cell[] = [];
  const requests: PathRequest[] = [];

  for (let i = 0; i < agents.length; i++) {
    const zombie = agents[i];
    const start = getPursuitStart(zombie);
    starts.push(start);

    requests.push({
      // Copy both cells so later position changes cannot change this request.
      start: [start[0], start[1]],
      // All zombies aim at the player's cell. A different goal changes their target.
      goal: [playerCell[0], playerCell[1]],
    });
  }

  return { agents, starts, requests };
}

export function applyPursuitResults(
  batch: PursuitBatch,
  currentZombies: Zombie[],
  results: SearchResult[],
): void {
  // Each request must have one result. Otherwise a zombie could get the wrong path.
  if (results.length !== batch.agents.length) {
    throw new Error("Each zombie must receive exactly one Python search result.");
  }

  for (let i = 0; i < batch.agents.length; i++) {
    const zombie = batch.agents[i];

    // Skip a removed zombie. A new zombie with the same ID is not the same object.
    if (!currentZombies.includes(zombie)) {
      continue;
    }

    const currentStart = getPursuitStart(zombie);
    const requestedStart = batch.starts[i];

    const rowChanged = currentStart[0] !== requestedStart[0];
    const columnChanged = currentStart[1] !== requestedStart[1];

    // If the start changed while Python was searching, keep the current route.
    // Removing this check could make the zombie turn back to an old waypoint.
    if (rowChanged || columnChanged) {
      continue;
    }

    // Apply the matching Python path. An unsuccessful search gives an empty path.
    zombie.path = results[i].path;

    // Start at the first returned waypoint. Setting this to 1 would skip it.
    zombie.step = 0;
  }
}
