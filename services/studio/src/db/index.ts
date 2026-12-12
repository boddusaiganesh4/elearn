import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

/**
 * Storage. Default: an embedded Postgres (PGlite) kept in DATA_DIR, so no database server is needed.
 * Set DATABASE_URL=postgres://... to use a real PostgreSQL server instead. The schema is applied at start-up.
 */
const migrationsFolder = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "drizzle");
const databaseUrl = process.env.DATABASE_URL;

function openEmbedded() {
  const dir = process.env.STUDIO_DB_DIR ?? path.join(process.env.DATA_DIR ?? "./data/studio", "pgdata");
  // `next build` imports routes in parallel workers: give each its own throw-away in-memory database.
  const memory = dir === "memory" || process.env.NEXT_PHASE === "phase-production-build";
  if (!memory) fs.mkdirSync(path.resolve(dir), { recursive: true });
  const client = new PGlite(memory ? undefined : path.resolve(dir));
  return { client, db: drizzlePglite(client) };
}

const globalForDb = globalThis as typeof globalThis & { __alpStudioDb?: ReturnType<typeof init> };

async function init() {
  if (databaseUrl) {
    const pool = new Pool({ connectionString: databaseUrl });
    const db = drizzlePg(pool);
    await migratePg(db, { migrationsFolder });
    return { db: db as unknown as ReturnType<typeof drizzlePglite>, close: () => pool.end() };
  }
  const { client, db } = openEmbedded();
  await migratePglite(db, { migrationsFolder });
  return { db, close: () => client.close() };
}

// One per process, in production too: Next bundles the start-up hook (the job poller) apart from the routes, and two
// embedded databases on one folder do not see each other's writes and can damage it.
const opened = await (globalForDb.__alpStudioDb ??= init());

export const db = opened.db;
export const closeDb = opened.close;
export const usingEmbeddedDb = !databaseUrl;
