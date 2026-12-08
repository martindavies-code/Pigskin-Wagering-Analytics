import { NFL_TEAMS, type SituationalFilter, type SituationalMatrix, type TeamStats } from '../types/nfl';
import { formatCurrency } from './analytics';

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
}

const pct = (n: number) => `${n.toFixed(1)}%`;
const rec = (t: { wins: number; losses: number; pushes: number }) => `${t.wins}-${t.losses}-${t.pushes}`;

function pText(p: number): string {
  if (p < 0.001) return 'p < 0.001';
  return `p = ${p.toFixed(3)}`;
}

function scopeSentence(i: SummaryInput): string {
  const season = i.includePlayoffs ? 'playoffs included' : 'regular season only';
  const neutral = i.includeNeutral ? 'neutral sites included' : 'neutral sites excluded';
  return `${i.spanText} (${season}, ${neutral}), split: ${SITUATIONAL_LABELS[i.situational]}. ${i.totalGames.toLocaleString('en-GB')} games, flat £${i.stake.toLocaleString('en-GB')} stakes at ${i.oddsLabel}. A bet needs to win ${i.breakEvenPct.toFixed(2)}% of decided games to break even.`;
}

export function buildSummary(i: SummaryInput): string[] {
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
        ? 'unlikely to be pure chance on this sample alone'
        : 'well within what luck produces';
    out.push(`Against a 50% coin flip the record is ${pText(t.pValue)}: ${luck}.`);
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
  } else if (best.pValue < 0.05) {
    out.push(
      `The best record is ${pText(best.pValue)} on its own, but with ${scored.length} clubs one extreme result is expected by chance.`
    );
  } else {
    out.push('No single record here is statistically distinguishable from a coin flip.');
  }
  return out;
}
