import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";
import { DEFAULT_PRODUCTS, DEFAULT_STOCKISTS, slugify, todayIST } from "./portal-constants";
import { hashPassword } from "./auth";

declare global {
  var __medjuraPgPool: Pool | undefined;
  var __medjuraSchemaReady: Promise<void> | undefined;
  var __medjuraSchemaVersion: number | undefined;
}

const SCHEMA_VERSION = 3;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured.");
  }
  if (!globalThis.__medjuraPgPool) {
    const isLocal =
      connectionString.includes("localhost") ||
      connectionString.includes("127.0.0.1");
    globalThis.__medjuraPgPool = new Pool({
      connectionString,
      max: 10,
      ssl: isLocal ? false : { rejectUnauthorized: false },
    });
  }
  return globalThis.__medjuraPgPool;
}

async function initSchema(): Promise<void> {
  const pool = getPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS portal_users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'mr')),
      password_hash TEXT NOT NULL,
      since TEXT NOT NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS portal_doctors (
      id SERIAL PRIMARY KEY,
      emp_id TEXT NOT NULL REFERENCES portal_users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      doc_no TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL,
      spec TEXT NOT NULL DEFAULT '',
      cls TEXT NOT NULL DEFAULT '',
      mobile TEXT NOT NULL DEFAULT '',
      bday TEXT NOT NULL DEFAULT '',
      anniv TEXT NOT NULL DEFAULT '',
      hanniv TEXT NOT NULL DEFAULT '',
      p1 TEXT NOT NULL DEFAULT '',
      p2 TEXT NOT NULL DEFAULT '',
      p3 TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_portal_doctors_emp ON portal_doctors(emp_id, sort_order);

    CREATE TABLE IF NOT EXISTS portal_reports (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK (type IN ('visit', 'leave')),
      date TEXT NOT NULL,
      emp_id TEXT NOT NULL REFERENCES portal_users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      emp_name TEXT NOT NULL,
      doc_no TEXT NOT NULL DEFAULT '',
      doc_name TEXT NOT NULL,
      spec TEXT NOT NULL DEFAULT '',
      cls TEXT NOT NULL DEFAULT '',
      products JSONB NOT NULL DEFAULT '[]'::jsonb,
      samples JSONB NOT NULL DEFAULT '{}'::jsonb,
      order_value NUMERIC(12, 2) NOT NULL DEFAULT 0,
      remark TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_portal_reports_emp_date ON portal_reports(emp_id, date DESC);
    CREATE INDEX IF NOT EXISTS idx_portal_reports_date ON portal_reports(date DESC);

    CREATE TABLE IF NOT EXISTS portal_products (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      pack TEXT NOT NULL DEFAULT '',
      pts NUMERIC(10, 2) NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS portal_stockists (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS portal_ssheet (
      month TEXT PRIMARY KEY,
      prod_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
      parties_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
      entries JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS portal_calendar_events (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      date TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL REFERENCES portal_users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_portal_calendar_events_date
      ON portal_calendar_events(date, created_at);

    CREATE TABLE IF NOT EXISTS portal_expense_statements (
      user_id TEXT NOT NULL REFERENCES portal_users(id) ON DELETE CASCADE ON UPDATE CASCADE,
      month TEXT NOT NULL,
      statement JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (user_id, month)
    );
    CREATE INDEX IF NOT EXISTS idx_portal_expense_statements_month
      ON portal_expense_statements(month, user_id);
  `);

  const prodCount = await pool.query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM portal_products");
  if (Number(prodCount.rows[0]?.cnt || 0) === 0) {
    for (let i = 0; i < DEFAULT_PRODUCTS.length; i++) {
      const p = DEFAULT_PRODUCTS[i];
      await pool.query(
        "INSERT INTO portal_products (name, pack, pts, sort_order) VALUES ($1, $2, $3, $4) ON CONFLICT (name) DO NOTHING",
        [p.name, p.pack, p.pts, i]
      );
    }
  }

  const partyCount = await pool.query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM portal_stockists");
  if (Number(partyCount.rows[0]?.cnt || 0) === 0) {
    for (let i = 0; i < DEFAULT_STOCKISTS.length; i++) {
      const name = DEFAULT_STOCKISTS[i];
      await pool.query(
        "INSERT INTO portal_stockists (name, slug, sort_order) VALUES ($1, $2, $3) ON CONFLICT (name) DO NOTHING",
        [name, slugify(name), i]
      );
    }
  }

  const envAdminId = process.env.PORTAL_ADMIN_ID?.trim();
  const envAdminPass = process.env.PORTAL_ADMIN_PASSWORD?.trim();
  const envAdminName = process.env.PORTAL_ADMIN_NAME?.trim() || "Admin";
  if (envAdminId && envAdminPass && envAdminPass.length >= 4) {
    const adminCount = await pool.query<{ cnt: string }>(
      "SELECT COUNT(*)::text AS cnt FROM portal_users WHERE role = 'admin'"
    );
    if (Number(adminCount.rows[0]?.cnt || 0) === 0) {
      const hash = await hashPassword(envAdminPass);
      await pool.query(
        `INSERT INTO portal_users (id, name, role, password_hash, since)
         VALUES ($1, $2, 'admin', $3, $4)
         ON CONFLICT (id) DO NOTHING`,
        [envAdminId, envAdminName, hash, todayIST()]
      );
    }
  }
}

export async function ensureSchema(): Promise<void> {
  if (!globalThis.__medjuraSchemaReady || globalThis.__medjuraSchemaVersion !== SCHEMA_VERSION) {
    globalThis.__medjuraSchemaVersion = SCHEMA_VERSION;
    globalThis.__medjuraSchemaReady = initSchema().catch((err) => {
      globalThis.__medjuraSchemaReady = undefined;
      globalThis.__medjuraSchemaVersion = undefined;
      throw err;
    });
  }
  await globalThis.__medjuraSchemaReady;
}

export async function dbQuery<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  await ensureSchema();
  return getPool().query<T>(text, params);
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
