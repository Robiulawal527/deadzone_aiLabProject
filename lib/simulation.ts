/** Pure game rules: rendering and the headless tests call these same functions. */
import {
  grid,
  cell,
  walkable,
  supplies,
  evacuation,
  spawns,
  UNIT,
} from "./world.ts"; // Share one map with navigation and collision.
import type { Cell } from "./ai"; // A Cell is a [row, column] pair, not a 3D position.

export type Zombie = {
  id: number; // Distinguish agents across waves and asynchronous search responses.
  x: number; // Horizontal world position, measured in metres.
  z: number; // Forward/backward world position, measured in metres.
  health: number; // A living zombie starts with 60 hit points.
  path: Cell[]; // Python returns the ordered cell centres to follow.
  step: number; // Index of the next cell centre in path.
  state: string; // A small behaviour label such as detect, chase or attack.
  hurt: number; // Remaining time for the visual hit flash.
  fireCooldown: number; // Seconds before this agent can fire at the player again.
};

/** Choto feedback gulo rules-ei thake, renderer shudhu dekhai. */
export type HealthChange = {
  amount: number; // koto health kome / bare geche
  kind: "damage" | "heal"; // damage = lal, heal = sabuj
  ttl: number; // koto second badge ta dekha jabe
  reason: string; // kotha theke elo: SUPPLY, WAVE, KILL, MELEE, RANGED
};
export type HitMark = {
  amount: number; // jombi-er health koto kome geche
  headshot: boolean; // matha te lagle alada label
  ttl: number; // number ta koto khon thakbe
};

export type ScoreBreakdown = {
  combat: number; // Base points for body and headshot eliminations.
  combo: number; // Extra points from a short, capped elimination streak.
  supplies: number; // Points from the three distinct supply crates.
  waves: number; // Once-only rewards for clearing each of the three waves.
  extraction: number; // The fixed successful evacuation reward.
  performance: number; // Bounded accuracy, health and speed bonuses at victory.
};

export type Mission = {
  health: number; // Player health; zero means defeat.
  stamina: number; // Sprint energy, kept between zero and 100.
  sprintExhausted: boolean; // Holding Shift after exhaustion waits for a useful recovery instead of alternating speed each frame.
  ammo: number; // Rounds currently loaded in the rifle.
  weapon: WeaponName; // Current firearm; final level upgrades to AK47.
  collected: number; // Number of distinct supply crates already collected.
  kills: number; // Number of eliminated zombies.
  wave: number; // Current wave, from one to REQUIRED_WAVES.
  elapsed: number; // Active simulation time; pauses do not call tick.
  score: number; // Total of every category in scoreBreakdown.
  scoreBreakdown: ScoreBreakdown; // Keep end-screen arithmetic transparent and explainable.
  shotsFired: number; // Count rounds actually fired, excluding blocked or empty-trigger attempts.
  shotsHit: number; // Count rounds that really intersected a visible living enemy.
  headshots: number; // Count headshot eliminations rather than invented accuracy events.
  combo: number; // Current streak multiplier, capped at five for readable feedback.
  comboTime: number; // Seconds left to earn the next streak elimination.
  bestCombo: number; // Largest earned streak during this mission.
  lastKillHeadshot: boolean; // Let presentation choose the correct elimination feedback.
  rewardText: string; // A short earned-reward headline for the HUD.
  rewardTime: number; // Lifetime of the reward headline, in active simulation seconds.
  lastRewardPoints: number; // The actual points associated with the latest reward headline.
  waveCleared: number; // Highest wave already rewarded, so repeated frames cannot award it again.
  player: Cell; // The player's rounded navigation-grid position.
  zombies: Zombie[]; // Only living zombies are kept in this array.
  picked: number[]; // Supply indices prevent repeated collection.
  x: number; // Player horizontal world coordinate.
  z: number; // Player forward/backward world coordinate.
  vx: number; // Smoothed horizontal velocity used by actual movement and collision.
  vz: number; // Smoothed forward/backward velocity, not an independent camera animation.
  y: number; // Camera height, including jumping.
  vy: number; // Vertical speed used by the jump calculation.
  yaw: number; // Horizontal aim angle in radians.
  pitch: number; // Vertical aim angle in radians.
  reloading: number; // Seconds remaining until the magazine refills.
  cooldown: number; // Minimum wait between shots.
  hit: number; // Seconds remaining for the hit marker.
  recoil: number; // Short visual recoil amount.
  damageFlash: number; // Seconds remaining for the damage overlay.
  waveDelay: number; // Quiet time accumulated after a wave is cleared.
  grace: number; // Initial protection time before zombies move or attack.
  attackCooldown: number; // Global damage cooldown prevents simultaneous instant kills.
  distance: number; // Actual distance travelled after collision resolution.
  collisions: number; // Frames in which an attempted movement is substantially blocked.
  damage: number; // Cumulative damage taken, independent of later healing.
  healthChange: HealthChange | null; // Last health up/down event shown in the HUD.
  healthSeq: number; // Monotonic id, jate ek-i event bar bar na dekha jay.
  heals: number; // Count of real heal events; audio ei count dekhe cue bajay.
  hitMark: HitMark | null; // Last landed shot's damage number.
  message: string; // Short feedback displayed by the HUD.
  messageTime: number; // Remaining lifetime of that message.
  phase: "active" | "victory" | "defeat"; // Terminal phases freeze all game rules.
  tracer: { from: number[]; to: number[]; ttl: number } | null; // Short-lived bullet line.
  enemyTracer: { from: number[]; to: number[]; ttl: number } | null; // Short-lived incoming enemy fire.
  enemyShots: number; // Count of real enemy shots, so headshot cadence is earned and explainable.
  enemyRangedCooldown: number; // Global cooldown for hostile ranged fire.
};

