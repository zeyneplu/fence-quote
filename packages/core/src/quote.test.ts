import { describe, expect, it } from "vitest";
import { calculateQuote, DEFAULT_PRICE_LIST, type PriceList, type QuoteInput } from "./quote";

// Test-only prices, chosen for easy hand arithmetic.
const prices: PriceList = {
  label: "test prices",
  ratePerSqFtCents: 125,
  conditionSurchargePct: { good: 0, weathered: 15, poor: 30 },
  gateCents: 4500,
  minimumChargeCents: 35000,
  paymentSurchargeCents: { cash: 0, zelle: 20000 },
  includedServices: ["Power washing", "Tops and detail work"],
  paints: [
    { id: "cedar", name: "Cedar Tone", hex: "#A0522D" },
    { id: "slate", name: "Slate Gray", hex: "#6B7078" },
  ],
};

const base = { paymentMethod: "cash" as const, paintId: "cedar" };

const section = (over: Partial<QuoteInput["sections"][number]> = {}) => ({
  label: "Back fence",
  lengthFt: 100,
  heightFt: 6,
  sides: 2 as const,
  condition: "good" as const,
  ...over,
});

describe("calculateQuote", () => {
  it("charges area x rate for a fence in good condition", () => {
    // 100 x 6 x 2 = 1200 sq ft x $1.25 = $1500.00
    const q = calculateQuote({ ...base, sections: [section()], gates: 0 }, prices);
    expect(q.totalAreaSqFt).toBe(1200);
    expect(q.totalCents).toBe(150000);
    expect(q.lineItems).toEqual([
      { kind: "staining", description: "Back fence: staining, 1200 sq ft (100 ft x 6 ft, 2 sides)", amountCents: 150000 },
    ]);
  });

  it("adds a separate prep line for a weathered fence", () => {
    // 100 x 6 x 1 = 600 sq ft -> $750.00; 15% prep = $112.50
    const q = calculateQuote({ ...base, sections: [section({ sides: 1, condition: "weathered" })], gates: 0 }, prices);
    expect(q.lineItems.map((l) => [l.kind, l.amountCents])).toEqual([
      ["staining", 75000],
      ["prep", 11250],
    ]);
    expect(q.totalCents).toBe(86250);
  });

  it("uses the higher prep percentage for a fence in poor condition", () => {
    // $750.00 + 30% = $975.00
    const q = calculateQuote({ ...base, sections: [section({ sides: 1, condition: "poor" })], gates: 0 }, prices);
    expect(q.totalCents).toBe(97500);
  });

  it("charges per gate", () => {
    // $1500.00 + 2 x $45.00
    const q = calculateQuote({ ...base, sections: [section()], gates: 2 }, prices);
    expect(q.lineItems.at(-1)).toEqual({ kind: "gates", description: "Gates: 2 x $45.00", amountCents: 9000 });
    expect(q.totalCents).toBe(159000);
  });

  it("sums several sections, each with its own condition", () => {
    // A: 1200 sq ft good = $1500.00
    // B: 40 x 4 x 1 = 160 sq ft = $200.00, poor +30% = $60.00
    const q = calculateQuote(
      { ...base, sections: [section(), section({ label: "Side", lengthFt: 40, heightFt: 4, sides: 1, condition: "poor" })], gates: 0 },
      prices,
    );
    expect(q.totalAreaSqFt).toBe(1360);
    expect(q.subtotalCents).toBe(176000);
    expect(q.totalCents).toBe(176000);
  });

  it("raises a small job to the minimum charge and shows the adjustment", () => {
    // 20 x 4 x 1 = 80 sq ft = $100.00; minimum $350.00 -> +$250.00
    const q = calculateQuote({ ...base, sections: [section({ lengthFt: 20, heightFt: 4, sides: 1 })], gates: 0 }, prices);
    expect(q.subtotalCents).toBe(10000);
    expect(q.lineItems.at(-1)).toEqual({
      kind: "minimum",
      description: "Minimum charge adjustment (minimum $350.00)",
      amountCents: 25000,
    });
    expect(q.totalCents).toBe(35000);
  });

  it("adds no adjustment when the subtotal equals the minimum", () => {
    // 280 sq ft x $1.25 = $350.00 exactly
    const q = calculateQuote({ ...base, sections: [section({ lengthFt: 70, heightFt: 4, sides: 1 })], gates: 0 }, prices);
    expect(q.lineItems.map((l) => l.kind)).toEqual(["staining"]);
    expect(q.totalCents).toBe(35000);
  });

  it("rounds each line to whole cents and the total is the sum of the lines", () => {
    // 10.25 x 5.5 x 1 = 56.375 sq ft x 125 = 7046.875 -> 7047; 15% = 1057.05 -> 1057
    const q = calculateQuote(
      { ...base, sections: [section({ lengthFt: 10.25, heightFt: 5.5, sides: 1, condition: "weathered" })], gates: 0 },
      { ...prices, minimumChargeCents: 0 },
    );
    expect(q.lineItems.map((l) => l.amountCents)).toEqual([7047, 1057]);
    expect(q.totalCents).toBe(8104);
  });

  it("carries the price list label so a quote says which prices it used", () => {
    const q = calculateQuote({ ...base, sections: [section()], gates: 0 }, prices);
    expect(q.priceListLabel).toBe("test prices");
  });

  it("rejects a quote with no sections", () => {
    expect(() => calculateQuote({ ...base, sections: [], gates: 0 }, prices)).toThrow(RangeError);
  });

  it.each([-1, 1.5, Number.NaN])("rejects a gate count of %s", (gates) => {
    expect(() => calculateQuote({ ...base, sections: [section()], gates }, prices)).toThrow(RangeError);
  });

  it("rejects a section with a negative length", () => {
    expect(() => calculateQuote({ ...base, sections: [section({ lengthFt: -5 })], gates: 0 }, prices)).toThrow(RangeError);
  });

  it("rejects an unknown condition", () => {
    const bad = section({ condition: "mint" as never });
    expect(() => calculateQuote({ ...base, sections: [bad], gates: 0 }, prices)).toThrow(RangeError);
  });

  it("adds the payment surcharge as its own line when paying by Zelle", () => {
    // $1500.00 work + $200.00 surcharge
    const q = calculateQuote({ ...base, paymentMethod: "zelle", sections: [section()], gates: 0 }, prices);
    expect(q.lineItems.at(-1)).toEqual({ kind: "payment", description: "Zelle payment surcharge", amountCents: 20000 });
    expect(q.subtotalCents).toBe(150000);
    expect(q.totalCents).toBe(170000);
  });

  it("adds no payment line for cash", () => {
    const q = calculateQuote({ ...base, sections: [section()], gates: 0 }, prices);
    expect(q.lineItems.map((l) => l.kind)).toEqual(["staining"]);
  });

  it("applies the payment surcharge on top of the minimum charge", () => {
    // $100.00 work -> minimum $350.00, then + $200.00 Zelle
    const q = calculateQuote(
      { ...base, paymentMethod: "zelle", sections: [section({ lengthFt: 20, heightFt: 4, sides: 1 })], gates: 0 },
      prices,
    );
    expect(q.lineItems.map((l) => [l.kind, l.amountCents])).toEqual([
      ["staining", 10000],
      ["minimum", 25000],
      ["payment", 20000],
    ]);
    expect(q.totalCents).toBe(55000);
  });

  it("rejects an unknown payment method", () => {
    expect(() =>
      calculateQuote({ ...base, paymentMethod: "cheque" as never, sections: [section()], gates: 0 }, prices),
    ).toThrow(RangeError);
  });

  it("carries the chosen paint with its preview colour", () => {
    const q = calculateQuote({ ...base, paintId: "slate", sections: [section()], gates: 0 }, prices);
    expect(q.paint).toEqual({ id: "slate", name: "Slate Gray", hex: "#6B7078" });
  });

  it("rejects a paint that is not on the price list", () => {
    expect(() => calculateQuote({ ...base, paintId: "neon", sections: [section()], gates: 0 }, prices)).toThrow(
      RangeError,
    );
  });

  it("lists the services included at no charge", () => {
    const q = calculateQuote({ ...base, sections: [section()], gates: 0 }, prices);
    expect(q.includedServices).toEqual(["Power washing", "Tops and detail work"]);
  });
});

describe("default price list", () => {
  it("quotes the owner's reference job - an average fence of about 1,000 sq ft, good condition, cash - at $1,500", () => {
    // 166.5 ft x 6 ft, one side = 999 sq ft
    const q = calculateQuote(
      {
        sections: [{ label: "Fence", lengthFt: 166.5, heightFt: 6, sides: 1, condition: "good" }],
        gates: 0,
        paymentMethod: "cash",
        paintId: DEFAULT_PRICE_LIST.paints[0]!.id,
      },
      DEFAULT_PRICE_LIST,
    );
    expect(q.totalCents).toBeGreaterThanOrEqual(149500);
    expect(q.totalCents).toBeLessThanOrEqual(150500);
  });
});
