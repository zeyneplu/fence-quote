import { stainableAreaSqFt } from "./area";

export type FenceCondition = "good" | "weathered" | "poor";

export interface FenceSection {
  label: string;
  lengthFt: number;
  heightFt: number;
  sides: 1 | 2;
  condition: FenceCondition;
}

export interface QuoteInput {
  sections: FenceSection[];
  gates: number;
}

export interface PriceList {
  label: string;
  ratePerSqFtCents: number;
  conditionSurchargePct: Record<FenceCondition, number>;
  gateCents: number;
  minimumChargeCents: number;
}

export interface LineItem {
  kind: "staining" | "prep" | "gates" | "minimum";
  description: string;
  amountCents: number;
}

export interface Quote {
  priceListLabel: string;
  lineItems: LineItem[];
  totalAreaSqFt: number;
  subtotalCents: number;
  totalCents: number;
}

/** Clearly made-up prices for the demo. Not real prices from any business. */
export const SAMPLE_PRICE_LIST: PriceList = {
  label: "SAMPLE PRICES - for demonstration only",
  ratePerSqFtCents: 125,
  conditionSurchargePct: { good: 0, weathered: 15, poor: 30 },
  gateCents: 4500,
  minimumChargeCents: 35000,
};

export function formatCents(cents: number): string {
  return "$" + (cents / 100).toFixed(2);
}

/**
 * Itemised quote for staining one or more fence sections.
 * Every line is rounded to whole cents; the total is the sum of the lines.
 */
export function calculateQuote(input: QuoteInput, prices: PriceList): Quote {
  if (input.sections.length === 0) {
    throw new RangeError("a quote needs at least one fence section");
  }
  if (!Number.isInteger(input.gates) || input.gates < 0) {
    throw new RangeError("gates must be a whole number >= 0");
  }

  const lineItems: LineItem[] = [];
  let totalAreaSqFt = 0;

  for (const s of input.sections) {
    const surchargePct = prices.conditionSurchargePct[s.condition];
    if (surchargePct === undefined) {
      throw new RangeError("unknown fence condition: " + String(s.condition));
    }
    const area = stainableAreaSqFt(s);
    totalAreaSqFt += area;
    const staining = Math.round(area * prices.ratePerSqFtCents);
    const sides = s.sides === 1 ? "1 side" : "2 sides";
    lineItems.push({
      kind: "staining",
      description: `${s.label}: staining, ${area} sq ft (${s.lengthFt} ft x ${s.heightFt} ft, ${sides})`,
      amountCents: staining,
    });
    if (surchargePct > 0) {
      lineItems.push({
        kind: "prep",
        description: `${s.label}: surface prep, ${s.condition} condition (+${surchargePct}%)`,
        amountCents: Math.round((staining * surchargePct) / 100),
      });
    }
  }

  if (input.gates > 0) {
    lineItems.push({
      kind: "gates",
      description: `Gates: ${input.gates} x ${formatCents(prices.gateCents)}`,
      amountCents: input.gates * prices.gateCents,
    });
  }

  const subtotalCents = lineItems.reduce((sum, l) => sum + l.amountCents, 0);
  if (subtotalCents < prices.minimumChargeCents) {
    lineItems.push({
      kind: "minimum",
      description: `Minimum charge adjustment (minimum ${formatCents(prices.minimumChargeCents)})`,
      amountCents: prices.minimumChargeCents - subtotalCents,
    });
  }

  return {
    priceListLabel: prices.label,
    lineItems,
    totalAreaSqFt,
    subtotalCents,
    totalCents: Math.max(subtotalCents, prices.minimumChargeCents),
  };
}
