import type { FenceCondition, FenceSection, PaymentMethod, PriceList, QuoteInput } from "./quote";

export interface CustomerInput {
  name: string;
  email: string;
  phone: string;
  addressLine: string;
  city: string;
  state: string;
  zip: string;
  /** The customer agreed to be contacted again after the job. */
  contactConsent: boolean;
  notes: string;
}

export interface QuoteRequest {
  customer: CustomerInput;
  job: QuoteInput;
}

export type ValidationResult =
  | { ok: true; value: QuoteRequest }
  | { ok: false; errors: Record<string, string> };

export const LIMITS = {
  nameMax: 100,
  notesMax: 500,
  labelMax: 40,
  sectionsMax: 20,
  lengthFtMax: 2000,
  heightFtMax: 12,
  gatesMax: 20,
} as const;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * Checks a quote request from the form or API and returns a tidied copy.
 * Every problem is reported under the field it belongs to, e.g.
 * "customer.zip" or "job.sections.1.lengthFt".
 */
export function validateQuoteRequest(raw: unknown, prices: PriceList): ValidationResult {
  const errors: Record<string, string> = {};
  const body = isRecord(raw) ? raw : {};
  const c = isRecord(body.customer) ? body.customer : {};
  const j = isRecord(body.job) ? body.job : {};

  // ---- customer ----
  const customer: CustomerInput = {
    name: text(c.name),
    email: text(c.email).toLowerCase(),
    phone: text(c.phone),
    addressLine: text(c.addressLine),
    city: text(c.city),
    state: text(c.state).toUpperCase(),
    zip: text(c.zip),
    contactConsent: c.contactConsent === true,
    notes: text(c.notes),
  };

  if (!customer.name) errors["customer.name"] = "Enter the customer's name.";
  else if (customer.name.length > LIMITS.nameMax) errors["customer.name"] = `Keep the name under ${LIMITS.nameMax} characters.`;

  if (!customer.email && !customer.phone) {
    errors["customer.phone"] = "Enter a phone number or an email address.";
  } else {
    if (customer.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) {
      errors["customer.email"] = "Enter a valid email address.";
    }
    if (customer.phone && customer.phone.replace(/\D/g, "").length < 10) {
      errors["customer.phone"] = "Enter a phone number with area code.";
    }
  }

  if (!customer.addressLine) errors["customer.addressLine"] = "Enter the street address.";
  if (!customer.city) errors["customer.city"] = "Enter the city.";
  if (!/^[A-Z]{2}$/.test(customer.state)) errors["customer.state"] = "Use the two-letter state, e.g. TX.";
  if (!/^\d{5}(-\d{4})?$/.test(customer.zip)) errors["customer.zip"] = "Enter a 5-digit ZIP code.";
  if (customer.notes.length > LIMITS.notesMax) errors["customer.notes"] = `Keep notes under ${LIMITS.notesMax} characters.`;

  // ---- job ----
  const rawSections = Array.isArray(j.sections) ? j.sections : [];
  const sections: FenceSection[] = [];
  if (rawSections.length === 0) {
    errors["job.sections"] = "Add at least one fence section.";
  } else if (rawSections.length > LIMITS.sectionsMax) {
    errors["job.sections"] = `A quote can have at most ${LIMITS.sectionsMax} sections.`;
  } else {
    rawSections.forEach((rawSection, i) => {
      const s = isRecord(rawSection) ? rawSection : {};
      const at = `job.sections.${i}`;
      const label = text(s.label);
      if (!label) errors[`${at}.label`] = "Name this section, e.g. Back fence.";
      else if (label.length > LIMITS.labelMax) errors[`${at}.label`] = `Keep the name under ${LIMITS.labelMax} characters.`;

      if (!isNumber(s.lengthFt) || s.lengthFt <= 0 || s.lengthFt > LIMITS.lengthFtMax) {
        errors[`${at}.lengthFt`] = `Enter a length between 1 and ${LIMITS.lengthFtMax} ft.`;
      }
      if (!isNumber(s.heightFt) || s.heightFt <= 0 || s.heightFt > LIMITS.heightFtMax) {
        errors[`${at}.heightFt`] = `Enter a height up to ${LIMITS.heightFtMax} ft.`;
      }
      if (s.sides !== 1 && s.sides !== 2) errors[`${at}.sides`] = "Choose one side or both sides.";
      if (typeof s.condition !== "string" || !Object.hasOwn(prices.conditionSurchargePct, s.condition)) {
        errors[`${at}.condition`] = "Choose the fence condition.";
      }
      sections.push({
        label,
        lengthFt: s.lengthFt as number,
        heightFt: s.heightFt as number,
        sides: s.sides as 1 | 2,
        condition: s.condition as FenceCondition,
      });
    });
  }

  if (!isNumber(j.gates) || !Number.isInteger(j.gates) || j.gates < 0 || j.gates > LIMITS.gatesMax) {
    errors["job.gates"] = `Enter a whole number of gates, 0 to ${LIMITS.gatesMax}.`;
  }
  if (typeof j.paymentMethod !== "string" || !Object.hasOwn(prices.paymentSurchargeCents, j.paymentMethod)) {
    errors["job.paymentMethod"] = "Choose how the customer will pay.";
  }
  if (typeof j.paintId !== "string" || !prices.paints.some((p) => p.id === j.paintId)) {
    errors["job.paintId"] = "Choose a stain colour.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      customer,
      job: {
        sections,
        gates: j.gates as number,
        paymentMethod: j.paymentMethod as PaymentMethod,
        paintId: j.paintId as string,
      },
    },
  };
}
