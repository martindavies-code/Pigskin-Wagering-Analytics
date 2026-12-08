import type { GameRecord } from '../types/nfl';
import { inClubGroup } from './clubGroups';
import { CANONICAL_TEAM_CODES } from '../types/nfl';
import { isGameInTimeWindow, type AnalysisConfig } from './analytics';
import type { PriceBand } from './oddsFormat';

/** Winning profit on a £1 stake at an American moneyline. */
export function mlProfitPerUnit(ml: number): number {
  return ml < 0 ? 100 / -ml : ml / 100;
}

/** Raw implied win probability of a moneyline, including the bookmaker's margin. */
export function mlImplied(ml: number): number {
  return ml < 0 ? -ml / (-ml + 100) : 100 / (ml + 100);
}

/** Win probability the two prices imply once the margin is removed. */
export function noVigProb(own: number, other: number): number {
  const a = mlImplied(own);
  const b = mlImplied(other);
  return a / (a + b);
}

export interface MoneylineStats {
  bets: number;
  wins: number;
  losses: number;
  ties: number;
  winPct: number;
  /** Wins the market's prices implied (margin removed), summed over the bets. */
  expectedWins: number;
  expectedPct: number;
  profit: number;
  roiPct: number;
  /** Chance of a gap between wins and expected wins at least this big, if the prices were right (normal approximation). */
  pValue: number;
  isSmallSample: boolean;
}

export interface MoneylineTeam extends MoneylineStats {
  team: string;
}

export interface MoneylineBucket extends MoneylineStats {
  id: PriceBand;
  label: string;
}

export interface MoneylineResult {
  /** Games in the window that pass the filters, with or without a moneyline. */
  gamesInWindow: number;
  gamesWithPrice: number;
  /** Priced games with no clear favourite: equal prices, a pick'em spread, or the spread and moneyline name different favourites. */
  pickemGames: number;
  clubs: MoneylineTeam[];
  aggregate: MoneylineStats;
  favourites: MoneylineStats;
  underdogs: MoneylineStats;
  home: MoneylineStats;
  road: MoneylineStats;
  buckets: MoneylineBucket[];
}

export const PRICE_BUCKETS: { id: PriceBand; label: string; test: (ml: number) => boolean }[] = [
  { id: 'heavy-fav', label: 'Heavy fav (-300+)', test: (m) => m <= -300 },
  { id: 'fav', label: 'Fav (-150 to -299)', test: (m) => m <= -150 && m > -300 },
  { id: 'near-even', label: 'Near even (-149 to +149)', test: (m) => m > -150 && m < 150 },
  { id: 'dog', label: 'Dog (+150 to +299)', test: (m) => m >= 150 && m < 300 },
  { id: 'long-shot', label: 'Long shot (+300+)', test: (m) => m >= 300 },
];

interface Acc {
  bets: number;
  wins: number;
  losses: number;
  ties: number;
  expected: number;
  variance: number;
  profit: number;
  staked: number;
}

const newAcc = (): Acc => ({ bets: 0, wins: 0, losses: 0, ties: 0, expected: 0, variance: 0, profit: 0, staked: 0 });

/** Normal-approximation two-sided tail for the gap between wins and expected wins. */
function gapPValue(wins: number, expected: number, variance: number): number {
  if (variance <= 0) return 1;
  const z = Math.abs(wins - expected) / Math.sqrt(variance);
  // erfc approximation (Abramowitz & Stegun 7.1.26)
  const x = z / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  return Math.min(1, poly * Math.exp(-x * x));
}

export function addBet(acc: Acc, ownMl: number, otherMl: number, outcome: 'W' | 'L' | 'T', stake: number) {
  const p = noVigProb(ownMl, otherMl);
  acc.bets++;
  acc.expected += p;
  acc.variance += p * (1 - p);
  acc.staked += stake;
  if (outcome === 'W') {
    acc.wins++;
    acc.profit += stake * mlProfitPerUnit(ownMl);
  } else if (outcome === 'L') {
    acc.losses++;
    acc.profit -= stake;
  } else {
    acc.ties++;
  }
}

export function finishMoneyline(acc: Acc): MoneylineStats {
  const decided = acc.wins + acc.losses;
  return {
    bets: acc.bets,
    wins: acc.wins,
    losses: acc.losses,
    ties: acc.ties,
    winPct: decided > 0 ? (acc.wins / decided) * 100 : 0,
    // expected wins counted over every bet including ties; compare on bets for a fair gap
    expectedWins: acc.expected,
    expectedPct: acc.bets > 0 ? (acc.expected / acc.bets) * 100 : 0,
    profit: acc.profit,
    roiPct: acc.staked > 0 ? (acc.profit / acc.staked) * 100 : 0,
    pValue: gapPValue(acc.wins + acc.ties / 2, acc.expected, acc.variance),
    isSmallSample: acc.bets < 15,
  };
}

/**
 * Straight-up (moneyline) results for the same selections as the spread ledger. Each club's
 * record is a flat stake on that club in every game it played that passes the filters, at the
 * actual closing moneyline (not the selected odds). A tie returns the stake. Games without a
 * moneyline in the data (nothing before 2006) are left out. The league aggregate pools every
 * qualifying side.
 */
