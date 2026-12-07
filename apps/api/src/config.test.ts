import { describe, expect, it } from "vitest";
import { loadConfig } from "./config";

const prod = {
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://u:p@host/db?sslmode=require",
  APP_PASSWORD: "a-long-enough-password",
  SESSION_SECRET: "0123456789abcdef0123456789abcdef",
};

describe("loadConfig", () => {
  it("reads a complete production environment", () => {
    const c = loadConfig({ ...prod, PORT: "10000" });
    expect(c).toMatchObject({
      production: true,
      port: 10000,
      databaseUrl: prod.DATABASE_URL,
      auth: { password: prod.APP_PASSWORD, secret: prod.SESSION_SECRET },
    });
  });

  it.each(["DATABASE_URL", "APP_PASSWORD", "SESSION_SECRET"] as const)(
    "refuses to start in production without %s",
    (name) => {
      const env: Record<string, string> = { ...prod };
      delete env[name];
      expect(() => loadConfig(env)).toThrow(new RegExp(name));
    },
  );

  it("refuses a short password in production", () => {
    expect(() => loadConfig({ ...prod, APP_PASSWORD: "short" })).toThrow(/APP_PASSWORD/);
  });

  it("refuses a short session secret in production", () => {
    expect(() => loadConfig({ ...prod, SESSION_SECRET: "abc" })).toThrow(/SESSION_SECRET/);
  });

  it("runs locally with no settings at all, using a local database", () => {
    const c = loadConfig({});
    expect(c.production).toBe(false);
    expect(c.databaseUrl).toBeUndefined();
    expect(c.port).toBe(3000);
    expect(c.auth.password.length).toBeGreaterThan(0);
  });

  it("takes the business name, tagline and contact lines from the environment", () => {
    const c = loadConfig({ BRAND_NAME: "Acme Fences", BRAND_TAGLINE: "Tidy lines", BRAND_CONTACT: "555-0100 | hello@example.com" });
    expect(c.branding).toMatchObject({
      businessName: "Acme Fences",
      tagline: "Tidy lines",
      contactLines: ["555-0100", "hello@example.com"],
    });
  });

  it("falls back to the neutral demo name", () => {
    expect(loadConfig({}).branding.businessName).toBe("Picketline (demo)");
  });
});
