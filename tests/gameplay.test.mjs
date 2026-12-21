import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  createMission,
  tick,
  shoot,
  reload,
  interact,
  canExtract,
  spawnWave,
  missionSummary,
} from "../lib/simulation.ts";
import { grid, supplies, evacuation, UNIT, walkable } from "../lib/world.ts";
const idle = { forward: 0, right: 0, sprint: false, jump: false };
const advance = (s, seconds) => {
  for (let t = 0; t < seconds; t += 0.05) tick(s, 0.05, idle, "Easy", 1);
};
let s = createMission(1);
assert.equal(
  shoot(s),
  "hit",
  "Aiming down the spawn street hits the first zombie",
);
assert.equal(s.zombies[0].health, 25);
assert.equal(shoot(s), "blocked", "Fire rate is bounded");
advance(s, 0.3);
assert.equal(shoot(s), "kill");
assert.equal(s.kills, 1);
assert.equal(s.health, 100);
assert.equal(s.ammo, 18, "The final kill immediately rewards a ready magazine");
{
  const clear = createMission(1); // A local mission keeps the shared driver above unchanged.
  clear.zombies = [clear.zombies[0]];
  clear.zombies[0].health = 35; // One body shot finishes this wave's last hostile.
  assert.equal(shoot(clear), "kill");
  assert.match(clear.rewardText, /WAVE 1 CLEARED/);
  assert.match(clear.rewardText, /HOSTILE ELIMINATED|HEADSHOT|KILL STREAK/);
  assert.equal(clear.lastRewardPoints, 400, "Kill plus wave-clear points share one honest headline");
}
advance(s, 4.2);
assert.equal(s.wave, 2);
assert.equal(s.zombies.length, 2, "New wave must persist, not be overwritten");
advance(s, 0.2);
assert.equal(s.wave, 2);
assert.equal(s.zombies.length, 2);
s = createMission(1);
s.pitch = 0.03;
assert.equal(shoot(s), "kill", "Headshots kill in one hit");
assert.equal(s.hitMark.amount, 70, "Rifle head damage is shown as a number");
assert.equal(s.hitMark.headshot, true);
{
  // Body te 2 (rifle) / 3 (AK47) guli, matha te 1 guli - exact rules.
  const khel = createMission(1); // khel = mission
  const jombi = khel.zombies[0]; // jombi = zombie
  assert.equal(shoot(khel), "hit");
  assert.equal(jombi.health, 25);
  assert.equal(khel.hitMark.headshot, false);
  advance(khel, 0.3);
  assert.equal(shoot(khel), "kill", "Rifle needs two body shots");
  const ak = createMission(1);
  ak.wave = 3; // final level
  ak.weapon = "ak47";
  ak.ammo = 30;
  const akJombi = ak.zombies[0];
  assert.equal(shoot(ak), "hit");
  assert.equal(akJombi.health, 32);
  advance(ak, 0.15);
  assert.equal(shoot(ak), "hit");
  assert.equal(akJombi.health, 4);
  advance(ak, 0.15);
  assert.equal(shoot(ak), "kill", "AK47 needs three body shots");
  const med = createMission(1); // medicate/kill heal feedback
  med.health = 90;
  med.zombies.push({ ...med.zombies[0], id: 901, x: 45, z: 45 }); // wave clear na hole KILL heal-i dekha jay
  med.zombies[0].health = 35;
  assert.equal(shoot(med), "kill");
  assert.equal(med.healthChange.kind, "heal");
  assert.equal(med.healthChange.reason, "KILL");
  assert.equal(med.healthChange.amount, 4);
  assert.equal(med.heals, 1);
  advance(med, 1.1);
  assert.equal(med.healthChange, null, "Badge expires after its short lifetime");
}
s = createMission(1);
s.pitch = 0.8;
assert.equal(shoot(s), "miss", "Vertical aim matters");
s = createMission(1);
s.x = 6;
s.z = 16.5;
s.zombies[0].x = 27;
s.zombies[0].z = 16.5;
assert.equal(shoot(s), "miss", "Building blocks gunfire");
assert.equal(s.zombies[0].health, 60);
s = createMission(1);
s.ammo = 0;
assert.equal(shoot(s), "empty");
assert.ok(s.reloading > 0);
assert.equal(shoot(s), "blocked");
advance(s, 1.4);
assert.equal(s.ammo, 18);
s = createMission(1);
s.x = 9.9;
s.z = 16.5;
s.yaw = -Math.PI / 2;
for (let i = 0; i < 100; i++) tick(s, 0.05, { ...idle, forward: 1 });
assert.ok(
  s.x < 10.5 && walkable(s.x, s.z),
  "Player radius stays outside building",
);
s = createMission(1);
s.health = 50;
s.ammo = 3;
for (const [r, c] of supplies) {
  s.x = c * UNIT;
  s.z = r * UNIT;
  assert.equal(interact(s), true);
  assert.ok(s.ammo > 0 && s.ammo <= 18, "Crate rounds stay inside the magazine");
  assert.equal(interact(s), false, "Crate cannot be collected twice");
}
assert.equal(s.ammo, 18, "Three crates top up without exceeding capacity");
s.x = evacuation[1] * UNIT;
s.z = evacuation[0] * UNIT;
assert.equal(interact(s), false, "Supplies alone cannot bypass waves");
s.wave = 3;
assert.equal(interact(s), false, "Living enemies lock evacuation");
s.zombies = [];
assert.equal(interact(s), true);
assert.equal(s.phase, "victory");
s = createMission(1);
s.health = 1;
s.grace = 0;
s.zombies[0].x = s.x;
s.zombies[0].z = s.z;
tick(s, 0.05, idle);
assert.equal(s.phase, "defeat");
// Hostile ranged fire uses the same wall-aware line as the rifle and honest headshot cadence.
s = createMission(1);
s.grace = 0;
s.zombies = [
  {
    id: 900,
    x: 13,
    z: 6,
    health: 60,
    path: [],
    step: 0,
    state: "detect",
    hurt: 0,
    fireCooldown: 0,
  },
]; // One stationary agent in the open row directly east of the spawn.
tick(s, 0.05, idle);
assert.equal(s.enemyShots, 1, "One clear shot is fired immediately after grace");
assert.equal(s.damage, 10, "A body hit costs ten health");
assert.equal(s.healthChange?.kind, "damage", "Health kome dekhar event");
assert.equal(s.healthChange?.amount, 10);
assert.equal(s.healthChange?.reason, "RANGED");
assert.ok(s.enemyTracer, "Incoming fire leaves a visible tracer");
for (let i = 0; i < 4; i++) tick(s, 0.05, idle);
assert.equal(s.enemyShots, 1, "Per-enemy cooldown prevents continuous fire");
for (let i = 0; i < 160; i++) tick(s, 0.05, idle);
assert.equal(s.enemyShots, 3, "Two more rounds land once each cooldown finishes");
assert.equal(s.damage, 40, "Every third landed round is a twenty-point headshot");
s = createMission(1);
s.grace = 0;
s.zombies[0].x = 15;
s.zombies[0].z = 15; // Place the agent behind a city lot, outside line of sight.
for (let i = 0; i < 20; i++) tick(s, 0.05, idle);
assert.equal(s.enemyShots, 0, "A solid building blocks hostile gunfire");
assert.equal(s.damage, 0, "No wall-penetrating damage is invented");
// Every legal player location keeps a deterministic, safely separated, full-size wave.
for (let row = 1; row < 19; row++)
  for (let column = 1; column < 19; column++) {
    if (!grid[row][column]) continue;
    const wave = spawnWave(3, 8, column * UNIT, row * UNIT);
    assert.equal(wave.length, 10);
    assert.equal(new Set(wave.map((z) => `${z.x},${z.z}`)).size, 10);
    assert.ok(
      wave.every(
        (z) =>
          walkable(z.x, z.z) &&
          Math.hypot(z.x - column * UNIT, z.z - row * UNIT) > 10,
      ),
    );
    assert.deepEqual(wave, spawnWave(3, 8, column * UNIT, row * UNIT));
  }
