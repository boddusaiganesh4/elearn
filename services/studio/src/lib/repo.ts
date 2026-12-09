import fs from "node:fs";
import path from "node:path";

/** The monorepo root: the nearest folder above the working directory that holds contracts/schemas. */
let cached: string | null = null;
export function repoRoot(): string {
  if (cached) return cached;
  const override = process.env.ALP_REPO_ROOT;
  let dir = path.resolve(override ?? process.cwd());
  for (;;) {
    if (fs.existsSync(path.join(dir, "contracts", "schemas"))) return (cached = dir);
    const parent = path.dirname(dir);
    if (parent === dir) throw new Error("contracts/schemas not found above " + process.cwd());
    dir = parent;
  }
}
export const contractsDir = () => path.join(repoRoot(), "contracts");
