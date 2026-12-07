import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PriceList } from "@picketline/core";
import { createApp, type AppOptions } from "./app";
import pg from "pg";
import { migrate, pgDb, pgliteDb, type Db } from "./db";
import { createStore } from "./store";

const prices: PriceList = {
  label: "test prices",
  ratePerSqFtCents: 125,
  conditionSurchargePct: { good: 0, weathered: 15, poor: 30 },
  gateCents: 4500,
  minimumChargeCents: 35000,
  paymentSurchargeCents: { cash: 0, zelle: 20000 },
  includedServices: ["Power washing"],
  paints: [{ id: "pecan", name: "Pecan", hex: "#8B5A2B" }],
};

const PASSWORD = "correct horse battery";

// 100 x 6 x 1 = 600 sq ft -> $750.00 + 1 gate $45.00 = $795.00
const body = (over: { customer?: object; job?: object } = {}) => ({
  customer: {
    name: "Jordan Example",
    email: "jordan@example.com",
    phone: "555-010-0100",
    addressLine: "12 Sample Lane",
    city: "Wylie",
    state: "TX",
    zip: "75098",
    contactConsent: true,
    notes: "",
    ...over.customer,
  },
  job: {
    sections: [{ label: "Back fence", lengthFt: 100, heightFt: 6, sides: 1, condition: "good" }],
    gates: 1,
    paymentMethod: "cash",
    paintId: "pecan",
    ...over.job,
  },
});

let db: Db;
let clock = Date.parse("2026-12-07T15:00:00Z");

const makeApp = (over: Partial<AppOptions> = {}) =>
  createApp({
    store: createStore(db),
    prices,
    materials: { productName: "Test stain", coverageSqFtPerGallon: 125, pailGallons: 5, pailCents: 20000, suppliesPerJobCents: 5000 },
    branding: { businessName: "Test Fence Co" },
    auth: { password: PASSWORD, secret: "test-secret" },
    secureCookies: false,
    now: () => clock,
    ...over,
  });

/** A supertest agent that is already logged in. */
async function loggedIn(app = makeApp()) {
  const agent = request.agent(app);
  await agent.post("/api/login").send({ password: PASSWORD }).expect(204);
  return agent;
}

beforeAll(async () => {
  // Default: in-process Postgres. Set TEST_DATABASE_URL to run the same
  // tests against a real (throwaway!) Postgres through the pg driver.
  const url = process.env.TEST_DATABASE_URL;
  db = url ? pgDb(new pg.Pool({ connectionString: url })) : pgliteDb(new PGlite());
  await migrate(db);
});
beforeEach(async () => {
  clock = Date.parse("2026-12-07T15:00:00Z");
  await db.query("TRUNCATE quotes, customers RESTART IDENTITY CASCADE");
});
afterAll(async () => {
  await db.close();
});

describe("health", () => {
  it("answers without a login so the host can check the service", async () => {
    const res = await request(makeApp()).get("/api/health").expect(200);
    expect(res.body).toEqual({ ok: true });
  });
});

describe("branding", () => {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64",
  );

  it("tells the login page the business name without a session", async () => {
    const res = await request(makeApp({ branding: { businessName: "Test Fence Co", tagline: "We test" } }))
      .get("/api/branding")
      .expect(200);
    expect(res.body).toEqual({ businessName: "Test Fence Co", tagline: "We test", hasLogo: false });
  });

  it("serves the logo when one is configured", async () => {
    const app = makeApp({ branding: { businessName: "Test Fence Co", logoPng: png } });
    expect((await request(app).get("/api/branding")).body.hasLogo).toBe(true);
    const res = await request(app).get("/api/branding/logo").expect(200);
    expect(res.headers["content-type"]).toBe("image/png");
    expect(Buffer.compare(res.body as Buffer, png)).toBe(0);
  });

  it("answers 404 for the logo when there is none", async () => {
    await request(makeApp()).get("/api/branding/logo").expect(404);
  });
});

