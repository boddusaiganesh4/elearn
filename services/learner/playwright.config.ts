import { defineConfig } from "@playwright/test";

// Shared contract folders (tools/stubs.py lives there). Override with ALP_SHARED=/path/to/repo-root.
const shared = process.env.ALP_SHARED ?? "/tmp/easylearn";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:5105", viewport: { width: 1280, height: 900 }, serviceWorkers: "block" },
  webServer: [
    { command: `python3 ${shared}/tools/stubs.py registry --pack-version 1`, url: "http://localhost:8103/v1/health", reuseExistingServer: true },
    { command: `python3 ${shared}/tools/stubs.py registry --pack-version 2 --port 8113`, url: "http://localhost:8113/v1/health", reuseExistingServer: true },
    { command: `python3 ${shared}/tools/stubs.py tutor`, url: "http://localhost:8104/v1/health", reuseExistingServer: true },
    { command: `python3 ${shared}/tools/stubs.py studio-public`, url: "http://localhost:8102/v1/health", reuseExistingServer: true },
    { command: "npx vite preview --port 5105 --strictPort", url: "http://localhost:5105", reuseExistingServer: true },
  ],
});
