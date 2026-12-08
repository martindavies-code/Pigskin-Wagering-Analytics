import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_PATH = path.join(ROOT, 'public', 'data', 'games.json');
const CSV_URL = 'https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv';

const FRANCHISE_MAP = {
  STL: 'LAR',
  LA: 'LAR',
  SD: 'LAC',
  OAK: 'LV',
  WSH: 'WAS',
};

function mapTeam(code) {
  const clean = (code || '').trim();
  return FRANCHISE_MAP[clean] || clean;
}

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

async function main() {
  console.log(`Fetching ${CSV_URL}...`);
  const res = await fetch(CSV_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch CSV: ${res.status} ${res.statusText}`);
  }
  const text = await res.text();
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
      continue;
    }

    const location = row[idx.location]?.trim() === 'Neutral' ? 'Neutral' : 'Home';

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
    });
  }

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(games));
  console.log(`Wrote ${games.length} completed games to ${OUT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
