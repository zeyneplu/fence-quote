# Plan — Picketline (demo fence-staining quote tool)

Picketline is a made-up, neutral name. This is an independent portfolio
demonstration; all prices are clearly labelled sample values.

Rules of work: one step per turn, test-first, commit + push to `build`
after every step, each step ends with something run and verified.

## Steps

- [x] 1. Scaffold npm workspace (TypeScript + Vitest), `packages/core` with
      first pure function `stainableAreaSqFt` (length x height x sides),
      Stop-hook test gate, README, .gitignore, .env.example.
- [ ] 2. Core: fence geometry — length of a fence line from manually entered
      segments (feet) and from lat/lng points (haversine), total length.
- [ ] 3. Core: pricing rules — per-sq-ft rate, gates, minimum charge, money
      in integer cents; returns itemised line items + total.
- [ ] 4. Core: quote input validation + `buildQuote` (segments + options ->
      itemised quote) with a labelled sample price list.
- [ ] 5. API: Node.js + TypeScript REST server, `POST /api/quotes` and
      `GET /api/health`, tested over HTTP.
- [ ] 6. API: PDF generation, `POST /api/quotes/pdf` returns a PDF; test
      checks content-type, PDF header and extracted text.
- [ ] 7. Web: React + Vite app with manual segment entry form calling the
      API and showing the itemised quote; component tests.
- [ ] 8. Web: `MapProvider` interface + keyless implementation (manual
      entry; free tile map if reachable) to draw/measure the fence line.
- [ ] 9. Web: address search behind a `Geocoder` interface (keyless
      implementation), "Download PDF" button.
- [ ] 10. Google Maps `MapProvider` adapter behind the same interface
      (inactive without a key), end-to-end browser test of the keyless
      flow, README final pass.

## Decisions recorded

- **Stack:** as suggested — Node.js + TypeScript API, React + Vite front
  end, server-side PDF. npm workspaces monorepo so the pure core is shared
  by API and web. Vitest for tests (fast, TS without a build step).
- **Name:** "Picketline" (invented; not any company's name).
- **Units:** feet / square feet; money will be integer cents to avoid
  floating-point rounding in totals.
- **Test gate:** `.claude/hooks/run-tests.sh` runs `npm test` on Stop
  (installs with `npm ci` first if `node_modules` is missing).

## Needs from owner

- **Google Maps API key** (Maps JavaScript + Geocoding/Places) with
  billing enabled, for the optional Google map provider in step 10. To be
  supplied via `.env` (`GOOGLE_MAPS_API_KEY`), never committed. The app is
  built and tested without it.