export const MAGAZINE = 18; // Default rifle magazine size.
export const COMBO_SECONDS = 6; // Fast eliminations earn a streak, but waiting safely does not.
export const REQUIRED_WAVES = 3; // Clearing all three waves is required for extraction.
const RELOAD_SECONDS = 1.25; // Reloading takes time rather than instantly refilling ammunition.
const SHOT_RANGE = 55; // Bullets are limited to a finite range in metres.
const BODY_HEIGHT = 1.78; // A hit above this height counts as a headshot.

export type WeaponName = "rifle" | "ak47";
type WeaponProfile = {
  name: WeaponName;
  magazine: number;
  interval: number;
  bodyDamage: number;
  headDamage: number;
};
const RIFLE: WeaponProfile = {
  name: "rifle",
  magazine: 18,
  interval: 0.2,
  bodyDamage: 35,
  headDamage: 70,
};
const AK47: WeaponProfile = {
  name: "ak47",
  magazine: 30,
  interval: 0.1, // Auto fire in the final level.
  bodyDamage: 28,
  headDamage: 58,
};
export function weaponForWave(wave: number): WeaponProfile {
  return wave >= REQUIRED_WAVES ? AK47 : RIFLE; // Final level unlocks the AK47.
}
const ENEMY_RANGE = 8; // Zombies fire inside eight metres when they can see the player.
const ENEMY_BODY_DAMAGE = 10; // A landed hostile round costs ten health.
const ENEMY_HEAD_DAMAGE = 20; // Every third landed hostile round is an aimed head hit.
const ENEMY_FIRE_COOLDOWN = 3.2; // One agent cannot spam the player with rifle fire.
const NO_INPUT: Movement = { forward: 0, right: 0, sprint: false, jump: false }; // Safe default for simulations.

function canAct(s: Mission): boolean {
  return s.phase === "active" && s.health > 0; // Dead or completed sessions cannot earn more points.
}

function badlaoHealth(s: Mission, koto: number, karone: string): void {
  const age = s.health; // before: ager health
  s.health = Math.max(0, Math.min(100, s.health + koto)); // 0-100-er moddhe rakha hoy
  const asol = s.health - age; // asole koto badla geche (cap-er kotha biye)
  if (asol === 0) return; // full health-e heal na, death-e extra damage na
  s.healthSeq++;
  s.healthChange = {
    amount: Math.abs(asol),
    kind: asol > 0 ? "heal" : "damage",
    ttl: 1,
    reason: karone,
  };
  if (asol > 0) s.heals++; // audio shudhu asole pawa heal-e bajbe
}

export function spawnWave(wave: number, count: number, x = 6, z = 6): Zombie[] {
  const requested = Number.isFinite(count) ? Math.trunc(count) : 3; // Reject accidental NaN or infinity from settings.
  const population = Math.max(1, Math.min(spawns.length, requested + wave - 1)); // Add one enemy per wave with a finite cap.
  const distanceFromPlayer = (position: Cell) =>
    Math.hypot(position[1] * UNIT - x, position[0] * UNIT - z); // Measure safety in the same metres used by movement.
  const available = spawns.filter(
    (position) => distanceFromPlayer(position) > 10,
  ); // Prefer the recognizable authored spawn locations.
  if (available.length < population) {
    // Moving near several authored spawns must not silently reduce the selected wave size.
    const reserved = [...supplies, evacuation]; // Do not create fallback agents directly on objective markers.
    const fallback: Cell[] = []; // Collect a bounded deterministic list from this finite map.
    grid.forEach((row, r) =>
      row.forEach((cost, c) => {
        // Consider only the grid already used by Python and collision.
        const position: Cell = [r, c]; // Preserve the public row/column convention.
        const duplicate = [...available, ...reserved].some(
          (p) => p[0] === r && p[1] === c,
        ); // Initial agents and objectives must not share one fallback cell.
        if (cost > 0 && !duplicate && distanceFromPlayer(position) > 10)
          fallback.push(position); // Keep fallback positions valid and outside the protection radius.
      }),
    );
    fallback.sort(
      (a, b) =>
        distanceFromPlayer(b) - distanceFromPlayer(a) ||
        a[0] - b[0] ||
        a[1] - b[1],
    ); // Prefer distant cells with stable tie-breaking, never random hidden changes.
    available.push(...fallback.slice(0, population - available.length)); // Fill only the missing agents instead of expanding work without a bound.
  }
  return available.slice(0, population).map((p, i) => ({
    // Create fresh objects so old paths cannot leak into a new wave.
    id: wave * 100 + i, // Wave-based IDs also reject stale asynchronous results.
    x: p[1] * UNIT, // Columns become world x coordinates.
    z: p[0] * UNIT, // Rows become world z coordinates.
    health: 60, // Every comparison uses the same base zombie health.
    path: [], // Python will supply this agent's first route.
    step: 0, // Begin at the first returned cell centre.
    state: "detect", // The renderer can display this initial behaviour state.
    hurt: 0, // A new enemy has not been hit yet.
    fireCooldown: 0, // A freshly spawned agent has not fired yet.
  }));
}

