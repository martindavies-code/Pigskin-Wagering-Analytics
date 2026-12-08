import type { GameRecord } from '../types/nfl';

/**
 * All-time regular-season records for the essay's "record books" paragraph: the extreme lines
 * in the database and what actually happened in those games. Computed in one pass over the
 * games, so it is cheap enough to run on every render.
 */

export interface SpreadRecordGame {
  season: number;
  week: number;
  favourite: string;
  underdog: string;
  favouriteHome: boolean;
  /** Points the favourite gave on the closing line. */
  line: number;
  favScore: number;
  dogScore: number;
  /** Favourite's margin against the spread: positive means covered. */
  atsMargin: number;
}

export interface AtsMarginGame {
  season: number;
  week: number;
  team: string;
  opponent: string;
  teamHome: boolean;
  /** The team's own closing spread (negative when favoured). */
  teamSpread: number;
  teamScore: number;
  oppScore: number;
  /** Points by which the team beat its spread. */
  atsMargin: number;
}

export interface TotalRecordGame {
  season: number;
  week: number;
  home: string;
  away: string;
  line: number;
  total: number;
  outcome: 'over' | 'under' | 'push';
}

export interface MoneylineUpsetGame {
  season: number;
  week: number;
  team: string;
  opponent: string;
  teamHome: boolean;
  /** The winner's closing moneyline (a positive underdog price). */
  moneyline: number;
}

export interface RecordBooks {
  firstSeason: number;
  lastSeason: number;
  biggestSpread: SpreadRecordGame;
  biggestAtsMargin: AtsMarginGame;
  highestTotal: TotalRecordGame;
  lowestTotal: TotalRecordGame;
  biggestMoneylineUpset: MoneylineUpsetGame | null;
}

export function computeRecordBooks(games: GameRecord[]): RecordBooks | null {
  let biggestSpread: SpreadRecordGame | null = null;
  let biggestAts: AtsMarginGame | null = null;
  let highest: TotalRecordGame | null = null;
  let lowest: TotalRecordGame | null = null;
  let upset: MoneylineUpsetGame | null = null;
  let firstSeason = Infinity;
  let lastSeason = -Infinity;

  for (const g of games) {
    if (g.game_type !== 'REG') continue;
    if (g.season < firstSeason) firstSeason = g.season;
    if (g.season > lastSeason) lastSeason = g.season;

    // Biggest closing spread and whether the favourite covered. spread_line is from the home
    // side: positive means the home team is favoured (see analytics.ts).
    if (typeof g.spread_line === 'number' && g.spread_line !== 0) {
      const line = Math.abs(g.spread_line);
      const favouriteHome = g.spread_line > 0;
      const atsMargin = favouriteHome ? g.result - g.spread_line : -g.result + g.spread_line;
      if (!biggestSpread || line > biggestSpread.line) {
        biggestSpread = {
          season: g.season,
          week: g.week,
          favourite: favouriteHome ? g.home_team : g.away_team,
          underdog: favouriteHome ? g.away_team : g.home_team,
          favouriteHome,
          line,
          favScore: favouriteHome ? g.home_score : g.away_score,
          dogScore: favouriteHome ? g.away_score : g.home_score,
          atsMargin,
        };
      }
    }

    // Biggest winning margin against the spread, either side.
    if (typeof g.spread_line === 'number') {
      const homeAts = g.result - g.spread_line;
      if (!biggestAts || homeAts > biggestAts.atsMargin) {
        biggestAts = {
          season: g.season,
          week: g.week,
          team: g.home_team,
          opponent: g.away_team,
          teamHome: true,
          teamSpread: -g.spread_line,
          teamScore: g.home_score,
          oppScore: g.away_score,
          atsMargin: homeAts,
        };
      }
      const awayAts = -g.result + g.spread_line;
      if (!biggestAts || awayAts > biggestAts.atsMargin) {
        biggestAts = {
          season: g.season,
          week: g.week,
          team: g.away_team,
          opponent: g.home_team,
          teamHome: false,
          teamSpread: g.spread_line,
          teamScore: g.away_score,
          oppScore: g.home_score,
          atsMargin: awayAts,
        };
      }
    }

    // Highest and lowest closing totals.
    if (typeof g.total_line === 'number') {
      const total = g.home_score + g.away_score;
      const outcome: TotalRecordGame['outcome'] = total > g.total_line ? 'over' : total < g.total_line ? 'under' : 'push';
      const rec: TotalRecordGame = {
        season: g.season,
        week: g.week,
        home: g.home_team,
        away: g.away_team,
        line: g.total_line,
        total,
        outcome,
      };
      if (!highest || g.total_line > highest.line) highest = rec;
      if (!lowest || g.total_line < lowest.line) lowest = rec;
    }

    // Longest-priced winner on the moneyline (prices exist from 2006).
    if (typeof g.home_moneyline === 'number' && typeof g.away_moneyline === 'number' && g.result !== 0) {
      const homeWon = g.result > 0;
      const winMl = homeWon ? g.home_moneyline : g.away_moneyline;
      if (winMl > 0 && (!upset || winMl > upset.moneyline)) {
        upset = {
          season: g.season,
          week: g.week,
          team: homeWon ? g.home_team : g.away_team,
          opponent: homeWon ? g.away_team : g.home_team,
          teamHome: homeWon,
          moneyline: winMl,
        };
      }
    }
  }

  if (!biggestSpread || !biggestAts || !highest || !lowest) return null;
  return {
    firstSeason,
    lastSeason,
    biggestSpread,
    biggestAtsMargin: biggestAts,
    highestTotal: highest,
    lowestTotal: lowest,
    biggestMoneylineUpset: upset,
  };
}
