#!/usr/bin/env node
// Copy every data folder (registry packs, studio database, pipeline drafts and audio cache) into backups/<timestamp>/.
// Stop the services first for a perfectly consistent copy:  node scripts/dev.mjs stop
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const dest = path.join(ROOT, "backups", stamp);
let copied = 0;
for (const name of ["registry", "studio", "pipeline"]) {
  const from = path.join(ROOT, "data", name);
  if (!fs.existsSync(from)) continue;
  fs.cpSync(from, path.join(dest, name), { recursive: true, filter: (p) => !p.endsWith(".lock") && !p.includes(`${path.sep}tmp${path.sep}`) });
  copied++;
}
console.log(copied ? `Backed up ${copied} data folder(s) to ${path.relative(ROOT, dest)}` : "No data folders yet (nothing to back up).");
