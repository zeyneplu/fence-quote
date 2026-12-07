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
  paymentMethod: PaymentMethod;
  paintId: string;
}

export type PaymentMethod = "cash" | "zelle";

export interface PaintOption {
  id: string;
  name: string;
  /** Preview colour, e.g. "#A0522D". */
  hex: string;
}

export interface PriceList {
  label: string;
  ratePerSqFtCents: number;
  conditionSurchargePct: Record<FenceCondition, number>;
  gateCents: number;
  minimumChargeCents: number;
  paymentSurchargeCents: Record<PaymentMethod, number>;
  includedServices: string[];
  paints: PaintOption[];
}

export interface LineItem {
  kind: "staining" | "prep" | "gates" | "minimum" | "payment";
  description: string;
  amountCents: number;
}

export interface Quote {
  priceListLabel: string;
  lineItems: LineItem[];
  includedServices: string[];
  paint: PaintOption;
  totalAreaSqFt: number;
  subtotalCents: number;
  totalCents: number;
}

/**
 * Illustrative default prices, not an official price list.
 * The rate is calibrated to the owner's reference point: an average
 * residential fence (taken as about 1,000 sq ft of stained surface, e.g.
 * ~165 ft x 6 ft, one side) comes to about $1,500 -> $1.50 per sq ft.
 * Condition percentages, gate charge and minimum are assumptions.
 */
export const DEFAULT_PRICE_LIST: PriceList = {
  label: "Illustrative prices - estimate only",
  ratePerSqFtCents: 150,
  conditionSurchargePct: { good: 0, weathered: 15, poor: 30 },
  gateCents: 4500,
  minimumChargeCents: 35000,
  paymentSurchargeCents: { cash: 0, zelle: 20000 },
  includedServices: [
    "Power washing",
    "Dusting off and surface cleaning",
    "Tops and detail work",
  ],
  // Pecan is the stain the owner named; the rest are placeholders.
  // Hex values are rough screen previews, not manufacturer colours.
  paints: [
    { id: "pecan", name: "Pecan (semi-transparent)", hex: "#8B5A2B" },
    { id: "cedar", name: "Cedar Tone", hex: "#A0522D" },
    { id: "redwood", name: "Redwood", hex: "#7B3F2B" },
    { id: "walnut", name: "Walnut Brown", hex: "#5C4033" },
  ],
};

const PAYMENT_LABEL: Record<PaymentMethod, string> = { cash: "Cash", zelle: "Zelle" };

export function formatCents(cents: number): string {
  return "$" + (cents / 100).toFixed(2);
}

/**
 * Itemised quote for staining one or more fence sections.
 * Every line is rounded to whole cents; the total is the sum of the lines.
 * `subtotalCents` is the work before the minimum charge and payment surcharge.
 */
export function calculateQuote(input: QuoteInput, prices: PriceList): Quote {
  if (input.sections.length === 0) {
    throw new RangeError("a quote needs at least one fence section");
  }
  if (!Number.isInteger(input.gates) || input.gates < 0) {
    throw new RangeError("gates must be a whole number >= 0");
  }

  const paymentSurcharge = prices.paymentSurchargeCents[input.paymentMethod];
  if (paymentSurcharge === undefined) {
    throw new RangeError("unknown payment method: " + String(input.paymentMethod));
  }
  const paint = prices.paints.find((p) => p.id === input.paintId);
  if (!paint) {
    throw new RangeError("unknown paint: " + String(input.paintId));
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

  if (paymentSurcharge > 0) {
    lineItems.push({
      kind: "payment",
      description: PAYMENT_LABEL[input.paymentMethod] + " payment surcharge",
      amountCents: paymentSurcharge,
    });
  }

  return {
    priceListLabel: prices.label,
    lineItems,
    includedServices: [...prices.includedServices],
    paint,
    totalAreaSqFt,
    subtotalCents,
    totalCents: Math.max(subtotalCents, prices.minimumChargeCents) + paymentSurcharge,
  };
}