// Terminal states must be one-way; repeated input cannot award points or resurrect the player.
s = createMission(1);
s.wave = 3;
s.zombies = [];
s.picked = [0, 1, 2];
s.collected = 3;
s.x = evacuation[1] * UNIT;
s.z = evacuation[0] * UNIT;
assert.ok(canExtract(s));
assert.ok(interact(s));
const victoryScore = s.score;
assert.equal(interact(s), false);
assert.equal(s.score, victoryScore);
assert.equal(shoot(s), "blocked");
assert.equal(reload(s), false);
const terminalTime = s.elapsed;
advance(s, 1);
assert.equal(s.elapsed, terminalTime);
s = createMission(1);
s.phase = "defeat";
s.health = 0;
s.x = supplies[0][1] * UNIT;
s.z = supplies[0][0] * UNIT;
assert.equal(interact(s), false);
assert.equal(s.health, 0);
assert.equal(s.collected, 0);
s = createMission(1);
s.health = 0;
s.zombies = [];
s.waveDelay = 4;
tick(s, 0.05, idle);
assert.equal(s.phase, "defeat");
assert.equal(s.health, 0);
assert.equal(s.wave, 1);
// Bad frame timing and bad input must not corrupt finite world coordinates.
s = createMission(1);
const initialTime = s.elapsed;
for (const dt of [-1, 0, NaN, Infinity]) tick(s, dt, idle);
assert.equal(s.elapsed, initialTime);
tick(s, 0.05, { ...idle, forward: NaN, right: Infinity });
assert.ok(
  Number.isFinite(s.x) && Number.isFinite(s.z) && Number.isFinite(s.stamina),
);
// Normalize diagonal input and avoid accumulating downward velocity while standing still.
const straight = createMission(1),
  diagonal = createMission(1);
