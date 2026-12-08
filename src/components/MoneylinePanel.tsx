import React, { useMemo, useState } from 'react';
import { NFL_TEAMS } from '../types/nfl';
import { formatCurrency } from '../lib/analytics';
import type { MoneylineResult, MoneylineStats } from '../lib/moneyline';
import { priceBandLabel, type OddsFormat } from '../lib/oddsFormat';

interface MoneylinePanelProps {
  result: MoneylineResult;
  mode: 'league' | 'team';
  teamLabel: string;
  /** League view with every game: the pooled total backs both sides of each game, which says nothing, so hide it. */
  hideTotal?: boolean;
  oddsFormat: OddsFormat;
  onSelectTeam?: (code: string) => void;
}

type SortKey = 'winPct' | 'profit' | 'team';

const rec = (t: MoneylineStats) => `${t.wins}-${t.losses}-${t.ties}`;
const signed = (n: number, d = 1) => `${n > 0 ? '+' : ''}${n.toFixed(d)}`;
const profitClass = (n: number) => (n > 0.005 ? 'pos' : n < -0.005 ? 'neg' : 'neutral');
/** Whole pounds for table cells, so large totals fit a phone. */
const money0 = (n: number) => formatCurrency(Math.round(n)).replace(/\.00$/, '');
const pctOrDash = (t: MoneylineStats) => (t.wins + t.losses > 0 ? `${t.winPct.toFixed(1)}%` : '\u2014');