export function createMission(count = 3): Mission {
  return {
    // Return independent state for every restart.
    health: 100, // Begin with full health.
    stamina: 100, // Begin with full sprint energy.
    sprintExhausted: false, // A new mission starts with sprinting available.
    ammo: RIFLE.magazine, // Equip a loaded rifle.
    weapon: "rifle", // Final level upgrades this to an AK47.
    collected: 0, // No supplies are collected at the start.
    kills: 0, // Reset the elimination counter.
    wave: 1, // Begin with the first wave.
    elapsed: 0, // Reset active simulation time.
    score: 0, // Reset mission points.
    scoreBreakdown: {
      combat: 0,
      combo: 0,
      supplies: 0,
      waves: 0,
      extraction: 0,
      performance: 0,
    }, // Each run owns independent reward totals.
    shotsFired: 0, // Accuracy is based only on this mission's real shots.
    shotsHit: 0, // No target has been hit before play starts.
    headshots: 0, // No precision eliminations have occurred yet.
    combo: 0, // A streak begins only after a genuine kill.
    comboTime: 0, // There is no opening streak window.
    bestCombo: 0, // Reset the record for this run.
    lastKillHeadshot: false, // The opening state has no previous elimination.
    rewardText: "", // Do not show an unearned reward before playing.
    rewardTime: 0, // Hide the reward feed until an event occurs.
    lastRewardPoints: 0, // There are no opening points to claim.
    waveCleared: 0, // No wave has been cleared or rewarded yet.
    player: [2, 2], // Spawn on the authored safe navigation cell.
    zombies: spawnWave(1, count), // Create the selected initial population.
    picked: [], // All supply crates are available again.
    x: 6, // Cell column two multiplied by UNIT equals six metres.
    z: 6, // Cell row two multiplied by UNIT equals six metres.
    vx: 0, // Start still rather than drifting after a restart.
    vz: 0, // Clear all horizontal momentum for a new mission.
    y: 1.7, // Standing camera height above the street.
    vy: 0, // The player initially has no vertical motion.
    yaw: -Math.PI / 2, // Face down the opening street toward the first enemy.
    pitch: 0, // Start with a level aim.
    reloading: 0, // No reload is in progress.
    cooldown: 0, // The weapon may fire immediately.
    hit: 0, // Hide the hit marker initially.
    recoil: 0, // The rifle begins in its resting position.
    damageFlash: 0, // No damage overlay is visible initially.
    waveDelay: 0, // No inter-wave countdown has started.
    grace: 5, // Give the player five seconds to orient after starting.
    attackCooldown: 0, // The first close attack is allowed after the grace period.
    distance: 0, // No actual movement has occurred yet.
    collisions: 0, // No blocked movement has occurred yet.
    damage: 0, // No cumulative damage has occurred yet.
    healthChange: null, // Age health change nei, tai kono badge dekha jabe na.
    healthSeq: 0, // Prothom event-er id 1 hobe.
    heals: 0, // Prothom heal-e audio cue bajbe.
    hitMark: null, // Age kono guli lag ei.
    message: "Collect the marked supply crates. Clear three waves.", // Explain the opening objective.
    messageTime: 6, // Keep the opening objective visible briefly.
    phase: "active", // The controller still waits for Start before calling tick.
    tracer: null, // There is no bullet effect before the first shot.
    enemyTracer: null, // No incoming round exists before an enemy fires.
    enemyShots: 0, // No hostile shot has occurred at the start of a run.
    enemyRangedCooldown: 0,
  };
}

export function notify(s: Mission, text: string): void {
  s.message = text; // Store readable feedback for the HUD.
  s.messageTime = 3; // Refresh the feedback lifetime.
}

function addPoints(
  s: Mission,
  category: keyof ScoreBreakdown,
  amount: number,
): void {
  s.scoreBreakdown[category] += amount; // Preserve the exact earned category for the debrief.
  s.score += amount; // The live total and category sum always advance together.
}

function showReward(
  s: Mission,
  text: string,
  points: number,
  seconds = 1.8,
): void {
  s.rewardText = text; // The HUD displays one clear headline for this event.
  s.lastRewardPoints = points; // Display actual points, never an explanatory example.
  s.rewardTime = seconds; // This visual timer pauses along with the simulation.
}

function awardWaveClear(
  s: Mission,
  killPoints = 0,
  killLabel = "",
): void {
  if (!canAct(s) || s.zombies.length > 0 || s.waveCleared >= s.wave) return; // Reward a real transition only once.
  const points = 200 + s.wave * 100; // Later waves earn 300, 400 and 500 points respectively.
  s.waveCleared = s.wave; // Record the award before any later frame can check it again.
  addPoints(s, "waves", points); // Keep clear rewards separate from elimination points.
  const weapon = weaponForWave(s.wave);
  s.weapon = weapon.name;
  s.ammo = weapon.magazine;
  s.reloading = 0; // A clear wave gives the player a ready weapon immediately.
  badlaoHealth(s, 15, "WAVE"); // Every wave, including the final one, restores bounded health.
  showReward(
    s,
    killPoints > 0
      ? `${killLabel} · WAVE ${s.wave} CLEARED`
      : `WAVE ${s.wave} CLEARED`,
    points + killPoints,
    3,
  ); // Combine the final kill with the clear so neither earned headline is lost.
  notify(
    s,
    s.wave === REQUIRED_WAVES
      ? "OUTBREAK CLEARED · secure supplies and board extraction"
      : "WAVE CLEARED · +15 health · magazine refilled",
  ); // Explain the next action instead of leaving empty streets confusing.
}

