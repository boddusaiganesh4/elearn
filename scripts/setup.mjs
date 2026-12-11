#!/usr/bin/env node
// One-command setup, no Docker: Python venv + dependencies, Node dependencies, builds.
//   node scripts/setup.mjs            full setup
//   node scripts/setup.mjs --skip-build
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const win = process.platform === "win32";
const venvPy = path.join(ROOT, ".venv", win ? "Scripts/python.exe" : "bin/python");
const npm = win ? "npm.cmd" : "npm";
const run = (cmd, args, cwd = ROOT) => {
  console.log(`\n> ${cmd} ${args.join(" ")}   (${path.relative(ROOT, cwd) || "."})`);
  const r = spawnSync(cmd, args, { cwd, stdio: "inherit", shell: win && cmd.endsWith(".cmd") });
  if (r.status !== 0) { console.error(`\nFAILED: ${cmd} ${args.join(" ")}`); process.exit(r.status ?? 1); }
};

const need = (cmd, args, hint) => {
  const r = spawnSync(cmd, args, { encoding: "utf8", shell: win && cmd.endsWith(".cmd") });
  if (r.status !== 0) { console.error(`Missing: ${hint}`); process.exit(1); }
  return (r.stdout || r.stderr).trim().split("\n")[0];
};
console.log(need("node", ["--version"], "Node 20+"), "|", need(win ? "python" : "python3", ["--version"], "Python 3.11+"), "|", need("ffmpeg", ["-version"], "ffmpeg on PATH (Opus encoding)").slice(0, 40));

if (!fs.existsSync(venvPy)) run(win ? "python" : "python3", ["-m", "venv", ".venv"]);
run(venvPy, ["-m", "pip", "install", "-q", "-U", "pip"]);
run(venvPy, ["-m", "pip", "install", "-q", "-r", "tools/requirements.txt"]);
// Install each Python service's dependencies (not the packages themselves: they all use the module name `app`
// and run from their own folder).
for (const svc of ["pipeline", "platform/registry", "platform/tutor-gateway"]) {
  const code = `import tomllib,sys,subprocess;d=tomllib.load(open('pyproject.toml','rb'))['project'];deps=d.get('dependencies',[])+d.get('optional-dependencies',{}).get('dev',[]);subprocess.check_call([sys.executable,'-m','pip','install','-q',*deps])`;
  run(venvPy, ["-c", code], path.join(ROOT, "services", svc));
}
run(venvPy, ["-m", "pip", "install", "-q", "-r", "services/platform/eval/requirements.txt"]);
run(venvPy, ["tools/make_sample_pdf.py"]);
for (const web of ["studio", "learner"]) run(npm, ["install", "--no-audit", "--no-fund"], path.join(ROOT, "services", web));
if (!process.argv.includes("--skip-build")) {
  run(npm, ["run", "build"], path.join(ROOT, "services", "studio"));
  run(npm, ["run", "build"], path.join(ROOT, "services", "learner"));
}
console.log("\nSetup complete.\n  run (two terminals): node scripts/dev.mjs backend   and   node scripts/dev.mjs frontend\n  or in the background: node scripts/dev.mjs start\n  check it works:    .venv/" + (win ? "Scripts/python" : "bin/python") + " scripts/e2e.py\n  stop:              node scripts/dev.mjs stop");
