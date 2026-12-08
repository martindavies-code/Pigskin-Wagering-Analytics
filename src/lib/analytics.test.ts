import { describe, it, expect } from 'vitest';
import {
  americanToDecimal,
  breakEvenRate,
  computeLeagueStats,
  computeSituationalMatrix,
  formatCurrency,
  formatSpread,
  isGameInTimeWindow,
  twoSidedBinomialPValue,
  type AnalysisConfig,
} from './analytics';
import { CANONICAL_TEAM_CODES, type GameRecord } from '../types/nfl';

const baseConfig: AnalysisConfig = {
  start: { season: 2026, week: 1 },
  end: { season: 2026, week: 18 },
  granularity: 'season',
  situational: 'all',
  includePlayoffs: false,
  includeNeutral: true,
  decimalOdds: americanToDecimal(-110),
  stake: 100,
};

function game(partial: Partial<GameRecord>): GameRecord {
  return {
    game_id: '2026_01_AWAY_HOME',
    season: 2026,
    week: 1,
    game_type: 'REG',
    gameday: '2026-09-10',
    away_team: 'BUF',
    home_team: 'KC',
    away_score: 20,
    home_score: 27,
    location: 'Home',
    result: 7,
    spread_line: 3.5,
    ...partial,
  };
}

describe('americanToDecimal', () => {
  it('converts standard -110 to 1.909', () => {
    expect(americanToDecimal(-110)).toBeCloseTo(1.9090909, 5);
  });
  it('converts -105', () => {
    expect(americanToDecimal(-105)).toBeCloseTo(1.9523810, 5);
  });
  it('converts positive odds', () => {
    expect(americanToDecimal(150)).toBeCloseTo(2.5, 5);
  });
});

describe('breakEvenRate', () => {
  it('is 52.38% at -110', () => {
    expect(breakEvenRate(americanToDecimal(-110))).toBeCloseTo(52.380952, 4);
  });
  it('is 100% at evens', () => {
    expect(breakEvenRate(2)).toBeCloseTo(50, 5);
  });
});

describe('twoSidedBinomialPValue', () => {
  it('is 1 with no decided games', () => {
    expect(twoSidedBinomialPValue(0, 0)).toBe(1);
  });
  it('is 1 at the most likely outcome', () => {
    expect(twoSidedBinomialPValue(5, 10)).toBeCloseTo(1, 10);
  });
  it('equals exact two-sided tail for 10/10', () => {
    // P = 2 * 0.5^10
    expect(twoSidedBinomialPValue(10, 10)).toBeCloseTo(2 / 1024, 9);
  });
  it('equals exact two-sided tail for 8/10', () => {
    // pmf(k) for k=0,1,2,8,9,10 are <= pmf(8): p = 2*(1+10+45)/1024
    expect(twoSidedBinomialPValue(8, 10)).toBeCloseTo(112 / 1024, 9);
  });
  it('is symmetric', () => {
    expect(twoSidedBinomialPValue(2, 10)).toBeCloseTo(twoSidedBinomialPValue(8, 10), 10);
  });
});

