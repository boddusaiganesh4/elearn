#!/usr/bin/env node
// Process manager for the five local services (no Docker).
//
// Everyday use, in two terminals (output stays in the terminal you run it from; Ctrl+C stops that group):
//   node scripts/dev.mjs backend     registry, tutor-gateway, pipeline (Python)
//   node scripts/dev.mjs frontend    studio, learner (Node)
//   node scripts/dev.mjs all         all five in one terminal
//
// Background (for scripts and CI; output goes to .run/logs/):
//   node scripts/dev.mjs start [service...]   start (default: all), wait for /health
//   node scripts/dev.mjs stop  [service...]   stop only the processes this script started
//   node scripts/dev.mjs status
//   node scripts/dev.mjs logs <service>
//
// Services start with LLM_PROVIDER=fake unless the environment or the root .env says otherwise.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RUN = path.join(ROOT, ".run");
const LOGS = path.join(RUN, "logs");
const PIDS = path.join(RUN, "pids.json");
const win = process.platform === "win32";
const py = path.join(ROOT, ".venv", win ? "Scripts/python.exe" : "bin/python");
const node = process.execPath;
// Root .env (gitignored): Gemini keys and other local settings. A variable already in the environment wins.
const ENV_FILE = path.join(ROOT, ".env");
if (fs.existsSync(ENV_FILE)) {
  for (const line of fs.readFileSync(ENV_FILE, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && m[2]) process.env[m[1]] ??= m[2];
  }
}
const S = (p) => path.join(ROOT, "services", p);

const common = {
  LLM_PROVIDER: process.env.LLM_PROVIDER ?? "fake",
  // written by scripts/gemini_models.py: the models that answer for your keys, best first
  GEMINI_MODELS_FILE: process.env.GEMINI_MODELS_FILE ?? path.join(ROOT, "data", "gemini-models.json"),
  REGISTRY_ADMIN_TOKEN: process.env.REGISTRY_ADMIN_TOKEN ?? "dev-registry-admin",
  SERVICE_TOKEN: process.env.SERVICE_TOKEN ?? "dev-service-token",
  DOWNLOAD_TOKEN_SECRET: process.env.DOWNLOAD_TOKEN_SECRET ?? "dev-download-secret",
  CORS_ORIGINS: "http://localhost:5102,http://localhost:5105,http://127.0.0.1:5105,https://localhost",
  PYTHONUTF8: "1",
  PYTHONUNBUFFERED: "1", // show Python output as it happens, not in blocks
};

// Node apps are started with node itself (not npm.cmd / cmd.exe), so no extra shell processes or windows appear on Windows.
const services = {
  registry: { port: 8103, cwd: S("platform/registry"), cmd: py, args: ["-m", "app"], health: "/v1/health", env: { PORT: "8103", DATA_DIR: path.join(ROOT, "data", "registry") } },
  "tutor-gateway": { port: 8104, cwd: S("platform/tutor-gateway"), cmd: py, args: ["-m", "app"], health: "/v1/health", env: { PORT: "8104", REGISTRY_URL: "http://localhost:8103" } },
  pipeline: { port: 8101, cwd: S("pipeline"), cmd: py, args: ["-m", "uvicorn", "app.main:app", "--port", "8101"], health: "/v1/health", env: { PORT: "8101", DATA_DIR: path.join(ROOT, "data", "pipeline") } },
  studio: { port: 8102, cwd: S("studio"), cmd: node, args: [S("studio/node_modules/next/dist/bin/next"), "start", "-p", "8102"], health: "/v1/health", url: "http://localhost:8102", env: { PORT: "8102", DATA_DIR: path.join(ROOT, "data", "studio"), REGISTRY_URL: "http://localhost:8103", PIPELINE_URL: "http://localhost:8101" } },
  learner: { port: 5105, cwd: S("learner"), cmd: node, args: [S("learner/node_modules/vite/bin/vite.js"), "preview", "--port", "5105", "--strictPort", "--host", "127.0.0.1"], health: "/", url: "http://localhost:5105", env: {} },
};
const order = ["registry", "tutor-gateway", "pipeline", "studio", "learner"];
const groups = { backend: ["registry", "tutor-gateway", "pipeline"], frontend: ["studio", "learner"], all: order };

