import { NFL_TEAMS, type SituationalFilter, type SituationalMatrix, type TeamStats } from '../types/nfl';
import { formatCurrency } from './analytics';
import { findClubGroup } from './clubGroups';
import type { TotalsResult } from './totals';
import type { MoneylineResult } from './moneyline';

export const SITUATIONAL_LABELS: Record<SituationalFilter, string> = {
  all: 'all games',
  home_fav: 'home favourites only',
  home_dog: 'home underdogs only',
  road_fav: 'road favourites only',
  road_dog: 'road underdogs only',
  all_fav: 'favourites only',
  all_dog: 'underdogs only',
};

export interface SummaryInput {
  mode: 'league' | 'team';
  spanText: string;
  situational: SituationalFilter;
  includePlayoffs: boolean;
  includeNeutral: boolean;
  oddsLabel: string;
  breakEvenPct: number;
  stake: number;
  totalGames: number;
  teams: TeamStats[];
  selectedTeam: string;
  matrix: SituationalMatrix;
  totals?: TotalsResult;
  moneyline?: MoneylineResult;
  /** Club group id, when one is selected. */
  clubGroup?: string | null;
}

const pct = (n: number) => `${n.toFixed(1)}%`;
const rec = (t: { wins: number; losses: number; pushes: number }) => `${t.wins}-${t.losses}-${t.pushes}`;

/** Natural-frequency wording for a probability, e.g. 0.146 -> "about 1 in 7 times". */
export function oddsInWords(p: number): string {
  if (p >= 0.97) return 'almost every time';
  if (p >= 0.15) return `about ${Math.round(p * 10)} in 10 times`;
  if (p >= 0.01) {
    const n = 1 / p;
    const r = n < 20 ? Math.round(n) : n < 50 ? Math.round(n / 5) * 5 : Math.round(n / 10) * 10;
    return `about 1 in ${r} times`;
  }
  if (p >= 0.001) return 'fewer than 1 in 100 times';
  return 'fewer than 1 in 1,000 times';
}

function scopeSentence(i: SummaryInput): string {
  const season = i.includePlayoffs ? 'playoffs included' : 'regular season only';
  const neutral = i.includeNeutral ? 'neutral sites included' : 'neutral sites excluded';
  const grp = findClubGroup(i.clubGroup);
  const clubs = grp ? ` Only bets on ${grp.label.toLowerCase()} (${grp.teams.length} clubs) are counted.` : '';
  return `${i.spanText} (${season}, ${neutral}), split: ${SITUATIONAL_LABELS[i.situational]}.${clubs} ${i.totalGames.toLocaleString('en-GB')} games, flat £${i.stake.toLocaleString('en-GB')} stakes at ${i.oddsLabel}. A bet needs to win ${i.breakEvenPct.toFixed(2)}% of decided games to break even.`;
}

const signedPts = (n: number) => `${Math.abs(n).toFixed(1)} points ${n >= 0 ? 'above' : 'below'}`;

/** Plain-English lines about over/unders for the current selection. */
export function buildTotalsLines(i: SummaryInput): string[] {
  const t = i.totals;
  if (!t || t.aggregate.games === 0) return [];
  const a = t.aggregate;
  const out: string[] = [];
  const nm = (c: string) => NFL_TEAMS[c]?.fullName ?? c;
  const subject = i.mode === 'team' ? `${nm(i.selectedTeam)} games` : 'games';
  if (a.decided === 0) return [];
  out.push(
    `Over/unders: ${subject} finished ${a.overs}-${a.unders}-${a.pushes} against the closing total (${pct(a.overPct)} overs). The average game ran ${signedPts(a.avgMargin)} the line (${a.avgTotal.toFixed(1)} points scored against ${a.avgLine.toFixed(1)} expected). Backing every over would have returned ${formatCurrency(a.overProfit)} and every under ${formatCurrency(a.underProfit)}, assuming the same ${i.oddsLabel} price either way.`
  );
  const luck = a.pValue < 0.05 ? 'so luck alone is an unlikely explanation' : 'so luck alone could easily explain it';
  out.push(
    `If the overs and unders were a fair coin, a split at least this lopsided would turn up ${oddsInWords(a.pValue)}, ${luck}.${a.isSmallSample ? ` With only ${a.decided} decided games, treat it as noise.` : ''}`
  );
  if (i.mode === 'league') {
    const scored = t.clubs.filter((c) => c.decided > 0);
    if (scored.length > 1) {
      const hi = [...scored].sort((x, y) => y.overPct - x.overPct || y.decided - x.decided)[0];
      const lo = [...scored].sort((x, y) => x.overPct - y.overPct || y.decided - x.decided)[0];
      out.push(
        `Most overs: ${nm(hi.team)} at ${hi.overs}-${hi.unders}-${hi.pushes} (${pct(hi.overPct)}). Most unders: ${nm(lo.team)} at ${lo.overs}-${lo.unders}-${lo.pushes} (${pct(lo.overPct)}).`
      );
    }
  }
  return out;
}

