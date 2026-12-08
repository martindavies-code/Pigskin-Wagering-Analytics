import React, { useMemo } from 'react';
import { NFL_TEAMS, type GameRecord, type TeamStats } from '../types/nfl';
import {
  americanToDecimal,
  breakEvenRate,
  computeLeagueStats,
  computeSituationalMatrix,
  formatCurrency,
} from '../lib/analytics';

interface EditorialEssayProps {
  games: GameRecord[];
}

const STAKE = 100;

function rec(t: TeamStats | undefined): string {
  return t ? `${t.wins}-${t.losses}-${t.pushes}` : '—';
}

function name(code: string | undefined): string {
  return code ? NFL_TEAMS[code]?.fullName ?? code : '—';
}

function signed(val: number, digits = 1): string {
  return `${val > 0 ? '+' : ''}${val.toFixed(digits)}`;
}

export const EditorialEssay: React.FC<EditorialEssayProps> = ({ games }) => {
  const figures = useMemo(() => {
    if (games.length === 0) return null;
    const decimalOdds = americanToDecimal(-110);
    const be = breakEvenRate(decimalOdds);
    const seasons = games.map((g) => g.season);
    const latest = Math.max(...seasons);
    const base = {
      granularity: 'season' as const,
      includePlayoffs: false,
      includeNeutral: true,
      decimalOdds,
      stake: STAKE,
    };
    const seasonConfig = {
      ...base,
      start: { season: latest, week: 1 },
      end: { season: latest, week: 18 },
      situational: 'all' as const,
    };
    const { teams } = computeLeagueStats(games, seasonConfig);
    const byTeam = new Map(teams.map((t) => [t.team, t]));
    const get = (code: string) => byTeam.get(code);

    const matrixFor = (code: string) => computeSituationalMatrix(games, seasonConfig, code);
    const cle = matrixFor('CLE');
    const ari = matrixFor('ARI');

    const dalWindow = (from: number, to: number) =>
      computeLeagueStats(games, {
        ...base,
        start: { season: from, week: 1 },
        end: { season: to, week: 18 },
        situational: 'all' as const,
      }).teams.find((t) => t.team === 'DAL');
    const dalPrime = dalWindow(2021, 2023);
    const dalRecent = dalWindow(2024, latest);
    const dalFavRecent = computeLeagueStats(games, {
      ...base,
      start: { season: 2024, week: 1 },
      end: { season: latest, week: 18 },
      situational: 'all_fav' as const,
    }).teams.find((t) => t.team === 'DAL');

    // League-wide favourite and visitor records, latest season, non-neutral non-pick'em
    let favW = 0, favL = 0, favP = 0, visW = 0, visL = 0, visP = 0;
    for (const g of games) {
      if (g.season !== latest || g.game_type !== 'REG') continue;
      if (g.location === 'Neutral' || g.spread_line === 0) continue;
      const homeOut = g.result > g.spread_line ? 'W' : g.result < g.spread_line ? 'L' : 'P';
      const awayOut = homeOut === 'W' ? 'L' : homeOut === 'L' ? 'W' : 'P';
      const favOut = g.spread_line > 0 ? homeOut : awayOut;
      if (favOut === 'W') favW++; else if (favOut === 'L') favL++; else favP++;
      if (awayOut === 'W') visW++; else if (awayOut === 'L') visL++; else visP++;
    }
    const favDec = favW + favL;
    const visDec = visW + visL;

    // All-time road underdog cover rate (regular season)
    const roadDogAll = computeLeagueStats(games, {
      ...base,
      start: { season: 1999, week: 1 },
      end: { season: latest, week: 18 },
      situational: 'road_dog' as const,
    }).teams.reduce(
      (acc, t) => ({ w: acc.w + t.wins, l: acc.l + t.losses }),
      { w: 0, l: 0 }
    );
    const roadDogPct = (roadDogAll.w / (roadDogAll.w + roadDogAll.l)) * 100;

    const ranked = [...teams].filter((t) => t.decided > 0).sort((a, b) => b.netProfit - a.netProfit);
    const best = ranked[0];
    const worst = ranked[ranked.length - 1];
    const bottomThree = [...ranked].sort((a, b) => a.coverPct - b.coverPct || a.netProfit - b.netProfit).slice(1, 4);
    const mostWeekWindow = Math.max(...games.filter((g) => g.season === latest).map((g) => g.week));
    return {
      best,
      worst,
      bottomThree,
      mostWeekWindow,
      latest,
      be,
      den: get('DEN'),
      sf: get('SF'),
      lac: get('LAC'),
      phi: get('PHI'),
      atl: get('ATL'),
      nyg: get('NYG'),
      cle,
      ari,
      dalPrime,
      dalRecent,
      dalFavRecent,
      favW, favL, favP, visW, visL, visP,
      favPct: (favW / favDec) * 100,
      visPct: (visW / visDec) * 100,
      roadDogAll,
      roadDogPct,
    };
  }, [games]);

  if (!figures) return null;
  const f = figures;

  return (
    <article className="editorial-essay" aria-label="Editorial Analysis">
      <div className="editorial-columns">
        <h2>The House Still Collects Its Rent</h2>
        <p>
          Most football bettors believe they possess a knack for spotting soft numbers. Point
          spreads exist to cure them of that habit. Set a flat £100 wager on any NFL club at
          standard -110 odds (decimal 1.91), and a bettor must clear {f.be.toFixed(2)}% of decided
          games simply to avoid losing money to the bookmaker&apos;s cut. Drag the time sliders
          wide enough across modern seasons, and almost every clever narrative melts back toward
          50%. Even the sturdiest betting folklore barely beats the commission: across every
          regular season since 1999 in this dataset, road underdogs covered {f.roadDogPct.toFixed(1)}%
          of the time ({f.roadDogAll.w.toLocaleString('en-GB')}-{f.roadDogAll.l.toLocaleString('en-GB')}),
          {f.roadDogPct > 50 ? 'better than a coin flip' : 'worse than a coin flip'}{f.roadDogPct < f.be ? ' yet still short of break-even' : ' and above break-even'}.
        </p>
        <p>
          All {f.latest}-season figures below are computed live from the same nflverse closing
          lines as the tables above, through the latest completed week.
        </p>
        <ul>
          <li>
            <strong>The {f.latest} leader:</strong> {name(f.best?.team)} top the ledger at{' '}
            {rec(f.best)} against the spread ({f.best ? f.best.coverPct.toFixed(1) : '—'}%), turning flat
            £100 bets into {formatCurrency(f.best?.netProfit ?? 0)} ({signed(f.best?.roiPct ?? 0)}% ROI)
            with an average ATS margin of {f.best ? signed(f.best.avgAtsMargin) : '—'} points.
            {f.best && f.best.decided < 20 ? ' Fewer than 20 decided games is a short run, so expect regression.' : ''}
          </li>
          <li>
            <strong>The {f.latest} laggard:</strong> {name(f.worst?.team)} sit last at {rec(f.worst)} (
            {f.worst ? f.worst.coverPct.toFixed(1) : '—'}%), missing the closing line by an average of{' '}
            {f.worst ? Math.abs(f.worst.avgAtsMargin).toFixed(1) : '—'} points. Backing them for £100 on
            each decided game would have lost {formatCurrency(Math.abs(f.worst?.netProfit ?? 0))} (
            {f.worst ? f.worst.roiPct.toFixed(1) : '—'}% ROI).
          </li>
          <li>
            <strong>The bottom of the board is crowded:</strong> after {name(f.worst?.team)}, the
            next-weakest cover rates belong to{' '}
            {f.bottomThree.map((t) => `${name(t.team)} (${rec(t)}, ${t.coverPct.toFixed(1)}%)`).join(', ')}.
            A cold ATS record says little about how good a team is. It mostly measures how well
            the market priced them.
          </li>
          <li>
            <strong>Home-underdog splits mock simple rules of thumb:</strong> Cleveland have gone{' '}
            {f.cle.homeDog.wins}-{f.cle.homeDog.losses}-{f.cle.homeDog.pushes} as home underdogs in{' '}
            {f.latest} ({formatCurrency(f.cle.homeDog.netProfit)}). Arizona occupy the same
            situational bucket and have gone {f.ari.homeDog.wins}-{f.ari.homeDog.losses}-
            {f.ari.homeDog.pushes} ({formatCurrency(f.ari.homeDog.netProfit)}), yet flip to{' '}
            {f.ari.roadDog.wins}-{f.ari.roadDog.losses}-{f.ari.roadDog.pushes} (
            {f.ari.roadDog.coverPct.toFixed(1)}%) when sent out as road underdogs.
          </li>
          <li>
            <strong>Favourites against visitors in {f.latest}:</strong> through week {f.mostWeekWindow} of
            the regular season, favourites have covered {f.favW}-{f.favL}-{f.favP} (
            {f.favPct.toFixed(1)}%) and visitors have gone {f.visW}-{f.visL}-{f.visP} (
            {f.visPct.toFixed(1)}%) against home sides, excluding neutral-site matches and
            pick&apos;ems. {f.visPct > f.favPct
              ? 'Bookmakers have priced home-field advantage tightly enough that visitors have been the sharper side so far.'
              : 'Backing favourites has beaten backing visitors so far, though both sit close to the break-even line.'}
          </li>
          <li>
            <strong>Dallas show how fast an ATS edge fades:</strong> Dallas
            covered {f.dalPrime?.wins} of {f.dalPrime?.decided} games (
            {f.dalPrime ? f.dalPrime.coverPct.toFixed(1) : '—'}%) between 2021 and 2023, punishing
            contrarians who faded &ldquo;America&apos;s Team&rdquo;. Since 2024 they have {f.dalRecent && f.dalPrime && f.dalRecent.coverPct < f.dalPrime.coverPct ? 'fallen to' : 'managed'}{' '}
            {f.dalRecent ? f.dalRecent.coverPct.toFixed(1) : '—'}% ATS, including{' '}
            {f.dalFavRecent ? `${f.dalFavRecent.wins}-${f.dalFavRecent.losses}` : '—'} as
            favourites. Drag the slider from three years to six, and the illusion of an easy
            system disappears.
          </li>
        </ul>
      </div>
    </article>
  );
};
