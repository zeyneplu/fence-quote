import type { PGlite } from "@electric-sql/pglite";
import type { Pool } from "pg";

/** The small slice of a Postgres client the app needs. */
export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const noNesting = (): never => {
  throw new Error("nested transactions are not supported");
};

/** Real Postgres (Neon in production) through a node-postgres pool. */
export function pgDb(pool: Pool): Db {
  return {
    query: async (sql, params) => ({ rows: (await pool.query(sql, params)).rows }),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await fn({
          query: async (sql, params) => ({ rows: (await client.query(sql, params)).rows }),
          transaction: noNesting,
          close: async () => {},
        });
        await client.query("COMMIT");
        return result;
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

/** In-process Postgres (PGlite) for tests and zero-setup local runs. */
export function pgliteDb(lite: PGlite): Db {
  return {
    query: async (sql, params) => ({ rows: (await lite.query(sql, params)).rows as never[] }),
    transaction: (fn) =>
      lite.transaction((tx) =>
        fn({
          query: async (sql, params) => ({ rows: (await tx.query(sql, params)).rows as never[] }),
          transaction: noNesting,
          close: async () => {},
        }),
      ),
    close: () => lite.close(),
  };
}

/** Creates the tables if they are missing. Safe to run on every start. */
export async function migrate(db: Db): Promise<void> {
  await db.query(`
    CREATE TABLE IF NOT EXISTS customers (
      id              SERIAL PRIMARY KEY,
      name            TEXT NOT NULL,
      email           TEXT NOT NULL DEFAULT '',
      phone           TEXT NOT NULL DEFAULT '',
      phone_digits    TEXT NOT NULL DEFAULT '',
      address_line    TEXT NOT NULL,
      city            TEXT NOT NULL,
      state           TEXT NOT NULL,
      zip             TEXT NOT NULL,
      contact_consent BOOLEAN NOT NULL DEFAULT FALSE,
      notes           TEXT NOT NULL DEFAULT '',
      created_at      TIMESTAMPTZ NOT NULL,
      updated_at      TIMESTAMPTZ NOT NULL
    )`);
  await db.query(`
    CREATE TABLE IF NOT EXISTS quotes (
      id          SERIAL PRIMARY KEY,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      issued_on   TEXT NOT NULL,
      valid_days  INTEGER NOT NULL,
      job         JSONB NOT NULL,
      quote       JSONB NOT NULL,
      total_cents INTEGER NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL
    )`);
  await db.query(`CREATE INDEX IF NOT EXISTS quotes_customer_idx ON quotes(customer_id)`);
  await db.query(`CREATE INDEX IF NOT EXISTS customers_email_idx ON customers(email)`);
  await db.query(`CREATE INDEX IF NOT EXISTS customers_phone_idx ON customers(phone_digits)`);
}
