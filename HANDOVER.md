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

## Copy audit + narrative summary (branch `copy-audit-summary`)

- New "Your selection in words" box (`NarrativeSummary`, `src/lib/summary.ts`, 5 tests): states window, season/neutral flags, split, odds, stake and break-even, then best/worst club (league view) or record, ROI, p-value wording and best/worst split (team view). Handles empty windows and small samples.
- Essay: removed hardcoded team stories that were not tied to the data (Denver/SF "tied atop 75.0%", "second-worst 25.0%", Denver "unbeaten at home"). Leader, laggard and bottom three now come from the data. Fixed Atlanta wrongly described as NFC East. Wording that depended on direction (road-dog vs break-even, visitors vs favourites, Dallas up/down) is now conditional.
- UI labels: "Vig" to "Odds", "Hatch Bars" to "Hatched bars", "Selected Span & Sample" to "Selected window", "Top Performing Club" to "Most Profitable Club", table header jargon removed, "Avg Margin" to "Avg ATS Margin".

## Over/unders and essay refresh (branch `ou-analysis`)

- Data: `scripts/fetch-games.mjs` now also keeps nflverse `total_line` (optional per row). `public/data/games.json` regenerated: same 7,468 games, every other field unchanged (checked row by row), all rows now carry `total_line`. Only the closing total is used, not the over/under prices, so both sides are priced at the odds you select.
- `src/lib/totals.ts` (`computeTotals`, 8 tests): overs/unders/pushes per club, per closing-total bucket and in aggregate, average points vs the line, net on overs and unders. Honours the window, playoffs, neutral-site and home/road/favourite filters; the league aggregate counts each game once.
- New "Over/Unders" panel (`TotalsPanel`) under the situational matrix in league and team views; the summary box gains over/under lines in plain words.
- Essay rewritten in an Economist/Spiegelhalter voice: natural frequencies ("39 in 100 coin-flippers"), explicit break-even and coin-flip loss, and a new over/unders section. All figures are computed from the data at render time.
- `binomialUpperTail` added to `analytics.ts` (tested).
- Fixed a pre-existing "lost +£909.09" sign slip in the essay's laggard bullet.