describe("login", () => {
  it.each([
    ["get", "/api/config"],
    ["get", "/api/session"],
    ["post", "/api/quotes/preview"],
    ["post", "/api/quotes"],
    ["get", "/api/quotes/1"],
    ["get", "/api/quotes/1/pdf"],
    ["get", "/api/customers"],
    ["get", "/api/customers/1"],
  ] as const)("refuses %s %s without a session", async (method, path) => {
    const res = await request(makeApp())[method](path).send({});
    expect(res.status).toBe(401);
  });

  it("rejects a wrong password", async () => {
    const res = await request(makeApp()).post("/api/login").send({ password: "nope" });
    expect(res.status).toBe(401);
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("opens a session with the right password, in a cookie scripts cannot read", async () => {
    const app = makeApp();
    const res = await request(app).post("/api/login").send({ password: PASSWORD }).expect(204);
    const cookie = String(res.headers["set-cookie"]);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    await request(app).get("/api/session").set("Cookie", cookie.split(";")[0]!).expect(200);
  });

  it("marks the cookie Secure when configured for HTTPS", async () => {
    const res = await request(makeApp({ secureCookies: true })).post("/api/login").send({ password: PASSWORD });
    expect(String(res.headers["set-cookie"])).toMatch(/;\s*Secure/i);
  });

  it("rejects a session cookie that was tampered with", async () => {
    const app = makeApp();
    const res = await request(app).post("/api/login").send({ password: PASSWORD });
    const pair = String(res.headers["set-cookie"]).split(";")[0]!;
    const forged = pair.replace(/=(\d+)\./, (_m, exp: string) => `=${Number(exp) + 1000}.`);
    expect(forged).not.toBe(pair);
    await request(app).get("/api/session").set("Cookie", forged).expect(401);
  });

  it("rejects a session signed with a different secret", async () => {
    const res = await request(makeApp({ auth: { password: PASSWORD, secret: "other" } }))
      .post("/api/login")
      .send({ password: PASSWORD });
    const pair = String(res.headers["set-cookie"]).split(";")[0]!;
    await request(makeApp()).get("/api/session").set("Cookie", pair).expect(401);
  });

  it("expires the session after a week", async () => {
    const agent = await loggedIn();
    clock += 6 * 24 * 3600 * 1000;
    await agent.get("/api/session").expect(200);
    clock += 2 * 24 * 3600 * 1000;
    await agent.get("/api/session").expect(401);
  });

  it("ends the session on logout", async () => {
    const agent = await loggedIn();
    await agent.post("/api/logout").expect(204);
    await agent.get("/api/session").expect(401);
  });

  it("locks out further attempts after five wrong passwords, even the right one", async () => {
    const app = makeApp();
    for (let i = 0; i < 5; i++) {
      await request(app).post("/api/login").send({ password: "wrong" }).expect(401);
    }
    await request(app).post("/api/login").send({ password: PASSWORD }).expect(429);
    clock += 16 * 60 * 1000; // lock lasts 15 minutes
    await request(app).post("/api/login").send({ password: PASSWORD }).expect(204);
  });
});

describe("config", () => {
  it("gives the form the price list and limits it needs", async () => {
    const res = await (await loggedIn()).get("/api/config").expect(200);
    expect(res.body.prices.paints).toEqual(prices.paints);
    expect(res.body.prices.ratePerSqFtCents).toBe(125);
    expect(res.body.businessName).toBe("Test Fence Co");
  });
});

describe("quote preview", () => {
  it("calculates a quote without saving anything", async () => {
    const agent = await loggedIn();
    const res = await agent.post("/api/quotes/preview").send(body()).expect(200);
    expect(res.body.quote.totalCents).toBe(79500);
    // $795.00 work, 600 sq ft -> 1 pail $200 + $50 supplies = $250 materials
    expect(res.body.jobCosts).toMatchObject({ materialsCents: 25000, labourCents: 54500 });
    const customers = await agent.get("/api/customers").expect(200);
    expect(customers.body.customers).toEqual([]);
  });

  it("returns field errors for a bad request", async () => {
    const res = await (await loggedIn())
      .post("/api/quotes/preview")
      .send(body({ customer: { zip: "abc" } }))
      .expect(400);
    expect(res.body.errors).toEqual({ "customer.zip": "Enter a 5-digit ZIP code." });
  });

  it("answers malformed JSON with a 400, not a crash", async () => {
    const res = await (await loggedIn())
      .post("/api/quotes/preview")
      .set("Content-Type", "application/json")
      .send("{not json");
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
  });
});

describe("saving quotes", () => {
  it("saves the customer and the quote and numbers it", async () => {
    const agent = await loggedIn();
    const res = await agent.post("/api/quotes").send(body()).expect(201);
    expect(res.body).toMatchObject({
      id: 1,
      quoteNumber: "Q-0001",
      issuedOn: "2026-12-07",
      validDays: 30,
      customer: { id: 1, name: "Jordan Example", contactConsent: true },
      quote: { totalCents: 79500 },
    });
  });

  it("computes the price on the server, ignoring any total the client sends", async () => {
    const agent = await loggedIn();
    const res = await agent
      .post("/api/quotes")
      .send({ ...body(), quote: { totalCents: 1 }, totalCents: 1 })
      .expect(201);
    expect(res.body.quote.totalCents).toBe(79500);
  });

  it("rejects an invalid request and saves nothing", async () => {
    const agent = await loggedIn();
    await agent.post("/api/quotes").send(body({ job: { gates: -1 } })).expect(400);
    const customers = await agent.get("/api/customers");
    expect(customers.body.customers).toEqual([]);
  });

  it("returns a saved quote by id", async () => {
    const agent = await loggedIn();
    const saved = await agent.post("/api/quotes").send(body()).expect(201);
    const res = await agent.get(`/api/quotes/${saved.body.id}`).expect(200);
    expect(res.body).toEqual(saved.body);
  });

  it("keeps a saved quote at its original price after prices change", async () => {
    const agent = await loggedIn();
    const saved = await agent.post("/api/quotes").send(body()).expect(201);
    const dearer = await loggedIn(makeApp({ prices: { ...prices, ratePerSqFtCents: 500 } }));
    const res = await dearer.get(`/api/quotes/${saved.body.id}`).expect(200);
    expect(res.body.quote.totalCents).toBe(79500);
  });

  it("stores text exactly as typed, quotes and all", async () => {
    const agent = await loggedIn();
    const name = "Robert'); DROP TABLE customers;--";
    await agent.post("/api/quotes").send(body({ customer: { name } })).expect(201);
    const res = await agent.get("/api/customers").expect(200);
    expect(res.body.customers[0].name).toBe(name);
  });

  it.each(["0", "abc", "1.5", "99999999999999999999"])("answers 404 for quote id %s", async (id) => {
    await (await loggedIn()).get(`/api/quotes/${id}`).expect(404);
  });
});

describe("quote PDF", () => {
  it("serves the saved quote as a PDF download named after the quote", async () => {
    const agent = await loggedIn();
    const saved = await agent.post("/api/quotes").send(body()).expect(201);
    const res = await agent
      .get(`/api/quotes/${saved.body.id}/pdf`)
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on("data", (c: Buffer) => chunks.push(c));
        r.on("end", () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(res.headers["content-type"]).toBe("application/pdf");
    expect(res.headers["content-disposition"]).toContain('filename="Q-0001-Jordan-Example.pdf"');
    expect((res.body as Buffer).subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });

  it("answers 404 for a quote that does not exist", async () => {
    await (await loggedIn()).get("/api/quotes/42/pdf").expect(404);
  });
});

describe("customers", () => {
  it("files a second quote for the same email under the same customer", async () => {
    const agent = await loggedIn();
    await agent.post("/api/quotes").send(body()).expect(201);
    const second = await agent
      .post("/api/quotes")
      .send(body({ customer: { email: "JORDAN@example.com", phone: "555-999-0000" } }))
      .expect(201);
    expect(second.body.customer.id).toBe(1);
    const res = await agent.get("/api/customers").expect(200);
    expect(res.body.customers).toHaveLength(1);
    expect(res.body.customers[0]).toMatchObject({ quoteCount: 2, phone: "555-999-0000" });
  });

  it("matches a customer without email by phone digits", async () => {
    const agent = await loggedIn();
    await agent.post("/api/quotes").send(body({ customer: { email: "", phone: "(555) 010-0100" } })).expect(201);
    const second = await agent
      .post("/api/quotes")
      .send(body({ customer: { email: "", phone: "555.010.0100" } }))
      .expect(201);
    expect(second.body.customer.id).toBe(1);
  });

  it("keeps different people apart", async () => {
    const agent = await loggedIn();
    await agent.post("/api/quotes").send(body()).expect(201);
    await agent
      .post("/api/quotes")
      .send(body({ customer: { name: "Sam Sample", email: "sam@example.com", phone: "555-222-3333" } }))
      .expect(201);
    const res = await agent.get("/api/customers").expect(200);
    expect(res.body.customers.map((c: { name: string }) => c.name)).toEqual(["Sam Sample", "Jordan Example"]);
  });

  it("shows one customer with their quotes, newest first", async () => {
    const agent = await loggedIn();
    await agent.post("/api/quotes").send(body()).expect(201);
    clock += 24 * 3600 * 1000;
    await agent.post("/api/quotes").send(body({ job: { gates: 0 } })).expect(201);
    const res = await agent.get("/api/customers/1").expect(200);
    expect(res.body.customer.name).toBe("Jordan Example");
    expect(res.body.quotes.map((q: { quoteNumber: string; totalCents: number }) => [q.quoteNumber, q.totalCents])).toEqual([
      ["Q-0002", 75000],
      ["Q-0001", 79500],
    ]);
  });

  it("answers 404 for an unknown customer", async () => {
    await (await loggedIn()).get("/api/customers/9").expect(404);
  });
});

describe("routing", () => {
  it("answers unknown API paths with JSON 404", async () => {
    const res = await (await loggedIn()).get("/api/nope").expect(404);
    expect(res.body.error).toBeTruthy();
  });

  it("serves the web app for page URLs and still 404s unknown API paths", async () => {
    const dir = mkdtempSync(join(tmpdir(), "web-"));
    writeFileSync(join(dir, "index.html"), "<!doctype html><title>web app</title>");
    const app = makeApp({ webDist: dir });
    const home = await request(app).get("/").expect(200);
    expect(home.text).toContain("web app");
    const deep = await request(app).get("/customers").expect(200);
    expect(deep.text).toContain("web app");
    await request(app).get("/api/nope").expect(401);
  });

  it("sends headers that stop sniffing, framing and caching of API data", async () => {
    const res = await request(makeApp()).get("/api/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("DENY");
    expect(res.headers["cache-control"]).toBe("no-store");
  });
});
