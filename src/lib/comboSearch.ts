import {
  americanToDecimal,
  breakEvenRate,
  computeLeagueStats,
  isGameInTimeWindow,
  twoSidedBinomialPValue,
  type AnalysisConfig,
} from './analytics';
import { computeTotals } from './totals';
import { computeMoneyline, noVigProb } from './moneyline';
import { CLUB_GROUPS, inClubGroup } from './clubGroups';
import type { GameRecord, SituationalFilter } from '../types/nfl';

/**
 * The "252 systems" search behind the essay's closing section. Every club group is crossed with
 * every game split and every way to bet, always through the same compute functions the tables
 * use, so the numbers here are exactly what the site shows for that selection. The point of the
 * section is that slicing one database 252 ways guarantees a few striking winners and losers
 * by chance alone.
 */

export const SEARCH_STAKE = 100;

export interface SearchSplit {
  id: SituationalFilter;
  /** Short label, as in the filter UI. */
  label: string;
  /** Lowercase phrase for prose: "as road underdogs". */
  phrase: string;
}

export const SEARCH_SPLITS: SearchSplit[] = [
  { id: 'all', label: 'All games', phrase: 'in all games' },
  { id: 'home_fav', label: 'Home favourites', phrase: 'as home favourites' },
  { id: 'home_dog', label: 'Home underdogs', phrase: 'as home underdogs' },
  { id: 'road_fav', label: 'Road favourites', phrase: 'as road favourites' },
  { id: 'road_dog', label: 'Road underdogs', phrase: 'as road underdogs' },
  { id: 'all_fav', label: 'All favourites', phrase: 'as favourites home or away' },
  { id: 'all_dog', label: 'All underdogs', phrase: 'as underdogs home or away' },
];

export type ComboMarket = 'spread' | 'over' | 'under' | 'moneyline';

export const MARKET_PHRASE: Record<ComboMarket, string> = {
  spread: 'against the spread',
  over: 'the over',
  under: 'the under',
  moneyline: 'on the moneyline',
};

/** Lowercase prose names for each club group, keyed by group id. */
export const GROUP_PHRASE: Record<string, string> = {
  west: 'clubs west of the Mississippi',
  east: 'clubs east of the Mississippi',
  blue: 'teams that play in blue',
  alpha_first: 'the first half of the alphabet',
  alpha_second: 'the second half of the alphabet',
  founders: 'the four founder clubs',
  old_nfl: 'the 16 pre-merger NFL clubs',
  old_afl: 'the ten original AFL clubs',
  birds: 'teams named after birds',
};

export interface ComboResult {
  market: ComboMarket;
  groupId: string;
  groupLabel: string;
  splitId: SituationalFilter;
  splitLabel: string;
  /** Wins-losses-pushes from the betting side's point of view (ties for the moneyline). */
  wins: number;
  losses: number;
  pushes: number;
  /** Bets placed: club-games for spread and moneyline, games for totals. */
  bets: number;
  profit: number;
  staked: number;
  roiPct: number;
  /**
   * For spread, over and under: two-sided binomial chance of a record this lopsided if the
   * bets were coin flips (the site's usual test). For the moneyline: normal-approximation
   * chance of a gap between wins and price-implied wins at least this big, if the prices
   * were right (the same test the moneyline panel uses, summed over the group's clubs).
   */
  pValue: number;
}

export interface ComboResultWithHalves extends ComboResult {
  earlyRoiPct: number | null;
  lateRoiPct: number | null;
  earlyBets: number;
  lateBets: number;
  holdsBothHalves: boolean;
}

