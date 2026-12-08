import type { GameRecord } from '../types/nfl';

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** True when a parsed row has every field the analysis reads, with sane types. */
export function isGameRecord(v: unknown): v is GameRecord {
  if (!v || typeof v !== 'object') return false;
  const g = v as Record<string, unknown>;
  return (
    typeof g.game_id === 'string' &&
    isNum(g.season) &&
    isNum(g.week) &&
    typeof g.game_type === 'string' &&
    typeof g.gameday === 'string' &&
    typeof g.home_team === 'string' &&
    typeof g.away_team === 'string' &&
    isNum(g.home_score) &&
    isNum(g.away_score) &&
    (g.location === 'Home' || g.location === 'Neutral') &&
    isNum(g.result) &&
    isNum(g.spread_line) &&
    (g.total_line === undefined || isNum(g.total_line)) &&
    (g.home_moneyline === undefined || isNum(g.home_moneyline)) &&
    (g.away_moneyline === undefined || isNum(g.away_moneyline))
  );
}

/** Parse the dataset payload, dropping malformed rows. Throws when nothing usable is left. */
export function parseGamesPayload(data: unknown): { games: GameRecord[]; dropped: number } {
  if (!Array.isArray(data)) throw new Error('The games file is not a list of games');
  const games = data.filter(isGameRecord);
  if (games.length === 0) throw new Error('The games file has no usable rows');
  return { games, dropped: data.length - games.length };
}