tick(straight, 0.05, { ...idle, forward: 1 });
tick(diagonal, 0.05, { ...idle, forward: 1, right: 1 });
assert.ok(Math.abs(straight.distance - diagonal.distance) < 1e-10);
advance(s, 2);
assert.equal(s.y, 1.7);
assert.equal(s.vy, 0);
// A wave refill is immediately usable even if a manual reload was in progress.
s = createMission(1);
s.zombies = [];
s.waveDelay = 3.99;
s.ammo = 0;
reload(s);
tick(s, 0.05, idle, "Easy", 1);
assert.equal(s.wave, 2);
assert.equal(s.ammo, 18);
assert.equal(s.reloading, 0);
console.log(
  "Combat, headshots, wall occlusion, reload, collision, supply, wave, victory and defeat checks passed",
);

// Full mission driver uses the real Python A* source for every player and zombie route.
function pythonPaths(requests) {
  const input = JSON.stringify({ grid, requests, algorithm: "astar" });
  return JSON.parse(
    execFileSync(
      process.env.PYTHON || (process.platform === "win32" ? "python" : "python3"), // Support Windows names and an explicitly selected Python interpreter.
      [
        "-c",
        "from public.python.ai import batch_json; import sys; print(batch_json(sys.stdin.read()))",
      ],
      { input, encoding: "utf8" },
    ),
  );
}
s = createMission(3);
let nextPlan = -1;
function frame(input = idle) {
  if (s.elapsed >= nextPlan && s.zombies.length) {
    const results = pythonPaths(
      s.zombies.map((z) => ({
        start: z.path[z.step] || [
          Math.round(z.z / UNIT),
          Math.round(z.x / UNIT),
        ],
        goal: s.player,
      })),
    );
    s.zombies.forEach((z, i) => {
      z.path = results[i].path;
      z.step = 0;
    });
    nextPlan = s.elapsed + 0.9;
  }
  tick(s, 0.05, input, "Normal", 3);
  assert.ok(s.health > 0, "Mission driver must survive");
}
for (let expectedWave = 1; expectedWave <= 3; expectedWave++) {
  let guard = 0;
  while (s.zombies.length) {
    assert.ok(guard++ < 3000, "Combat must converge");
    const z = s.zombies.reduce((a, b) =>
      Math.hypot(a.x - s.x, a.z - s.z) < Math.hypot(b.x - s.x, b.z - s.z)
        ? a
        : b,
    );
    s.yaw = Math.atan2(-(z.x - s.x), -(z.z - s.z));
    s.pitch = 0;
    shoot(s);
    frame();
  }
  assert.equal(s.wave, expectedWave);
  if (expectedWave < 3) {
    while (s.wave === expectedWave) frame();
    assert.ok(s.zombies.length);
  }
}
function walkTo(goal) {
  const [route] = pythonPaths([{ start: s.player, goal }]);
  assert.ok(route.success);
  for (const [r, c] of route.path.slice(1)) {
    let guard = 0;
    while (Math.hypot(c * UNIT - s.x, r * UNIT - s.z) > 0.13) {
      assert.ok(guard++ < 200, "Movement must reach each waypoint");
      s.yaw = Math.atan2(-(c * UNIT - s.x), -(r * UNIT - s.z));
      frame({ ...idle, forward: 1 });
    }
  }
}
for (const location of supplies) {
  walkTo(location);
  assert.ok(interact(s));
}
walkTo(evacuation);
assert.ok(interact(s));
assert.equal(s.phase, "victory");
assert.equal(s.kills, 12);
assert.equal(
  s.waveCleared,
  3,
  "Every completed wave was rewarded exactly once",
);
assert.equal(s.scoreBreakdown.waves, 1200);
assert.equal(s.scoreBreakdown.supplies, 450);
assert.equal(s.scoreBreakdown.extraction, 1000);
assert.equal(
  Object.values(s.scoreBreakdown).reduce((sum, value) => sum + value, 0),
  s.score,
);
assert.ok(s.shotsHit > 0 && s.shotsHit <= s.shotsFired);
assert.ok(["S", "A", "B"].includes(missionSummary(s).rank));
console.log(
  `FULL MISSION PASSED: ${s.kills} kills, ${s.collected} supplies, ${s.wave} waves, extraction at ${s.elapsed.toFixed(1)} simulation seconds. Real Python A* used.`,
);
