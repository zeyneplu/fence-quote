# Plan — Picketline (demo fence-staining quote tool)

Picketline is a made-up, neutral name. This is an independent portfolio
demonstration; all prices are clearly labelled sample values and any
customer records in it are fake.

Rules of work: one step per turn, test-first, commit + push to `build`
after every step (and to `main` when the owner asks), each step ends with something run and verified.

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
- [x] 4. Core: rate calibrated to the owner's reference job ($1,500 for
      an average ~1,000 sq ft fence); materials estimate (pails of stain,
      cost) and internal job-cost view (what is left for the crew).
- [x] 5. PDF template: `packages/pdf` `renderQuotePdf` (pdfkit) — logo /
      business header, customer, job summary with stain swatch, charges
      table, included services, total, notes, signature lines, multi-page.
      `npm run sample-pdf` writes `out/sample-quote.pdf`.
- [x] 6. CI: GitHub Actions — install, typecheck, tests (Node 22 + 24),
      sample PDF uploaded as an artifact. `main` fast-forwarded to `build`
      on the owner's instruction.
- [ ] 7. Core: customer + quote-request validation (name, email/phone,
      address, contact consent; section limits) returning field errors.
- [ ] 8. API: Node.js + TypeScript REST server, `GET /api/health` and
      `POST /api/quotes/preview` (stateless calculation), tested over HTTP.
- [ ] 9. API: Postgres (Neon) persistence behind a repository interface —
      customers and saved quotes; `POST /api/quotes`, `GET /api/quotes/:id`,
      `GET /api/customers`. Quote stores a snapshot of prices used.
      Price list loaded from an optional git-ignored `prices.local.json`
      (real prices stay out of the repo), else the sample list.
- [ ] 10. API: `GET /api/quotes/:id/pdf` serving the saved quote through
      `renderQuotePdf` with branding from `branding.local/`; HTTP test.
- [ ] 11. Web: React + Vite quoter form (customer + sections + gates) with
      live preview of the itemised quote, paint picker with colour
      swatches, cash / Zelle choice; component tests.
- [ ] 12. Web: save quote, download PDF, list of customers and their quotes.
- [ ] 13. End-to-end browser test of the whole flow, README final pass.
- [ ] 14. Login: a password gate before any customer data is reachable
      from the internet.
- [ ] 15. CD: `render.yaml` for one Render web service (API serving the
      built web app), auto-deploy from `main`; weekly database backup.
- [ ] 16. (Optional, owner decision) Customer-facing "request an estimate"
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
- **Prices (owner instruction, 2026-12-07):** the default rate is
  calibrated from the owner's figure of about $1,500 for an average fence,
  taken as ~1,000 sq ft -> $1.50 / sq ft; Zelle adds $200. Condition
  percentages, gate charge, minimum charge and all material figures are
  still assumptions. A git-ignored `prices.local.json` can override
  everything. The PDF shows power washing, cleaning
  and tops/detail work as "included at no charge" so the customer sees
  the full value of the job.
- **Payment:** cash = quoted amount; Zelle adds a flat surcharge line,
  applied after the minimum charge. Tips are not part of the quote; the
  PDF will carry an optional gratuity note.
- **Branding stays out of the repo.** The PDF template takes branding
  (name, tagline, contact lines, logo, accent colour) as input. The real
  business logo and name live in the git-ignored `branding.local/`
  folder; the committed default is the neutral "Picketline (demo)".
- **PDF library:** pdfkit (pure Node, no browser needed on the server).
  Tests read the PDF back with pdfjs-dist and assert on the text.
- **Hosting (owner decision, 2026-12-07):** Render free web service +
  Neon free Postgres, both in the Ohio region. Storage is therefore
  Postgres, not SQLite. Connection strings are secrets: they live in
  Render's environment variables and a local `.env`, never in the repo.
  Tests will run against an in-process Postgres (pglite) or a throwaway
  database, not the owner's Neon project.
- **Who enters the data:** staff quoter (default). Customer self-service
  is the last step, optional, and gives an estimate, not a binding quote.
- **Test gate:** `.claude/hooks/run-tests.sh` runs `npm test` on Stop.

## Needs from owner

- Nothing blocks the build. (The Google Maps key is no longer needed.)
- Material figures (could not be fetched: store sites are not reachable
  from the build container): stain coverage in sq ft per gallon as the
  crew actually gets it, price paid per 5-gallon pail, other supplies per
  job. Placeholders: 125 sq ft/gal, $200/pail, $50 supplies.
- Size of the "average fence" behind the $1,500 figure (assumed ~165 ft
  x 6 ft, one side).
- Neon connection strings (pooled + direct) pasted into Render's
  environment variables as `DATABASE_URL` / `DATABASE_URL_UNPOOLED` when
  the Render service is created (step 15). Neon project
  `polished-water-70256964`.
- Business contact details for the PDF header (phone, email, service
  area) and any standard terms wording.
- Confirm:
  how the second side is charged (currently 2x area); Zelle extra is a
  flat amount on every job; the real paint brand/colour list.
- Before any real use: real prices, the business's wording for the PDF
  (terms, validity period, tax), and a decision on customer-data
  consent/retention. The demo ships with sample prices and fake data only.
