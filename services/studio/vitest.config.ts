import path from "node:path";
import { defineConfig } from "vitest/config";
import dotenv from "dotenv";

dotenv.config({ path: ".env" });
process.env.STUDIO_DB_DIR = "memory";
// Cheaper password hashing in tests (production uses OWASP's N=2^17).
process.env.SCRYPT_LOG_N = "10";
delete process.env.DATABASE_URL;
// Never real email from a test run, whatever .env says.
process.env.SMTP_HOST = process.env.SMTP_USER = process.env.SMTP_PASS = "";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