export interface ComboSearchSummary {
  firstSeason: number;
  lastSeason: number;
  midSeason: number;
  combos: ComboResultWithHalves[];
  totalCombos: number;
  positiveCombos: number;
  holdsBothHalves: number;
  best: ComboResultWithHalves;
  bestByMarket: Record<ComboMarket, ComboResultWithHalves>;
  worstByMarket: Record<ComboMarket, ComboResultWithHalves>;
  /** Smallest binomial p among spread/over/under combos (moneyline uses a different null). */
  minCoinFlipP: number;
  /** Smallest p among the combos that stayed positive in both halves. */
  minHolderP: number;
  /** Bonferroni 5% bar for this many tests: 0.05 / totalCombos. */
  bonferroniBar: number;
  /** How many combos a pure-chance world would be expected to push past minHolderP. */
  expectedAsGoodByChance: number;
}

function baseConfig(decimalOdds: number): Omit<AnalysisConfig, 'start' | 'end' | 'situational'> {
  return {
    granularity: 'season',
    includePlayoffs: false,
    includeNeutral: true,
    decimalOdds,
    stake: SEARCH_STAKE,
  };
}

/**
 * Moneyline expected wins and variance for a club group's summed record. This mirrors the
 * club-level bet selection inside computeMoneyline exactly; comboSearch.test.ts asserts the
 * record and profit match the computeMoneyline clubs, so the two cannot drift apart silently.
 */
function moneylineGap(
  games: GameRecord[],
  config: AnalysisConfig
): { expected: number; variance: number; wins: number; ties: number } {
  const { start, end, granularity, situational, includePlayoffs, includeNeutral } = config;
  const strict =
    situational === 'home_fav' || situational === 'home_dog' || situational === 'road_fav' || situational === 'road_dog';
  const favDog = situational === 'all_fav' || situational === 'all_dog';
  let expected = 0;
  let variance = 0;
  let wins = 0;
  let ties = 0;
  for (const g of games) {
    if (!includePlayoffs && g.game_type !== 'REG') continue;
    if (!isGameInTimeWindow(g, start, end, granularity)) continue;
    if (g.location === 'Neutral' && (!includeNeutral || strict)) continue;
    if (g.spread_line === 0 && (strict || favDog)) continue;
    const homeIn =
      inClubGroup(config.clubGroup, g.home_team) &&
      (situational === 'all' ||
        (situational === 'home_fav' && g.location === 'Home' && g.spread_line > 0) ||
        (situational === 'home_dog' && g.location === 'Home' && g.spread_line < 0) ||
        (situational === 'all_fav' && g.spread_line > 0) ||
        (situational === 'all_dog' && g.spread_line < 0));
    const awayIn =
      inClubGroup(config.clubGroup, g.away_team) &&
      (situational === 'all' ||
        (situational === 'road_fav' && g.location === 'Home' && g.spread_line < 0) ||
        (situational === 'road_dog' && g.location === 'Home' && g.spread_line > 0) ||
        (situational === 'all_fav' && g.spread_line < 0) ||
        (situational === 'all_dog' && g.spread_line > 0));
    if (!homeIn && !awayIn) continue;
    if (typeof g.home_moneyline !== 'number' || typeof g.away_moneyline !== 'number') continue;
    const homeOutcome: 'W' | 'L' | 'T' = g.result > 0 ? 'W' : g.result < 0 ? 'L' : 'T';
    const awayOutcome: 'W' | 'L' | 'T' = homeOutcome === 'W' ? 'L' : homeOutcome === 'L' ? 'W' : 'T';
    const add = (ml: number, other: number, out: 'W' | 'L' | 'T') => {
      const p = noVigProb(ml, other);
      expected += p;
      variance += p * (1 - p);
      if (out === 'W') wins++;
      else if (out === 'T') ties++;
    };
    if (homeIn) add(g.home_moneyline, g.away_moneyline, homeOutcome);
    if (awayIn) add(g.away_moneyline, g.home_moneyline, awayOutcome);
  }
  return { expected, variance, wins, ties };
}

/** Two-sided normal-approximation tail, identical to the moneyline panel's gapPValue. */
export function gapPValue(wins: number, expected: number, variance: number): number {
  if (variance <= 0) return 1;
  const z = Math.abs(wins - expected) / Math.sqrt(variance);
  const x = z / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly =
    t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  return Math.min(1, poly * Math.exp(-x * x));
}