export function missionSummary(s: Mission) {
  const accuracy =
    s.shotsFired > 0 ? Math.min(100, (s.shotsHit / s.shotsFired) * 100) : 0; // Empty trigger attempts never improve or damage accuracy.
  const won = s.phase === "victory"; // Completing the objectives matters more than simply farming points.
  const rank = !won
    ? "C"
    : s.damage === 0 && accuracy >= 70
      ? "S"
      : accuracy >= 50 && s.damage <= 60
        ? "A"
        : "B"; // Explainable performance bands avoid hidden random grades.
  const rankTitle = {
    S: "DEADZONE LEGEND",
    A: "ELITE SURVIVOR",
    B: "FIELD SURVIVOR",
    C: "KEEP FIGHTING",
  }[rank]; // Failure encourages another attempt rather than mocking the player.
  const medals: string[] = []; // Medals depend on observable accomplishments only.
  if (won) medals.push("EXTRACTION COMPLETE"); // The player really completed every required objective.
  if (won && s.damage === 0) medals.push("UNTOUCHABLE"); // Healing cannot fake a damage-free mission.
  if (s.headshots >= 3) medals.push("SHARPSHOOTER"); // Reward at least three actual headshot eliminations.
  if (s.bestCombo >= 3) medals.push("STREAK HUNTER"); // A timed streak is an optional replay challenge.
  if (s.collected === supplies.length) medals.push("SUPPLY SPECIALIST"); // All three distinct crates were found.
  if (won && s.health <= 25) medals.push("LAST STAND"); // A narrow escape deserves recognition too.
  return {
    accuracy,
    rank,
    rankTitle,
    medals,
    breakdown: { ...s.scoreBreakdown },
    total: s.score,
  }; // Returning a copy cannot mutate future scoring accidentally.
}

export function reload(s: Mission): boolean {
  const weapon = weaponForWave(s.wave);
  if (!canAct(s) || s.reloading > 0 || s.ammo >= weapon.magazine) return false; // Ignore invalid or redundant reloads.
  s.reloading = RELOAD_SECONDS; // Start a timed reload; ammunition is not available yet.
  notify(s, "Reloading…"); // Explain why firing is temporarily blocked.
  return true; // Let the controller play the reload sound once.
}

export function clearLine(fromX: number, fromZ: number, toX: number, toZ: number): boolean {
  const span = Math.hypot(toX - fromX, toZ - fromZ); // Sample the same straight line the tracer draws.
  if (!Number.isFinite(span) || span <= 0) return false; // A degenerate ray cannot represent a real shot.
  const steps = Math.ceil(span / 0.15); // Match the player's fine ray sampling so walls block both directions.
  for (let index = 1; index < steps; index++) {
    // Skip both endpoints because the player and the living agent already occupy walkable cells.
    const t = index / steps;
    if (!walkable(fromX + (toX - fromX) * t, fromZ + (toZ - fromZ) * t, grid, 0))
      return false; // A building stops hostile fire exactly as it stops the rifle.
  }
  return true; // No sampled point lies inside a blocked cell.
}

const ZOMBIE_MIN_DISTANCE = 0.9; // Keep approximately 0.9 metres between zombie centres.

function resolveZombieCollisions(zombies: Zombie[]): void {
  const passes = 3; // Repeat to reduce overlap in crowded groups.

  for (let pass = 0; pass < passes; pass++) {
    for (let i = 0; i < zombies.length; i++) {
      for (let j = i + 1; j < zombies.length; j++) {
        const a = zombies[i];
        const b = zombies[j];

        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let distance = Math.hypot(dx, dz);

        if (distance >= ZOMBIE_MIN_DISTANCE) continue;

        // Give exactly overlapping zombies a deterministic separation direction.
        if (distance < 0.0001) {
          const angle = ((a.id * 31 + b.id * 17) % 360) * Math.PI / 180;
          dx = Math.cos(angle);
          dz = Math.sin(angle);
          distance = 1;
        } else {
          dx /= distance;
          dz /= distance;
        }

        const overlap = ZOMBIE_MIN_DISTANCE - distance;
        const push = overlap / 2 + 0.001;

        const ax = a.x - dx * push;
        const az = a.z - dz * push;
        const bx = b.x + dx * push;
        const bz = b.z + dz * push;

        const canMoveA = walkable(ax, az);
        const canMoveB = walkable(bx, bz);

        if (canMoveA && canMoveB) {
          a.x = ax;
          a.z = az;
          b.x = bx;
          b.z = bz;
        } else if (canMoveA) {
          // If B is blocked by a wall, let A take the full separation.
          const fullX = a.x - dx * overlap;
          const fullZ = a.z - dz * overlap;

          if (walkable(fullX, fullZ)) {
            a.x = fullX;
            a.z = fullZ;
          }
        } else if (canMoveB) {
          const fullX = b.x + dx * overlap;
          const fullZ = b.z + dz * overlap;

          if (walkable(fullX, fullZ)) {
            b.x = fullX;
            b.z = fullZ;
          }
        }
      }
    }
  }
}


function rayBox(
  origin: number[],
  direction: number[],
  low: number[],
  high: number[],
): number | null {
  let near = 0; // The closest possible intersection begins at the camera.
  let far = SHOT_RANGE; // The farthest possible intersection is limited by weapon range.
  for (let axis = 0; axis < 3; axis++) {
    // Intersect the ray with the x, y and z slabs of the box.
    if (Math.abs(direction[axis]) < 1e-8) {
      // A parallel ray never crosses this pair of planes.
      if (origin[axis] < low[axis] || origin[axis] > high[axis]) return null; // Outside a parallel slab means no hit.
      continue; // A ray inside this slab may still hit the other two slabs.
    }
    const first = (low[axis] - origin[axis]) / direction[axis]; // Distance to the first slab plane.
    const second = (high[axis] - origin[axis]) / direction[axis]; // Distance to the other slab plane.
    near = Math.max(near, Math.min(first, second)); // Keep the latest entry across all slabs.
    far = Math.min(far, Math.max(first, second)); // Keep the earliest exit across all slabs.
    if (near > far) return null; // Disjoint entry and exit intervals mean the ray misses the box.
  }
  return near; // The nearest surviving interval point is the hit distance.
}

