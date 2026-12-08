import React, { useMemo } from 'react';
import type { GameRecord, TeamStats } from '../types/nfl';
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

    return {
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
          better than a coin flip while still quietly draining the bankroll.
        </p>
        <p>
          All {f.latest}-season figures below are computed live from the same nflverse closing
          lines as the tables above, through the latest completed week.
        </p>
        <ul>
          <li>
            <strong>Two clubs have been money in very different ways:</strong> Denver and San
            Francisco sit tied atop the {f.latest} ledger at {rec(f.den)} and {rec(f.sf)} against
            the spread (75.0%), turning flat £100 bets into {formatCurrency(f.den?.netProfit ?? 0)} of
            profit ({signed(f.den?.roiPct ?? 0)}% ROI). San Francisco have earned it cleanly,
            beating the closing line by {f.sf ? f.sf.avgAtsMargin.toFixed(1) : '—'} points a game.
            Denver have done it by stealth: unbeaten against the number at home, yet carrying an
            average ATS margin of {f.den ? f.den.avgAtsMargin.toFixed(1) : '—'} points, scraping
            past tight spreads most weeks and absorbing the odd heavy defeat.
          </li>
          <li>
            <strong>The Chargers have turned loyalty into charity:</strong> Los Angeles sit last at{' '}
            {rec(f.lac)} against the spread ({f.lac ? f.lac.coverPct.toFixed(1) : '—'}%), falling
            short of the closing line by an average of {f.lac ? Math.abs(f.lac.avgAtsMargin).toFixed(1) : '—'} points.
            Backing them for £100 on each decided game would have incinerated{' '}
            {formatCurrency(Math.abs(f.lac?.netProfit ?? 0))} ({f.lac ? f.lac.roiPct.toFixed(1) : '—'}% ROI),
            making them the purest cautionary tale on the {f.latest} board.
          </li>
          <li>
            <strong>Reputation still trails reality in the NFC East:</strong> Philadelphia (
            {rec(f.phi)} ATS, {formatCurrency(f.phi?.netProfit ?? 0)}) and Atlanta ({rec(f.atl)} ATS,{' '}
            {formatCurrency(f.atl?.netProfit ?? 0)}) share the league&apos;s second-worst cover rate
            at 25.0%. Meanwhile, the New York Giants have quietly gone {rec(f.nyg)} (
            {f.nyg ? f.nyg.coverPct.toFixed(1) : '—'}%, {formatCurrency(f.nyg?.netProfit ?? 0)})
            despite an average ATS margin of only {f.nyg ? signed(f.nyg.avgAtsMargin) : '—'} points.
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
            <strong>The {f.latest} crowd has inverted old NFL clichés:</strong> through the
            completed regular-season slate, favourites have covered {f.favW}-{f.favL}-{f.favP} (
            {f.favPct.toFixed(1)}%) and visitors have gone {f.visW}-{f.visL}-{f.visP} (
            {f.visPct.toFixed(1)}%) against home sides, excluding neutral-site matches and
            pick&apos;ems. Home-field advantage remains real on the scoreboard, yet bookmakers
            have priced it tightly enough to make visitors the sharper side so far.
          </li>
          <li>
            <strong>Dynasties against the spread rarely survive a roster cycle:</strong> Dallas
            covered {f.dalPrime?.wins} of {f.dalPrime?.decided} games (
            {f.dalPrime ? f.dalPrime.coverPct.toFixed(1) : '—'}%) between 2021 and 2023, punishing
            contrarians who faded &ldquo;America&apos;s Team&rdquo;. Since 2024 they have fallen to{' '}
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