/** Run every split x market combination over one season window, optionally for a subset of groups. */
export function searchCombinations(
  games: GameRecord[],
  from: number,
  to: number,
  groupIds?: string[]
): ComboResult[] {
  const decimalOdds = americanToDecimal(-110);
  const base = baseConfig(decimalOdds);
  const results: ComboResult[] = [];
  for (const group of CLUB_GROUPS) {
    if (groupIds && !groupIds.includes(group.id)) continue;
    for (const split of SEARCH_SPLITS) {
      const config: AnalysisConfig = {
        ...base,
        start: { season: from, week: 1 },
        end: { season: to, week: 18 },
        situational: split.id,
        clubGroup: group.id,
      };
      const meta = {
        groupId: group.id,
        groupLabel: group.label,
        splitId: split.id,
        splitLabel: split.label,
      };

      // Against the spread: flat stake on every club in the group, per club-game.
      const { teams } = computeLeagueStats(games, config);
      let w = 0, l = 0, p = 0, profit = 0;
      for (const t of teams) {
        w += t.wins;
        l += t.losses;
        p += t.pushes;
        profit += t.netProfit;
      }
      const decided = w + l;
      results.push({
        ...meta,
        market: 'spread',
        wins: w,
        losses: l,
        pushes: p,
        bets: decided,
        profit,
        staked: decided * SEARCH_STAKE,
        roiPct: decided > 0 ? (profit / (decided * SEARCH_STAKE)) * 100 : 0,
        pValue: twoSidedBinomialPValue(w, decided),
      });

      // Totals: the league aggregate counts each qualifying game once.
      const tot = computeTotals(games, config, null);
      results.push({
        ...meta,
        market: 'over',
        wins: tot.aggregate.overs,
        losses: tot.aggregate.unders,
        pushes: tot.aggregate.pushes,
        bets: tot.aggregate.decided,
        profit: tot.aggregate.overProfit,
        staked: tot.aggregate.decided * SEARCH_STAKE,
        roiPct: tot.aggregate.overRoiPct,
        pValue: tot.aggregate.pValue,
      });
      results.push({
        ...meta,
        market: 'under',
        wins: tot.aggregate.unders,
        losses: tot.aggregate.overs,
        pushes: tot.aggregate.pushes,
        bets: tot.aggregate.decided,
        profit: tot.aggregate.underProfit,
        staked: tot.aggregate.decided * SEARCH_STAKE,
        roiPct: tot.aggregate.underRoiPct,
        pValue: tot.aggregate.pValue,
      });

      // Moneyline: sum the per-club records at real closing prices.
      const ml = computeMoneyline(games, config, null);
      let mw = 0, mls = 0, mt = 0, mbets = 0, mprofit = 0;
      for (const c of ml.clubs) {
        mw += c.wins;
        mls += c.losses;
        mt += c.ties;
        mbets += c.bets;
        mprofit += c.profit;
      }
      const gap = moneylineGap(games, config);
      results.push({
        ...meta,
        market: 'moneyline',
        wins: mw,
        losses: mls,
        pushes: mt,
        bets: mbets,
        profit: mprofit,
        staked: mbets * SEARCH_STAKE,
        roiPct: mbets > 0 ? (mprofit / (mbets * SEARCH_STAKE)) * 100 : 0,
        pValue: gapPValue(gap.wins + gap.ties / 2, gap.expected, gap.variance),
      });
    }
  }
  return results;
}

const MARKETS: ComboMarket[] = ['spread', 'over', 'under', 'moneyline'];

