import { describe, expect, it } from 'vitest';
import gamesJson from '../../public/data/games.json';
import { americanToDecimal, computeLeagueStats, type AnalysisConfig } from './analytics';
import { computeMoneyline } from './moneyline';
import { computeTotals } from './totals';
import { CLUB_GROUPS } from './clubGroups';
import {
  SEARCH_SPLITS,
  describeCombo,
  gapPValue,
  searchAllCombinations,
  searchCombinations,
} from './comboSearch';
import type { GameRecord, SituationalFilter } from '../types/nfl';

const games = gamesJson as unknown as GameRecord[];

function config(split: SituationalFilter, groupId: string, from = 1999, to = 2026): AnalysisConfig {
  return {
    start: { season: from, week: 1 },
    end: { season: to, week: 18 },
    granularity: 'season',
    situational: split,
    includePlayoffs: false,
    includeNeutral: true,
    decimalOdds: americanToDecimal(-110),
    stake: 100,
    clubGroup: groupId,
  };
}

describe('searchCombinations', () => {
  it('covers every club group x split x market combination', () => {
    const results = searchCombinations(games, 1999, 2026);
    expect(results.length).toBe(CLUB_GROUPS.length * SEARCH_SPLITS.length * 4);
    const keys = new Set(results.map((r) => `${r.market}|${r.groupId}|${r.splitId}`));
    expect(keys.size).toBe(results.length);
  });

  it('matches the spread ledger summed over the group clubs', () => {
    const results = searchCombinations(games, 1999, 2026);
    for (const groupId of ['birds', 'founders', 'blue']) {
      for (const splitId of ['all', 'road_dog', 'home_fav'] as SituationalFilter[]) {
        const r = results.find((x) => x.market === 'spread' && x.groupId === groupId && x.splitId === splitId)!;
        const { teams } = computeLeagueStats(games, config(splitId, groupId));
        let w = 0, l = 0, p = 0, profit = 0;
        for (const t of teams) {
          w += t.wins;
          l += t.losses;
          p += t.pushes;
          profit += t.netProfit;
        }
        expect([r.wins, r.losses, r.pushes]).toEqual([w, l, p]);
        expect(r.profit).toBeCloseTo(profit, 6);
      }
    }
  });

  it('matches the totals aggregate for overs and unders', () => {
    const results = searchCombinations(games, 1999, 2026);
    const tot = computeTotals(games, config('home_dog', 'founders'), null);
    const over = results.find((x) => x.market === 'over' && x.groupId === 'founders' && x.splitId === 'home_dog')!;
    const under = results.find((x) => x.market === 'under' && x.groupId === 'founders' && x.splitId === 'home_dog')!;
    expect([over.wins, over.losses, over.pushes]).toEqual([
      tot.aggregate.overs,
      tot.aggregate.unders,
      tot.aggregate.pushes,
    ]);
    expect(under.wins).toBe(tot.aggregate.unders);
    expect(over.roiPct).toBeCloseTo(tot.aggregate.overRoiPct, 6);
    expect(under.roiPct).toBeCloseTo(tot.aggregate.underRoiPct, 6);
  });

  it('matches the moneyline clubs summed over the group', () => {
    // Guards the mirrored bet selection used for the moneyline gap p-value.
    const results = searchCombinations(games, 1999, 2026);
    for (const [groupId, splitId] of [
      ['birds', 'road_dog'],
      ['blue', 'home_dog'],
      ['west', 'all'],
    ] as [string, SituationalFilter][]) {
      const r = results.find((x) => x.market === 'moneyline' && x.groupId === groupId && x.splitId === splitId)!;
      const ml = computeMoneyline(games, config(splitId, groupId), null);
      let w = 0, l = 0, t = 0, bets = 0, profit = 0;
      for (const c of ml.clubs) {
        w += c.wins;
        l += c.losses;
        t += c.ties;
        bets += c.bets;
        profit += c.profit;
      }
      expect([r.wins, r.losses, r.pushes, r.bets]).toEqual([w, l, t, bets]);
      expect(r.profit).toBeCloseTo(profit, 6);
    }
  });

  it('treats a moneyline tie as half a win in the gap test, like the panel does', () => {
    expect(gapPValue(0, 0, 0)).toBe(1);
    expect(gapPValue(50, 50, 12.5)).toBeCloseTo(1, 6);
    expect(gapPValue(70, 50, 12.5)).toBeLessThan(0.001);
  });
});

describe('searchAllCombinations', () => {
  it('splits the seasons in half and flags combos positive in both', () => {
    const summary = searchAllCombinations(games)!;
    expect(summary.firstSeason).toBe(1999);
    expect(summary.midSeason).toBe(2013 - 1);
    expect(summary.totalCombos).toBe(CLUB_GROUPS.length * SEARCH_SPLITS.length * 4);
    for (const r of summary.combos) {
      expect(r.earlyBets + r.lateBets).toBeGreaterThan(0);
      if (r.holdsBothHalves) {
        expect(r.roiPct).toBeGreaterThan(0);
        expect(r.earlyRoiPct!).toBeGreaterThan(0);
        expect(r.lateRoiPct!).toBeGreaterThan(0);
      }
    }
    expect(summary.best.roiPct).toBeGreaterThanOrEqual(summary.bestByMarket.moneyline.roiPct);
    expect(summary.bonferroniBar).toBeCloseTo(0.05 / summary.totalCombos, 10);
  }, 20000);
});

describe('describeCombo', () => {
  it('builds a readable phrase', () => {
    const results = searchCombinations(games, 1999, 2026);
    const ml = results.find(
      (x) => x.market === 'moneyline' && x.groupId === 'birds' && x.splitId === 'road_dog'
    )!;
    expect(describeCombo(ml)).toBe('teams named after birds on the moneyline as road underdogs');
    const over = results.find(
      (x) => x.market === 'over' && x.groupId === 'founders' && x.splitId === 'home_dog'
    )!;
    expect(describeCombo(over)).toBe('the over on the four founder clubs as home underdogs');
    const spread = results.find(
      (x) => x.market === 'spread' && x.groupId === 'blue' && x.splitId === 'all'
    )!;
    expect(describeCombo(spread)).toBe('teams that play in blue against the spread in all games');
  });
});
