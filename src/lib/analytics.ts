import { inClubGroup } from './clubGroups';
import {
  CANONICAL_TEAM_CODES,
  type AtsOutcome,
  type FilterFootnote,
  type GameRecord,
  type GranularityMode,
  type SituationalBucket,
  type SituationalFilter,
  type SituationalMatrix,
  type TeamGamePoint,
  type TeamStats,
  type TimePoint,
} from '../types/nfl';

export interface AnalysisConfig {
  start: TimePoint;
  end: TimePoint;
  granularity: GranularityMode;
  situational: SituationalFilter;
  includePlayoffs: boolean;
  includeNeutral: boolean;
  decimalOdds: number;
  stake: number;
  /** Optional club group id (see clubGroups.ts): only bets on clubs in the group count. */
  clubGroup?: string | null;
}

export function americanToDecimal(american: number): number {
  if (american < 0) {
    return 1 + 100 / Math.abs(american);
  }
  return 1 + american / 100;
}

export function breakEvenRate(decimalOdds: number): number {
  if (decimalOdds <= 1) return 100;
  return (1 / decimalOdds) * 100;
}

// Precompute log factorials up to 2000 for fast exact binomial p-value
const LOG_FACT = new Float64Array(2001);
for (let i = 1; i <= 2000; i++) {
  LOG_FACT[i] = LOG_FACT[i - 1] + Math.log(i);
}

function logBinomPmf(k: number, n: number): number {
  if (n > 2000) {
    // Normal approximation for very large n
    const mean = n * 0.5;
    const sd = Math.sqrt(n * 0.25);
    const z = (k - mean) / sd;
    return -0.5 * z * z - Math.log(sd * Math.sqrt(2 * Math.PI));
  }
  return LOG_FACT[n] - LOG_FACT[k] - LOG_FACT[n - k] - n * Math.LN2;
}

