import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_MATERIALS, DEFAULT_PRICE_LIST, type MaterialAssumptions, type PriceList } from "@picketline/core";
import { createApp } from "./app";
import { loadConfig } from "./config";
import { migrate, pgDb, pgliteDb, type Db } from "./db";
import { createStore } from "./store";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const config = loadConfig(process.env);

async function openDatabase(): Promise<Db> {
  if (config.databaseUrl) {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 5, idleTimeoutMillis: 30_000 });
    // A serverless database drops idle connections; do not let that crash the process.
    pool.on("error", (err) => console.error("database connection error:", err.message));
    return pgDb(pool);
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = join(root, ".data", "pglite");
  mkdirSync(dir, { recursive: true });
  console.log(`No DATABASE_URL: using a local database in ${dir}`);
  return pgliteDb(new PGlite(dir));
}

/** Optional git-ignored overrides: real prices, materials, logo. */
function readLocalJson<T>(file: string, fallback: T): T {
  const path = join(root, file);
  return existsSync(path) ? { ...fallback, ...(JSON.parse(readFileSync(path, "utf8")) as Partial<T>) } : fallback;
}

const prices = readLocalJson<PriceList>("prices.local.json", DEFAULT_PRICE_LIST);
const materials = readLocalJson<MaterialAssumptions>("materials.local.json", DEFAULT_MATERIALS);
const logoPath = process.env.BRAND_LOGO_PATH ?? join(root, "branding.local", "logo.png");
// Branding: environment variables win, then the git-ignored branding.local/branding.json.
const localBranding = process.env.BRAND_NAME ? {} : readLocalJson<Partial<typeof config.branding>>("branding.local/branding.json", {});
const branding = {
  ...config.branding,
  ...localBranding,
  logoPng: existsSync(logoPath) ? readFileSync(logoPath) : undefined,
};

const db = await openDatabase();
await migrate(db);

const app = createApp({
  store: createStore(db),
  prices,
  materials,
  branding,
  auth: config.auth,
  secureCookies: config.production,
  webDist: join(root, "apps", "web", "dist"),
});

const server = app.listen(config.port, () => {
  console.log(`${branding.businessName} quote tool listening on port ${config.port}`);
  if (!config.production && !process.env.APP_PASSWORD) {
    console.log('Local login password: "picketline-dev" (set APP_PASSWORD to change it)');
  }
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close(() => {
      void db.close().finally(() => process.exit(0));
    });
  });
}
