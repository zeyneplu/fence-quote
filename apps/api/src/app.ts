import { existsSync } from "node:fs";
import { join } from "node:path";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import {
  calculateQuote,
  estimateJobCosts,
  formatCents,
  validateQuoteRequest,
  type MaterialAssumptions,
  type PriceList,
} from "@picketline/core";
import { renderQuotePdf, type Branding } from "@picketline/pdf";
import { SESSION_COOKIE, SESSION_MS, createLoginLimiter, issueToken, passwordMatches, readCookie, tokenIsValid } from "./auth";
import type { Store } from "./store";

export interface AppOptions {
  store: Store;
  prices: PriceList;
  materials: MaterialAssumptions;
  branding: Branding;
  auth: { password: string; secret: string };
  /** Set the Secure flag on the session cookie (true behind HTTPS). */
  secureCookies: boolean;
  /** Folder with the built web app; served when present. */
  webDist?: string;
  crewSize?: number;
  validDays?: number;
  now?: () => number;
}

const MAX_ID = 2_147_483_647;
const parseId = (raw: string | undefined): number | null => {
  if (!raw || !/^[1-9]\d{0,9}$/.test(raw)) return null;
  const n = Number(raw);
  return n <= MAX_ID ? n : null;
};

export function createApp(options: AppOptions): Express {
  const { store, prices, materials, branding, auth } = options;
  const now = options.now ?? Date.now;
  const crewSize = options.crewSize ?? 2;
  const validDays = options.validDays ?? 30;
  const limiter = createLoginLimiter();

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1); // one reverse proxy (the host's load balancer)

  app.use((_req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("X-Frame-Options", "DENY");
    res.set("Referrer-Policy", "same-origin");
    next();
  });

  const api = express.Router();
  api.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  api.use(express.json({ limit: "100kb" }));

  const cookie = (value: string, maxAgeMs: number) =>
    `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(maxAgeMs / 1000)}` +
    (options.secureCookies ? "; Secure" : "");

  api.get("/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Public: the login page shows who it belongs to.
  api.get("/branding", (_req, res) => {
    res.json({ businessName: branding.businessName, tagline: branding.tagline, hasLogo: Boolean(branding.logoPng) });
  });

  api.get("/branding/logo", (_req, res) => {
    if (!branding.logoPng) {
      res.status(404).json({ error: "No logo configured." });
      return;
    }
    res.set("Content-Type", "image/png");
    res.set("Cache-Control", "public, max-age=3600");
    res.send(branding.logoPng);
  });

  api.post("/login", (req, res) => {
    const who = req.ip ?? "unknown";
    if (limiter.isLocked(who, now())) {
      res.status(429).json({ error: "Too many wrong passwords. Try again in 15 minutes." });
      return;
    }
    if (!passwordMatches((req.body as { password?: unknown } | undefined)?.password, auth.password)) {
      limiter.recordFailure(who, now());
      res.status(401).json({ error: "Wrong password." });
      return;
    }
    limiter.reset(who);
    res.set("Set-Cookie", cookie(issueToken(auth.secret, now()), SESSION_MS));
    res.status(204).end();
  });

  api.post("/logout", (_req, res) => {
    res.set("Set-Cookie", cookie("", 0));
    res.status(204).end();
  });

  // Everything below needs a session.
  api.use((req, res, next) => {
    if (tokenIsValid(readCookie(req.headers.cookie, SESSION_COOKIE), auth.secret, now())) {
      next();
      return;
    }
    res.status(401).json({ error: "Please log in." });
  });

  api.get("/session", (_req, res) => {
    res.json({ ok: true });
  });

  api.get("/config", (_req, res) => {
    res.json({ prices, materials, crewSize, validDays, businessName: branding.businessName });
  });

  const price = (body: unknown) => {
    const checked = validateQuoteRequest(body, prices);
    if (!checked.ok) return checked;
    const quote = calculateQuote(checked.value.job, prices);
    return { ok: true as const, value: checked.value, quote };
  };

  api.post("/quotes/preview", (req, res) => {
    const priced = price(req.body);
    if (!priced.ok) {
      res.status(400).json({ errors: priced.errors });
      return;
    }
    const workCents = Math.max(priced.quote.subtotalCents, prices.minimumChargeCents);
    res.json({
      quote: priced.quote,
      jobCosts: estimateJobCosts({ workCents, areaSqFt: priced.quote.totalAreaSqFt, crewSize }, materials),
    });
  });

  api.post("/quotes", async (req, res) => {
    const priced = price(req.body);
    if (!priced.ok) {
      res.status(400).json({ errors: priced.errors });
      return;
    }
    const at = new Date(now());
    const saved = await store.saveQuote({
      customer: priced.value.customer,
      job: priced.value.job,
      quote: priced.quote,
      issuedOn: at.toISOString().slice(0, 10),
      validDays,
      now: at,
    });
    res.status(201).json(saved);
  });

  api.get("/quotes/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const quote = id === null ? null : await store.getQuote(id);
    if (!quote) {
      res.status(404).json({ error: "Quote not found." });
      return;
    }
    res.json(quote);
  });

  api.get("/quotes/:id/pdf", async (req, res) => {
    const id = parseId(req.params.id);
    const saved = id === null ? null : await store.getQuote(id);
    if (!saved) {
      res.status(404).json({ error: "Quote not found." });
      return;
    }
    const zelle = prices.paymentSurchargeCents.zelle;
    const notes = [
      saved.job.paymentMethod === "cash" && zelle > 0
        ? `Price shown is for payment in cash. Paying by Zelle adds ${formatCents(zelle)}.`
        : "Price shown includes the Zelle payment surcharge.",
      "Measurements were taken on site. The final price may change if the fence differs from what was measured.",
    ];
    const c = saved.customer;
    const pdf = await renderQuotePdf({
      quote: saved.quote,
      quoteNumber: saved.quoteNumber,
      issuedOn: saved.issuedOn,
      validDays: saved.validDays,
      customer: {
        name: c.name,
        addressLines: [c.addressLine, `${c.city}, ${c.state} ${c.zip}`],
        phone: c.phone || undefined,
        email: c.email || undefined,
      },
      branding,
      notes,
    });
    const safeName = c.name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "customer";
    res.set("Content-Type", "application/pdf");
    res.set("Content-Disposition", `inline; filename="${saved.quoteNumber}-${safeName}.pdf"`);
    res.send(pdf);
  });

  api.get("/customers", async (_req, res) => {
    res.json({ customers: await store.listCustomers() });
  });

  api.get("/customers/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const found = id === null ? null : await store.getCustomer(id);
    if (!found) {
      res.status(404).json({ error: "Customer not found." });
      return;
    }
    res.json(found);
  });

  api.use((_req, res) => {
    res.status(404).json({ error: "Not found." });
  });

  api.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = (err as { status?: number; statusCode?: number }).status ?? (err as { statusCode?: number }).statusCode;
    if (status && status >= 400 && status < 500) {
      res.status(status).json({ error: "The request could not be read." });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "Something went wrong on the server." });
  });

  app.use("/api", api);

  if (options.webDist && existsSync(join(options.webDist, "index.html"))) {
    const index = join(options.webDist, "index.html");
    app.use(express.static(options.webDist, { index: false, maxAge: "1h" }));
    app.use((req, res, next) => {
      if (req.method !== "GET") {
        next();
        return;
      }
      res.set("Cache-Control", "no-cache");
      res.sendFile(index);
    });
  }

  return app;
}
