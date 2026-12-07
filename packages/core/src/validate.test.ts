import { describe, expect, it } from "vitest";
import type { PriceList } from "./quote";
import { validateQuoteRequest } from "./validate";

const prices: PriceList = {
  label: "test prices",
  ratePerSqFtCents: 125,
  conditionSurchargePct: { good: 0, weathered: 15, poor: 30 },
  gateCents: 4500,
  minimumChargeCents: 35000,
  paymentSurchargeCents: { cash: 0, zelle: 20000 },
  includedServices: [],
  paints: [{ id: "pecan", name: "Pecan", hex: "#8B5A2B" }],
};

const valid = () => ({
  customer: {
    name: "  Jordan Example ",
    email: "Jordan@Example.com",
    phone: "(555) 010-0100",
    addressLine: "12 Sample Lane",
    city: "Wylie",
    state: "tx",
    zip: "75098",
    contactConsent: true,
    notes: "Gate code 1234",
  },
  job: {
    sections: [{ label: "Back fence", lengthFt: 100, heightFt: 6, sides: 1, condition: "good" }],
    gates: 1,
    paymentMethod: "cash",
    paintId: "pecan",
  },
});

const errorsOf = (raw: unknown) => {
  const r = validateQuoteRequest(raw, prices);
  return r.ok ? {} : r.errors;
};

describe("validateQuoteRequest", () => {
  it("accepts a complete request and tidies the text fields", () => {
    const r = validateQuoteRequest(valid(), prices);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.customer).toEqual({
      name: "Jordan Example",
      email: "jordan@example.com",
      phone: "(555) 010-0100",
      addressLine: "12 Sample Lane",
      city: "Wylie",
      state: "TX",
      zip: "75098",
      contactConsent: true,
      notes: "Gate code 1234",
    });
    expect(r.value.job.sections[0]).toEqual({
      label: "Back fence",
      lengthFt: 100,
      heightFt: 6,
      sides: 1,
      condition: "good",
    });
  });

  it("treats missing consent as no consent", () => {
    const raw = valid();
    delete (raw.customer as Record<string, unknown>).contactConsent;
    const r = validateQuoteRequest(raw, prices);
    expect(r.ok && r.value.customer.contactConsent).toBe(false);
  });

  it("accepts a customer with only a phone or only an email", () => {
    const a = valid();
    a.customer.email = "";
    const b = valid();
    b.customer.phone = "";
    expect(validateQuoteRequest(a, prices).ok).toBe(true);
    expect(validateQuoteRequest(b, prices).ok).toBe(true);
  });

  it("requires a way to reach the customer", () => {
    const raw = valid();
    raw.customer.email = "";
    raw.customer.phone = " ";
    expect(errorsOf(raw)).toEqual({ "customer.phone": "Enter a phone number or an email address." });
  });

  it.each([
    ["customer.name", (r: ReturnType<typeof valid>) => (r.customer.name = "  ")],
    ["customer.email", (r: ReturnType<typeof valid>) => (r.customer.email = "not-an-email")],
    ["customer.phone", (r: ReturnType<typeof valid>) => (r.customer.phone = "555-01")],
    ["customer.addressLine", (r: ReturnType<typeof valid>) => (r.customer.addressLine = "")],
    ["customer.city", (r: ReturnType<typeof valid>) => (r.customer.city = "")],
    ["customer.state", (r: ReturnType<typeof valid>) => (r.customer.state = "Texas")],
    ["customer.zip", (r: ReturnType<typeof valid>) => (r.customer.zip = "7509")],
    ["customer.name", (r: ReturnType<typeof valid>) => (r.customer.name = "x".repeat(101))],
    ["customer.notes", (r: ReturnType<typeof valid>) => (r.customer.notes = "x".repeat(501))],
    ["job.gates", (r: ReturnType<typeof valid>) => (r.job.gates = 1.5)],
    ["job.gates", (r: ReturnType<typeof valid>) => (r.job.gates = 21)],
    ["job.paymentMethod", (r: ReturnType<typeof valid>) => (r.job.paymentMethod = "cheque")],
    ["job.paintId", (r: ReturnType<typeof valid>) => (r.job.paintId = "neon")],
    ["job.sections.0.label", (r: ReturnType<typeof valid>) => (r.job.sections[0]!.label = "")],
    ["job.sections.0.lengthFt", (r: ReturnType<typeof valid>) => (r.job.sections[0]!.lengthFt = 0)],
    ["job.sections.0.lengthFt", (r: ReturnType<typeof valid>) => (r.job.sections[0]!.lengthFt = 2001)],
    ["job.sections.0.heightFt", (r: ReturnType<typeof valid>) => (r.job.sections[0]!.heightFt = 13)],
    ["job.sections.0.sides", (r: ReturnType<typeof valid>) => (r.job.sections[0]!.sides = 3)],
    ["job.sections.0.condition", (r: ReturnType<typeof valid>) => (r.job.sections[0]!.condition = "mint")],
  ])("reports %s when it is wrong", (field, breakIt) => {
    const raw = valid();
    breakIt(raw);
    expect(Object.keys(errorsOf(raw))).toEqual([field]);
  });

  it("rejects numbers sent as text instead of guessing", () => {
    const raw = valid();
    (raw.job.sections[0] as Record<string, unknown>).lengthFt = "100";
    expect(Object.keys(errorsOf(raw))).toEqual(["job.sections.0.lengthFt"]);
  });

  it("requires at least one section and at most twenty", () => {
    const none = valid();
    none.job.sections = [];
    expect(errorsOf(none)).toHaveProperty("job.sections");
    const many = valid();
    many.job.sections = Array.from({ length: 21 }, () => ({ ...valid().job.sections[0]! }));
    expect(errorsOf(many)).toHaveProperty("job.sections");
  });

  it("reports every problem at once, each under its own field", () => {
    const raw = valid();
    raw.customer.name = "";
    raw.customer.zip = "abc";
    raw.job.sections.push({ label: "Side", lengthFt: -1, heightFt: 6, sides: 2, condition: "poor" });
    expect(Object.keys(errorsOf(raw)).sort()).toEqual(["customer.name", "customer.zip", "job.sections.1.lengthFt"]);
  });

  it.each([null, "text", 42, [], {}])("rejects a body of %j without throwing", (raw) => {
    expect(validateQuoteRequest(raw, prices).ok).toBe(false);
  });
});
