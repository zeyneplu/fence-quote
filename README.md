# Picketline — fence-staining quote demo

A portfolio project: a small tool for quoting fence-staining jobs from
hand-measured fence sections. **Work in progress** — see [PLAN.md](PLAN.md).

This is an independent demonstration project. It is not any company's
product, nothing is deployed, and the prices in it are **made-up sample
values**, not real prices.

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
- `SAMPLE_PRICE_LIST` — the labelled sample prices.

There is no API, database, web page or PDF yet; those are planned steps.

## Run the tests

Requires Node.js 22+.

```sh
npm ci
npm test
npm run typecheck
```

## Planned

A REST API (Node.js + TypeScript) that saves customers and quotes to a
database and renders the quote as a PDF, and a React + Vite form for the
person doing the quoting. Fence lengths are entered by hand on purpose:
they are measured on site, not estimated from a map.

## Licence

MIT, see [LICENSE](LICENSE).

## Credits

The working-method skills under `.claude/skills/` come from
[obra/superpowers](https://github.com/obra/superpowers) (MIT licence, see
`.claude/skills/SUPERPOWERS-LICENSE`).
