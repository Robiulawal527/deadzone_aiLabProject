// Fail on the first real error; do not publish when a required check has failed.
import { spawnSync } from "node:child_process"; // Invoke existing tools without interpolating shell commands.
const tasks = [
  ["pnpm", ["typecheck"]],
  ["node", ["--experimental-strip-types", "tests/navigation.test.mjs"]],
  ["node", ["--experimental-strip-types", "tests/zombie-pursuit.test.mjs"]],
  ["node", ["--experimental-strip-types", "tests/gameplay.test.mjs"]],
  ["node", ["--experimental-strip-types", "tests/ai-worker.test.mjs"]],
  ["node", ["--experimental-strip-types", "tests/persistence.test.mjs"]],
  ["node", ["--experimental-strip-types", "tests/rewards.test.mjs"]],
  ["node", ["--experimental-strip-types", "tests/audio.test.mjs"]],
]; // Keep the release checks explicit and viva-friendly.
for (const [command, args] of tasks) {
  console.log(`\nChecking: ${command} ${args.join(" ")}`); // Tell a developer which check is currently running.
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
  }); // Show actual command output on macOS or Windows.
  if (result.status !== 0) process.exit(result.status || 1); // A failure must remain a failure in CI and local use.
}
console.log("All TypeScript and browser-game logic checks passed."); // Print success only after every task completes.
