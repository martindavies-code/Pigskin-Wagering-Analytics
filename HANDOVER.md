# Handover — 2026-12-08 (Instinct)

## What changed (branch `hardening-polish`, merged to main)

- **Pages publishing**: `vite.config.ts` base `/Pigskin-Wagering-Analytics/`; data fetch now
  uses `import.meta.env.BASE_URL` (was a root-absolute path that 404s on project Pages).
  New `.github/workflows/deploy.yml` (Pages source: GitHub Actions) and `ci.yml`
  (lint + vitest + build on push/PR).
- **Real tests** (`npx vitest run`, 36 tests): ATS outcome grading incl. pushes, neutral and
  pick'em exclusion footnotes, home/road fav/dog splits, season and season-week windows,
  ROI on decided stakes, exact two-sided binomial p-value, franchise map, CSV parser, and a
  dataset invariant test (canonical team codes, `result = home − away`, unique game ids).
- **Editorial essay now computes its figures live** from the dataset (latest season, -110,
  £100, REG only) instead of hardcoding them. Several hardcoded numbers were wrong vs the
  data (NYG/CLE mix-up, ARI home dogs 1-5 not 0-5, DAL figures, week-12 favourite/visitor
  split). All essay numbers are now derived at render time; the narrative text still names
  specific 2026 stories and will need a refresh as the season moves on.
- **Polish pass** (per polish-dashboard): dropped IBM Plex Mono (tabular numerals via
  `font-variant-numeric` on Inter), league table becomes cards below 720px (no sideways
  scrolling), dynamic latest-season label, removed unused Vite template assets/CSS.
- `scripts/fetch-games.mjs` refactored: franchise map + parser exported for tests; sanity
  check aborts on tiny parses.

## Verified

- `npm run lint` clean (1 pre-existing react-compiler note), `npx vitest run` 36/36,
  `npm run build` clean. Live URL verified in browser after deploy.

## Watch items

- Essay narrative (which teams are the story) is static text; figures stay live.
- Weekly data refresh commits to main and triggers a redeploy.
