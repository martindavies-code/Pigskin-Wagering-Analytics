import type { GameRecord } from '../types/nfl';
import { inClubGroup } from './clubGroups';
import { CANONICAL_TEAM_CODES } from '../types/nfl';
import { isGameInTimeWindow, twoSidedBinomialPValue, type AnalysisConfig } from './analytics';

export interface TotalsStats {
  games: number;
  overs: number;
  unders: number;
  pushes: number;
  decided: number;
  overPct: number;
  avgTotal: number;
  avgLine: number;
  /** Average of (actual total minus closing line), in points. Positive means games ran over. */
  avgMargin: number;
  overProfit: number;
  underProfit: number;
  overRoiPct: number;
  underRoiPct: number;
  pValue: number;
  isSmallSample: boolean;
}

export interface TotalsTeam extends TotalsStats {
  team: string;
}

export interface TotalsBucket extends TotalsStats {
  label: string;
}

export interface TotalsResult {
  clubs: TotalsTeam[];
  aggregate: TotalsStats;
  buckets: TotalsBucket[];
}

export const TOTAL_BUCKETS: { label: string; test: (line: number) => boolean }[] = [
  { label: 'Line under 40', test: (l) => l < 40 },
  { label: 'Line 40 to 44.5', test: (l) => l >= 40 && l < 45 },
  { label: 'Line 45 to 49.5', test: (l) => l >= 45 && l < 50 },
  { label: 'Line 50 and up', test: (l) => l >= 50 },
];

interface Acc {
  overs: number;
  unders: number;
  pushes: number;
  totalSum: number;
  lineSum: number;
  marginSum: number;
}

const newAcc = (): Acc => ({ overs: 0, unders: 0, pushes: 0, totalSum: 0, lineSum: 0, marginSum: 0 });

function addGame(acc: Acc, g: GameRecord) {
  const line = g.total_line as number;
  const total = g.home_score + g.away_score;
  acc.totalSum += total;
  acc.lineSum += line;
  acc.marginSum += total - line;
  if (total > line) acc.overs++;
  else if (total < line) acc.unders++;
  else acc.pushes++;
}

export function finishTotals(acc: Acc, decimalOdds: number, stake: number): TotalsStats {
  const games = acc.overs + acc.unders + acc.pushes;
  const decided = acc.overs + acc.unders;
  const win = stake * (decimalOdds - 1);
  const overProfit = acc.overs * win - acc.unders * stake;
  const underProfit = acc.unders * win - acc.overs * stake;
  return {
    games,
    overs: acc.overs,
    unders: acc.unders,
    pushes: acc.pushes,
    decided,
    overPct: decided > 0 ? (acc.overs / decided) * 100 : 0,
    avgTotal: games > 0 ? acc.totalSum / games : 0,
    avgLine: games > 0 ? acc.lineSum / games : 0,
    avgMargin: games > 0 ? acc.marginSum / games : 0,
    overProfit,
    underProfit,
    overRoiPct: decided > 0 ? (overProfit / (decided * stake)) * 100 : 0,
    underRoiPct: decided > 0 ? (underProfit / (decided * stake)) * 100 : 0,
    pValue: twoSidedBinomialPValue(acc.overs, decided),
    isSmallSample: decided < 15,
  };
}

/**
 * Over/under results for the same selections as the spread ledger. A total belongs to both
 * teams, so each club's record covers every game it played that passes the filters; the
 * league aggregate counts each game once. Both sides of a bet are assumed to be priced at
 * the selected odds (nflverse closing totals come with their own juice, which is not used).
 */
export function computeTotals(
  games: GameRecord[],
  config: AnalysisConfig,
  teamFilter: string | null
): TotalsResult {
  const { start, end, granularity, situational, includePlayoffs, includeNeutral, decimalOdds, stake } = config;
  const strict =
    situational === 'home_fav' || situational === 'home_dog' || situational === 'road_fav' || situational === 'road_dog';
  const favDog = situational === 'all_fav' || situational === 'all_dog';

  const clubAcc = new Map<string, Acc>(CANONICAL_TEAM_CODES.map((c) => [c, newAcc()]));
  const agg = newAcc();
  const bucketAcc = TOTAL_BUCKETS.map(() => newAcc());

  for (const g of games) {
    if (typeof g.total_line !== 'number') continue;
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

    if (homeIn) {
      const a = clubAcc.get(g.home_team);
      if (a) addGame(a, g);
    }
    if (awayIn) {
      const a = clubAcc.get(g.away_team);
      if (a) addGame(a, g);
    }

    // Aggregate and buckets: one count per game, or per selected club's game in team view.
    let counted = false;
    if (teamFilter) {
      counted = (homeIn && g.home_team === teamFilter) || (awayIn && g.away_team === teamFilter);
    } else {
      counted = homeIn || awayIn;
    }
    if (counted) {
      addGame(agg, g);
      const bi = TOTAL_BUCKETS.findIndex((b) => b.test(g.total_line as number));
      if (bi >= 0) addGame(bucketAcc[bi], g);
    }
  }

  return {
    clubs: [...clubAcc.entries()].map(([team, a]) => ({ team, ...finishTotals(a, decimalOdds, stake) })),
    aggregate: finishTotals(agg, decimalOdds, stake),
    buckets: TOTAL_BUCKETS.map((b, i) => ({ label: b.label, ...finishTotals(bucketAcc[i], decimalOdds, stake) })),
  };
}