export function shoot(
  s: Mission,
): "blocked" | "empty" | "miss" | "hit" | "kill" {
  if (!canAct(s) || s.reloading > 0 || s.cooldown > 0) return "blocked"; // Enforce terminal state, reload and fire-rate rules.
  if (s.ammo <= 0) {
    // An empty rifle must reload before another shot.
    reload(s); // Automatically start a reload for convenient play.
    return "empty"; // Tell the controller to play the appropriate sound.
  }
  s.ammo--; // Every real shot consumes one round, even if it misses.
  s.shotsFired++; // Track only a real emitted shot for the accuracy statistic.
  s.cooldown = weaponForWave(s.wave).interval; // AK47 fires faster in the final level.
  s.recoil = 1; // Trigger the weapon's recoil animation.
  const direction = [
    -Math.sin(s.yaw) * Math.cos(s.pitch),
    Math.sin(s.pitch),
    -Math.cos(s.yaw) * Math.cos(s.pitch),
  ]; // Match the camera's YXZ aim convention.
  const origin = [s.x, s.y, s.z]; // Trace from the camera, not from a displaced gun model.
  let best = SHOT_RANGE; // Only the nearest visible enemy may be hit.
  let target: Zombie | null = null; // A shot initially has no selected victim.
  for (let distance = 0.1; distance < best; distance += 0.15) {
    // Sample much more finely than the three-metre map cells.
    if (
      !walkable(
        s.x + direction[0] * distance,
        s.z + direction[2] * distance,
        grid,
        0,
      )
    ) {
      // Buildings block gunfire.
      best = distance; // Stop the ray at the first blocked cell.
      break; // Enemies behind this point must remain unharmed.
    }
  }
  for (const zombie of s.zombies) {
    // Test all living agents against the already wall-limited ray.

    if (zombie.health <= 0) continue; // Defensive guard against awarding a second kill for a dead object.
    const distance = rayBox(
      origin,
      direction,
      [zombie.x - 0.48, 0.1, zombie.z - 0.4],
      [zombie.x + 0.48, 2.25, zombie.z + 0.4],
    ); // Approximate the humanoid with an explainable hit box.
    if (distance !== null && distance < best) {
      // Replace the victim only with a nearer visible hit.
      best = distance; // Shorten the bullet effect to the actual hit point.
      target = zombie; // Remember the enemy that will receive damage.
    }
  }
  s.tracer = {
    from: [s.x + direction[0] * 0.7, s.y - 0.12, s.z + direction[2] * 0.7],
    to: origin.map((value, axis) => value + direction[axis] * best),
    ttl: 0.07,
  }; // Record a brief renderer-only bullet line.
  if (!target) return "miss"; // The round is spent but no enemy takes damage.
  s.shotsHit++; // A wall-blocked or missed round never reaches this line.
  const headshot = s.y + direction[1] * best > BODY_HEIGHT; // The intersection height determines head versus body damage.
  const weapon = weaponForWave(s.wave);
  const khoti = headshot ? weapon.headDamage : weapon.bodyDamage; // body 35/28, head 70/58: 2-3 body ba 1 head-e foul.
  target.health -= khoti; // Apply the active weapon's documented damage.
  s.hitMark = { amount: khoti, headshot, ttl: 0.7 }; // Damage number ta HUD-e dekha jabe.
  target.hurt = 0.22; // Flash the enemy to confirm the hit visually.
  s.hit = 0.2; // Flash the crosshair hit marker as separate feedback.
  if (target.health > 0) return "hit"; // A living enemy remains available for the second shot.
  const defeatedId = target.id; // Keep a stable identifier before removing the defeated object.
  s.zombies = s.zombies.filter((zombie) => zombie.id !== defeatedId); // Only surviving agents remain in the live array.
  s.kills++; // Count the elimination exactly once.
  const basePoints = headshot ? 150 : 100; // Precision already has a clear, fixed base advantage.
  s.headshots += headshot ? 1 : 0; // Count a precision elimination only after the victim dies.
  s.lastKillHeadshot = headshot; // Let audio/visual feedback distinguish the actual kill type.
  s.combo = s.comboTime > 0 ? Math.min(5, s.combo + 1) : 1; // Keep streak bonuses finite and understandable.
  s.comboTime = COMBO_SECONDS; // The next elimination must happen within six active seconds.
  s.bestCombo = Math.max(s.bestCombo, s.combo); // Preserve the best earned streak when the current one expires.
  const comboPoints = (s.combo - 1) * 25; // The first kill has no bonus; later kills earn at most 100 extra points.
  addPoints(s, "combat", basePoints); // Keep the original body/headshot score visible in the breakdown.
  addPoints(s, "combo", comboPoints); // Account for the separately earned timed-streak bonus.
  const killLabel = s.combo > 1 ? `KILL STREAK ×${s.combo}` : headshot ? "HEADSHOT" : "HOSTILE ELIMINATED"; // One consistent label for both feedback paths.
  const clearingWave = canAct(s) && s.zombies.length === 0 && s.waveCleared < s.wave; // Detect the final kill before another reward overwrites it.
  if (!clearingWave)
    showReward(s, killLabel, basePoints + comboPoints); // Ordinary kills keep their immediate feedback.
  badlaoHealth(s, 4, "KILL"); // Small healing rewards successful combat without exceeding full health.
  notify(
    s,
    headshot
      ? `HEADSHOT +${basePoints + comboPoints}`
      : `HOSTILE ELIMINATED +${basePoints + comboPoints}`,
  ); // Make actual elimination and points unambiguous.
  awardWaveClear(
    s,
    clearingWave ? basePoints + comboPoints : 0,
    clearingWave ? killLabel : "",
  ); // The last kill earns the clear reward without waiting for another frame.
  return "kill"; // Let the controller play elimination feedback.
}

