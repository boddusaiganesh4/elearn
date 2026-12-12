import { describe, expect, it, vi } from "vitest";

// On its own file: resetting the module registry would disturb other tests in the same file.
describe("database", () => {
  it("two copies of the module in one production process get the same database", async () => {
    delete (globalThis as { __alpStudioDb?: unknown }).__alpStudioDb; // as at the start of a server process
    vi.stubEnv("NODE_ENV", "production");
    try {
      vi.resetModules();
      const one = await import("@/db");
      vi.resetModules();
      const two = await import("@/db");
      expect(two.db === one.db, "the second copy opened its own database").toBe(true); // a diff of two databases is too large to print
      await one.closeDb();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
