import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import { drizzle as drizzleNodePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { sql } from "drizzle-orm";
import { getConfig, getWorkspaceRoot } from "@tango/config";
import { BUNDLED_SCHEMA_MIGRATIONS } from "./bundled-migrations";
import * as schema from "./schema";

export type TangoDb = PgliteDatabase<typeof schema> | NodePgDatabase<typeof schema>;

function resolveModuleDir(): string | null {
  try {
    if (
      typeof import.meta !== "undefined" &&
      typeof import.meta.url === "string" &&
      import.meta.url.startsWith("file:")
    ) {
      return path.dirname(fileURLToPath(import.meta.url));
    }
  } catch {
    // Bundled server environments may rewrite import.meta.url
  }
  return null;
}

function resolveMigrationsDir(): string | null {
  const moduleDir = resolveModuleDir();
  if (moduleDir) {
    const localDir = path.join(moduleDir, "migrations");
    if (fs.existsSync(localDir)) {
      return localDir;
    }
  }
  const workspaceDir = path.join(
    getWorkspaceRoot(),
    "packages",
    "db",
    "src",
    "migrations"
  );
  if (fs.existsSync(workspaceDir)) {
    return workspaceDir;
  }
  return null;
}

declare global {
  // eslint-disable-next-line no-var
  var __tangoDbInstance: TangoDb | undefined;
  // eslint-disable-next-line no-var
  var __tangoDbInitPromise: Promise<TangoDb> | undefined;
}

/**
 * Splits a PostgreSQL migration file into executable SQL statements while
 * respecting single-quoted strings ('...'), dollar-quoted blocks ($$...$$ or $tag$...$tag$),
 * and `--` line comments.
 */
export function splitSqlStatementsRespectingDollarQuotes(sqlText: string): string[] {
  const statements: string[] = [];
  let current = "";
  let inSingleQuote = false;
  let dollarQuoteTag: string | null = null;
  let i = 0;

  while (i < sqlText.length) {
    const ch = sqlText[i]!;
    const next = sqlText[i + 1];

    // Line comment outside quotes
    if (!inSingleQuote && dollarQuoteTag === null && ch === "-" && next === "-") {
      while (i < sqlText.length && sqlText[i] !== "\n") {
        i += 1;
      }
      current += "\n";
      i += 1;
      continue;
    }

    // Single-quoted literal
    if (dollarQuoteTag === null && ch === "'") {
      current += ch;
      if (inSingleQuote && next === "'") {
        current += "'";
        i += 2;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      i += 1;
      continue;
    }

    // Dollar-quoted block ($$ or $tag$)
    if (!inSingleQuote && ch === "$") {
      const rest = sqlText.slice(i);
      const match = rest.match(/^\$[A-Za-z0-9_]*\$/);
      if (match) {
        const tag = match[0];
        current += tag;
        if (dollarQuoteTag === null) {
          dollarQuoteTag = tag;
        } else if (dollarQuoteTag === tag) {
          dollarQuoteTag = null;
        }
        i += tag.length;
        continue;
      }
    }

    // Top-level statement terminator
    if (!inSingleQuote && dollarQuoteTag === null && ch === ";") {
      const trimmed = current.trim();
      if (trimmed.length > 0) {
        statements.push(trimmed);
      }
      current = "";
      i += 1;
      continue;
    }

    current += ch;
    i += 1;
  }

  const trailing = current.trim();
  if (trailing.length > 0) {
    statements.push(trailing);
  }
  return statements;
}

export async function backfillStage1RecordsForStage2(db: TangoDb): Promise<void> {
  // 1. Ensure singleton platform_controls row exists
  await db.execute(sql`
    INSERT INTO platform_controls (
      id,
      emergency_stop_active,
      ai_kill_switch_active,
      live_cohort_user_ids_json,
      live_max_per_tx_cents,
      live_max_aggregate_cents
    )
    VALUES ('global', FALSE, FALSE, '[]'::jsonb, 0, 0)
    ON CONFLICT (id) DO NOTHING
  `);

  // 2. Backfill Stage 1 verified users into kyc_verifications idempotently
  await db.execute(sql`
    INSERT INTO kyc_verifications (
      id,
      user_id,
      provider_name,
      provider_account_id,
      status,
      requirements_json,
      reason_codes_json,
      can_accept_funding,
      can_receive_payout,
      legal_hold,
      verified_at
    )
    SELECT
      'kyc_backfill_' || u.id,
      u.id,
      'simulated',
      COALESCE(u.psp_account_id, 'sim_acct_' || u.id),
      'VERIFIED',
      '[]'::jsonb,
      '[]'::jsonb,
      TRUE,
      TRUE,
      FALSE,
      NOW()
    FROM users u
    WHERE u.kyc_status = 'VERIFIED'
      AND NOT EXISTS (
        SELECT 1 FROM kyc_verifications kv WHERE kv.user_id = u.id
      )
  `);
}

export async function applySchemaMigrations(db: TangoDb): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      checksum TEXT NOT NULL,
      applied_at TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `);

  const migrationsDir = resolveMigrationsDir();
  const migrationEntries: ReadonlyArray<{ version: string; sql: string }> =
    migrationsDir
      ? fs
          .readdirSync(migrationsDir)
          .filter((file) => file.endsWith(".sql"))
          .sort((a, b) => a.localeCompare(b))
          .map((filename) => ({
            version: filename.replace(/\.sql$/, ""),
            sql: fs.readFileSync(path.join(migrationsDir, filename), "utf8"),
          }))
      : BUNDLED_SCHEMA_MIGRATIONS;

  for (const entry of migrationEntries) {
    const checksum = crypto
      .createHash("sha256")
      .update(entry.sql, "utf8")
      .digest("hex");
    const statements = splitSqlStatementsRespectingDollarQuotes(entry.sql);

    for (const stmt of statements) {
      await db.execute(sql.raw(stmt));
    }

    await db.execute(sql`
      INSERT INTO schema_migrations (version, checksum, applied_at)
      VALUES (${entry.version}, ${checksum}, NOW())
      ON CONFLICT (version) DO UPDATE SET checksum = EXCLUDED.checksum
    `);
  }

  await backfillStage1RecordsForStage2(db);
}

export async function createDatabaseConnection(
  customDatabaseUrl?: string
): Promise<TangoDb> {
  const cfg = getConfig();
  const dbUrl = customDatabaseUrl ?? cfg.DATABASE_URL;

  if (dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://")) {
    const pool = new pg.Pool({
      connectionString: dbUrl,
      max: cfg.DB_POOL_MAX,
      idleTimeoutMillis: cfg.DB_IDLE_TIMEOUT_MS,
      connectionTimeoutMillis: cfg.DB_CONNECT_TIMEOUT_MS,
      ssl:
        cfg.TANGO_ENV_TIER === "live_production"
          ? { rejectUnauthorized: true }
          : undefined,
    });
    const db = drizzleNodePg(pool, { schema });
    await applySchemaMigrations(db);
    return db;
  }

  if (dbUrl === "memory://" || dbUrl === "pglite://memory") {
    const pglite = new PGlite();
    const db = drizzlePglite(pglite, { schema });
    await applySchemaMigrations(db);
    return db;
  }

  const relPath = dbUrl.replace(/^pglite:\/\//, "");
  const root = getWorkspaceRoot();
  let fullDataDir = path.isAbsolute(relPath)
    ? relPath
    : path.resolve(root, relPath);

  try {
    fs.mkdirSync(path.dirname(fullDataDir), { recursive: true });
  } catch {
    fullDataDir = path.join(os.tmpdir(), "tango-pglite");
    fs.mkdirSync(path.dirname(fullDataDir), { recursive: true });
  }

  let pglite: PGlite;
  try {
    pglite = await PGlite.create(fullDataDir);
  } catch {
    // Recover from stale postmaster.pid after a serverless container recycle or read-only dir
    try {
      const stalePid = path.join(fullDataDir, "postmaster.pid");
      if (fs.existsSync(stalePid)) {
        fs.unlinkSync(stalePid);
      }
      pglite = await PGlite.create(fullDataDir);
    } catch {
      const isolatedTmpDir = path.join(
        os.tmpdir(),
        `tango-pglite-${process.pid}`
      );
      fs.mkdirSync(path.dirname(isolatedTmpDir), { recursive: true });
      pglite = await PGlite.create(isolatedTmpDir);
    }
  }

  const db = drizzlePglite(pglite, { schema });
  await applySchemaMigrations(db);
  return db;
}

export async function getDb(): Promise<TangoDb> {
  if (globalThis.__tangoDbInstance) {
    return globalThis.__tangoDbInstance;
  }
  if (!globalThis.__tangoDbInitPromise) {
    globalThis.__tangoDbInitPromise = createDatabaseConnection()
      .then((db) => {
        globalThis.__tangoDbInstance = db;
        return db;
      })
      .catch((err) => {
        globalThis.__tangoDbInitPromise = undefined;
        throw err;
      });
  }
  return globalThis.__tangoDbInitPromise;
}

export const getDatabase = getDb;
