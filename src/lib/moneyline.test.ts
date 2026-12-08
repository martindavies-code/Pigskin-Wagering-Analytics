import { describe, it, expect } from 'vitest';
import { computeMoneyline, mlImplied, mlProfitPerUnit, noVigProb } from './moneyline';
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
    result: 4, spread_line: 3, home_moneyline: -150, away_moneyline: 130, ...p,
  };
}

describe('moneyline maths', () => {
  it('converts prices', () => {
    expect(mlProfitPerUnit(-200)).toBeCloseTo(0.5);
    expect(mlProfitPerUnit(150)).toBeCloseTo(1.5);
    expect(mlImplied(-150)).toBeCloseTo(0.6);
    expect(mlImplied(150)).toBeCloseTo(0.4);
    expect(noVigProb(-150, 130)).toBeCloseTo(0.6 / (0.6 + 100 / 230), 6);
  });
});

describe('computeMoneyline', () => {
  const games = [
    g({ game_id: 'a' }), // home favourite wins
    g({ game_id: 'b', home_score: 10, away_score: 13, result: -3, home_moneyline: -200, away_moneyline: 170, spread_line: 4 }), // home fav loses
    g({ game_id: 'c', home_score: 20, away_score: 20, result: 0 }), // tie
    g({ game_id: 'd', home_moneyline: undefined, away_moneyline: undefined }), // no price
  ];

  it('grades backing the favourite at real prices and ties return the stake', () => {
    const r = computeMoneyline(games, cfg, null);
    expect(r.gamesInWindow).toBe(4);
    expect(r.gamesWithPrice).toBe(3);
    expect(r.favourites.wins).toBe(1);
    expect(r.favourites.losses).toBe(1);
    expect(r.favourites.ties).toBe(1);
    expect(r.favourites.profit).toBeCloseTo(100 * (100 / 150) - 100, 6);
    expect(r.underdogs.profit).toBeCloseTo(-100 + 100 * 1.7 - 0, 6);
  });

  it('pools both sides of every priced game in the aggregate', () => {
    const r = computeMoneyline(games, cfg, null);
    expect(r.aggregate.wins).toBe(r.aggregate.losses);
    expect(r.aggregate.bets).toBe(6);
  });

  it('treats games where spread and moneyline disagree, or prices tie, as pick-ems, not favourite or underdog', () => {
    const pk = [
      g({ game_id: 'p1', spread_line: 1, home_moneyline: -103, away_moneyline: -107, result: 3 }), // spread: home, ML: away
      g({ game_id: 'p2', spread_line: -1, home_moneyline: -105, away_moneyline: -105, result: 3 }), // equal prices
      g({ game_id: 'p3', spread_line: 0, home_moneyline: -110, away_moneyline: -110, result: 3 }), // pick'em spread
      g({ game_id: 'p4', spread_line: 3, home_moneyline: -150, away_moneyline: 130, result: 3 }), // agree
    ];
    const r = computeMoneyline(pk, cfg, null);
    expect(r.gamesWithPrice).toBe(4);
    expect(r.pickemGames).toBe(3);
    expect(r.favourites.bets).toBe(1);
    expect(r.underdogs.bets).toBe(1);
    expect(r.aggregate.bets).toBe(8);
  });

  it('team view counts only that club and its role splits', () => {
    const r = computeMoneyline(games, cfg, 'BUF');
    expect(r.aggregate.bets).toBe(3);
    expect(r.aggregate.wins).toBe(1);
    expect(r.road.bets).toBe(3);
    expect(r.home.bets).toBe(0);
  });

  it('reports nothing for games without prices', () => {
    const r = computeMoneyline([g({ home_moneyline: undefined, away_moneyline: undefined })], cfg, null);
    expect(r.gamesWithPrice).toBe(0);
    expect(r.aggregate.bets).toBe(0);
  });
});
