import { describe, it, expect } from 'vitest';
import { FRANCHISE_MAP, mapTeam } from './franchise-map.mjs';
import { parseGamesCsv, validateGames } from './fetch-games.mjs';

describe('franchise map', () => {
  it('maps relocated franchises to current codes', () => {
    expect(mapTeam('STL')).toBe('LAR');
    expect(mapTeam('LA')).toBe('LAR');
    expect(mapTeam('SD')).toBe('LAC');
    expect(mapTeam('OAK')).toBe('LV');
    expect(mapTeam('WSH')).toBe('WAS');
  });
  it('leaves current codes untouched', () => {
    expect(mapTeam('KC')).toBe('KC');
    expect(mapTeam(' LAR ')).toBe('LAR');
  });
  it('covers every retired code nflverse uses', () => {
    for (const legacy of ['STL', 'LA', 'SD', 'OAK', 'WSH']) {
      expect(FRANCHISE_MAP[legacy]).toBeTruthy();
    }
  });
});

describe('parseGamesCsv', () => {
  const header =
    'game_id,season,week,game_type,gameday,away_team,home_team,away_score,home_score,location,result,spread_line';

  it('parses rows and maps franchises', () => {
    const { games } = parseGamesCsv(
      `${header}\n1999_01_MIN_ATL,1999,1,REG,1999-09-12,MIN,STL,17,14,Home,-3,-4`
    );
    expect(games).toHaveLength(1);
    expect(games[0].home_team).toBe('LAR');
    expect(games[0].result).toBe(-3);
    expect(games[0].spread_line).toBe(-4);
  });

  it('skips unplayed/NA rows', () => {
    const { games, skippedIncomplete } = parseGamesCsv(
      `${header}\n1999_01_MIN_ATL,1999,1,REG,1999-09-12,MIN,ATL,17,14,Home,-3,-4\n2026_14_BUF_KC,2026,14,REG,2026-12-10,BUF,KC,NA,NA,Home,NA,NA`
    );
    expect(games).toHaveLength(1);
    expect(skippedIncomplete).toBe(1);
  });

  it('treats only explicit Neutral as neutral', () => {
    const { games } = parseGamesCsv(
      `${header}\n2026_05_NYJ_MIN,2026,5,REG,2026-10-05,NYJ,MIN,10,21,Neutral,-11,-3.5`
    );
    expect(games[0].location).toBe('Neutral');
  });

  it('throws on missing columns', () => {
    expect(() => parseGamesCsv('a,b\n1,2')).toThrow(/Missing required column/);
  });
});

describe('parseGamesCsv moneylines', () => {
  const header =
    'game_id,season,week,game_type,gameday,away_team,home_team,away_score,home_score,location,result,spread_line,away_moneyline,home_moneyline';
  it('keeps both moneylines when present and omits them otherwise', () => {
    const { games } = parseGamesCsv(
      `${header}\n2010_01_MIN_ATL,2010,1,REG,2010-09-12,MIN,ATL,17,14,Home,-3,-4,150,-170\n2010_02_MIN_ATL,2010,2,REG,2010-09-19,MIN,ATL,17,14,Home,-3,-4,NA,NA`
    );
    expect(games[0].home_moneyline).toBe(-170);
    expect(games[0].away_moneyline).toBe(150);
    expect(games[1].home_moneyline).toBeUndefined();
  });
});

describe('validateGames', () => {
  const mk = (i, over = {}) => ({
    game_id: `g${i}`, home_team: 'KC', away_team: 'BUF', home_score: 24, away_score: 20, result: 4, spread_line: 3, ...over,
  });
  const many = (n) => Array.from({ length: n }, (_, i) => mk(i));

  it('passes a sound dataset', () => {
    expect(validateGames(many(1200), 1190)).toEqual([]);
  });
  it('flags a truncated download and a shrinking dataset', () => {
    expect(validateGames(many(500)).join()).toMatch(/only 500/);
    expect(validateGames(many(1200), 2000).join()).toMatch(/fell from 2000/);
  });
  it('flags duplicates, bad results, unknown teams and absurd spreads', () => {
    const rows = [...many(1100), mk(0), mk(5000, { result: 9 }), mk(5001, { home_team: 'XXX' }), mk(5002, { spread_line: 99 })];
    const text = validateGames(rows).join('\n');
    expect(text).toMatch(/duplicate game_id g0/);
    expect(text).toMatch(/result is not home score minus away score/);
    expect(text).toMatch(/unknown team code/);
    expect(text).toMatch(/spread beyond 40/);
  });
});