export function buildSummary(
  full: ComboResult[],
  early: ComboResult[],
  late: ComboResult[],
  firstSeason: number,
  midSeason: number,
  lastSeason: number
): ComboSearchSummary {
  const key = (r: ComboResult) => `${r.market}|${r.groupId}|${r.splitId}`;
  const earlyMap = new Map(early.map((r) => [key(r), r]));
  const lateMap = new Map(late.map((r) => [key(r), r]));

  const combos: ComboResultWithHalves[] = full.map((r) => {
    const e = earlyMap.get(key(r));
    const l = lateMap.get(key(r));
    const earlyRoiPct = e && e.bets > 0 ? e.roiPct : null;
    const lateRoiPct = l && l.bets > 0 ? l.roiPct : null;
    return {
      ...r,
      earlyRoiPct,
      lateRoiPct,
      earlyBets: e?.bets ?? 0,
      lateBets: l?.bets ?? 0,
      holdsBothHalves: r.roiPct > 0 && earlyRoiPct !== null && earlyRoiPct > 0 && lateRoiPct !== null && lateRoiPct > 0,
    };
  });

  const byRoi = [...combos].sort((a, b) => b.roiPct - a.roiPct);
  const best = byRoi[0];
  const byRoiAsc = [...combos].sort((a, b) => a.roiPct - b.roiPct);
  const bestByMarket = Object.fromEntries(
    MARKETS.map((m) => [m, byRoi[byRoi.findIndex((r) => r.market === m)]])
  ) as Record<ComboMarket, ComboResultWithHalves>;
  const worstByMarket = Object.fromEntries(
    MARKETS.map((m) => [m, byRoiAsc.find((r) => r.market === m)!])
  ) as Record<ComboMarket, ComboResultWithHalves>;

  const positive = combos.filter((r) => r.roiPct > 0);
  const holders = positive.filter((r) => r.holdsBothHalves);
  const minCoinFlipP = Math.min(
    ...combos.filter((r) => r.market !== 'moneyline').map((r) => r.pValue)
  );
  const minHolderP = holders.length > 0 ? Math.min(...holders.map((r) => r.pValue)) : 1;

  return {
    firstSeason,
    lastSeason,
    midSeason,
    combos,
    totalCombos: combos.length,
    positiveCombos: positive.length,
    holdsBothHalves: holders.length,
    best,
    bestByMarket,
    worstByMarket,
    minCoinFlipP,
    minHolderP,
    bonferroniBar: 0.05 / combos.length,
    expectedAsGoodByChance: full.length * minHolderP,
  };
}

/**
 * The full search: every combination over the whole database, each one re-run on the first and
 * second half of the seasons to see whether its edge is steady or one lucky stretch.
 */
export function searchAllCombinations(games: GameRecord[]): ComboSearchSummary | null {
  if (games.length === 0) return null;
  const seasons = games.map((g) => g.season);
  const firstSeason = Math.min(...seasons);
  const lastSeason = Math.max(...seasons);
  const midSeason = Math.floor((firstSeason + lastSeason) / 2);
  const earlyGames = games.filter((g) => g.season <= midSeason);
  const lateGames = games.filter((g) => g.season > midSeason);
  const full = searchCombinations(games, firstSeason, lastSeason);
  const early = searchCombinations(earlyGames, firstSeason, midSeason);
  const late = searchCombinations(lateGames, midSeason + 1, lastSeason);
  return buildSummary(full, early, late, firstSeason, midSeason, lastSeason);
}

/** One-line description of a combination for prose: "teams named after birds on the moneyline as road underdogs". */
export function describeCombo(r: ComboResult): string {
  const group = GROUP_PHRASE[r.groupId] ?? r.groupLabel.toLowerCase();
  const split = SEARCH_SPLITS.find((s) => s.id === r.splitId)?.phrase ?? r.splitLabel.toLowerCase();
  if (r.market === 'over' || r.market === 'under') {
    return `${MARKET_PHRASE[r.market]} on ${group} ${split}`;
  }
  return `${group} ${MARKET_PHRASE[r.market]} ${split}`;
}

export { breakEvenRate };
