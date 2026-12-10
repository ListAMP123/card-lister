// Postgres connection. Set DATABASE_URL in Vercel (e.g. a Neon database from Vercel's Storage tab).
import postgres from "postgres";

const g = globalThis as unknown as { __fsSql?: postgres.Sql; __fsReady?: Promise<void> };

export function hasDb() {
  return Boolean(process.env.DATABASE_URL);
}

export function sql() {
  if (!g.__fsSql) {
    const url = process.env.DATABASE_URL!;
    const local = /localhost|127\.0\.0\.1/.test(url);
    g.__fsSql = postgres(url, { ssl: local ? false : "require", max: 3, idle_timeout: 20, prepare: false });
  }
  return g.__fsSql;
}

// Creates the tables the first time the app talks to a new database.
export function ready() {
  if (!g.__fsReady) {
    const db = sql();
    g.__fsReady = (async () => {
      await db`
        CREATE TABLE IF NOT EXISTS fs_users (
          id TEXT PRIMARY KEY,
          email TEXT UNIQUE NOT NULL,
          pass_hash TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await db`
        CREATE TABLE IF NOT EXISTS fs_cards (
          user_id TEXT NOT NULL REFERENCES fs_users(id) ON DELETE CASCADE,
          id TEXT NOT NULL,
          data JSONB NOT NULL,
          front TEXT NOT NULL DEFAULT '',
          back TEXT NOT NULL DEFAULT '',
          created_at BIGINT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (user_id, id)
        )`;
      await db`
        CREATE TABLE IF NOT EXISTS fs_subs (
          user_id TEXT PRIMARY KEY REFERENCES fs_users(id) ON DELETE CASCADE,
          customer_id TEXT,
          subscription_id TEXT,
          plan TEXT,
          status TEXT,
          period_end BIGINT,
          trial_end BIGINT,
          cancel_at_period_end BOOLEAN NOT NULL DEFAULT false,
          checked_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await db`
        CREATE TABLE IF NOT EXISTS fs_usage (
          user_id TEXT NOT NULL REFERENCES fs_users(id) ON DELETE CASCADE,
          month TEXT NOT NULL,
          scans INT NOT NULL DEFAULT 0,
          PRIMARY KEY (user_id, month)
        )`;
    })().catch((e) => {
      g.__fsReady = undefined;
      throw e;
    });
  }
  return g.__fsReady;
}
