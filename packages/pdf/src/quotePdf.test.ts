import { describe, expect, it } from "vitest";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { calculateQuote, type PriceList } from "@picketline/core";
import { renderQuotePdf, type QuoteDocument } from "./quotePdf";

const prices: PriceList = {
  label: "test prices",
  ratePerSqFtCents: 125,
  conditionSurchargePct: { good: 0, weathered: 15, poor: 30 },
  gateCents: 4500,
  minimumChargeCents: 35000,
  paymentSurchargeCents: { cash: 0, zelle: 20000 },
  includedServices: ["Power washing", "Tops and detail work"],
  paints: [{ id: "pecan", name: "Pecan", hex: "#8B5A2B" }],
};

// 100 x 6 x 1 = 600 sq ft -> $750.00, weathered +15% = $112.50, 1 gate $45.00 => $907.50
const quote = calculateQuote(
  {
    sections: [{ label: "Back fence", lengthFt: 100, heightFt: 6, sides: 1, condition: "weathered" }],
    gates: 1,
    paymentMethod: "cash",
    paintId: "pecan",
  },
  prices,
);

const doc = (over: Partial<QuoteDocument> = {}): QuoteDocument => ({
  quote,
  quoteNumber: "Q-0042",
  issuedOn: "2026-12-07",
  validDays: 30,
  customer: { name: "Jordan Example", addressLines: ["12 Sample Lane", "Springfield, TX 75000"], phone: "555-0100" },
  branding: { businessName: "Test Fence Co", tagline: "We test fences", contactLines: ["555-0199"] },
  notes: ["Paying by Zelle adds $200.00."],
  ...over,
});

async function textOf(pdf: Buffer): Promise<{ text: string; pages: number }> {
  const loaded = await getDocument({ data: new Uint8Array(pdf), useSystemFonts: true }).promise;
  let text = "";
  for (let n = 1; n <= loaded.numPages; n++) {
    const content = await (await loaded.getPage(n)).getTextContent();
    text += content.items.map((i) => ("str" in i ? i.str : "")).join(" ") + "\n";
  }
  return { text: text.replace(/\s+/g, " "), pages: loaded.numPages };
}

describe("renderQuotePdf", () => {
  it("produces a PDF file", async () => {
    const pdf = await renderQuotePdf(doc());
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });

  it("shows the business, the customer and the quote reference", async () => {
    const { text } = await textOf(await renderQuotePdf(doc()));
    expect(text).toContain("Test Fence Co");
    expect(text).toContain("We test fences");
    expect(text).toContain("Jordan Example");
    expect(text).toContain("12 Sample Lane");
    expect(text).toContain("Q-0042");
  });

  it("shows the issue date and the date the quote is valid until", async () => {
    const { text } = await textOf(await renderQuotePdf(doc()));
    expect(text).toContain("December 7, 2026");
    expect(text).toContain("January 6, 2027"); // 30 days later
  });

  it("outlines every charge with its amount and the total", async () => {
    const { text } = await textOf(await renderQuotePdf(doc()));
    expect(text).toContain("Back fence: staining, 600 sq ft");
    expect(text).toContain("$750.00");
    expect(text).toContain("$112.50");
    expect(text).toContain("$45.00");
    expect(text).toMatch(/Total\s+\$907\.50/);
  });

  it("formats thousands with a comma", async () => {
    const big = calculateQuote(
      {
        sections: [{ label: "Fence", lengthFt: 200, heightFt: 6, sides: 1, condition: "good" }],
        gates: 0,
        paymentMethod: "cash",
        paintId: "pecan",
      },
      prices,
    );
    const { text } = await textOf(await renderQuotePdf(doc({ quote: big })));
    expect(text).toMatch(/Total\s+\$1,500\.00/);
  });

  it("lists the stain colour and the services included at no charge", async () => {
    const { text } = await textOf(await renderQuotePdf(doc()));
    expect(text).toContain("Pecan");
    expect(text).toContain("Power washing");
    expect(text).toContain("Tops and detail work");
    expect(text).toContain("No charge");
  });

  it("prints the notes and an optional-gratuity line", async () => {
    const { text } = await textOf(await renderQuotePdf(doc()));
    expect(text).toContain("Paying by Zelle adds $200.00.");
    expect(text).toMatch(/gratuit/i);
  });

  it("fits an ordinary quote on one page", async () => {
    const { pages } = await textOf(await renderQuotePdf(doc()));
    expect(pages).toBe(1);
  });

  it("keeps every line of a long quote, spilling onto more pages", async () => {
    const sections = Array.from({ length: 40 }, (_, i) => ({
      label: `Section ${i + 1}`,
      lengthFt: 10,
      heightFt: 6,
      sides: 1 as const,
      condition: "poor" as const,
    }));
    const long = calculateQuote({ sections, gates: 0, paymentMethod: "cash", paintId: "pecan" }, prices);
    const { text, pages } = await textOf(await renderQuotePdf(doc({ quote: long })));
    expect(pages).toBeGreaterThan(1);
    expect(text).toContain("Section 1: staining");
    expect(text).toContain("Section 40: surface prep");
    expect(text).toMatch(/Total\s+\$3,900\.00/); // 40 x ($75.00 + $22.50)
  });

  it("renders without a logo and with one", async () => {
    // 1x1 transparent PNG
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
      "base64",
    );
    const withLogo = await renderQuotePdf(doc({ branding: { businessName: "Test Fence Co", logoPng: png } }));
    const without = await renderQuotePdf(doc());
    expect(withLogo.length).toBeGreaterThan(without.length);
  });

  it("fits a typical three-section job with a logo, notes and signature lines on one page", async () => {
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
      "base64",
    );
    const typical = calculateQuote(
      {
        sections: [
          { label: "Back fence", lengthFt: 90, heightFt: 6, sides: 1, condition: "weathered" },
          { label: "Left side", lengthFt: 45, heightFt: 6, sides: 1, condition: "good" },
          { label: "Right side", lengthFt: 45, heightFt: 6, sides: 1, condition: "good" },
        ],
        gates: 1,
        paymentMethod: "zelle",
        paintId: "pecan",
      },
      { ...prices, includedServices: ["Power washing", "Dusting off", "Tops and detail work"] },
    );
    const { text, pages } = await textOf(
      await renderQuotePdf(
        doc({
          quote: typical,
          branding: { businessName: "Test Fence Co", tagline: "We test fences", contactLines: ["Anytown"], logoPng: png },
          notes: ["First note about payment.", "Second note about measurements taken on site."],
        }),
      ),
    );
    expect(text).toContain("Customer signature");
    expect(pages).toBe(1);
  });
});