export function canExtract(s: Mission): boolean {
  return (
    canAct(s) &&
    s.collected === supplies.length &&
    s.wave === REQUIRED_WAVES &&
    s.zombies.length === 0
  ); // All three objective categories must be complete.
}

export function interaction(
  s: Mission,
): { label: string; kind: string; index?: number } | null {
  if (!canAct(s)) return null; // Completed or defeated sessions have no usable interactions.
  const index = supplies.findIndex(
    (position, i) =>
      !s.picked.includes(i) &&
      Math.hypot(s.x - position[1] * UNIT, s.z - position[0] * UNIT) < 3.4,
  ); // Locate one uncollected crate within reach.
  if (index >= 0)
    return {
      label: `Collect supply ${index + 1} · +25 health · +6 rounds`,
      kind: "supply",
      index,
    }; // Present a context-specific prompt.
  const nearExit =
    Math.hypot(s.x - evacuation[1] * UNIT, s.z - evacuation[0] * UNIT) < 3.5; // Extraction requires being near the pad.
  if (!nearExit) return null; // Hide prompts when there is nothing to interact with.
  return {
    label: canExtract(s)
      ? "Board evacuation · complete mission"
      : "Extraction locked · collect 3 supplies and clear 3 waves",
    kind: "evacuation",
  }; // Explain both the unlocked and locked exit.
}

export function interact(s: Mission): boolean {
  if (!canAct(s)) return false; // Prevent repeated victory points or healing after defeat.
  const target = interaction(s); // Use exactly the same proximity rule as the HUD prompt.
  if (target?.kind === "supply") {
    // A valid crate can be collected once.
    s.picked = [...s.picked, target.index!]; // Create a new array so React subscribers notice collection.
    s.collected = s.picked.length; // Keep the objective count consistent with distinct collected indices.
    addPoints(s, "supplies", 150); // Award the documented distinct-crate score.
    showReward(s, "SUPPLY SECURED", 150); // Give exploration an immediate positive reward too.
    badlaoHealth(s, 25, "SUPPLY"); // Restore health without exceeding the maximum.
    const weapon = weaponForWave(s.wave);
    s.ammo = Math.min(weapon.magazine, s.ammo + 6); // A crate tops up the active weapon, bounded by magazine capacity.
    if (s.ammo === weapon.magazine) s.reloading = 0; // A full magazine makes an in-progress reload pointless.
    notify(s, "SUPPLY SECURED · +25 HEALTH · +6 ROUNDS"); // Confirm both restored resources.
    return true; // The caller may play pickup audio.
  }
  if (target?.kind === "evacuation" && canExtract(s)) {
    // Proximity alone cannot bypass mission objectives.
    awardWaveClear(s); // Also account for a valid final clear before freezing the mission.
    const accuracy = s.shotsFired > 0 ? s.shotsHit / s.shotsFired : 0; // Use only actual prior shots, not the future outcome.
    const performance =
      Math.round(accuracy * 400) +
      Math.round(s.health * 2) +
      Math.max(0, Math.min(300, Math.floor((180 - s.elapsed) * 2))); // Bounded accuracy, health and time rewards make replays meaningful.
    addPoints(s, "extraction", 1000); // Successful evacuation always earns one clear fixed reward.
    addPoints(s, "performance", performance); // Keep the optional performance bonus explicit in the debrief.
    showReward(s, "EXTRACTION COMPLETE", 1000 + performance, 6); // Celebrate the completed objective rather than ending silently.
    s.phase = "victory"; // Freeze future simulation updates and repeated extraction input.
    return true; // The controller can display the victory screen.
  }
  if (target) notify(s, target.label); // Explain why a nearby extraction remains locked.
  return false; // No item or victory was granted.
}

export type Movement = {
  forward: number;
  right: number;
  sprint: boolean;
  jump: boolean;
}; // The renderer sends intent, not new positions.

