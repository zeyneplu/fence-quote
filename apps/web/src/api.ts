import type { CustomerInput, JobCosts, MaterialAssumptions, PriceList, Quote, QuoteInput } from "@picketline/core";

export interface AppConfig {
  prices: PriceList;
  materials: MaterialAssumptions;
  crewSize: number;
  validDays: number;
  businessName: string;
}

export interface BrandingInfo {
  businessName: string;
  tagline?: string;
  hasLogo: boolean;
}

export interface Customer extends CustomerInput {
  id: number;
  createdAt: string;
}

export interface CustomerSummary extends Customer {
  quoteCount: number;
  lastQuoteAt: string | null;
}

export interface QuoteSummary {
  id: number;
  quoteNumber: string;
  issuedOn: string;
  totalCents: number;
  createdAt: string;
}

export interface SavedQuote {
  id: number;
  quoteNumber: string;
  issuedOn: string;
  validDays: number;
  customer: Customer;
  job: QuoteInput;
  quote: Quote;
}

export type SaveResult = { ok: true; saved: SavedQuote } | { ok: false; errors: Record<string, string> };

/** Everything the screens need from the server. Tests pass a fake. */
export interface Api {
  branding(): Promise<BrandingInfo>;
  hasSession(): Promise<boolean>;
  login(password: string): Promise<{ ok: true } | { ok: false; message: string }>;
  logout(): Promise<void>;
  config(): Promise<AppConfig>;
  saveQuote(body: { customer: CustomerInput; job: QuoteInput }): Promise<SaveResult>;
  customers(): Promise<CustomerSummary[]>;
  customer(id: number): Promise<{ customer: Customer; quotes: QuoteSummary[] }>;
}

export type { JobCosts };

export const pdfUrl = (quoteId: number): string => `/api/quotes/${quoteId}/pdf`;
