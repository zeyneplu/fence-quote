import type { Api } from "./api";

export const UNAUTHORIZED_EVENT = "fq:unauthorized";

async function call(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
  });
  if (res.status === 401 && path !== "/api/login" && path !== "/api/session") {
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  return res;
}

async function json<T>(path: string): Promise<T> {
  const res = await call(path);
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return (await res.json()) as T;
}

/** The real server, over fetch. */
export const httpApi: Api = {
  branding: () => json("/api/branding"),
  hasSession: async () => (await call("/api/session")).ok,
  async login(password) {
    const res = await call("/api/login", { method: "POST", body: JSON.stringify({ password }) });
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, message: body.error ?? "Could not log in." };
  },
  async logout() {
    await call("/api/logout", { method: "POST" });
  },
  config: () => json("/api/config"),
  async saveQuote(body) {
    const res = await call("/api/quotes", { method: "POST", body: JSON.stringify(body) });
    if (res.status === 201) return { ok: true, saved: await res.json() };
    if (res.status === 400) return { ok: false, errors: ((await res.json()) as { errors: Record<string, string> }).errors };
    throw new Error(`Save failed (${res.status})`);
  },
  customers: async () => (await json<{ customers: never[] }>("/api/customers")).customers,
  customer: (id) => json(`/api/customers/${id}`),
};
