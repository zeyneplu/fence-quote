# Picketline — fence-staining quote tool

[![CI](https://github.com/zeyneplu/fence-quote/actions/workflows/ci.yml/badge.svg)](https://github.com/zeyneplu/fence-quote/actions/workflows/ci.yml)

A small web tool for a fence-staining crew: enter the customer and the
hand-measured fence sections, see the price build up line by line, save
the quote, and open a branded PDF estimate. Customers and their quotes are
kept in a database so the business can follow up later.

This is an independent portfolio project. **Nothing is deployed yet.** The
prices in it are **illustrative**: the per-square-foot rate is calibrated
to a ballpark of about $1,500 for an average fence, and the remaining
figures (condition percentages, gate charge, minimum charge, stain
coverage and material costs) are placeholder assumptions. It is not an
official price list. All customers in tests and samples are fictional.

## What works right now

- **Quote form** (React): customer details with a "may we contact you
  later" consent box; any number of fence sections (length, height, one or
  both sides, condition); gates; cash or Zelle; stain colour picker with
  swatches. The total updates as you type, using the same pricing code the
  server runs.
- **Pricing rules** (pure TypeScript): area x rate per section, a surface-prep
  percentage for weathered or poor fences, per-gate charge, minimum
  charge, payment-method surcharge; services included at no charge are
  listed. Money is in whole cents.
- **Crew-only panel**: estimated stain and supplies for the job and what
  is left for labour. It is not on the customer's PDF.
- **Saved quotes and customers** (Postgres): a repeat customer is matched
  by email, or by phone number when there is no email. A saved quote keeps
  its price even if the price list changes later.
- **PDF estimate**: header with optional logo, customer, job summary with
  colour swatch, itemised charges, total, notes and signature lines.
- **Login**: one shared staff password; five wrong attempts lock that
  client out for 15 minutes.
- **REST API** under `/api` (Express): `login`, `logout`, `session`,
  `config`, `quotes/preview`, `quotes`, `quotes/:id`, `quotes/:id/pdf`,
  `customers`, `customers/:id`, `health`, `branding`.

Not built: editing or deleting customers and quotes, sending messages,
per-user accounts, automated backups. Fence lengths are entered by hand on
purpose: they are measured on site, not estimated from a map.

## Run it locally

Requires Node.js 22+. No database or settings are needed: without
`DATABASE_URL` the API keeps its data in an on-disk PGlite database under
`.data/`.

```sh
npm ci
npm run build      # builds the web app into apps/web/dist
npm start          # http://localhost:3000, password "picketline-dev"
```

For front-end work, run `npm run dev:api` and `npm run dev:web` in two
terminals and open the Vite URL.

## Tests

```sh
npm test           # unit, API and component tests (Vitest)
npm run typecheck
```

- Pricing, validation, materials and PDF content are tested as pure
  functions; the PDF tests read the generated file back and check its text.
- API tests run real HTTP requests against the Express app with an
  in-process Postgres (PGlite). Setting `TEST_DATABASE_URL` to a throwaway
  database runs the same tests through the production Postgres driver.
- `node scripts/e2e.cjs` drives the built app in a real browser (login,
  quote, save, PDF, customers, phone layout). It needs Playwright with
  Chromium and a running server, so it is run by hand, not in CI.

## Layout

```
packages/core   pricing, materials estimate, validation (no dependencies)
packages/pdf    PDF estimate renderer (pdfkit)
apps/api        Express API, Postgres storage, login
apps/web        React + Vite front end
scripts/        sample PDF generator, end-to-end script
```

## Continuous integration

GitHub Actions (`.github/workflows/ci.yml`) runs on every push to `main`
and `build` and on pull requests to `main`: clean install, typecheck,
tests and the web build on Node 22 and 24, then it renders a sample quote
PDF and uploads it as a build artifact.

## Deploying

The repo is set up for one free [Render](https://render.com) web service
plus a free [Neon](https://neon.com) Postgres database. This has been
tested locally in production mode against Postgres 16, **not on Render or
Neon themselves**.

1. In Neon, copy the project's **pooled** connection string.
2. In Render, create a **Web Service** from this repository: language
   **Node**, branch `main`, instance type **Free**, build command
   `npm ci && npm run build`, start command `npm start`, health check path
   `/api/health`. (`render.yaml` describes the same service as a
   Blueprint; its field names could not be checked against Render's live
   docs.)
3. Add environment variables: `DATABASE_URL` (the Neon string),
   `APP_PASSWORD` (12+ characters), `SESSION_SECRET` (32+ random
   characters), `NODE_ENV=production`, and optionally `BRAND_NAME`,
   `BRAND_TAGLINE`, `BRAND_CONTACT`.
4. Deploy. The tables are created on first start. Every push to `main`
   redeploys.

The free Render service sleeps after about 15 minutes without traffic and
takes up to a minute to wake. The database holds customer contact
details: keep the password private and set up a regular backup before
relying on it.

Secrets, real branding (`branding.local/`) and local price overrides
(`prices.local.json`, `materials.local.json`) are git-ignored.

## Licence

MIT, see [LICENSE](LICENSE).

## Credits

The working-method skills under `.claude/skills/` come from
[obra/superpowers](https://github.com/obra/superpowers) (MIT licence, see
`.claude/skills/SUPERPOWERS-LICENSE`).
