import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "fq_session";
export const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const LOCK_AFTER = 5;
const LOCK_MS = 15 * 60 * 1000;

const sign = (secret: string, payload: string): string =>
  createHmac("sha256", secret).update(payload).digest("base64url");

const sameBytes = (a: string, b: string): boolean => {
  // Hash first so the comparison is constant-time whatever the lengths.
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
};

export const passwordMatches = (given: unknown, expected: string): boolean =>
  typeof given === "string" && sameBytes(given, expected);

/** Token format: "<expiry ms>.<HMAC of expiry>". */
export function issueToken(secret: string, now: number): string {
  const exp = String(now + SESSION_MS);
  return `${exp}.${sign(secret, exp)}`;
}

export function tokenIsValid(token: string | undefined, secret: string, now: number): boolean {
  if (!token) return false;
  const dot = token.indexOf(".");
  if (dot < 1) return false;
  const exp = token.slice(0, dot);
  if (!/^\d+$/.test(exp) || !sameBytes(token.slice(dot + 1), sign(secret, exp))) return false;
  return Number(exp) > now;
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
}

/** Counts wrong passwords per client and locks them out for a while. */
export function createLoginLimiter() {
  const failures = new Map<string, { count: number; until: number }>();
  return {
    isLocked(key: string, now: number): boolean {
      const f = failures.get(key);
      if (!f) return false;
      if (f.until <= now) {
        failures.delete(key);
        return false;
      }
      return f.count >= LOCK_AFTER;
    },
    recordFailure(key: string, now: number): void {
      const f = failures.get(key);
      const count = f && f.until > now ? f.count + 1 : 1;
      failures.set(key, { count, until: now + LOCK_MS });
      if (failures.size > 10_000) failures.clear(); // bound memory under a flood
    },
    reset(key: string): void {
      failures.delete(key);
    },
  };
}