export function tick(
  s: Mission,
  dt: number,
  input: Movement = NO_INPUT,
  difficulty = "Normal",
  count = 3,
): void {
  if (s.phase !== "active" || !Number.isFinite(dt) || dt <= 0) return; // Paused/end states and invalid time steps cannot alter the mission.
  if (s.health <= 0) {
    s.phase = "defeat";
    return;
  } // A zero-health player cannot heal by waiting for the next wave.
  dt = Math.min(dt, 0.05); // Limit each update to avoid tunnelling after a slow browser frame.
  s.elapsed += dt; // Advance active gameplay time only.
  const timers = [
    "cooldown",
    "hit",
    "recoil",
    "damageFlash",
    "attackCooldown",
    "enemyRangedCooldown",
    "messageTime",
    "grace",
    "comboTime",
    "rewardTime",
  ] as const; // Timers all count toward zero.
  for (const key of timers)
    s[key] = Math.max(0, s[key] - dt * (key === "recoil" ? 7 : 1)); // Recoil decays more quickly than second-based timers.
  if (s.comboTime === 0) s.combo = 0; // An expired streak does not grant the next kill a hidden bonus.
  if (s.tracer) {
    // A tracer exists for only a few frames.
    s.tracer.ttl -= dt; // Reduce its remaining display time.
    if (s.tracer.ttl <= 0) s.tracer = null; // Remove the effect when it expires.
  }
  if (s.enemyTracer) {
    s.enemyTracer.ttl -= dt; // Incoming fire has the same finite lifetime as the player's shot.
    if (s.enemyTracer.ttl <= 0) s.enemyTracer = null; // No stale hostile line survives a pause or a quiet frame.
  }
  if (s.healthChange) {
    // Health up/down badge ta kichu khon por nijei chole jay.
    s.healthChange.ttl = Math.max(0, s.healthChange.ttl - dt);
    if (s.healthChange.ttl === 0) s.healthChange = null;
  }
  if (s.hitMark) {
    // Guli-er damage number-o same rule-e expire hoy.
    s.hitMark.ttl = Math.max(0, s.hitMark.ttl - dt);
    if (s.hitMark.ttl === 0) s.hitMark = null;
  }
  if (s.reloading > 0) {
    // Ammunition must remain unavailable throughout the reload.
    s.reloading = Math.max(0, s.reloading - dt); // Count the reload timer down safely.
    if (s.reloading === 0) {
      const weapon = weaponForWave(s.wave);
      s.ammo = weapon.magazine;
      s.weapon = weapon.name;
      notify(s, s.weapon === "ak47" ? "AK47 ready" : "Weapon ready");
    } // Refill exactly when the timed reload completes.
  }
  const forward = Number.isFinite(input.forward)
    ? Math.max(-1, Math.min(1, input.forward))
    : 0; // Accept bounded keyboard or joystick intent.
  const right = Number.isFinite(input.right)
    ? Math.max(-1, Math.min(1, input.right))
    : 0; // Prevent invalid input from corrupting world coordinates.
  const moving = Math.hypot(forward, right); // Compute input magnitude before diagonal normalization.
  if (!input.sprint || s.stamina >= 25) s.sprintExhausted = false; // Releasing Shift or recovering a quarter bar deliberately re-arms sprint.
  if (input.sprint && s.stamina <= 2) s.sprintExhausted = true; // Remember exhaustion instead of immediately reusing tiny regenerated amounts.
  const sprint =
    input.sprint && !s.sprintExhausted && s.stamina > 2 && moving > 0; // Walk smoothly during recovery; sprint requires usable energy and movement.
  const speed = (sprint ? 8 : 4.8) / Math.max(1, moving); // Normalize diagonals before choosing a target velocity.
  const targetX =
    (-Math.sin(s.yaw) * forward + Math.cos(s.yaw) * right) * speed; // Rotate intended movement into world x speed.
  const targetZ =
    (-Math.cos(s.yaw) * forward - Math.sin(s.yaw) * right) * speed; // Rotate intended movement into world z speed.
  const response = 1 - Math.exp(-dt * (moving > 0 ? 24 : 32)); // Exponential response feels consistent across rendering frame rates.
  s.vx += (targetX - s.vx) * response; // Brief acceleration removes abrupt starts without a long sluggish delay.
  s.vz += (targetZ - s.vz) * response; // Brief deceleration also removes harsh movement stops.
  if (Math.abs(s.vx) < 0.001) s.vx = 0; // Remove imperceptible residual drift at rest.
  if (Math.abs(s.vz) < 0.001) s.vz = 0; // Keep eventual standing positions stable.
  const dx = s.vx * dt,
    dz = s.vz * dt; // Collision checks use exactly the same smoothed movement shown by the camera.
  const beforeX = s.x; // Save the previous position to measure actual travel.
  const beforeZ = s.z; // Attempted movement may be shortened by collision.
  if (walkable(s.x + dx, s.z))
    s.x += dx; // Resolve x separately to preserve wall sliding.
  else s.vx = 0; // A wall stops blocked momentum instead of making the player stick or push through it.
  if (walkable(s.x, s.z + dz))
    s.z += dz; // Resolve z using the already collision-tested x coordinate.
  else s.vz = 0; // Remove only blocked-axis momentum so the other axis can still slide.
  const travelled = Math.hypot(s.x - beforeX, s.z - beforeZ); // Measure only collision-safe motion.
  s.distance += travelled; // Keep genuine distance data for optional session logging.
  if (moving > 0 && travelled < Math.hypot(dx, dz) * 0.5) s.collisions++; // Count substantially blocked movement frames.
  s.stamina = Math.max(0, Math.min(100, s.stamina + (sprint ? -18 : 16) * dt)); // Drain sprint energy or regenerate it within its limits.
  if (input.jump && s.y <= 1.701) s.vy = 5; // Only a grounded player may start a jump.
  s.vy -= 12 * dt; // Constant gravity pulls the player back toward the street.
  s.y = Math.max(1.7, s.y + s.vy * dt); // Never let the camera sink below standing height.
  if (s.y === 1.7 && s.vy < 0) s.vy = 0; // Reset grounded velocity instead of accumulating negative speed forever.
  s.player = cell(s.x, s.z); // Give Python the latest grid cell for pursuit planning.
  for (const zombie of s.zombies) {
    // Move each agent along its Python-produced route.
    zombie.hurt = Math.max(0, zombie.hurt - dt); // Let the hit flash fade independently of behaviour.
    zombie.fireCooldown = Math.max(0, zombie.fireCooldown - dt); // Each agent reloads on its own timer.
    if (s.grace > 0) continue; // Initial protection pauses both enemy motion and attacks.
    const waypoint = zombie.path[zombie.step]; // Read the next grid cell centre, if a route exists.
    if (waypoint) {
      // Failed or still-loading searches leave the enemy stationary.
      const targetX = waypoint[1] * UNIT; // Convert the destination column to metres.
      const targetZ = waypoint[0] * UNIT; // Convert the destination row to metres.
      const distance = Math.hypot(targetX - zombie.x, targetZ - zombie.z); // Determine how much of this path segment remains.
      if (distance < 0.04) {
        // Snap only when already very near the centre.
        zombie.x = targetX; // Remove tiny floating-point drift.
        zombie.z = targetZ; // Keep routes aligned to cardinal cell centres.
        zombie.step++; // Advance to the following waypoint for the next update.
      } else {
        const speed =
          difficulty === "Easy" ? 1 : difficulty === "Hard" ? 1.85 : 1.4; // Hold variant properties fixed during a search comparison.
        const step = Math.min(distance, speed * dt); // Never overshoot the next waypoint.
        const nextX = zombie.x + ((targetX - zombie.x) / distance) * step; // Interpolate along this route segment.
        const nextZ = zombie.z + ((targetZ - zombie.z) / distance) * step; // Python chooses the route; JavaScript performs the motion.
        if (walkable(nextX, nextZ)) {
          // Validate every proposed continuous movement against the shared map.
          zombie.x = nextX; // Accept the collision-safe x coordinate.
          zombie.z = nextZ; // Accept the collision-safe z coordinate.
          zombie.state = "chase"; // Expose the current small behaviour state.
        } else {
          zombie.path = [];
          zombie.step = 0;
        } // Discard an invalidated route and let the controller request another.
      }
    }
    const reach = Math.hypot(zombie.x - s.x, zombie.z - s.z); // One measured distance decides melee or rifle fire.
    if (reach < 1.4 && s.attackCooldown === 0) {
      // A nearby agent may attack after the shared cooldown.
      badlaoHealth(s, -9, "MELEE"); // Damage cannot make the health bar negative.
      s.damage += 9; // Record cumulative damage before any future healing.
      s.attackCooldown = 0.9; // Avoid applying one attack per enemy per rendering frame.
      s.damageFlash = 0.4; // Show directional-independent damage feedback.
      s.combo = 0;
      s.comboTime = 0; // Taking a hit ends the current streak without removing already earned points.
      zombie.state = "attack"; // Expose the attack behaviour to presentation code.
    } else if (
      reach >= 1.4 &&
      reach <= ENEMY_RANGE &&
      s.enemyRangedCooldown === 0 &&
      zombie.fireCooldown === 0 &&
      clearLine(zombie.x, zombie.z, s.x, s.z)
    ) {
      // A distant agent fires only through the same wall-free line the rifle uses.
      s.enemyShots++; // Count only real emitted hostile rounds.
      const headshot = s.enemyShots % 3 === 0; // Every third landed shot is an aimed head hit.
      const hitDamage = headshot ? ENEMY_HEAD_DAMAGE : ENEMY_BODY_DAMAGE; // Ten normally, twenty occasionally.
      badlaoHealth(s, -hitDamage, "RANGED"); // Damage cannot make the health bar negative.
      s.damage += hitDamage; // Record cumulative damage before any future healing.
      s.enemyRangedCooldown = 1.6; // Global ranged cooldown keeps incoming fire readable.
      s.damageFlash = 0.4; // Show the same damage overlay as a melee strike.
      s.combo = 0;
      s.comboTime = 0; // Taking a hit ends the streak without removing already earned points.
      zombie.fireCooldown = ENEMY_FIRE_COOLDOWN; // This agent must wait before firing again.
      zombie.state = "fire"; // Expose the new ranged behaviour to presentation code.
      s.enemyTracer = {
        from: [zombie.x, 1.45, zombie.z],
        to: [s.x, s.y - 0.1, s.z],
        ttl: 0.09,
      }; // Draw the same brief incoming line the player sees for their own shot.
    }
  }
   resolveZombieCollisions(s.zombies);
  if (s.health <= 0) {
    s.phase = "defeat";
    return;
  } // Defeat takes priority over inter-wave healing.
  awardWaveClear(s); // Repeated quiet frames cannot duplicate a wave reward.
  if (s.zombies.length === 0 && s.wave < REQUIRED_WAVES) {
    // Only a genuinely cleared wave can start the next one.
    s.waveDelay += dt; // Accumulate the short break between waves.
    if (s.waveDelay >= 4) {
      // Wait four active seconds before introducing new enemies.
      s.wave++; // Advance exactly once rather than using a stale state snapshot.
      s.zombies = spawnWave(s.wave, count, s.x, s.z); // Create a persistent new agent array.
      s.waveDelay = 0; // Reset the countdown for a later wave.
      s.grace = 2; // Give the player two safe seconds to orient.
      const weapon = weaponForWave(s.wave);
      s.weapon = weapon.name;
      s.ammo = weapon.magazine; // Clearing a wave replenishes the loaded magazine.
      s.reloading = 0; // A completed wave refill also cancels an unfinished manual reload.
      notify(
        s,
        s.weapon === "ak47"
          ? `WAVE ${s.wave} · AK47 ready · full auto`
          : `WAVE ${s.wave} · weapon ready · keep moving`,
      ); // Health was already awarded once on the clear, not twice at the next spawn.
    }
  }
}
