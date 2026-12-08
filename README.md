# Pigskin Wagering Analytics

NFL against-the-spread (ATS) ledger, 1999–present, built from nflverse schedules and closing
spread lines. Flat-stake backtest of backing any club (or any situational split) against the
closing number, with vig-adjusted profit, ROI, cover rates and binomial significance.

Live site: <https://martindavies-code.github.io/Pigskin-Wagering-Analytics/>

## Stack

Vite + React 19 + TypeScript. No backend: the dataset is a pre-built `public/data/games.json`
refreshed weekly from nflverse `games.csv` by a scheduled GitHub Action
(`.github/workflows/update-games.yml`, Tuesdays 10:00 UTC after Monday Night Football).

## Develop

```bash
npm ci
npm run dev
```

## Test, lint, build

```bash
npm run lint    # oxlint
npx vitest run  # analytics unit tests + dataset invariants
npm run build   # tsc -b && vite build (runs in CI and on deploy)
```

## Deploy

Pushes to `main` deploy automatically to GitHub Pages via `.github/workflows/deploy.yml`
(Pages source: GitHub Actions).

## Conventions

- Franchise codes are canonicalised to current nflverse abbreviations in the data pipeline
  (`scripts/franchise-map.mjs`): STL/LA → LAR, SD → LAC, OAK → LV, WSH → WAS.
- Spread convention follows nflverse: positive `spread_line` = home favoured; a team covers
  when its score margin beats its spread. Pushes count as neither win nor loss and are
  excluded from cover %, ROI and the binomial p-value (exact two-sided vs p=0.5).
- Profit assumes a flat stake at configurable vig (default -110, £100).
