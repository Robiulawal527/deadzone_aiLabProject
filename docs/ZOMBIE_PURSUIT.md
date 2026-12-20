# Zombie-to-player pursuit

বাংলায় শিখতে [প্রতিটি লাইনের সহজ ব্যাখ্যা](ZOMBIE_PURSUIT_BN.md) পড়ুন। `lib/zombie-pursuit.ts`-এর গুরুত্বপূর্ণ লাইনগুলোতেও বাংলা মন্তব্য আছে।

Start with `lib/zombie-pursuit.ts`. This module extracts the existing pursuit behavior into small functions that can be read and tested without React or Three.js. The underlying search algorithms remain in the shared `public/python/ai.py`; this change does not introduce a JavaScript search implementation.

## The three steps

1. `getPursuitStart(zombie)` chooses the next waypoint if the zombie is already following a route; otherwise it converts its world position to a grid cell. Finishing the current segment keeps movement aligned with the cardinal grid.
2. `createPursuitBatch(zombies, playerCell)` creates one request per zombie. Each request starts at that zombie's chosen cell and ends at the player's cell. It captures copies of the endpoints so later movement cannot rewrite an outstanding request.
3. `applyPursuitResults(batch, currentZombies, results)` gives each accepted Python route to the matching zombie and resets its waypoint index to zero. Removed zombies and zombies that have advanced past their requested start are skipped. A result-count mismatch is rejected before any zombie is changed.

The controller connects those steps:

```ts
const runId = state.runId;
const batch = createPursuitBatch(state.zombies, cell(state.x, state.z));
paths(grid, batch.requests, state.algorithm).then((results) => {
  const current = useGame.getState();
  if (!alive.current || current.runId !== runId) return;
  applyPursuitResults(batch, current.zombies, results);
});
```

This excerpt shows the flow; the complete lifecycle and failure handling remain in `components/game/GameController.tsx`.

## How Python finds a route

`lib/ai.ts` sends the endpoints to `public/ai-worker.js`. The worker loads the same `public/python/ai.py` used by native tests. Its `search()` function explores walkable north, east, south and west neighbours using the selected BFS, DFS, UCS, Greedy or A* algorithm. For A*, priority combines accumulated terrain cost with Manhattan distance scaled by the minimum traversable terrain cost. Failed searches return an empty route.

The controller requests routes initially and then at intervals of at least `ZOMBIE_REPLAN_INTERVAL` (0.85 simulation seconds), with one zombie batch outstanding at a time. It keeps its mission-ID and unmount checks. `lib/simulation.ts` moves zombies through the returned waypoints, checks collision and handles attacks.

## Behavior and scope

Zombies receive the player's current grid position directly. Sight, hearing, perception ranges and offline browser Python are not implemented by this refactor. Native clustering, CSP placement and learning modules remain laboratory extensions, separate from this playable pursuit logic.

The named branch contains a refactor of the restored game, not a claim that the pre-existing search algorithms were newly authored for this change. Coding-assistant support is acknowledged in the project documentation.

## Checks

`pnpm test:pursuit` runs the pursuit regression tests. `pnpm check` includes those tests alongside the existing game and worker checks. To verify changes to this area, run `pnpm typecheck`, `pnpm check`, `pnpm build`, `pnpm test:server` and native Python pytest using your local virtual environment.

Local validation on 2026-12-20 (macOS, Node v25.6.1, pnpm 10.33.0, Python 3.13.3): TypeScript, pursuit regressions, the aggregate game checks, the production build and HTTP server checks passed; native pytest passed all 44 tests. The pursuit regressions use real results from the shared Python A*. A production-browser smoke check confirmed Python readiness, mission startup, route visualization, movement, firing and pause without reported console warnings or errors. This was not a full manual browser mission or an audio listening test; Windows and Linux were not manually checked.