/** Plain-English lines about moneyline (straight-up) betting for the current selection. */
export function buildMoneylineLines(i: SummaryInput): string[] {
  const m = i.moneyline;
  if (!m || m.gamesInWindow === 0) return [];
  const nm = (c: string) => NFL_TEAMS[c]?.fullName ?? c;
  if (m.gamesWithPrice === 0) {
    return ['Moneyline: the data has closing moneylines from 2006, so there is nothing to show for this window.'];
  }
  const a = m.aggregate;
  const out: string[] = [];
  const coverage =
    m.gamesWithPrice < m.gamesInWindow
      ? `Only ${m.gamesWithPrice.toLocaleString('en-GB')} of ${m.gamesInWindow.toLocaleString('en-GB')} games in the window have a moneyline.`
      : '';
  // League view: a pooled record over the whole selection backs both sides of games (every game
  // with no club filter, and games between two group clubs when one is chosen), which says
  // nothing, so only team view gets the pooled line. League view keeps the favourite/underdog
  // split and the per-club lines below.
  if (i.mode === 'team') {
    out.push(
      `Moneyline: backing ${nm(i.selectedTeam)} to win outright every game went ${a.wins}-${a.losses}-${a.ties} (${pct(a.winPct)} won), against ${pct(a.expectedPct)} implied by the prices once the bookmaker's margin is stripped out. Flat £${i.stake.toLocaleString('en-GB')} stakes at the real closing prices returned ${formatCurrency(a.profit)} (${a.roiPct > 0 ? '+' : ''}${a.roiPct.toFixed(1)}% ROI).${coverage ? ` ${coverage}` : ''}`
    );
    if (a.bets > 0) {
      const gap = a.wins + a.ties / 2 - a.expectedWins;
      const luck = a.pValue < 0.05 ? 'so luck alone is an unlikely explanation' : 'so luck alone could easily explain it';
      const dir = gap >= 0 ? 'more' : 'fewer';
      out.push(
        `That is ${Math.abs(gap).toFixed(1)} ${dir} wins than the prices implied. If the prices were right, a gap at least this big would turn up ${oddsInWords(a.pValue)}, ${luck}.${a.isSmallSample ? ` With only ${a.bets} bets, treat it as noise.` : ''}`
      );
    }
  } else if (coverage) {
    out.push(`Moneyline: ${coverage}`);
  }
  if (m.favourites.bets > 0 && m.underdogs.bets > 0) {
    const favWho = i.mode === 'team' ? `${nm(i.selectedTeam)} as favourites` : 'Favourites';
    const dogWho = i.mode === 'team' ? 'As underdogs they' : 'Underdogs';
    out.push(
      `${favWho} won ${pct(m.favourites.winPct)} of the time and returned ${formatCurrency(m.favourites.profit)} (${m.favourites.roiPct > 0 ? '+' : ''}${m.favourites.roiPct.toFixed(1)}% ROI). ${dogWho} won ${pct(m.underdogs.winPct)} and returned ${formatCurrency(m.underdogs.profit)} (${m.underdogs.roiPct > 0 ? '+' : ''}${m.underdogs.roiPct.toFixed(1)}% ROI).`
    );
  }
  if (i.mode === 'league') {
    const scored = m.clubs.filter((c) => c.bets > 0);
    if (scored.length > 1) {
      const hi = [...scored].sort((x, y) => y.profit - x.profit)[0];
      const lo = [...scored].sort((x, y) => x.profit - y.profit)[0];
      out.push(
        `Best club to back: ${nm(hi.team)} at ${hi.wins}-${hi.losses}-${hi.ties} (${formatCurrency(hi.profit)}). Worst: ${nm(lo.team)} at ${lo.wins}-${lo.losses}-${lo.ties} (${formatCurrency(lo.profit)}).`
      );
    }
  }
  return out;
}

