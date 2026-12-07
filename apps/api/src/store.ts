import type { CustomerInput, Quote, QuoteInput } from "@picketline/core";
import type { Db } from "./db";

export interface Customer extends CustomerInput {
  id: number;
  createdAt: string;
}

export interface SavedQuote {
  id: number;
  quoteNumber: string;
  issuedOn: string;
  validDays: number;
  createdAt: string;
  customer: Customer;
  job: QuoteInput;
  quote: Quote;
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

export interface NewQuote {
  customer: CustomerInput;
  job: QuoteInput;
  quote: Quote;
  issuedOn: string;
  validDays: number;
  now: Date;
}

export interface Store {
  saveQuote(q: NewQuote): Promise<SavedQuote>;
  getQuote(id: number): Promise<SavedQuote | null>;
  listCustomers(): Promise<CustomerSummary[]>;
  getCustomer(id: number): Promise<{ customer: Customer; quotes: QuoteSummary[] } | null>;
}

export const quoteNumber = (id: number): string => `Q-${String(id).padStart(4, "0")}`;

interface CustomerRow {
  id: number;
  name: string;
  email: string;
  phone: string;
  address_line: string;
  city: string;
  state: string;
  zip: string;
  contact_consent: boolean;
  notes: string;
  created_at: Date | string;
}

const iso = (d: Date | string): string => new Date(d).toISOString();

const toCustomer = (r: CustomerRow): Customer => ({
  id: r.id,
  name: r.name,
  email: r.email,
  phone: r.phone,
  addressLine: r.address_line,
  city: r.city,
  state: r.state,
  zip: r.zip,
  contactConsent: r.contact_consent,
  notes: r.notes,
  createdAt: iso(r.created_at),
});

const CUSTOMER_COLUMNS =
  "c.id, c.name, c.email, c.phone, c.address_line, c.city, c.state, c.zip, c.contact_consent, c.notes, c.created_at";

export function createStore(db: Db): Store {
  return {
    saveQuote: ({ customer: c, job, quote, issuedOn, validDays, now }) =>
      db.transaction(async (tx) => {
        const digits = c.phone.replace(/\D/g, "");
        // Same person as before? Match on email first, else on phone digits.
        const existing = c.email
          ? await tx.query<{ id: number }>("SELECT id FROM customers WHERE email = $1 ORDER BY id LIMIT 1", [c.email])
          : await tx.query<{ id: number }>(
              "SELECT id FROM customers WHERE email = '' AND phone_digits = $1 ORDER BY id LIMIT 1",
              [digits],
            );
        const fields = [c.name, c.email, c.phone, digits, c.addressLine, c.city, c.state, c.zip, c.contactConsent, c.notes, now];
        const existingId = existing.rows[0]?.id;
        const saved = existingId
          ? await tx.query<CustomerRow>(
              `UPDATE customers c SET name=$1, email=$2, phone=$3, phone_digits=$4, address_line=$5, city=$6,
                 state=$7, zip=$8, contact_consent=$9, notes=$10, updated_at=$11
               WHERE c.id=$12 RETURNING ${CUSTOMER_COLUMNS}`,
              [...fields, existingId],
            )
          : await tx.query<CustomerRow>(
              `INSERT INTO customers AS c (name, email, phone, phone_digits, address_line, city, state, zip,
                 contact_consent, notes, created_at, updated_at)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11) RETURNING ${CUSTOMER_COLUMNS}`,
              fields,
            );
        const customer = toCustomer(saved.rows[0]!);
        const inserted = await tx.query<{ id: number }>(
          `INSERT INTO quotes (customer_id, issued_on, valid_days, job, quote, total_cents, created_at)
           VALUES ($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7) RETURNING id`,
          [customer.id, issuedOn, validDays, JSON.stringify(job), JSON.stringify(quote), quote.totalCents, now],
        );
        const id = inserted.rows[0]!.id;
        return { id, quoteNumber: quoteNumber(id), issuedOn, validDays, createdAt: now.toISOString(), customer, job, quote };
      }),

    async getQuote(id) {
      const res = await db.query<
        CustomerRow & { q_id: number; issued_on: string; valid_days: number; job: QuoteInput; quote: Quote; q_created_at: Date }
      >(
        `SELECT q.id AS q_id, q.issued_on, q.valid_days, q.job, q.quote, q.created_at AS q_created_at, ${CUSTOMER_COLUMNS}
         FROM quotes q JOIN customers c ON c.id = q.customer_id WHERE q.id = $1`,
        [id],
      );
      const r = res.rows[0];
      if (!r) return null;
      return {
        id: r.q_id,
        quoteNumber: quoteNumber(r.q_id),
        issuedOn: r.issued_on,
        validDays: r.valid_days,
        createdAt: iso(r.q_created_at),
        customer: toCustomer(r),
        job: r.job,
        quote: r.quote,
      };
    },

    async listCustomers() {
      const res = await db.query<CustomerRow & { quote_count: number | string; last_quote_at: Date | null }>(
        `SELECT ${CUSTOMER_COLUMNS}, COUNT(q.id) AS quote_count, MAX(q.created_at) AS last_quote_at
         FROM customers c LEFT JOIN quotes q ON q.customer_id = c.id
         GROUP BY c.id ORDER BY MAX(q.created_at) DESC NULLS LAST, c.id DESC`,
      );
      return res.rows.map((r) => ({
        ...toCustomer(r),
        quoteCount: Number(r.quote_count),
        lastQuoteAt: r.last_quote_at ? iso(r.last_quote_at) : null,
      }));
    },

    async getCustomer(id) {
      const c = await db.query<CustomerRow>(`SELECT ${CUSTOMER_COLUMNS} FROM customers c WHERE c.id = $1`, [id]);
      if (!c.rows[0]) return null;
      const q = await db.query<{ id: number; issued_on: string; total_cents: number; created_at: Date }>(
        "SELECT id, issued_on, total_cents, created_at FROM quotes WHERE customer_id = $1 ORDER BY created_at DESC, id DESC",
        [id],
      );
      return {
        customer: toCustomer(c.rows[0]),
        quotes: q.rows.map((r) => ({
          id: r.id,
          quoteNumber: quoteNumber(r.id),
          issuedOn: r.issued_on,
          totalCents: r.total_cents,
          createdAt: iso(r.created_at),
        })),
      };
    },
  };
}
