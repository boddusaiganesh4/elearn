import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const fromHere = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Run from a path with an upper-case drive letter on Windows (D:\...): with "d:\..." vitest can load itself twice
// and fail with "failed to find the runner".
export default defineConfig({
  test: {
    environment: "node",
    alias: { "@brand": fromHere("../../contracts/brand.json"), "@design": fromHere("../../design") },
    setupFiles: ["fake-indexeddb/auto"],
    include: ["src/tests/**/*.test.ts"],
    testTimeout: 20000,
  },
});
