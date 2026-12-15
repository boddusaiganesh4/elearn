#!/usr/bin/env node
// Copy every data folder (registry packs, studio database, pipeline drafts and audio cache) into backups/<timestamp>/.
// The newest BACKUP_KEEP (default 14) backups are kept; older timestamp-named folders are removed.
// Stop the services first for a perfectly consistent copy:  node scripts/dev.mjs stop
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
// Defaults suit a laptop (data/ and backups/ in the repository); a server sets DATA_ROOT and BACKUP_DIR.
const DATA_ROOT = path.resolve(process.env.DATA_ROOT || path.join(ROOT, "data"));
const BACKUPS = path.resolve(process.env.BACKUP_DIR || path.join(ROOT, "backups"));
const dest = path.join(BACKUPS, stamp);
let copied = 0;
for (const name of ["registry", "studio", "pipeline"]) {
  const from = path.join(DATA_ROOT, name);
  if (!fs.existsSync(from)) continue;
  fs.cpSync(from, path.join(dest, name), { recursive: true, filter: (p) => !p.endsWith(".lock") && !p.includes(`${path.sep}tmp${path.sep}`) });
  copied++;
}
console.log(copied ? `Backed up ${copied} data folder(s) to ${path.relative(ROOT, dest).startsWith("..") ? dest : path.relative(ROOT, dest)}` : "No data folders yet (nothing to back up).");

// Retention: only folders this script made (timestamp names) are ever pruned.
const keep = Math.max(1, Number.parseInt(process.env.BACKUP_KEEP ?? "14", 10) || 14);
const root = BACKUPS;
if (fs.existsSync(root)) {
  const mine = fs.readdirSync(root).filter((n) => /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(n)).sort();
  for (const old of mine.slice(0, Math.max(0, mine.length - keep))) {
    fs.rmSync(path.join(root, old), { recursive: true, force: true });
    console.log(`Removed old backup ${old}`);
  }
}