describe('computeLeagueStats', () => {
  it('credits home cover when result beats the spread', () => {
    const { teams } = computeLeagueStats([game({})], baseConfig);
    const kc = teams.find((t) => t.team === 'KC')!;
    const buf = teams.find((t) => t.team === 'BUF')!;
    expect([kc.wins, kc.losses, kc.pushes]).toEqual([1, 0, 0]);
    expect([buf.wins, buf.losses, buf.pushes]).toEqual([0, 1, 0]);
    expect(kc.netProfit).toBeCloseTo(100 * (americanToDecimal(-110) - 1), 5);
    expect(buf.netProfit).toBeCloseTo(-100, 5);
  });

  it('grades a push as a push with zero profit', () => {
    const { teams } = computeLeagueStats([game({ result: 3, spread_line: 3 })], baseConfig);
    const kc = teams.find((t) => t.team === 'KC')!;
    expect([kc.wins, kc.losses, kc.pushes]).toEqual([0, 0, 1]);
    expect(kc.netProfit).toBe(0);
    expect(kc.decided).toBe(0);
    expect(kc.coverPct).toBe(0);
  });

  it('counts underdog cover via team spread sign', () => {
    // away dog +3.5 loses by 3 -> away covers
    const { teams } = computeLeagueStats([game({ result: 3, spread_line: 3.5 })], baseConfig);
    const buf = teams.find((t) => t.team === 'BUF')!;
    expect(buf.wins).toBe(1);
    expect(buf.gamePoints[0].teamSpread).toBeCloseTo(3.5, 5);
  });

  it('excludes neutral games when includeNeutral is false', () => {
    const g = game({ location: 'Neutral' });
    const { teams, footnote } = computeLeagueStats([g], { ...baseConfig, includeNeutral: false });
    expect(footnote.neutralExcluded).toBe(1);
    expect(teams.find((t) => t.team === 'KC')!.games).toBe(0);
    const incl = computeLeagueStats([g], { ...baseConfig, includeNeutral: true });
    expect(incl.teams.find((t) => t.team === 'KC')!.games).toBe(1);
  });

  it('excludes playoffs unless requested', () => {
    const g = game({ game_type: 'DIV' });
    const noPo = computeLeagueStats([g], baseConfig);
    expect(noPo.teams.find((t) => t.team === 'KC')!.games).toBe(0);
    const po = computeLeagueStats([g], { ...baseConfig, includePlayoffs: true });
    expect(po.teams.find((t) => t.team === 'KC')!.games).toBe(1);
  });

  it('home_fav only counts true home favourites, not neutral', () => {
    const g1 = game({ spread_line: 3.5 }); // home fav at home
    const g2 = game({ game_id: 'x2', spread_line: 3.5, location: 'Neutral' });
    const cfg = { ...baseConfig, situational: 'home_fav' as const };
    const { teams, footnote } = computeLeagueStats([g1, g2], cfg);
    expect(teams.find((t) => t.team === 'KC')!.games).toBe(1);
    expect(footnote.neutralExcluded).toBe(1);
  });

  it('road_dog counts the away team when home is favoured', () => {
    const cfg = { ...baseConfig, situational: 'road_dog' as const };
    const { teams } = computeLeagueStats([game({ spread_line: 3.5 })], cfg);
    expect(teams.find((t) => t.team === 'BUF')!.games).toBe(1);
    expect(teams.find((t) => t.team === 'KC')!.games).toBe(0);
  });

  it('pick-ems are excluded from fav/dog splits and footnoted', () => {
    const g = game({ spread_line: 0, result: 3 });
    const cfg = { ...baseConfig, situational: 'home_fav' as const };
    const { teams, footnote } = computeLeagueStats([g], cfg);
    expect(footnote.pickemExcluded).toBe(1);
    expect(teams.find((t) => t.team === 'KC')!.games).toBe(0);
  });

  it('respects season window', () => {
    const old = game({ season: 2020, week: 1, game_id: 'old' });
    const cfg = { ...baseConfig, start: { season: 2021, week: 1 }, end: { season: 2025, week: 18 } };
    const { teams } = computeLeagueStats([old], cfg);
    expect(teams.find((t) => t.team === 'KC')!.games).toBe(0);
  });

  it('respects season-week window boundaries', () => {
    const wk10 = game({ week: 10 });
    const wk12 = game({ week: 12, game_id: 'wk12' });
    const cfg = {
      ...baseConfig,
      granularity: 'season_week' as const,
      start: { season: 2026, week: 10 },
      end: { season: 2026, week: 11 },
    };
    const { teams } = computeLeagueStats([wk10, wk12], cfg);
    expect(teams.find((t) => t.team === 'KC')!.games).toBe(1);
  });

  it('computes ROI on decided stakes only', () => {
    const games = [
      game({ result: 7, spread_line: 3.5, game_id: 'w' }),
      game({ result: 0, spread_line: 3.5, game_id: 'l' }),
      game({ result: 3, spread_line: 3, game_id: 'p' }),
    ];
    const { teams } = computeLeagueStats(games, baseConfig);
    const kc = teams.find((t) => t.team === 'KC')!;
    const profit = 100 * (americanToDecimal(-110) - 1) - 100;
    expect(kc.netProfit).toBeCloseTo(profit, 5);
    expect(kc.roiPct).toBeCloseTo((profit / 200) * 100, 5);
  });

  it('marks small samples below 15 decided games', () => {
    const { teams } = computeLeagueStats([game({})], baseConfig);
    expect(teams.find((t) => t.team === 'KC')!.isSmallSample).toBe(true);
  });

  it('league average curve averages team running profit by game index', () => {
    const g1 = game({ result: 7, spread_line: 3.5, game_id: 'a' });
    const g2 = game({ result: -4, spread_line: -2, game_id: 'b', week: 2 });
    const { leagueAvgCurve } = computeLeagueStats([g1, g2], baseConfig);
    expect(leagueAvgCurve).toHaveLength(2);
    // With -110 vig the two-sided average loses the commission:
    // (90.909 - 100) / 2 = -4.545 per decided game
    expect(leagueAvgCurve[0].avgProfit).toBeCloseTo(-4.5454545, 4);
  });
});

