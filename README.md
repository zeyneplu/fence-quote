# Picketline — fence-staining quote demo

A portfolio project: a small tool for quoting fence-staining jobs from the
fence's measured length. **Work in progress** — see [PLAN.md](PLAN.md).

This is an independent demonstration project. It is not any company's
product, nothing is deployed, and any prices that appear in it are
**made-up sample values**, not real prices.

## What works right now

- `packages/core`: one pure, tested function, `stainableAreaSqFt`
  (fence length x height x sides stained, in square feet).

There is no API, web page, map or PDF yet; those are planned steps.

## Run the tests

Requires Node.js 22+.

```sh
npm ci
npm test
npm run typecheck
```

## Planned

Address lookup, a map to draw/measure the fence line (behind an interface,
with a keyless default), pricing rules (per-square-foot rate, gates,
minimum charge) and a downloadable PDF quote. Stack: Node.js + TypeScript
API, React + Vite front end.

## Credits

The working-method skills under `.claude/skills/` come from
[obra/superpowers](https://github.com/obra/superpowers) (MIT licence, see
`.claude/skills/SUPERPOWERS-LICENSE`).
