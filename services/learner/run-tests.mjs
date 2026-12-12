// `npm test`. On Windows an editor or shell often reports the folder as "d:\..."; Vitest then loads itself twice (once as
// "d:\", once as "D:\") and every suite fails with "failed to find the runner" (vitest-dev/vitest#5251). Start Vitest
// from the path spelled the way the disk spells it.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = fs.realpathSync.native(path.dirname(fileURLToPath(import.meta.url)));
const vitest = path.join(here, "node_modules", "vitest", "vitest.mjs");
const run = spawnSync(process.execPath, [vitest, "run", ...process.argv.slice(2)], { cwd: here, stdio: "inherit" });
process.exit(run.status ?? 1);
