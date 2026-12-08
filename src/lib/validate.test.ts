import { describe, it, expect } from 'vitest';
import { isGameRecord, parseGamesPayload } from './validate';

const row = {
  game_id: 'a', season: 2026, week: 1, game_type: 'REG', gameday: '2026-09-10', away_team: 'BUF', home_team: 'KC',
  away_score: 20, home_score: 24, location: 'Home', result: 4, spread_line: 3,
};

describe('dataset validation', () => {
  it('accepts a complete row, with or without optional prices', () => {
    expect(isGameRecord(row)).toBe(true);
    expect(isGameRecord({ ...row, total_line: 44.5, home_moneyline: -150, away_moneyline: 130 })).toBe(true);
  });
  it('rejects rows with missing or wrong-typed fields', () => {
    expect(isGameRecord({ ...row, result: 'NA' })).toBe(false);
    expect(isGameRecord({ ...row, location: 'Away' })).toBe(false);
    expect(isGameRecord({ ...row, total_line: NaN })).toBe(false);
    expect(isGameRecord(null)).toBe(false);
  });
  it('drops bad rows and throws when nothing is usable', () => {
    expect(parseGamesPayload([row, { nope: 1 }])).toEqual({ games: [row], dropped: 1 });
    expect(() => parseGamesPayload({})).toThrow();
    expect(() => parseGamesPayload([{ nope: 1 }])).toThrow();
  });
});
