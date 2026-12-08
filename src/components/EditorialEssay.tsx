import React, { useMemo } from 'react';
import { NFL_TEAMS, type GameRecord, type TeamStats } from '../types/nfl';
import {
  americanToDecimal,
  binomialUpperTail,
  breakEvenRate,
  computeLeagueStats,
  computeSituationalMatrix,
  formatCurrency,
} from '../lib/analytics';
import { computeTotals } from '../lib/totals';
import { oddsInWords } from '../lib/summary';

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
    // Luck baseline: how often a pure coin-flipper beats break-even over a typical club's season
    const decidedSorted = teams.map((t) => t.decided).filter((d) => d > 0).sort((a, b) => a - b);
    const typicalN = decidedSorted.length ? decidedSorted[Math.floor(decidedSorted.length / 2)] : 0;
    const winsNeeded = Math.floor((be / 100) * typicalN) + 1;
    const luckAboveBE = typicalN > 0 ? binomialUpperTail(winsNeeded, typicalN) : 0;
    const swingPts = typicalN > 0 ? 50 / Math.sqrt(typicalN) : 0;
    const coinFlipLoss = STAKE * (0.5 * (decimalOdds - 1) - 0.5);

    // Over/unders
    const allCfg = {
      ...base,
      start: { season: 1999, week: 1 },
      end: { season: latest, week: 18 },
      situational: 'all' as const,
    };
    const totAll = computeTotals(games, allCfg, null);
    const totLatest = computeTotals(games, seasonConfig, null);
    const totRecent = computeTotals(
      games,
      { ...allCfg, start: { season: latest - 2, week: 1 } },
      null
    );
    const loBucket = totAll.buckets[0];
    const hiBucket = totAll.buckets[totAll.buckets.length - 1];
    const scoredClubs = totLatest.clubs.filter((c) => c.decided > 0);
    const overKing = [...scoredClubs].sort((a, b) => b.overPct - a.overPct || b.decided - a.decided)[0];
    const underKing = [...scoredClubs].sort((a, b) => a.overPct - b.overPct || b.decided - a.decided)[0];
    const extremeP = Math.min(overKing?.pValue ?? 1, underKing?.pValue ?? 1);
    const anyClubP = 1 - Math.pow(1 - extremeP, scoredClubs.length || 1);

    return {
      typicalN,
      winsNeeded,
      luckAboveBE,
      swingPts,
      coinFlipLoss,
      totAll,
      totLatest,
      totRecent,
      loBucket,
      hiBucket,
      overKing,
      underKing,
      anyClubP,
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
        <p className="essay-kicker">
          A flat £100 on every NFL closing line since 1999, and what the bookmaker kept
        </p>
        <p>
          Most football bettors believe they can spot a soft number. The point spread exists to
          cure them of it. At the standard -110 (decimal 1.91) a bettor has to win {f.be.toFixed(2)}%
          of decided games just to break even. Put differently: of every 100 bets, 52 or 53
          must win before the bookmaker has been beaten at all. A bettor who picks sides by
          flipping a coin wins about 50 of them, and loses roughly £{Math.abs(f.coinFlipLoss).toFixed(2)} of every £100 staked. That gap is the
          bookmaker&apos;s rent, and it is the whole business model.
        </p>
        <p>
          Short samples make luck look like skill. A typical club has {f.typicalN} decided games
          against the spread in {f.latest} so far, and over that many games a pure coin-flipper&apos;s cover rate typically swings
          by about {f.swingPts.toFixed(0)} percentage points either way, just by chance. About{' '}
          {Math.round(f.luckAboveBE * 100)} in 100 coin-flippers would finish a {f.typicalN}-game
          stretch above break-even (at least {f.winsNeeded} wins), with no skill at all. So read the
          tables above with that in mind. Drag the sliders wide, and the clever narratives melt
          back towards 50%. Even the sturdiest folklore barely beats the commission: across
          every regular season since 1999 in this dataset, road underdogs covered{' '}
          {f.roadDogPct.toFixed(1)}% of the time (
          {f.roadDogAll.w.toLocaleString('en-GB')}-{f.roadDogAll.l.toLocaleString('en-GB')}),{' '}
          {f.roadDogPct > 50 ? 'better than a coin flip' : 'worse than a coin flip'}
          {f.roadDogPct < f.be ? ' yet still short of break-even' : ' and above break-even'}.
        </p>
        <h3>Against the spread</h3>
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
            each decided game would have lost £{Math.abs(f.worst?.netProfit ?? 0).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (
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
        <h3>The over/unders</h3>
        <p>
          The total is the bookmaker&apos;s forecast of the two teams&apos; combined points, and the
          question is the same: did the game beat it? Since 1999 the regular season has produced{' '}
          {f.totAll.aggregate.overs.toLocaleString('en-GB')} overs,{' '}
          {f.totAll.aggregate.unders.toLocaleString('en-GB')} unders and{' '}
          {f.totAll.aggregate.pushes} pushes: {f.totAll.aggregate.overPct.toFixed(1)}% of decided
          games went over. The average game finished {Math.abs(f.totAll.aggregate.avgMargin).toFixed(1)}{' '}
          points {f.totAll.aggregate.avgMargin >= 0 ? 'above' : 'below'} the line. {Math.max(f.totAll.aggregate.overRoiPct, f.totAll.aggregate.underRoiPct) < 0
            ? 'Neither side of the market beats break-even: '
            : 'One side of the market clears break-even: '}
          backing every over returned{' '}
          {signed(f.totAll.aggregate.overRoiPct)}% on money staked, and every under{' '}
          {signed(f.totAll.aggregate.underRoiPct)}%, both priced at the same -110 (the dataset
          carries one closing total per game, not its own odds).
        </p>
        <ul>
          <li>
            <strong>{f.latest} so far:</strong> {f.totLatest.aggregate.overs}-{f.totLatest.aggregate.unders}-
            {f.totLatest.aggregate.pushes} ({f.totLatest.aggregate.overPct.toFixed(1)}% overs), with games
            running {Math.abs(f.totLatest.aggregate.avgMargin).toFixed(1)} points{' '}
            {f.totLatest.aggregate.avgMargin >= 0 ? 'above' : 'below'} the line on average. If overs
            and unders were a fair coin, a split this lopsided would turn up{' '}
            {oddsInWords(f.totLatest.aggregate.pValue)}.
          </li>
          <li>
            <strong>A drift worth watching, not a system:</strong> over the last three seasons the
            average game has landed {Math.abs(f.totRecent.aggregate.avgMargin).toFixed(1)} points{' '}
            {f.totRecent.aggregate.avgMargin >= 0 ? 'above' : 'below'} the closing total
            ({f.totRecent.aggregate.overs}-{f.totRecent.aggregate.unders}-{f.totRecent.aggregate.pushes},{' '}
            {f.totRecent.aggregate.overPct.toFixed(1)}% overs). Averaged over every season since 1999 the gap is{' '}
            {signed(f.totAll.aggregate.avgMargin)}. Bookmakers read the same scoreboards as the rest of us, and
            a gap that persists tends to be priced out.
          </li>
          <li>
            <strong>Big totals and small totals:</strong> games with a line of 50 or more have gone
            over {f.hiBucket.overPct.toFixed(1)}% of the time ({f.hiBucket.overs}-{f.hiBucket.unders}-
            {f.hiBucket.pushes}); games with a line under 40 have gone over{' '}
            {f.loBucket.overPct.toFixed(1)}% ({f.loBucket.overs}-{f.loBucket.unders}-{f.loBucket.pushes}).
            Anything within a few points of 50% on samples this size is a rounding error, not an edge.
          </li>
          {f.overKing && f.underKing && (
            <li>
              <strong>The clubs at each end in {f.latest}:</strong> {name(f.overKing.team)} games have
              gone over {f.overKing.overs}-{f.overKing.unders}-{f.overKing.pushes} (
              {f.overKing.overPct.toFixed(1)}%), and {name(f.underKing.team)} games have gone under{' '}
              {f.underKing.unders}-{f.underKing.overs}-{f.underKing.pushes} (
              {(100 - f.underKing.overPct).toFixed(1)}% of decided games). If the totals were a coin flip, a set of 32 clubs would
              throw up one record this extreme {oddsInWords(f.anyClubP)}, {f.anyClubP >= 0.5 ? 'so it says little about either club. ' : 'so it is worth a note, not a bet. '}Each game is counted for
              both clubs, which makes the 32 records partly overlapping rather than independent.
            </li>
          )}
        </ul>
        <p>
          The honest summary is a short one. Closing lines on both the spread and the total are
          hard to beat, and the records that look like skill are mostly what chance does to a
          small sample. Use the sliders to test any claim yourself, and ask how many games stand
          behind it.
        </p>
      </div>
    </article>
  );
};
