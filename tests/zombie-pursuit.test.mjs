import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  getPursuitStart,
  createPursuitBatch,
  applyPursuitResults,
} from "../lib/zombie-pursuit.ts";
import { grid, UNIT } from "../lib/world.ts";

// Explicit test agents are fixtures, not recorded gameplay or benchmark data.
function zombie(id, row, column, path = [], step = 0) {
  return {
    id,
    x: column * UNIT,
    z: row * UNIT,
    health: 60,
    path,
    step,
    state: "chase",
    hurt: 0,
    fireCooldown: 0,
  };
}

function pythonResults(batch) {
  return JSON.parse(
    execFileSync(
      process.env.PYTHON || (process.platform === "win32" ? "python" : "python3"),
      [
        "-c",
        "from public.python.ai import batch_json; import sys; print(batch_json(sys.stdin.read()))",
      ],
      {
        cwd: fileURLToPath(new URL("..", import.meta.url)),
        input: JSON.stringify({ grid, requests: batch.requests, algorithm: "astar" }),
        encoding: "utf8",
      },
    ),
  );
}

{
  const agent = zombie(101, 2, 2, [[2, 2], [2, 3]], 1);
  agent.x = 7.2; // The next waypoint differs from the cell occupied mid-segment.
  const start = getPursuitStart(agent);
  assert.deepEqual(start, [2, 3], "Finish the current segment before rerouting");
  start[1] = 18;
  assert.deepEqual(agent.path[1], [2, 3], "A captured start cannot edit the live route");
  agent.step = agent.path.length;
  assert.deepEqual(getPursuitStart(agent), [2, 2], "An exhausted path falls back to the actual world cell");
  assert.deepEqual(getPursuitStart(zombie(102, 7, 2)), [7, 2], "World z is row and world x is column");
}

{
  const first = zombie(101, 2, 7, [[2, 7], [2, 6]], 1);
  const second = zombie(102, 7, 2);
  const agents = [first, second];
  const player = [2, 2];
  const batch = createPursuitBatch(agents, player);
  agents.reverse();
  agents.pop();
  first.path[1][1] = 5;
  player[1] = 18;
  assert.deepEqual(batch.agents, [first, second], "Batch ordering survives mutation of the live array");
  assert.deepEqual(batch.starts, [[2, 6], [7, 2]], "Captured starts survive live waypoint edits");
  assert.deepEqual(batch.requests, [
    { start: [2, 6], goal: [2, 2] },
    { start: [7, 2], goal: [2, 2] },
  ], "Every request targets the player position captured for this batch");
  batch.requests[0].start[1] = 18;
  batch.requests[0].goal[0] = 18;
  assert.deepEqual(batch.starts[0], [2, 6], "Worker payloads cannot edit stale-result guard snapshots");
  assert.deepEqual(batch.requests[1].goal, [2, 2], "Each worker request owns its endpoint snapshot");
}

{
  const first = zombie(101, 2, 7);
  const second = zombie(102, 7, 2, [[7, 2], [6, 2]], 1);
  const batch = createPursuitBatch([first, second], [2, 2]);
  assert.deepEqual(batch.requests, [
    { start: [2, 7], goal: [2, 2] },
    { start: [6, 2], goal: [2, 2] },
  ]);
  const results = pythonResults(batch); // Run the shared Python source, with no JavaScript pathfinding replacement.
  results.forEach((result, index) => {
    assert.ok(result.success);
    assert.deepEqual(result.path[0], batch.requests[index].start);
    assert.deepEqual(result.path.at(-1), [2, 2]);
  });
  applyPursuitResults(batch, [second, first], results);
  assert.deepEqual(first.path, results[0].path, "Reordering live zombies must not swap Python results");
  assert.deepEqual(second.path, results[1].path);
  assert.equal(first.step, 0);
  assert.equal(second.step, 0);
}

{
  const moved = zombie(101, 2, 7, [[2, 7], [2, 6], [2, 5]], 1);
  const sameSegment = zombie(102, 7, 2, [[7, 2], [6, 2]], 1);
  const batch = createPursuitBatch([moved, sameSegment], [2, 2]);
  const results = pythonResults(batch);
  moved.step = 2; // Python's old start is now behind this zombie.
  const livePath = moved.path;
  sameSegment.z -= 0.2; // Progress inside the same segment must still accept its planned continuation.
  applyPursuitResults(batch, [moved, sameSegment], results);
  assert.equal(moved.path, livePath, "A late response cannot replace an advanced zombie's current route");
  assert.equal(moved.step, 2, "A late response cannot reset waypoint progress");
  assert.deepEqual(sameSegment.path, results[1].path);
  assert.equal(sameSegment.step, 0);
}

{
  const removed = zombie(101, 2, 7, [[2, 7], [2, 6]], 1);
  const survivor = zombie(102, 7, 2);
  const batch = createPursuitBatch([removed, survivor], [2, 2]);
  const results = pythonResults(batch);
  const replacement = zombie(removed.id, 2, 7); // Reusing an ID does not make this the old requesting object.
  const removedPath = removed.path;
  applyPursuitResults(batch, [replacement, survivor], results);
  assert.equal(removed.path, removedPath, "Dead requesting objects must remain untouched");
  assert.equal(removed.step, 1);
  assert.deepEqual(replacement.path, [], "An agent from another wave cannot inherit a removed agent's route");
  assert.deepEqual(survivor.path, results[1].path, "Removing one agent preserves the remaining result association");
}

{
  const agent = zombie(101, 2, 7, [[2, 7], [2, 6]], 1);
  const batch = createPursuitBatch([agent], [0, 0]); // A blocked goal produces a genuine Python failure.
  const results = pythonResults(batch);
  assert.equal(results[0].success, false);
  assert.deepEqual(results[0].path, []);
  applyPursuitResults(batch, [agent], results);
  assert.deepEqual(agent.path, [], "A failed search clears the old route instead of inventing movement");
  assert.equal(agent.step, 0);
}

{
  const first = zombie(101, 2, 7, [[2, 7], [2, 6]], 1);
  const second = zombie(102, 7, 2, [[7, 2], [6, 2]], 1);
  const batch = createPursuitBatch([first, second], [2, 2]);
  const results = pythonResults(batch);
  const originalPaths = [first.path, second.path];
  for (const malformed of [[], results.slice(0, 1), [...results, results[0]]]) {
    assert.throws(() => applyPursuitResults(batch, [first, second], malformed), /exactly one Python search result/);
    assert.equal(first.path, originalPaths[0], "Invalid batch counts must fail before any route is changed");
    assert.equal(second.path, originalPaths[1]);
    assert.equal(first.step, 1);
    assert.equal(second.step, 1);
  }
  const empty = createPursuitBatch([], [2, 2]);
  assert.deepEqual(empty, { agents: [], starts: [], requests: [] });
  applyPursuitResults(empty, [], []); // A cleared wave needs no Python work or mutation.
}

console.log(
  "Zombie pursuit snapshots, real Python endpoints/order, late responses, removed agents, failed routes and batch validation passed",
);