export function computeMoneyline(
  games: GameRecord[],
  config: AnalysisConfig,
  teamFilter: string | null
): MoneylineResult {
  const { start, end, granularity, situational, includePlayoffs, includeNeutral, stake } = config;
  const strict =
    situational === 'home_fav' || situational === 'home_dog' || situational === 'road_fav' || situational === 'road_dog';
  const favDog = situational === 'all_fav' || situational === 'all_dog';

  const clubAcc = new Map<string, Acc>(CANONICAL_TEAM_CODES.map((c) => [c, newAcc()]));
  const agg = newAcc();
  const fav = newAcc();
  const dog = newAcc();
  const home = newAcc();
  const road = newAcc();
  const bucketAcc = PRICE_BUCKETS.map(() => newAcc());
  let gamesInWindow = 0;
  let gamesWithPrice = 0;
  let pickemGames = 0;

  for (const g of games) {
    if (!includePlayoffs && g.game_type !== 'REG') continue;
    if (!isGameInTimeWindow(g, start, end, granularity)) continue;
    if (g.location === 'Neutral' && (!includeNeutral || strict)) continue;
    if (g.spread_line === 0 && (strict || favDog)) continue;

    const homeIn =
      inClubGroup(config.clubGroup, g.home_team) && (
      situational === 'all' ||
      (situational === 'home_fav' && g.location === 'Home' && g.spread_line > 0) ||
      (situational === 'home_dog' && g.location === 'Home' && g.spread_line < 0) ||
      (situational === 'all_fav' && g.spread_line > 0) ||
      (situational === 'all_dog' && g.spread_line < 0));
    const awayIn =
      inClubGroup(config.clubGroup, g.away_team) && (
      situational === 'all' ||
      (situational === 'road_fav' && g.location === 'Home' && g.spread_line < 0) ||
      (situational === 'road_dog' && g.location === 'Home' && g.spread_line > 0) ||
      (situational === 'all_fav' && g.spread_line < 0) ||
      (situational === 'all_dog' && g.spread_line > 0));
    if (!homeIn && !awayIn) continue;
    if (teamFilter && !((homeIn && g.home_team === teamFilter) || (awayIn && g.away_team === teamFilter))) continue;

    gamesInWindow++;
    if (typeof g.home_moneyline !== 'number' || typeof g.away_moneyline !== 'number') continue;
    gamesWithPrice++;

    const homeOutcome: 'W' | 'L' | 'T' = g.result > 0 ? 'W' : g.result < 0 ? 'L' : 'T';
    const awayOutcome: 'W' | 'L' | 'T' = homeOutcome === 'W' ? 'L' : homeOutcome === 'L' ? 'W' : 'T';
    // A favourite needs the spread and the moneyline to agree. Equal prices, a 0 spread, or opposite
    // favourites mean the game is a pick'em: it still counts in every other split, but is neither
    // favourite nor underdog here, so this panel never contradicts the spread-based filter.
    const mlHomeFav = g.home_moneyline < g.away_moneyline;
    const mlAwayFav = g.away_moneyline < g.home_moneyline;
    const homeIsFav = mlHomeFav && g.spread_line > 0;
    const awayIsFav = mlAwayFav && g.spread_line < 0;
    if (!homeIsFav && !awayIsFav) pickemGames++;

    const bet = (team: string, side: 'home' | 'road', ml: number, other: number, out: 'W' | 'L' | 'T', isFav: boolean, isDog: boolean) => {
      const a = clubAcc.get(team);
      if (a) addBet(a, ml, other, out, stake);
      if (teamFilter && team !== teamFilter) return;
      addBet(agg, ml, other, out, stake);
      addBet(side === 'home' ? home : road, ml, other, out, stake);
      if (isFav) addBet(fav, ml, other, out, stake);
      if (isDog) addBet(dog, ml, other, out, stake);
      const bi = PRICE_BUCKETS.findIndex((b) => b.test(ml));
      if (bi >= 0) addBet(bucketAcc[bi], ml, other, out, stake);
    };
    if (homeIn) bet(g.home_team, 'home', g.home_moneyline, g.away_moneyline, homeOutcome, homeIsFav, awayIsFav);
    if (awayIn) bet(g.away_team, 'road', g.away_moneyline, g.home_moneyline, awayOutcome, awayIsFav, homeIsFav);
  }

  return {
    gamesInWindow,
    gamesWithPrice,
    pickemGames,
    clubs: [...clubAcc.entries()].map(([team, a]) => ({ team, ...finishMoneyline(a) })),
    aggregate: finishMoneyline(agg),
    favourites: finishMoneyline(fav),
    underdogs: finishMoneyline(dog),
    home: finishMoneyline(home),
    road: finishMoneyline(road),
    buckets: PRICE_BUCKETS.map((b, i) => ({ id: b.id, label: b.label, ...finishMoneyline(bucketAcc[i]) })),
  };
}