export function buildSummary(i: SummaryInput): string[] {
  return [...buildSpreadSummary(i), ...buildTotalsLines(i), ...buildMoneylineLines(i)];
}

function buildSpreadSummary(i: SummaryInput): string[] {
  const out: string[] = [];
  const scored = i.teams.filter((t) => t.decided > 0);

  if (i.mode === 'team') {
    const t = i.teams.find((x) => x.team === i.selectedTeam);
    const name = NFL_TEAMS[i.selectedTeam]?.fullName ?? i.selectedTeam;
    out.push(scopeSentence(i));
    if (!t || t.decided === 0) {
      out.push(`${name} have no decided games under these filters, so there is nothing to summarise. Widen the range or change the split.`);
      return out;
    }
    const side = t.coverPct >= i.breakEvenPct ? 'above' : 'below';
    out.push(
      `${name} went ${rec(t)} against the spread (${pct(t.coverPct)} cover), ${side} break-even. Flat staking returned ${formatCurrency(t.netProfit)} (${t.roiPct > 0 ? '+' : ''}${t.roiPct.toFixed(1)}% ROI), with an average ATS margin of ${t.avgAtsMargin > 0 ? '+' : ''}${t.avgAtsMargin.toFixed(1)} points.`
    );
    const luck =
      t.pValue < 0.05
        ? 'so luck alone is an unlikely explanation'
        : 'so luck alone could easily explain it';
    out.push(
      `If ${name} had simply been flipping a coin each game, a record at least this lopsided (in either direction) would turn up ${oddsInWords(t.pValue)}, ${luck}.`
    );
    if (t.isSmallSample) out.push(`Only ${t.decided} decided games, so treat this as noise rather than a trend.`);
    const cells = [i.matrix.homeFav, i.matrix.homeDog, i.matrix.roadFav, i.matrix.roadDog].filter(
      (c) => c.wins + c.losses > 0
    );
    if (i.situational === 'all' && cells.length > 1) {
      const best = [...cells].sort((a, b) => b.netProfit - a.netProfit)[0];
      const worst = [...cells].sort((a, b) => a.netProfit - b.netProfit)[0];
      if (best !== worst) {
        out.push(
          `Best split: ${best.label.toLowerCase()} at ${rec(best)} (${formatCurrency(best.netProfit)}). Worst: ${worst.label.toLowerCase()} at ${rec(worst)} (${formatCurrency(worst.netProfit)}).`
        );
      }
    }
    return out;
  }

  out.push(scopeSentence(i));
  if (scored.length === 0) {
    out.push('No decided games under these filters. Widen the range or change the split.');
    return out;
  }
  const sorted = [...scored].sort((a, b) => b.netProfit - a.netProfit);
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  const clear = scored.filter((t) => t.coverPct > i.breakEvenPct).length;
  const nm = (c: string) => NFL_TEAMS[c]?.fullName ?? c;
  const tied = sorted.slice(1).filter((t) => Math.abs(t.netProfit - best.netProfit) < 0.005);
  const tieNote = tied.length > 0 ? `, tied with ${tied.map((t) => nm(t.team)).join(' and ')}` : '';
  out.push(
    `${clear} of ${scored.length} clubs finished above break-even. Best: ${nm(best.team)} at ${rec(best)} (${pct(best.coverPct)}, ${formatCurrency(best.netProfit)}${tieNote}). Worst: ${nm(worst.team)} at ${rec(worst)} (${pct(worst.coverPct)}, ${formatCurrency(worst.netProfit)}).`
  );
  if (best.isSmallSample) {
    out.push('Samples this small are noisy, so extreme records often fade.');
  } else {
    const anyClub = 1 - Math.pow(1 - best.pValue, scored.length);
    const verdict =
      anyClub >= 0.5
        ? 'so a standout like this is normal and says little about skill'
        : 'so luck is a less comfortable explanation';
    out.push(
      `A coin-flipping club would match the best record ${oddsInWords(best.pValue)}, but across ${scored.length} clubs at least one this extreme would turn up ${oddsInWords(anyClub)}, ${verdict}.`
    );
  }
  return out;
}
