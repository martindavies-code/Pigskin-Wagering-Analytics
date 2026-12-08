import React, { useMemo, useState } from 'react';
import { NFL_TEAMS } from '../types/nfl';
import { formatCurrency } from '../lib/analytics';
import type { TotalsResult, TotalsStats } from '../lib/totals';

interface TotalsPanelProps {
  result: TotalsResult;
  mode: 'league' | 'team';
  teamLabel: string;
  breakEvenPct: number;
  /** The selected price in the chosen display format, e.g. "-110", "1.91" or "10/11". */
  oddsLabel: string;
  onSelectTeam?: (code: string) => void;
}

type SortKey = 'overPct' | 'avgMargin' | 'overProfit' | 'team';

const rec = (t: TotalsStats) => `${t.overs}-${t.unders}-${t.pushes}`;
const signed = (n: number, d = 1) => `${n > 0 ? '+' : ''}${n.toFixed(d)}`;
/** Whole pounds for table cells, so large totals fit a phone. */
const money0 = (n: number) => formatCurrency(Math.round(n)).replace(/\.00$/, '');
const profitClass = (n: number) => (n > 0.005 ? 'pos' : n < -0.005 ? 'neg' : 'neutral');

export const TotalsPanel: React.FC<TotalsPanelProps> = ({ result, mode, teamLabel, breakEvenPct, oddsLabel, onSelectTeam }) => {
  const [sortKey, setSortKey] = useState<SortKey>('overPct');
  const [asc, setAsc] = useState(false);
  const a = result.aggregate;

  const clubs = useMemo(() => {
    const rows = result.clubs.filter((c) => c.games > 0);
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
  const icon = (k: SortKey) => (sortKey === k ? (asc ? '▲' : '▼') : '↕');

  return (
    <section className="panel" aria-label="Over/under analysis">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Over/Unders — {teamLabel}</h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.8125rem', color: 'var(--ink-secondary)' }}>
            Did the two teams combine for more or fewer points than the closing total? Same window, playoffs, neutral-site and
            club filters as above. Both sides are priced at your odds ({oddsLabel}; break-even {breakEvenPct.toFixed(2)}%).
          </p>
        </div>
      </div>

      {a.games === 0 ? (
        <p>No games with a closing total under these filters.</p>
      ) : (
        <>
          <div className="matrix-grid" style={{ marginBottom: '1.25rem' }}>
            <div className="matrix-cell">
              <div className="mini-label">Overs-unders-pushes</div>
              <div className="tabular-nums mini-value">{rec(a)}</div>
              <div className="tabular-nums mini-sub">
                {a.decided > 0 ? `${a.overPct.toFixed(1)}% overs` : '—'} · {a.games.toLocaleString('en-GB')} games
              </div>
            </div>
            <div className="matrix-cell">
              <div className="mini-label">Average points vs the line</div>
              <div className="tabular-nums mini-value">{signed(a.avgMargin)}</div>
              <div className="tabular-nums mini-sub">
                {a.avgTotal.toFixed(1)} scored vs {a.avgLine.toFixed(1)} expected
              </div>
            </div>
            <div className="matrix-cell">
              <div className="mini-label">Backing every over</div>
              <div className={`tabular-nums mini-value ${profitClass(a.overProfit)}`}>{formatCurrency(a.overProfit)}</div>
              <div className="tabular-nums mini-sub">{signed(a.overRoiPct)}% ROI</div>
            </div>
            <div className="matrix-cell">
              <div className="mini-label">Backing every under</div>
              <div className={`tabular-nums mini-value ${profitClass(a.underProfit)}`}>{formatCurrency(a.underProfit)}</div>
              <div className="tabular-nums mini-sub">{signed(a.underRoiPct)}% ROI</div>
            </div>
          </div>

          <h3 className="sub-title">By closing total</h3>
          <div className="totals-wrap">
            <table className="ledger-table totals-table">
              <thead>
                <tr>
                  <th>Line</th>
                  <th className="num">{'O\u2011U\u2011P'}</th>
                  <th className="num">Over %</th>
                  <th className="num">Pts vs line</th>
                </tr>
              </thead>
              <tbody>
                {result.buckets
                  .filter((b) => b.games > 0)
                  .map((b) => (
                    <tr key={b.label} style={{ cursor: 'default' }}>
                      <td>{b.label.replace('Line ', '')}</td>
                      <td className="num tabular-nums">{rec(b)}</td>
                      <td className="num tabular-nums">{b.decided > 0 ? `${b.overPct.toFixed(1)}%` : '—'}</td>
                      <td className="num tabular-nums">{signed(b.avgMargin)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {mode === 'league' && (
            <>
              <h3 className="sub-title">By club (every game the club played)</h3>
              <div className="totals-wrap">
                <table className="ledger-table totals-table">
                  <thead>
                    <tr>
                      <th>
                        <button type="button" className="sort-btn" onClick={() => sortBy('team')}>
                          Club&nbsp;{icon('team')}
                        </button>
                      </th>
                      <th className="num hide-sm">{'O\u2011U\u2011P'}</th>
                      <th className="num">
                        <button type="button" className="sort-btn" onClick={() => sortBy('overPct')}>
                          Over&nbsp;%&nbsp;{icon('overPct')}
                        </button>
                      </th>
                      <th className="num">
                        <button type="button" className="sort-btn" onClick={() => sortBy('avgMargin')}>
                          Pts vs line&nbsp;{icon('avgMargin')}
                        </button>
                      </th>
                      <th className="num">
                        <button type="button" className="sort-btn" onClick={() => sortBy('overProfit')}>
                          Net on overs&nbsp;{icon('overProfit')}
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
                        <td className="num tabular-nums">{c.decided > 0 ? `${c.overPct.toFixed(1)}%` : '—'}</td>
                        <td className="num tabular-nums">{signed(c.avgMargin)}</td>
                        <td className={`num tabular-nums ${profitClass(c.overProfit)}`}>{money0(c.overProfit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
};
