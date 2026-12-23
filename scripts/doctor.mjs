#!/usr/bin/env node
// Health check for one machine (plan 6.11). Run:  node scripts/doctor.mjs
// Checks tools, free disk, data folders, which settings are present (never their values), and what each running service says.
// Exit code 0 when nothing failed, 1 when something did. Warnings (a service that is simply not running) do not fail it.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const win = process.platform === "win32";
const py = path.join(ROOT, ".venv", win ? "Scripts/python.exe" : "bin/python");

// Root .env and the studio's own .env, same rule as dev.mjs: a variable already in the environment wins.
const fromFile = {};
for (const file of [path.join(ROOT, ".env"), path.join(ROOT, "services", "studio", ".env")]) {
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && m[2]) fromFile[m[1]] ??= m[2];
  }
}
const setting = (name) => process.env[name] || fromFile[name] || "";

const results = [];
const note = (level, what, detail = "") => {
  results.push(level);
  const mark = { ok: "ok  ", warn: "warn", fail: "FAIL" }[level];
  console.log(`${mark}  ${what}${detail ? ` - ${detail}` : ""}`);
};
const run = (cmd, args) => {
  try {
    const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 15000 });
    return r.status === 0 ? (r.stdout || r.stderr).split(/\r?\n/)[0] : null;
  } catch {
    return null;
  }
};

console.log("Tools");
const major = Number(process.versions.node.split(".")[0]);
note(major >= 20 ? "ok" : "fail", "Node", `v${process.versions.node}${major >= 20 ? "" : " (20 or newer needed)"}`);
const pyv = fs.existsSync(py) ? run(py, ["--version"]) : null;
note(pyv ? "ok" : "fail", "Python in .venv", pyv ?? "not found; run: node scripts/setup.mjs");
let ffmpeg = run("ffmpeg", ["-version"]);
if (!ffmpeg && pyv) ffmpeg = run(py, ["-c", "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())"]);
note(ffmpeg ? "ok" : "fail", "ffmpeg (audio)", ffmpeg ? ffmpeg.slice(0, 60) : "not on PATH and no bundled copy; chapter audio cannot be built");

console.log("\nDisk and data folders");
try {
  const s = fs.statfsSync(ROOT);
  const freeGb = (Number(s.bavail) * Number(s.bsize)) / 1024 ** 3;
  note(freeGb >= 5 ? "ok" : freeGb >= 1 ? "warn" : "fail", "Free disk", `${freeGb.toFixed(1)} GB${freeGb < 5 ? " (keep at least 5 GB for audio and backups)" : ""}`);
} catch {
  note("warn", "Free disk", "could not be read on this system");
}
for (const name of ["registry", "studio", "pipeline"]) {
  const dir = path.join(setting("DATA_ROOT") || path.join(ROOT, "data"), name);
  if (!fs.existsSync(dir)) {
    note("warn", `data/${name}`, "does not exist yet (created on first start)");
    continue;
  }
  try {
    const probe = path.join(dir, `.doctor-${process.pid}`);
    fs.writeFileSync(probe, "x");
    fs.rmSync(probe);
    note("ok", `data/${name}`, "writable");
  } catch (e) {
    note("fail", `data/${name}`, `not writable (${e.code ?? "error"})`);
  }
}
const backups = setting("BACKUP_DIR") || path.join(ROOT, "backups");
if (fs.existsSync(backups)) {
  const newest = fs.readdirSync(backups).filter((n) => /^\d{4}-/.test(n)).sort().pop();
  const ageDays = newest ? (Date.now() - fs.statSync(path.join(backups, newest)).mtimeMs) / 864e5 : Infinity;
  note(ageDays <= 2 ? "ok" : "warn", "Latest backup", newest ? `${newest} (${ageDays.toFixed(1)} days old)` : "none yet; see deploy/README.md for a nightly schedule");
} else note("warn", "Latest backup", "none yet; see deploy/README.md for a nightly schedule");

console.log("\nSettings (only whether they are set, never the value)");
const provider = setting("LLM_PROVIDER") || "fake";
note("ok", "LLM_PROVIDER", provider);
if (provider === "gemini") {
  const keys = (setting("GEMINI_API_KEYS") || setting("GEMINI_API_KEY")).split(/[,\s]+/).filter(Boolean).length;
  note(keys ? "ok" : "fail", "Gemini keys", keys ? `${keys} set` : "none set");
}
const prod = setting("STUDIO_MODE") === "production";
for (const name of ["SERVICE_TOKEN", "REGISTRY_ADMIN_TOKEN", "DOWNLOAD_TOKEN_SECRET"]) {
  const v = setting(name);
  const dev = !v || v.startsWith("dev-");
  note(!dev ? "ok" : prod ? "fail" : "warn", name, !v ? "not set (a development default is used)" : dev ? "still a development value" : "set");
}
if (prod) {
  for (const name of ["ADMIN_EMAIL", "ADMIN_PASSWORD", "STUDIO_ORIGIN"]) note(setting(name) ? "ok" : "fail", name, setting(name) ? "set" : "required in production");
  note(setting("SMTP_HOST") || setting("MAIL_FROM") ? "ok" : "warn", "Mail", setting("SMTP_HOST") || setting("MAIL_FROM") ? "configured" : "not configured; password reset emails will not be sent");
}

console.log("\nServices (what each one answers now)");
const services = [
  ["registry", 8103], ["tutor-gateway", 8104], ["pipeline", 8101], ["studio", 8102],
];
for (const [name, port] of services) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/v1/health`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) {
      note("fail", name, `port ${port} answered ${res.status}`);
      continue;
    }
    let extra = "";
    try {
      const m = await (await fetch(`http://127.0.0.1:${port}/v1/metrics`, { signal: AbortSignal.timeout(4000) })).text();
      if (name === "studio") extra = /studio_database_up 1/.test(m) ? ", database answers" : ", DATABASE DOES NOT ANSWER";
      if (name === "pipeline") {
        const paused = /alp_pipeline_ai_paused (\d)/.exec(m)?.[1] === "1";
        extra = paused ? ", AI quota paused (jobs wait)" : "";
      }
      if (/studio_database_up 0/.test(m)) {
        note("fail", name, `port ${port} up${extra}`);
        continue;
      }
    } catch { /* metrics are a bonus */ }
    note("ok", name, `port ${port} up${extra}`);
  } catch {
    note("warn", name, `nothing on port ${port} (not running?)`);
  }
}
try {
  const ok = (await fetch("http://127.0.0.1:5105/", { signal: AbortSignal.timeout(4000) })).ok;
  note(ok ? "ok" : "warn", "learner", ok ? "port 5105 up" : "port 5105 did not answer");
} catch {
  note("warn", "learner", "nothing on port 5105 (not running?)");
}

const failed = results.filter((r) => r === "fail").length;
const warned = results.filter((r) => r === "warn").length;
console.log(`\n${failed ? "Problems found" : "No problems"}: ${failed} failed, ${warned} to look at.`);
process.exit(failed ? 1 : 0);
