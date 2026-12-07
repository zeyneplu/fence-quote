# Plan — Picketline (demo fence-staining quote tool)

Picketline is a made-up, neutral name. This is an independent portfolio
demonstration; all prices are clearly labelled sample values and any
customer records in it are fake.

Rules of work: one step per turn, test-first, commit + push to `build`
after every step, each step ends with something run and verified.

## Scope (changed by owner, 2026-12-07)

- **No automated measuring.** Fence length is critical and map/parcel
  based measuring can be wrong, so lengths are measured by a person and
  typed in. Map, geocoding and Google Maps steps are dropped.
- **Main flow:** staff quoter enters customer details + fence sections
  (length, height, sides, condition) + gates -> itemised quote -> saved to
  a database -> professional PDF with estimate and charges outlined.
- **Customer records** are kept so the business can send friendly
  follow-up messages later. Sending messages is out of scope for now;
  the record stores a contact-consent flag so it can be done properly.

## Steps

- [x] 1. Scaffold npm workspace (TypeScript + Vitest), `stainableAreaSqFt`,
      Stop-hook test gate, README, .gitignore, .env.example.
- [x] 2. Core: `calculateQuote` — sections with condition, prep surcharge,
      gates, minimum charge, integer cents, itemised lines; labelled
      sample price list.
- [x] 3. Core: payment-method surcharge (cash / Zelle), paint choice with
      preview colour, services included at no charge; MIT LICENSE.
- [ ] 4. Core: customer + quote-request validation (name, email/phone,
      address, contact consent; section limits) returning field errors.
- [ ] 5. API: Node.js + TypeScript REST server, `GET /api/health` and
      `POST /api/quotes/preview` (stateless calculation), tested over HTTP.
- [ ] 6. API: SQLite persistence behind a repository interface —
      customers and saved quotes; `POST /api/quotes`, `GET /api/quotes/:id`,
      `GET /api/customers`. Quote stores a snapshot of prices used.
      Price list loaded from an optional git-ignored `prices.local.json`
      (real prices stay out of the repo), else the sample list.
- [ ] 7. API: PDF generation, `GET /api/quotes/:id/pdf`; test checks
      content-type, PDF header and extracted text (customer, lines, total).
- [ ] 8. Web: React + Vite quoter form (customer + sections + gates) with
      live preview of the itemised quote, paint picker with colour
      swatches, cash / Zelle choice; component tests.
- [ ] 9. Web: save quote, download PDF, list of customers and their quotes.
- [ ] 10. End-to-end browser test of the whole flow, README final pass.
- [ ] 11. (Optional, owner decision) Customer-facing "request an estimate"
      form that produces a non-binding estimate range and a lead for
      staff to confirm.

## Decisions recorded

- **Stack:** Node.js + TypeScript API, React + Vite front end, server-side
  PDF, npm workspaces so the pure core is shared. Vitest for tests.
- **Name:** "Picketline" (invented; not any company's name).
- **Units:** feet / square feet; money in integer cents; each line is
  rounded to whole cents and the total is the sum of the lines.
- **Condition pricing:** three conditions (good / weathered / poor); worse
  condition adds a separate "surface prep" percentage line so the customer
  sees why the price is higher.
- **Real prices stay out of the repo.** The committed price list is
  sample values; the real rate, surcharges and paint list go in a
  git-ignored local file (step 6). The PDF shows power washing, cleaning
  and tops/detail work as "included at no charge" so the customer sees
  the full value of the job.
- **Payment:** cash = quoted amount; Zelle adds a flat surcharge line,
  applied after the minimum charge. Tips are not part of the quote; the
  PDF will carry an optional gratuity note.
- **Who enters the data:** staff quoter (default). Customer self-service
  is step 10, optional, and gives an estimate, not a binding quote.
- **Test gate:** `.claude/hooks/run-tests.sh` runs `npm test` on Stop.

## Needs from owner

- Nothing blocks the build. (The Google Maps key is no longer needed.)
- Confirm: rate is per square **foot** (owner wrote "per square inch");
  how the second side is charged (currently 2x area); Zelle extra is a
  flat amount on every job; the real paint brand/colour list.
- Before any real use: real prices, the business's wording for the PDF
  (terms, validity period, tax), and a decision on customer-data
  consent/retention. The demo ships with sample prices and fake data only.
