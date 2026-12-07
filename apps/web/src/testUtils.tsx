import type { PriceList } from "@picketline/core";
import type { Api, AppConfig, SavedQuote } from "./api";

// Easy-arithmetic prices: $1.00 per sq ft.
export const testPrices: PriceList = {
  label: "test prices",
  ratePerSqFtCents: 100,
  conditionSurchargePct: { good: 0, weathered: 15, poor: 30 },
  gateCents: 4500,
  minimumChargeCents: 0,
  paymentSurchargeCents: { cash: 0, zelle: 20000 },
  includedServices: ["Power washing"],
  paints: [
    { id: "pecan", name: "Pecan", hex: "#8B5A2B" },
    { id: "slate", name: "Slate Gray", hex: "#6B7078" },
  ],
};

export const testConfig: AppConfig = {
  prices: testPrices,
  materials: { productName: "Test stain", coverageSqFtPerGallon: 125, pailGallons: 5, pailCents: 20000, suppliesPerJobCents: 5000 },
  crewSize: 2,
  validDays: 30,
  businessName: "Test Fence Co",
};

export const savedQuote = (over: Partial<SavedQuote> = {}): SavedQuote => ({
  id: 7,
  quoteNumber: "Q-0007",
  issuedOn: "2026-12-07",
  validDays: 30,
  customer: {
    id: 3, name: "Jordan Example", email: "jordan@example.com", phone: "", addressLine: "12 Sample Lane",
    city: "Wylie", state: "TX", zip: "75098", contactConsent: true, notes: "", createdAt: "2026-12-07T15:00:00.000Z",
  },
  job: { sections: [], gates: 0, paymentMethod: "cash", paintId: "pecan" },
  quote: {
    priceListLabel: "test prices", lineItems: [], includedServices: [], paint: testPrices.paints[0]!,
    totalAreaSqFt: 600, subtotalCents: 60000, totalCents: 60000,
  },
  ...over,
});

const unexpected = (name: string) => () => Promise.reject(new Error(`unexpected api call: ${name}`));

export const fakeApi = (over: Partial<Api> = {}): Api => ({
  branding: () => Promise.resolve({ businessName: "Test Fence Co", hasLogo: false }),
  hasSession: () => Promise.resolve(true),
  login: unexpected("login"),
  logout: () => Promise.resolve(),
  config: () => Promise.resolve(testConfig),
  saveQuote: unexpected("saveQuote"),
  customers: () => Promise.resolve([]),
  customer: unexpected("customer"),
  ...over,
});
