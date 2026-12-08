import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mapTeam } from './franchise-map.mjs';

const CANONICAL_CODES = [
  'ARI', 'ATL', 'BAL', 'BUF', 'CAR', 'CHI', 'CIN', 'CLE', 'DAL', 'DEN', 'DET', 'GB', 'HOU', 'IND', 'JAX', 'KC',
  'LAC', 'LAR', 'LV', 'MIA', 'MIN', 'NE', 'NO', 'NYG', 'NYJ', 'PHI', 'PIT', 'SEA', 'SF', 'TB', 'TEN', 'WAS',
];

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_PATH = path.join(ROOT, 'public', 'data', 'games.json');
const CSV_URL = 'https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv';

function parseCsvLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

export function parseGamesCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('CSV appears empty');
  }

  const headers = parseCsvLine(lines[0]);
  const idx = Object.fromEntries(headers.map((h, i) => [h.trim(), i]));

  const requiredCols = [
    'game_id',
    'season',
    'week',
    'game_type',
    'gameday',
    'away_team',
    'home_team',
    'away_score',
    'home_score',
    'location',
    'result',
    'spread_line',
  ];

  for (const col of requiredCols) {
    if (idx[col] === undefined) {
      throw new Error(`Missing required column: ${col}`);
    }
  }

  const games = [];
  let skippedIncomplete = 0;
  for (let i = 1; i < lines.length; i++) {
    const row = parseCsvLine(lines[i]);
    const rawResult = row[idx.result]?.trim();
    const rawSpread = row[idx.spread_line]?.trim();
    const rawAwayScore = row[idx.away_score]?.trim();
    const rawHomeScore = row[idx.home_score]?.trim();

    if (
      !rawResult ||
      rawResult === 'NA' ||
      rawResult === 'null' ||
      !rawSpread ||
      rawSpread === 'NA' ||
      rawSpread === 'null'
    ) {
      skippedIncomplete++;
      continue;
    }

    const result = Number(rawResult);
    const spread_line = Number(rawSpread);
    const away_score = Number(rawAwayScore);
    const home_score = Number(rawHomeScore);
    const season = Number(row[idx.season]);
    const week = Number(row[idx.week]);

    if (
      Number.isNaN(result) ||
      Number.isNaN(spread_line) ||
      Number.isNaN(season) ||
      Number.isNaN(week)
    ) {
      skippedIncomplete++;
      continue;
    }

    const location = row[idx.location]?.trim() === 'Neutral' ? 'Neutral' : 'Home';

    const rawTotal = idx.total_line === undefined ? '' : row[idx.total_line]?.trim();
    const totalLine = rawTotal && rawTotal !== 'NA' && rawTotal !== 'null' ? Number(rawTotal) : NaN;

    const num = (col) => {
      const raw = idx[col] === undefined ? '' : row[idx[col]]?.trim();
      return raw && raw !== 'NA' && raw !== 'null' ? Number(raw) : NaN;
    };
    const homeMl = num('home_moneyline');
    const awayMl = num('away_moneyline');
    const hasMl = Number.isFinite(homeMl) && Number.isFinite(awayMl);

    games.push({
      game_id: row[idx.game_id].trim(),
      season,
      week,
      game_type: row[idx.game_type].trim(),
      gameday: row[idx.gameday].trim(),
      away_team: mapTeam(row[idx.away_team]),
      home_team: mapTeam(row[idx.home_team]),
      away_score,
      home_score,
      location,
      result,
      spread_line,
      ...(Number.isFinite(totalLine) ? { total_line: totalLine } : {}),
      ...(hasMl ? { home_moneyline: homeMl, away_moneyline: awayMl } : {}),
    });
  }
  return { games, skippedIncomplete };
}

/**
 * Checks a freshly parsed dataset before it replaces the committed one. Returns a list of problems,
 * empty when the data looks sound. Catches an upstream format change or a truncated download.
 */
export function validateGames(games, previousCount = 0) {
  const problems = [];
  if (games.length < 1000) problems.push(`only ${games.length} games parsed`);
  if (previousCount > 0 && games.length < previousCount * 0.98) {
    problems.push(`game count fell from ${previousCount} to ${games.length}`);
  }
  const ids = new Set();
  let scoreMismatch = 0;
  let badSpread = 0;
  let badTeam = 0;
  const codes = new Set(CANONICAL_CODES);
  for (const g of games) {
    if (ids.has(g.game_id)) problems.push(`duplicate game_id ${g.game_id}`);
    ids.add(g.game_id);
    if (g.result !== g.home_score - g.away_score) scoreMismatch++;
    if (Math.abs(g.spread_line) > 40) badSpread++;
    if (!codes.has(g.home_team) || !codes.has(g.away_team)) badTeam++;
  }
  if (scoreMismatch > 0) problems.push(`${scoreMismatch} games where result is not home score minus away score`);
  if (badSpread > 0) problems.push(`${badSpread} games with a spread beyond 40 points`);
  if (badTeam > 0) problems.push(`${badTeam} games with an unknown team code`);
  return problems.slice(0, 10);
}

async function fetchCsv(retries = 2) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(CSV_URL, { signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`Failed to fetch CSV: ${res.status} ${res.statusText}`);
      return await res.text();
    } catch (err) {
      lastErr = err;
      console.warn(`Fetch attempt ${attempt + 1} failed: ${err.message}`);
      if (attempt < retries) await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
  }
  throw lastErr;
}

async function main() {
  console.log(`Fetching ${CSV_URL}...`);
  const text = await fetchCsv();
  const { games, skippedIncomplete } = parseGamesCsv(text);
  let previousCount = 0;
  try {
    previousCount = JSON.parse(fs.readFileSync(OUT_PATH, 'utf8')).length;
  } catch {
    // no previous file, nothing to compare with
  }
  const problems = validateGames(games, previousCount);
  if (problems.length > 0) {
    throw new Error(`Refusing to overwrite games.json:\n- ${problems.join('\n- ')}`);
  }
  fs.writeFileSync(OUT_PATH, JSON.stringify(games));
  console.log(
    `Wrote ${games.length} completed games to ${OUT_PATH} (skipped ${skippedIncomplete} incomplete/unplayed)`
  );
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