describe('computeSituationalMatrix', () => {
  it('splits strict home/road fav/dog buckets', () => {
    const games = [
      game({ spread_line: 3.5, result: 7, game_id: 'a' }), // home fav covers
      game({ spread_line: -2, result: 7, game_id: 'b', week: 2 }), // away fav, home (dog) loses
    ];
    const m = computeSituationalMatrix(games, baseConfig, null);
    expect([m.homeFav.wins, m.homeFav.losses]).toEqual([1, 0]);
    // away favourite (spread -2) loses ATS when home wins by 7
    expect([m.roadFav.wins, m.roadFav.losses]).toEqual([0, 1]);
    expect([m.homeDog.wins, m.homeDog.losses]).toEqual([1, 0]);
    // in game a the away side is the road underdog and loses ATS
    expect([m.roadDog.wins, m.roadDog.losses]).toEqual([0, 1]);
  });

  it('excludes neutral and pick-ems', () => {
    const games = [
      game({ location: 'Neutral', spread_line: 3.5, game_id: 'n' }),
      game({ spread_line: 0, result: 3, game_id: 'p', week: 2 }),
    ];
    const m = computeSituationalMatrix(games, baseConfig, null);
    expect(m.homeFav.games + m.homeDog.games + m.roadFav.games + m.roadDog.games).toBe(0);
  });
});

describe('isGameInTimeWindow', () => {
  it('compares season*100+week in week mode', () => {
    const g = game({ season: 2026, week: 9 });
    expect(isGameInTimeWindow(g, { season: 2025, week: 18 }, { season: 2026, week: 9 }, 'season_week')).toBe(true);
    expect(isGameInTimeWindow(g, { season: 2026, week: 10 }, { season: 2026, week: 18 }, 'season_week')).toBe(false);
  });
});

describe('formatting', () => {
  it('formatSpread shows PK at zero and sign otherwise', () => {
    expect(formatSpread(0)).toBe('PK');
    expect(formatSpread(3.5)).toBe('+3.5');
    expect(formatSpread(-7)).toBe('-7.0');
  });
  it('formatCurrency signs and formats GBP', () => {
    expect(formatCurrency(90.909)).toBe('+£90.91');
    expect(formatCurrency(-500)).toBe('-£500.00');
  });
});

describe('dataset invariants (public/data/games.json)', () => {
  it('ships a sane, canonical dataset', async () => {
    const fs = await import('node:fs');
    const games = JSON.parse(
      fs.readFileSync(new URL('../../public/data/games.json', import.meta.url), 'utf8')
    ) as GameRecord[];
    expect(games.length).toBeGreaterThan(5000);
    const codes = new Set(CANONICAL_TEAM_CODES);
    const ids = new Set<string>();
    for (const g of games) {
      expect(codes.has(g.home_team), `home team ${g.home_team}`).toBe(true);
      expect(codes.has(g.away_team), `away team ${g.away_team}`).toBe(true);
      expect(g.result).toBe(g.home_score - g.away_score);
      expect(Number.isFinite(g.spread_line)).toBe(true);
      expect(['Home', 'Neutral']).toContain(g.location);
      expect(ids.has(g.game_id), `duplicate ${g.game_id}`).toBe(false);
      ids.add(g.game_id);
    }
  });
});

describe('binomialUpperTail', () => {
  it('matches known values', async () => {
    const { binomialUpperTail } = await import('./analytics');
    expect(binomialUpperTail(0, 10)).toBe(1);
    expect(binomialUpperTail(11, 10)).toBe(0);
    expect(binomialUpperTail(5, 10)).toBeCloseTo(0.623046875, 9);
    expect(binomialUpperTail(10, 10)).toBeCloseTo(1 / 1024, 9);
    expect(binomialUpperTail(9, 17)).toBeCloseTo(0.5, 5);
  });
});