export const MoneylinePanel: React.FC<MoneylinePanelProps> = ({ result, mode, teamLabel, hideTotal, oddsFormat, onSelectTeam }) => {
  const [sortKey, setSortKey] = useState<SortKey>('profit');
  const [asc, setAsc] = useState(false);
  const a = result.aggregate;

  const clubs = useMemo(() => {
    const rows = result.clubs.filter((c) => c.bets > 0);
    rows.sort((x, y) => {
      const cmp = sortKey === 'team' ? x.team.localeCompare(y.team) : x[sortKey] - y[sortKey];
      return asc ? cmp : -cmp;
    });
    return rows;
  }, [result.clubs, sortKey, asc]);

  const sortBy = (k: SortKey) => {
    if (k === sortKey) setAsc(!asc);
    else {
      setSortKey(k);
      setAsc(k === 'team');
    }
  };
  const icon = (k: SortKey) => (sortKey === k ? (asc ? '\u25B2' : '\u25BC') : '\u2195');

  const roleCell = (label: string, t: MoneylineStats) => (
    <div className="matrix-cell">
      <div className="mini-label">{label}</div>
      <div className={`tabular-nums mini-value ${t.bets > 0 ? profitClass(t.profit) : ''}`}>
        {t.bets > 0 ? formatCurrency(t.profit) : '\u2014'}
      </div>
      <div className="tabular-nums mini-sub">
        {t.bets > 0 ? `${rec(t)} \u00B7 ${signed(t.roiPct)}% ROI` : 'No bets'}
      </div>
    </div>
  );

  return (
    <section className="panel" aria-label="Moneyline analysis">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Moneyline — {teamLabel}</h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.8125rem', color: 'var(--ink-secondary)' }}>
            What if you simply backed a team to win the game, with no spread? Same window, playoffs, neutral-site and club
            filters as above. This uses the actual closing moneyline for each side, not your selected odds, and a tie returns
            the stake. Moneylines in the data start in 2006.
          </p>
        </div>
      </div>

      {result.gamesWithPrice === 0 ? (
        <p>
          {result.gamesInWindow === 0
            ? 'No games under these filters.'
            : 'No closing moneylines for these games. The data has them from 2006, so widen the window to include later seasons.'}
        </p>
      ) : (
        <>
          {result.gamesWithPrice < result.gamesInWindow && (
            <p style={{ margin: '0 0 1rem', fontSize: '0.8125rem', color: 'var(--ink-secondary)' }}>
              {result.gamesWithPrice.toLocaleString('en-GB')} of {result.gamesInWindow.toLocaleString('en-GB')} games in this window have a
              closing moneyline. The rest are left out.
            </p>
          )}
          <div className="matrix-grid" style={{ marginBottom: '1.25rem' }}>
            {!hideTotal && (
              <>
            <div className="matrix-cell">
              <div className="mini-label">{mode === 'team' ? `Backing ${teamLabel} every game` : 'Backing every team in the selection'}</div>
              <div className="tabular-nums mini-value">{rec(a)}</div>
              <div className="tabular-nums mini-sub">
                Won {pctOrDash(a)} · prices implied {a.expectedPct.toFixed(1)}%
              </div>
            </div>
            <div className="matrix-cell">
              <div className="mini-label">Net on flat stakes</div>
              <div className={`tabular-nums mini-value ${profitClass(a.profit)}`}>{formatCurrency(a.profit)}</div>
              <div className="tabular-nums mini-sub">
                {signed(a.roiPct)}% ROI · {a.bets.toLocaleString('en-GB')} bets
              </div>
            </div>
              </>
            )}
            {roleCell('Backing every favourite', result.favourites)}
            {roleCell('Backing every underdog', result.underdogs)}
            {roleCell('Backing every home team', result.home)}
            {roleCell('Backing every road team', result.road)}
          </div>
          {result.pickemGames > 0 && (
            <p style={{ margin: '-0.5rem 0 1rem', fontSize: '0.8125rem', color: 'var(--ink-secondary)' }}>
              {result.pickemGames.toLocaleString('en-GB')} priced {result.pickemGames === 1 ? 'game has' : 'games have'} no clear
              favourite (equal prices, a pick&apos;em spread, or the spread and moneyline name different teams). They count in the
              home and road rows, the price bands and the club figures, but not as favourite or underdog.
            </p>
          )}

          <h3 className="sub-title">By the price of the team backed</h3>
          <div className="totals-wrap">
            <table className="ledger-table totals-table">
              <thead>
                <tr>
                  <th>Price</th>
                  <th className="num hide-sm">{'W\u2011L\u2011T'}</th>
                  <th className="num">Won</th>
                  <th className="num">Priced</th>
                  <th className="num">Net</th>
                </tr>
              </thead>
              <tbody>
                {result.buckets
                  .filter((b) => b.bets > 0)
                  .map((b) => (
                    <tr key={b.id} style={{ cursor: 'default' }}>
                      <td>{priceBandLabel(b.id, oddsFormat)}</td>
                      <td className="num tabular-nums hide-sm">{rec(b)}</td>
                      <td className="num tabular-nums">{pctOrDash(b)}</td>
                      <td className="num tabular-nums">{b.expectedPct.toFixed(1)}%</td>
                      <td className={`num tabular-nums ${profitClass(b.profit)}`}>{money0(b.profit)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {mode === 'league' && (
            <>
              <h3 className="sub-title">By club (backed in every game it played)</h3>
              <div className="totals-wrap">
                <table className="ledger-table totals-table">
                  <thead>
                    <tr>
                      <th>
                        <button type="button" className="sort-btn" onClick={() => sortBy('team')}>
                          Club&nbsp;{icon('team')}
                        </button>
                      </th>
                      <th className="num hide-sm">{'W\u2011L\u2011T'}</th>
                      <th className="num">
                        <button type="button" className="sort-btn" onClick={() => sortBy('winPct')}>
                          Won&nbsp;{icon('winPct')}
                        </button>
                      </th>
                      <th className="num">Priced</th>
                      <th className="num">
                        <button type="button" className="sort-btn" onClick={() => sortBy('profit')}>
                          Net&nbsp;{icon('profit')}
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {clubs.map((c) => (
                      <tr key={c.team} onClick={() => onSelectTeam?.(c.team)}>
                        <td>
                          <span className="team-badge">{c.team}</span>
                          <span className="club-name">{NFL_TEAMS[c.team]?.name}</span>
                        </td>
                        <td className="num tabular-nums hide-sm">{rec(c)}</td>
                        <td className="num tabular-nums">{pctOrDash(c)}</td>
                        <td className="num tabular-nums">{c.expectedPct.toFixed(1)}%</td>
                        <td className={`num tabular-nums ${profitClass(c.profit)}`}>{money0(c.profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p style={{ margin: '0.75rem 0 0', fontSize: '0.8125rem', color: 'var(--ink-secondary)' }}>
                &ldquo;Priced&rdquo; is the win rate the two moneylines implied once the bookmaker&apos;s margin is removed.
              </p>
            </>
          )}
        </>
      )}
    </section>
  );
};
