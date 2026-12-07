import type { Branding } from "@picketline/pdf";

export interface Config {
  production: boolean;
  port: number;
  /** Postgres connection string. Absent locally: an on-disk PGlite database is used. */
  databaseUrl?: string;
  auth: { password: string; secret: string };
  branding: Branding;
}

const DEV_PASSWORD = "picketline-dev";
const DEV_SECRET = "dev-only-session-secret-not-for-production";

/** Reads settings from environment variables. Production must set every secret. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const production = env.NODE_ENV === "production";
  const get = (name: string) => env[name]?.trim() || undefined;

  const databaseUrl = get("DATABASE_URL");
  const password = get("APP_PASSWORD");
  const secret = get("SESSION_SECRET");

  if (production) {
    if (!databaseUrl) throw new Error("DATABASE_URL must be set in production.");
    if (!password || password.length < 12) throw new Error("APP_PASSWORD must be set to at least 12 characters in production.");
    if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be set to at least 32 characters in production.");
  }

  const contact = get("BRAND_CONTACT");
  return {
    production,
    port: Number(get("PORT") ?? 3000),
    databaseUrl,
    auth: { password: password ?? DEV_PASSWORD, secret: secret ?? DEV_SECRET },
    branding: {
      businessName: get("BRAND_NAME") ?? "Picketline (demo)",
      tagline: get("BRAND_TAGLINE"),
      contactLines: contact ? contact.split("|").map((l) => l.trim()).filter(Boolean) : undefined,
      accentHex: get("BRAND_ACCENT"),
    },
  };
}
