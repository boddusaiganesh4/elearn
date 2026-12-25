import { defineConfig } from "@playwright/test";

import path from "node:path";
import fs from "node:fs";

// The monorepo root holds contracts/ and tools/stubs.py. Python comes from the root .venv when present.
const shared = process.env.ALP_SHARED ?? path.resolve(process.cwd(), "../..");
const venvPy = path.join(shared, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const python = fs.existsSync(venvPy) ? `"${venvPy}"` : "python3";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  workers: 1,
  retries: 0,
  // On GitHub a failed test is also named on the run page, which anyone can read; the full log needs a sign-in.
  reporter: process.env.CI ? [["list"], ["github"]] : [["list"]],
  use: { baseURL: "http://localhost:5105", viewport: { width: 1280, height: 900 }, serviceWorkers: "block" },
  webServer: [
    { command: `${python} "${shared}/tools/stubs.py" registry --pack-version 1 --layout class`, url: "http://localhost:8103/v1/health", reuseExistingServer: false },
    { command: `${python} "${shared}/tools/stubs.py" registry --pack-version 2 --port 8113 --layout class`, url: "http://localhost:8113/v1/health", reuseExistingServer: false },
    // Version 3 has the book's pages.
    { command: `${python} "${shared}/tools/stubs.py" registry --pack-version 3 --port 8123 --layout class`, url: "http://localhost:8123/v1/health", reuseExistingServer: false },
    // Version 4 can also be read in English.
    { command: `${python} "${shared}/tools/stubs.py" registry --pack-version 4 --port 8133 --layout class`, url: "http://localhost:8133/v1/health", reuseExistingServer: false },
    // Version 5 has an audio lesson.
    { command: `${python} "${shared}/tools/stubs.py" registry --pack-version 5 --port 8143 --layout class`, url: "http://localhost:8143/v1/health", reuseExistingServer: false },
    { command: `${python} "${shared}/tools/stubs.py" tutor`, url: "http://localhost:8104/v1/health", reuseExistingServer: false },
    { command: `${python} "${shared}/tools/stubs.py" studio-public`, url: "http://localhost:8102/v1/health", reuseExistingServer: false },
    { command: "npx vite preview --port 5105 --strictPort --host 127.0.0.1", url: "http://localhost:5105", reuseExistingServer: true },
  ],
});