export function twoSidedBinomialPValue(wins: number, decided: number): number {
  if (decided === 0) return 1;
  if (decided > 2000) {
    const z = Math.abs(wins - decided * 0.5) / Math.sqrt(decided * 0.25);
    // Complementary error function approximation
    const t = 1 / (1 + 0.2316419 * z);
    const d = 0.3989423 * Math.exp((-z * z) / 2);
    const p =
      d *
      t *
      (0.3193815 +
        t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return Math.min(1, 2 * p);
  }

  const logTarget = logBinomPmf(wins, decided) + 1e-12;
  let pSum = 0;
  for (let k = 0; k <= decided; k++) {
    const lp = logBinomPmf(k, decided);
    if (lp <= logTarget) {
      pSum += Math.exp(lp);
    }
  }
  return Math.min(1, pSum);
}

/** P(X >= wins) for X ~ Binomial(n, 0.5), exact for n <= 2000. */
export function binomialUpperTail(wins: number, n: number): number {
  if (wins <= 0) return 1;
  if (wins > n) return 0;
  if (n > 2000) {
    const z = Math.max(0, (wins - n * 0.5) / Math.sqrt(n * 0.25));
    const t = 1 / (1 + 0.2316419 * z);
    const d = 0.3989423 * Math.exp((-z * z) / 2);
    return (
      d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
    );
  }
  let sum = 0;
  for (let k = wins; k <= n; k++) sum += Math.exp(logBinomPmf(k, n));
  return Math.min(1, sum);
}

export function isGameInTimeWindow(
  game: GameRecord,
  start: TimePoint,
  end: TimePoint,
  granularity: GranularityMode
): boolean {
  if (granularity === 'season') {
    return game.season >= start.season && game.season <= end.season;
  }
  const gVal = game.season * 100 + game.week;
  const sVal = start.season * 100 + start.week;
  const eVal = end.season * 100 + end.week;
  return gVal >= sVal && gVal <= eVal;
}

export function computeLeagueStats(
  games: GameRecord[],
  config: AnalysisConfig
): {
  teams: TeamStats[];
  footnote: FilterFootnote;
  leagueAvgCurve: { index: number; avgProfit: number }[];
} {
  const {
    start,
    end,
    granularity,
    situational,
    includePlayoffs,
    includeNeutral,
    decimalOdds,
    stake,
  } = config;

  // Initialize accumulators for all 32 canonical teams
  const teamMap = new Map<
    string,
    {
      wins: number;
      losses: number;
      pushes: number;
      marginSum: number;
      games: number;
      runningProfit: number;
      gamePoints: TeamGamePoint[];
    }
  >();

  for (const code of CANONICAL_TEAM_CODES) {
    teamMap.set(code, {
      wins: 0,
      losses: 0,
      pushes: 0,
      marginSum: 0,
      games: 0,
      runningProfit: 0,
      gamePoints: [],
    });
  }

  let totalGamesInWindow = 0;
  let neutralExcluded = 0;
  let pickemExcluded = 0;

  const isStrictHomeRoad =
    situational === 'home_fav' ||
    situational === 'home_dog' ||
    situational === 'road_fav' ||
    situational === 'road_dog';

  const isFavDog = situational === 'all_fav' || situational === 'all_dog';

  for (let i = 0; i < games.length; i++) {
    const g = games[i];
    if (!includePlayoffs && g.game_type !== 'REG') continue;
    if (!isGameInTimeWindow(g, start, end, granularity)) continue;
    if (!inClubGroup(config.clubGroup, g.home_team) && !inClubGroup(config.clubGroup, g.away_team)) continue;

    totalGamesInWindow++;

    if (g.location === 'Neutral') {
      if (!includeNeutral || isStrictHomeRoad) {
        neutralExcluded++;
        continue;
      }
    }

    if (g.spread_line === 0 && (isStrictHomeRoad || isFavDog)) {
      pickemExcluded++;
      continue;
    }

    // Determine ATS outcome
    let homeOutcome: AtsOutcome = 'P';
    let awayOutcome: AtsOutcome = 'P';
    if (g.result > g.spread_line) {
      homeOutcome = 'W';
      awayOutcome = 'L';
    } else if (g.result < g.spread_line) {
      homeOutcome = 'L';
      awayOutcome = 'W';
    }

    // Process Home Team
    const includeHome =
      situational === 'all' ||
      (situational === 'home_fav' && g.location === 'Home' && g.spread_line > 0) ||
      (situational === 'home_dog' && g.location === 'Home' && g.spread_line < 0) ||
      (situational === 'all_fav' && g.spread_line > 0) ||
      (situational === 'all_dog' && g.spread_line < 0);

    if (includeHome && inClubGroup(config.clubGroup, g.home_team)) {
      const acc = teamMap.get(g.home_team);
      if (acc) {
        acc.games++;
        if (homeOutcome === 'W') acc.wins++;
        else if (homeOutcome === 'L') acc.losses++;
        else acc.pushes++;

        const atsMargin = g.result - g.spread_line;
        acc.marginSum += atsMargin;

        const gameProfit =
          homeOutcome === 'W'
            ? stake * (decimalOdds - 1)
            : homeOutcome === 'L'
            ? -stake
            : 0;
        acc.runningProfit += gameProfit;

        acc.gamePoints.push({
          game_id: g.game_id,
          season: g.season,
          week: g.week,
          gameday: g.gameday,
          opponent: g.away_team,
          isHome: true,
          location: g.location,
          teamScore: g.home_score,
          oppScore: g.away_score,
          teamSpread: -g.spread_line,
          outcome: homeOutcome,
          atsMargin,
          gameProfit,
          runningProfit: acc.runningProfit,
        });
      }
    }

    // Process Away Team
    const includeAway =
      situational === 'all' ||
      (situational === 'road_fav' && g.location === 'Home' && g.spread_line < 0) ||
      (situational === 'road_dog' && g.location === 'Home' && g.spread_line > 0) ||
      (situational === 'all_fav' && g.spread_line < 0) ||
      (situational === 'all_dog' && g.spread_line > 0);

    if (includeAway && inClubGroup(config.clubGroup, g.away_team)) {
      const acc = teamMap.get(g.away_team);
      if (acc) {
        acc.games++;
        if (awayOutcome === 'W') acc.wins++;
        else if (awayOutcome === 'L') acc.losses++;
        else acc.pushes++;

        const atsMargin = -g.result + g.spread_line;
        acc.marginSum += atsMargin;

        const gameProfit =
          awayOutcome === 'W'
            ? stake * (decimalOdds - 1)
            : awayOutcome === 'L'
            ? -stake
            : 0;
        acc.runningProfit += gameProfit;

        acc.gamePoints.push({
          game_id: g.game_id,
          season: g.season,
          week: g.week,
          gameday: g.gameday,
          opponent: g.home_team,
          isHome: false,
          location: g.location,
          teamScore: g.away_score,
          oppScore: g.home_score,
          teamSpread: g.spread_line,
          outcome: awayOutcome,
          atsMargin,
          gameProfit,
          runningProfit: acc.runningProfit,
        });
      }
    }
  }

  const teams: TeamStats[] = [];
  let maxGames = 0;

  for (const [team, acc] of teamMap.entries()) {
    const decided = acc.wins + acc.losses;
    const coverPct = decided > 0 ? (acc.wins / decided) * 100 : 0;
    const avgAtsMargin = acc.games > 0 ? acc.marginSum / acc.games : 0;
    const netProfit = acc.runningProfit;
    const roiPct = decided > 0 ? (netProfit / (decided * stake)) * 100 : 0;
    const pValue = twoSidedBinomialPValue(acc.wins, decided);

    if (acc.gamePoints.length > maxGames) {
      maxGames = acc.gamePoints.length;
    }

    teams.push({
      team,
      games: acc.games,
      wins: acc.wins,
      losses: acc.losses,
      pushes: acc.pushes,
      decided,
      coverPct,
      avgAtsMargin,
      netProfit,
      roiPct,
      pValue,
      isSmallSample: decided < 15,
      gamePoints: acc.gamePoints,
    });
  }

  // Compute league average cumulative profit curve by game index
  const leagueAvgCurve: { index: number; avgProfit: number }[] = [];
  for (let idx = 0; idx < maxGames; idx++) {
    let sum = 0;
    let count = 0;
    for (const t of teams) {
      if (idx < t.gamePoints.length) {
        sum += t.gamePoints[idx].runningProfit;
        count++;
      }
    }
    if (count > 0) {
      leagueAvgCurve.push({ index: idx + 1, avgProfit: sum / count });
    }
  }

  return {
    teams,
    footnote: {
      totalGamesInWindow,
      neutralExcluded,
      pickemExcluded,
    },
    leagueAvgCurve,
  };
}

export function computeSituationalMatrix(
  games: GameRecord[],
  config: AnalysisConfig,
  teamFilter: string | null
): SituationalMatrix {
  const { start, end, granularity, includePlayoffs, decimalOdds, stake } = config;

  const initBucket = (label: string): SituationalBucket => ({
    label,
    wins: 0,
    losses: 0,
    pushes: 0,
    games: 0,
    coverPct: 0,
    netProfit: 0,
    roiPct: 0,
  });

  const homeFav = initBucket('Home Favourites');
  const homeDog = initBucket('Home Underdogs');
  const roadFav = initBucket('Road Favourites');
  const roadDog = initBucket('Road Underdogs');

  const recordOutcome = (bucket: SituationalBucket, outcome: AtsOutcome) => {
    bucket.games++;
    if (outcome === 'W') {
      bucket.wins++;
      bucket.netProfit += stake * (decimalOdds - 1);
    } else if (outcome === 'L') {
      bucket.losses++;
      bucket.netProfit -= stake;
    } else {
      bucket.pushes++;
    }
  };

  for (let i = 0; i < games.length; i++) {
    const g = games[i];
    if (!includePlayoffs && g.game_type !== 'REG') continue;
    if (!isGameInTimeWindow(g, start, end, granularity)) continue;
    if (g.location === 'Neutral' || g.spread_line === 0) continue;

    let homeOutcome: AtsOutcome = 'P';
    let awayOutcome: AtsOutcome = 'P';
    if (g.result > g.spread_line) {
      homeOutcome = 'W';
      awayOutcome = 'L';
    } else if (g.result < g.spread_line) {
      homeOutcome = 'L';
      awayOutcome = 'W';
    }

    if ((!teamFilter || g.home_team === teamFilter) && inClubGroup(config.clubGroup, g.home_team)) {
      if (g.spread_line > 0) recordOutcome(homeFav, homeOutcome);
      else recordOutcome(homeDog, homeOutcome);
    }
    if ((!teamFilter || g.away_team === teamFilter) && inClubGroup(config.clubGroup, g.away_team)) {
      if (g.spread_line < 0) recordOutcome(roadFav, awayOutcome);
      else recordOutcome(roadDog, awayOutcome);
    }
  }

  for (const b of [homeFav, homeDog, roadFav, roadDog]) {
    const decided = b.wins + b.losses;
    b.coverPct = decided > 0 ? (b.wins / decided) * 100 : 0;
    b.roiPct = decided > 0 ? (b.netProfit / (decided * stake)) * 100 : 0;
  }

  return { homeFav, homeDog, roadFav, roadDog };
}

export function formatCurrency(val: number): string {
  const sign = val > 0 ? '+' : val < 0 ? '-' : '';
  return `${sign}£${Math.abs(val).toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatSpread(teamSpread: number): string {
  if (teamSpread === 0) return 'PK';
  return teamSpread > 0 ? `+${teamSpread.toFixed(1)}` : teamSpread.toFixed(1);
}
