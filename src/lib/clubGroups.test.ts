import { describe, it, expect } from 'vitest';
import { CLUB_GROUPS, findClubGroup, inClubGroup } from './clubGroups';
import { CANONICAL_TEAM_CODES } from '../types/nfl';
import { computeLeagueStats, americanToDecimal, type AnalysisConfig } from './analytics';
import { computeTotals } from './totals';
import { computeMoneyline } from './moneyline';
import type { GameRecord } from '../types/nfl';

const cfg: AnalysisConfig = {
  start: { season: 2026, week: 1 }, end: { season: 2026, week: 18 }, granularity: 'season',
  situational: 'all', includePlayoffs: false, includeNeutral: true, decimalOdds: americanToDecimal(-110), stake: 100,
};
const game = (p: Partial<GameRecord>): GameRecord => ({
  game_id: 'x', season: 2026, week: 1, game_type: 'REG', gameday: '2026-09-10', away_team: 'SEA', home_team: 'NE',
  away_score: 20, home_score: 24, location: 'Home', result: 4, spread_line: 3, total_line: 40,
  home_moneyline: -150, away_moneyline: 130, ...p,
});

describe('club groups', () => {
  it('only use real club codes and have the expected sizes', () => {
    for (const g of CLUB_GROUPS) for (const t of g.teams) expect(CANONICAL_TEAM_CODES).toContain(t);
    const size = (id: string) => findClubGroup(id)?.teams.length;
    expect(size('west')! + size('east')!).toBe(32);
    expect(size('alpha_first')).toBe(16);
    expect(size('alpha_second')).toBe(16);
    expect(findClubGroup('alpha_first')!.teams).toContain('ATL');
    expect(findClubGroup('alpha_second')!.teams).toContain('NYG');
    expect(size('old_nfl')).toBe(16);
    expect(size('old_afl')).toBe(10);
    expect(findClubGroup('old_nfl')!.teams.filter((t) => findClubGroup('old_afl')!.teams.includes(t))).toEqual([]);
  });
  it('no group means every club', () => {
    expect(inClubGroup(null, 'NE')).toBe(true);
    expect(inClubGroup('west', 'SEA')).toBe(true);
    expect(inClubGroup('west', 'NE')).toBe(false);
  });
  it('restricts the spread, totals and moneyline panels to bets on group clubs', () => {
    const games = [game({})]; // SEA @ NE
    const c = { ...cfg, clubGroup: 'west' };
    const spread = computeLeagueStats(games, c).teams;
    expect(spread.find((t) => t.team === 'SEA')!.games).toBe(1);
    expect(spread.find((t) => t.team === 'NE')!.games).toBe(0);
    expect(computeTotals(games, c, null).aggregate.games).toBe(1);
    const ml = computeMoneyline(games, c, null);
    expect(ml.aggregate.bets).toBe(1);
    expect(ml.clubs.find((t) => t.team === 'NE')!.bets).toBe(0);
    const none = { ...cfg, clubGroup: 'old_afl' };
    expect(computeLeagueStats([game({ away_team: 'SEA', home_team: 'GB' })], none).footnote.totalGamesInWindow).toBe(0);
  });
});
