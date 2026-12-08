import { describe, it, expect } from 'vitest';
import { computeTotals } from './totals';
import { americanToDecimal, type AnalysisConfig } from './analytics';
import type { GameRecord } from '../types/nfl';

const cfg: AnalysisConfig = {
  start: { season: 2026, week: 1 },
  end: { season: 2026, week: 18 },
  granularity: 'season',
  situational: 'all',
  includePlayoffs: false,
  includeNeutral: true,
  decimalOdds: americanToDecimal(-110),
  stake: 100,
};

function g(p: Partial<GameRecord>): GameRecord {
  return {
    game_id: 'x', season: 2026, week: 1, game_type: 'REG', gameday: '2026-09-10',
    away_team: 'BUF', home_team: 'KC', away_score: 20, home_score: 24, location: 'Home',
    result: 4, spread_line: 3, total_line: 40, ...p,
  };
}

describe('computeTotals', () => {
  const games = [
    g({ game_id: 'a', home_score: 30, away_score: 20, total_line: 45.5, result: 10 }), // 50 over
    g({ game_id: 'b', home_score: 10, away_score: 13, total_line: 45.5, result: -3, spread_line: -2 }), // 23 under
    g({ game_id: 'c', home_score: 20, away_score: 20, total_line: 40, result: 0 }), // push
  ];

  it('grades overs, unders and pushes and counts each game once in the aggregate', () => {
    const r = computeTotals(games, cfg, null);
    expect(r.aggregate.overs).toBe(1);
    expect(r.aggregate.unders).toBe(1);
    expect(r.aggregate.pushes).toBe(1);
    expect(r.aggregate.games).toBe(3);
    expect(r.aggregate.overPct).toBe(50);
  });

  it('credits both clubs in a game', () => {
    const r = computeTotals(games, cfg, null);
    const kc = r.clubs.find((c) => c.team === 'KC')!;
    const buf = r.clubs.find((c) => c.team === 'BUF')!;
    expect(kc.games).toBe(3);
    expect(buf.games).toBe(3);
    expect(kc.overs).toBe(1);
  });

  it('prices overs and unders at the selected odds', () => {
    const r = computeTotals(games, cfg, null).aggregate;
    // one over win (+90.91), one under win is the mirror image of one over loss
    expect(r.overProfit).toBeCloseTo(100 * (americanToDecimal(-110) - 1) - 100, 2);
    expect(r.underProfit).toBeCloseTo(r.overProfit, 2);
    const lopsided = computeTotals([games[0]], cfg, null).aggregate;
    expect(lopsided.overProfit).toBeCloseTo(90.91, 1);
    expect(lopsided.underProfit).toBe(-100);
    expect(lopsided.overRoiPct).toBeCloseTo(90.91, 1);
  });

  it('averages the margin against the line', () => {
    const r = computeTotals([games[0], games[1]], cfg, null).aggregate;
    expect(r.avgMargin).toBeCloseTo((4.5 + -22.5) / 2, 5);
    expect(r.avgTotal).toBe(36.5);
  });

  it('buckets by closing line', () => {
    const r = computeTotals(games, cfg, null);
    expect(r.buckets.find((b) => b.label === 'Line 45 to 49.5')!.games).toBe(2);
    expect(r.buckets.find((b) => b.label === 'Line 40 to 44.5')!.games).toBe(1);
  });

  it('respects playoffs, window and the team filter', () => {
    const more = [...games, g({ game_id: 'p', game_type: 'DIV', home_score: 50, away_score: 40 }), g({ game_id: 'old', season: 2025 })];
    expect(computeTotals(more, cfg, null).aggregate.games).toBe(3);
    expect(computeTotals(more, { ...cfg, includePlayoffs: true }, null).aggregate.games).toBe(4);
    const other = [...games, g({ game_id: 'z', home_team: 'DEN', away_team: 'LV', home_score: 40, away_score: 40 })];
    expect(computeTotals(other, cfg, 'KC').aggregate.games).toBe(3);
  });

  it('applies the situational filter from the club side', () => {
    const r = computeTotals(games, { ...cfg, situational: 'home_fav' }, null);
    // game b has the away side favoured, so only a and c count
    expect(r.aggregate.games).toBe(2);
    expect(r.clubs.find((c) => c.team === 'BUF')!.games).toBe(0);
  });

  it('skips games without a total line', () => {
    const r = computeTotals([g({ total_line: undefined })], cfg, null);
    expect(r.aggregate.games).toBe(0);
  });
});