const readPids = () => (fs.existsSync(PIDS) ? JSON.parse(fs.readFileSync(PIDS, "utf8")) : {});
const writePids = (p) => { fs.mkdirSync(RUN, { recursive: true }); fs.writeFileSync(PIDS, JSON.stringify(p, null, 2)); };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const up = async (s) => { try { return (await fetch(`http://127.0.0.1:${s.port}${s.health}`, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
const envFor = (s) => ({ ...process.env, ...common, ...s.env });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function checkInstalled(names) {
  const missing = names.filter((n) => !fs.existsSync(services[n].cmd) || services[n].args.some((a) => a.includes("node_modules") && !fs.existsSync(a)));
  if (missing.length) {
    console.error(`Not installed yet: ${missing.join(", ")}. Run: node scripts/setup.mjs`);
    process.exit(1);
  }
}

// ---------------------------------------------------------------- foreground (this terminal)

const COLOURS = { registry: 36, "tutor-gateway": 35, pipeline: 33, studio: 32, learner: 34 };
const tag = (n) => (process.stdout.isTTY ? `\x1b[${COLOURS[n]}m${n.padEnd(13)}\x1b[0m│` : `${n.padEnd(13)}│`);

async function runHere(names) {
  checkInstalled(names);
  const busy = [];
  for (const n of names) if (await up(services[n])) busy.push(`${n} (:${services[n].port})`);
  if (busy.length) {
    console.error(`Already running: ${busy.join(", ")}.\nStop the background copy first with: node scripts/dev.mjs stop`);
    process.exit(1);
  }
  fs.mkdirSync(LOGS, { recursive: true });
  const children = new Map();
  let stopping = false;

  const stopAll = (code) => {
    if (stopping) return;
    stopping = true;
    console.log("\nStopping…");
    for (const child of children.values()) if (child.exitCode === null && child.pid) killTree(child.pid);
    setTimeout(() => process.exit(code), 500);
  };
  process.on("SIGINT", () => stopAll(0));
  process.on("SIGTERM", () => stopAll(0));
  process.on("SIGHUP", () => stopAll(0)); // the terminal was closed
  if (win) process.on("SIGBREAK", () => stopAll(0)); // Ctrl+Break

  for (const n of names) {
    const s = services[n];
    const log = fs.createWriteStream(path.join(LOGS, `${n}.log`), { flags: "a" });
    // Not detached: the service belongs to this terminal, opens no window, and stops with it.
    const child = spawn(s.cmd, s.args, { cwd: s.cwd, env: envFor(s), stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    children.set(n, child);
    for (const stream of [child.stdout, child.stderr]) {
      readline.createInterface({ input: stream }).on("line", (line) => {
        console.log(`${tag(n)} ${line}`);
        log.write(line + "\n");
      });
    }
    child.on("exit", async (code) => {
      // Ctrl+C reaches the services and this script together; give our own Ctrl+C handler a moment before calling it a crash.
      await sleep(500);
      if (stopping) return;
      console.log(`${tag(n)} stopped unexpectedly (exit code ${code}). Stopping the others; see the lines above.`);
      stopAll(1);
    });
  }

  // Say once when everything answers its health check.
  const pending = new Set(names);
  for (let i = 0; i < 120 && pending.size && !stopping; i++) {
    await sleep(1000);
    for (const n of [...pending]) if (await up(services[n])) pending.delete(n);
  }
  if (stopping) return;
  if (pending.size) console.log(`\nStill not answering after 2 minutes: ${[...pending].join(", ")}.`);
  else {
    const links = names.filter((n) => services[n].url).map((n) => `  ${n.padEnd(8)} ${services[n].url}`);
    const signIn = names.includes("studio") ? `\nStudio sign-in: ${process.env.ADMIN_EMAIL ?? "admin@elearn.local"} (password: ADMIN_PASSWORD, or elearn-admin locally)` : "";
    console.log(`\nReady: ${names.join(", ")}.${links.length ? "\n" + links.join("\n") : ""}${signIn}\nPress Ctrl+C to stop.\n`);
  }
}

// ---------------------------------------------------------------- background

async function start(names) {
  checkInstalled(names);
  fs.mkdirSync(LOGS, { recursive: true });
  const pids = readPids();
  for (const n of names) {
    const s = services[n];
    if (await up(s)) { console.log(`${n.padEnd(14)} already up on :${s.port}`); continue; }
    const logFile = path.join(LOGS, `${n}.log`);
    let child;
    if (win) {
      // A background service must outlive this script, so it must be detached (Node kills non-detached children when it
      // exits). But a detached process has no console, and every console program it starts (the venv python launcher starts
      // the real python) would then open its own window. So a detached keeper (this script, no console, no window) starts the
      // service with piped output, which gives the service a hidden console of its own, and copies the output to the log.
      child = spawn(node, [fileURLToPath(import.meta.url), "__keep", n], { cwd: ROOT, env: process.env, stdio: "ignore", detached: true, windowsHide: true });
    } else {
      const out = fs.openSync(logFile, "a");
      child = spawn(s.cmd, s.args, { cwd: s.cwd, env: envFor(s), stdio: ["ignore", out, out], detached: true });
    }
    child.unref();
    pids[n] = { wrapper: child.pid }; writePids(pids);
    let ok = false;
    for (let i = 0; i < 90 && !ok; i++) { await sleep(1000); ok = await up(s); if (!alive(child.pid) && !ok) break; }
    if (ok) pids[n].listener = pidOnPort(s.port);
    writePids(pids);
    console.log(`${n.padEnd(14)} ${ok ? "up" : "FAILED (see .run/logs/" + n + ".log)"} on :${s.port}`);
    if (!ok) process.exitCode = 1;
  }
  if (process.exitCode !== 1) console.log("Running in the background (logs in .run/logs/). Stop with: node scripts/dev.mjs stop");
}

/** Windows background keeper: runs one service with a hidden console, appends its output to the log, exits with it. */
function keep(n) {
  const s = services[n];
  const log = fs.createWriteStream(path.join(LOGS, `${n}.log`), { flags: "a" });
  const child = spawn(s.cmd, s.args, { cwd: s.cwd, env: envFor(s), stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  child.stdout.pipe(log, { end: false });
  child.stderr.pipe(log, { end: false });
  child.on("exit", (code) => log.end(() => process.exit(code ?? 1)));
}

function pidOnPort(port) {
  if (win) {
    const out = spawnSync("netstat", ["-ano", "-p", "tcp"], { encoding: "utf8", windowsHide: true }).stdout ?? "";
    for (const line of out.split("\n")) {
      const m = line.trim().split(/\s+/);
      if (m[3] === "LISTENING" && m[1].endsWith(":" + port)) return Number(m[4]);
    }
    return null;
  }
  const out = spawnSync("lsof", ["-t", "-i", `tcp:${port}`, "-sTCP:LISTEN"], { encoding: "utf8" }).stdout ?? "";
  return Number(out.split("\n")[0]) || null;
}

function killTree(pid) {
  if (win) spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
  else { try { process.kill(-pid, "SIGTERM"); } catch { try { process.kill(pid, "SIGTERM"); } catch { /* gone */ } } }
}

function stop(names) {
  const pids = readPids();
  for (const n of [...names].reverse()) {
    const rec = pids[n];
    if (rec) {
      // Only processes this script started are touched: the recorded wrapper and the listener it opened on the service port.
      const targets = [rec.wrapper, rec.listener].filter((p) => p && alive(p));
      for (const p of targets) killTree(p);
      console.log(`${n.padEnd(14)} stopped (pid ${targets.join(", ") || "already gone"})`);
    }
    delete pids[n];
  }
  writePids(pids);
}

// ---------------------------------------------------------------- main

const USAGE = "usage: node scripts/dev.mjs backend|frontend|all   or   start|stop|status|logs [service...]";
const [cmd = "status", ...rest] = process.argv.slice(2);
if (groups[cmd]) {
  await runHere(groups[cmd]);
} else if (cmd === "__keep") {
  keep(rest[0]);
} else {
  const names = rest.length ? rest : order;
  for (const n of names) if (!services[n]) { console.error(`unknown service ${n}; known: ${order.join(", ")}`); process.exit(2); }
  if (cmd === "start") await start(names);
  else if (cmd === "stop") stop(names);
  else if (cmd === "status") for (const n of order) console.log(n.padEnd(14), (await up(services[n])) ? "up  " : "down", `:${services[n].port}`);
  else if (cmd === "logs") process.stdout.write(fs.readFileSync(path.join(LOGS, `${names[0]}.log`), "utf8").split("\n").slice(-60).join("\n"));
  else { console.error(USAGE); process.exit(2); }
}
