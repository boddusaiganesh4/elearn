#!/usr/bin/env node
// Process manager for the six local services (no Docker).
//   node scripts/dev.mjs start [service...]   start (default: all), wait for /health
//   node scripts/dev.mjs stop  [service...]   stop only the processes this script started
//   node scripts/dev.mjs status
//   node scripts/dev.mjs logs <service>
// Services start with LLM_PROVIDER=fake unless the environment says otherwise.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RUN = path.join(ROOT, ".run");
const LOGS = path.join(RUN, "logs");
const PIDS = path.join(RUN, "pids.json");
const win = process.platform === "win32";
const py = path.join(ROOT, ".venv", win ? "Scripts/python.exe" : "bin/python");
const npm = win ? "npm.cmd" : "npm";
const S = (p) => path.join(ROOT, "services", p);

const common = {
  LLM_PROVIDER: process.env.LLM_PROVIDER ?? "fake",
  STUDIO_TOKEN: process.env.STUDIO_TOKEN ?? "dev-studio-token",
  REGISTRY_ADMIN_TOKEN: process.env.REGISTRY_ADMIN_TOKEN ?? "dev-registry-admin",
  SERVICE_TOKEN: process.env.SERVICE_TOKEN ?? "dev-service-token",
  CORS_ORIGINS: "http://localhost:5102,http://localhost:5105,http://127.0.0.1:5105",
  PYTHONUTF8: "1",
};

const services = {
  registry: { port: 8103, cwd: S("platform/registry"), cmd: py, args: ["-m", "app"], health: "/v1/health", env: { PORT: "8103", DATA_DIR: path.join(ROOT, "data", "registry") } },
  "tutor-gateway": { port: 8104, cwd: S("platform/tutor-gateway"), cmd: py, args: ["-m", "app"], health: "/v1/health", env: { PORT: "8104", REGISTRY_URL: "http://localhost:8103" } },
  pipeline: { port: 8101, cwd: S("pipeline"), cmd: py, args: ["-m", "uvicorn", "app.main:app", "--port", "8101"], health: "/v1/health", env: { PORT: "8101", DATA_DIR: path.join(ROOT, "data", "pipeline") } },
  studio: { port: 8102, cwd: S("studio"), cmd: npm, args: ["run", "start"], health: "/v1/health", env: { PORT: "8102", DATA_DIR: path.join(ROOT, "data", "studio"), REGISTRY_URL: "http://localhost:8103", PIPELINE_URL: "http://localhost:8101" } },
  learner: { port: 5105, cwd: S("learner"), cmd: npm, args: ["run", "preview", "--", "--port", "5105", "--strictPort", "--host", "127.0.0.1"], health: "/", env: {} },
};
const order = ["registry", "tutor-gateway", "pipeline", "studio", "learner"];

const readPids = () => (fs.existsSync(PIDS) ? JSON.parse(fs.readFileSync(PIDS, "utf8")) : {});
const writePids = (p) => { fs.mkdirSync(RUN, { recursive: true }); fs.writeFileSync(PIDS, JSON.stringify(p, null, 2)); };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const up = async (s) => { try { return (await fetch(`http://127.0.0.1:${s.port}${s.health}`, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };

async function start(names) {
  fs.mkdirSync(LOGS, { recursive: true });
  const pids = readPids();
  for (const n of names) {
    const s = services[n];
    if (await up(s)) { console.log(`${n.padEnd(14)} already up on :${s.port}`); continue; }
    const out = fs.openSync(path.join(LOGS, `${n}.log`), "a");
    const child = spawn(s.cmd, s.args, { cwd: s.cwd, env: { ...process.env, ...common, ...s.env }, stdio: ["ignore", out, out], detached: !win, windowsHide: true, shell: win && s.cmd.endsWith(".cmd") });
    child.unref();
    pids[n] = { wrapper: child.pid }; writePids(pids);
    let ok = false;
    for (let i = 0; i < 90 && !ok; i++) { await new Promise((r) => setTimeout(r, 1000)); ok = await up(s); if (!alive(child.pid) && !ok && !(win && s.cmd.endsWith('.cmd'))) break; }
    if (ok) pids[n].listener = pidOnPort(s.port);
    writePids(pids);
    console.log(`${n.padEnd(14)} ${ok ? "up" : "FAILED (see .run/logs/" + n + ".log)"} on :${s.port}`);
    if (!ok) process.exitCode = 1;
  }
}

function pidOnPort(port) {
  if (win) {
    const out = spawnSync("netstat", ["-ano", "-p", "tcp"], { encoding: "utf8" }).stdout ?? "";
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
  if (win) spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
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

const [cmd = "status", ...rest] = process.argv.slice(2);
const names = rest.length ? rest : order;
for (const n of names) if (!services[n]) { console.error(`unknown service ${n}; known: ${order.join(", ")}`); process.exit(2); }
if (cmd === "start") await start(names);
else if (cmd === "stop") stop(names);
else if (cmd === "status") for (const n of order) console.log(n.padEnd(14), (await up(services[n])) ? "up  " : "down", `:${services[n].port}`);
else if (cmd === "logs") process.stdout.write(fs.readFileSync(path.join(LOGS, `${names[0]}.log`), "utf8").split("\n").slice(-60).join("\n"));
else { console.error("usage: dev.mjs start|stop|status|logs [service...]"); process.exit(2); }
