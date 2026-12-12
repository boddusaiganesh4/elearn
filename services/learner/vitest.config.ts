import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const fromHere = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Use `npm test` (run-tests.mjs). Calling vitest directly from a lower-case Windows path ("d:\...") loads it twice and
// fails with "failed to find the runner".
export default defineConfig({
  test: {
    environment: "node",
    alias: { "@brand": fromHere("../../contracts/brand.json"), "@design": fromHere("../../design") },
    setupFiles: ["fake-indexeddb/auto"],
    include: ["src/tests/**/*.test.ts"],
    testTimeout: 20000,
  },
});
