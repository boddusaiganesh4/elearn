import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    alias: { "@brand": new URL("../../contracts/brand.json", import.meta.url).pathname.replace(/^/([A-Za-z]:)/, "$1") },
    setupFiles: ["fake-indexeddb/auto"],
    include: ["src/tests/**/*.test.ts"],
    testTimeout: 20000,
  },
});
