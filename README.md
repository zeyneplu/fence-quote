# Picketline — fence-staining quote demo

A portfolio project: a small tool for quoting fence-staining jobs from
hand-measured fence sections. **Work in progress** — see [PLAN.md](PLAN.md).

This is an independent demonstration project. It is not any company's
product and nothing is deployed. The prices in it are **illustrative**:
the per-square-foot rate is calibrated to a ballpark of about $1,500 for
an average fence, and the remaining figures (condition percentages, gate
charge, minimum charge, stain coverage and material costs) are placeholder
assumptions. It is not an official price list.

## What works right now

`packages/core`, a pure TypeScript library with tests:

- `stainableAreaSqFt` — fence length x height x sides stained.
- `calculateQuote` — turns fence sections (length, height, sides,
  condition) and a gate count into an itemised quote: staining per
  section, a surface-prep surcharge for weathered or poor fences, a
  per-gate charge, a minimum-charge adjustment and a payment-method
  surcharge (cash or Zelle). The quote also carries the chosen paint with
  its preview colour and the services included at no charge. Money is in
  whole cents.
- `estimateMaterials` / `estimateJobCosts` — pails of stain needed for an
  area and, for the business's own eyes, what a job leaves for the crew
  after materials.
- `DEFAULT_PRICE_LIST`, `DEFAULT_MATERIALS` — the illustrative defaults.

`packages/pdf`, tested by reading the generated PDF back:

- `renderQuotePdf` — a one-page (or multi-page for long jobs) US Letter
  estimate: business header with optional logo, customer, job summary
  with a stain-colour swatch, itemised charges, services included at no
  charge, total, notes and signature lines.
- `npm run sample-pdf` writes `out/sample-quote.pdf` for a fictional
  customer. Branding (name, logo, colours) is read from an optional
  git-ignored `branding.local/` folder; without it a neutral demo header
  is used.

There is no API, database or web page yet; those are planned steps.

## Run the tests

Requires Node.js 22+.

```sh
npm ci
npm test
npm run typecheck
```

## Planned

A REST API (Node.js + TypeScript) that saves customers and quotes to a
database and serves the quote PDF, and a React + Vite form for the
person doing the quoting. Fence lengths are entered by hand on purpose:
they are measured on site, not estimated from a map.

## Continuous integration

GitHub Actions (`.github/workflows/ci.yml`) runs on every push to `main`
and `build` and on pull requests to `main`: clean install, typecheck and
the test suite on Node 22 and 24, then it renders the sample quote PDF
and uploads it as a build artifact. There is no deployment step yet
because there is no server or web app to deploy.

## Licence

MIT, see [LICENSE](LICENSE).

## Credits

The working-method skills under `.claude/skills/` come from
[obra/superpowers](https://github.com/obra/superpowers) (MIT licence, see
`.claude/skills/SUPERPOWERS-LICENSE`).
