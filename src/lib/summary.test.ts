import { describe, it, expect } from 'vitest';
import { buildSummary, oddsInWords, type SummaryInput } from './summary';
import type { SituationalBucket, TeamStats } from '../types/nfl';

const bucket = (label: string, w: number, l: number, np: number): SituationalBucket => ({
  label, wins: w, losses: l, pushes: 0, games: w + l, coverPct: 0, netProfit: np, roiPct: 0,
});
const team = (code: string, w: number, l: number, p: number, np: number, pv: number): TeamStats => ({
  team: code, games: w + l + p, wins: w, losses: l, pushes: p, decided: w + l,
  coverPct: (w / (w + l)) * 100, avgAtsMargin: 1.5, netProfit: np, roiPct: 10, pValue: pv,
  isSmallSample: w + l < 15, gamePoints: [],
});
const base: SummaryInput = {
  mode: 'league', spanText: '2026 season', situational: 'all', includePlayoffs: false,
  includeNeutral: true, oddsLabel: '-110', breakEvenPct: 52.38, stake: 100, totalGames: 192,
  teams: [team('DEN', 9, 3, 0, 518.18, 0.146), team('LAC', 1, 10, 1, -900, 0.012)],
  selectedTeam: 'DEN',
  matrix: {
    homeFav: bucket('Home Favourite', 3, 0, 300), homeDog: bucket('Home Underdog', 1, 2, -100),
    roadFav: bucket('Road Favourite', 2, 1, 50), roadDog: bucket('Road Underdog', 0, 0, 0),
  },
};

describe('buildSummary', () => {
  it('league mode names best and worst and states the scope', () => {
    const s = buildSummary(base).join(' ');
    expect(s).toContain('2026 season');
    expect(s).toContain('regular season only');
    expect(s).toContain('192 games');
    expect(s).toContain('split: all games');
    expect(s).toContain('52.38%');
    expect(s).toContain('Denver Broncos at 9-3-0');
    expect(s).toContain('Los Angeles Chargers at 1-10-1');
    expect(s).toContain('1 of 2 clubs');
  });
  it('notes ties for best', () => {
    const s = buildSummary({ ...base, teams: [team('DEN', 9, 3, 0, 500, 0.1), team('SF', 9, 3, 0, 500, 0.1), team('LAC', 1, 10, 1, -900, 0.01)] }).join(' ');
    expect(s).toContain('tied with San Francisco 49ers');
  });
  it('team mode reports record, p-value wording and best/worst split', () => {
    const s = buildSummary({ ...base, mode: 'team' }).join(' ');
    expect(s).toContain('Denver Broncos went 9-3-0');
    expect(s).toContain('about 1 in 7 times');
    expect(s).not.toContain('p =');
    expect(s).toContain('luck alone could easily explain it');
    expect(s).toContain('Best split: home favourite');
    expect(s).toContain('Worst: home underdog');
  });
  it('flags small samples and playoffs/neutral flags', () => {
    const s = buildSummary({ ...base, mode: 'team', includePlayoffs: true, includeNeutral: false, situational: 'road_dog' }).join(' ');
    expect(s).toContain('playoffs included');
    expect(s).toContain('neutral sites excluded');
    expect(s).toContain('road underdogs only');
    expect(s).toContain('Only 12 decided games');
  });
  it('handles empty windows without inventing numbers', () => {
    expect(buildSummary({ ...base, teams: [], totalGames: 0 }).join(' ')).toContain('No decided games');
    expect(buildSummary({ ...base, mode: 'team', teams: [] }).join(' ')).toContain('no decided games');
  });
});

describe('oddsInWords', () => {
  it('uses natural frequencies', () => {
    expect(oddsInWords(0.146)).toBe('about 1 in 7 times');
    expect(oddsInWords(0.5)).toBe('about 5 in 10 times');
    expect(oddsInWords(0.04)).toBe('about 1 in 25 times');
    expect(oddsInWords(0.004)).toBe('fewer than 1 in 100 times');
    expect(oddsInWords(0.0001)).toBe('fewer than 1,000 times'.replace('than 1,000', 'than 1 in 1,000'));
  });
});

describe('over/under summary lines', () => {
  const stats = (o: number, u: number) => ({
    games: o + u, overs: o, unders: u, pushes: 0, decided: o + u, overPct: (o / (o + u)) * 100,
    avgTotal: 46, avgLine: 44.9, avgMargin: 1.1, overProfit: 100, underProfit: -100,
    overRoiPct: 1, underRoiPct: -1, pValue: 0.4, isSmallSample: o + u < 15,
  });
  const totals = {
    aggregate: stats(102, 90),
    buckets: [],
    clubs: [{ team: 'DEN', ...stats(9, 3) }, { team: 'LAC', ...stats(2, 10) }],
  };
  it('adds over/under lines to the league summary', () => {
    const s = buildSummary({ ...base, totals }).join(' ');
    expect(s).toContain('102-90-0');
    expect(s).toContain('53.1% overs');
    expect(s).toContain('1.1 points above');
    expect(s).toContain('about 4 in 10 times');
    expect(s).toContain('Most overs: Denver Broncos');
    expect(s).toContain('Most unders: Los Angeles Chargers');
  });
  it('omits them when there are no totals or no games', () => {
    expect(buildSummary(base).join(' ')).not.toContain('Over/unders');
    expect(buildSummary({ ...base, totals: { ...totals, aggregate: { ...stats(0, 0) } } }).join(' ')).not.toContain('Over/unders');
  });
  it('names the club in team mode', () => {
    const s = buildSummary({ ...base, mode: 'team', totals }).join(' ');
    expect(s).toContain('Denver Broncos games finished 102-90-0');
    expect(s).not.toContain('Most overs');
  });
});

describe('moneyline summary lines', () => {
  const ml = (bets: number, w: number, l: number, profit: number) => ({
    bets, wins: w, losses: l, ties: 0, winPct: bets > 0 ? (w / bets) * 100 : 0,
    expectedWins: w - 1, expectedPct: 50, profit,
    roiPct: bets > 0 ? (profit / (bets * 100)) * 100 : 0, pValue: 0.4, isSmallSample: false,
  });
  const moneyline = {
    gamesInWindow: 1402, gamesWithPrice: 1377, pickemGames: 10,
    clubs: [{ team: 'DEN', ...ml(100, 55, 45, 300) }, { team: 'LAC', ...ml(100, 40, 60, -500) }],
    aggregate: ml(200, 95, 105, -200),
    favourites: ml(150, 100, 50, 100),
    underdogs: ml(50, 15, 35, -50),
    home: ml(0, 0, 0, 0), road: ml(0, 0, 0, 0), buckets: [],
  };
  it('league view drops the pooled backing-everyone line and keeps the coverage note', () => {
    const s = buildSummary({ ...base, moneyline }).join(' ');
    expect(s).not.toContain('backing both teams');
    expect(s).not.toContain('backing every team in the selection');
    expect(s).toContain('Only 1,377 of 1,402 games in the window have a moneyline.');
    expect(s).toContain('Favourites won');
    expect(s).toContain('Best club to back: Denver Broncos');
  });
  it('league view drops it with a club group selected too', () => {
    const s = buildSummary({ ...base, moneyline, clubGroup: 'blue' }).join(' ');
    expect(s).not.toContain('backing both teams');
    expect(s).not.toContain('backing every team in the selection');
  });
  it('team view keeps the pooled line for the selected club', () => {
    const s = buildSummary({ ...base, mode: 'team', moneyline }).join(' ');
    expect(s).toContain('backing Denver Broncos to win outright every game went 95-105-0');
  });
});
