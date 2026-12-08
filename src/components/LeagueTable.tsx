import React, { useState, useMemo } from 'react';
import { NFL_TEAMS, type TeamStats } from '../types/nfl';
import { formatCurrency } from '../lib/analytics';

type SortKey = 'netProfit' | 'coverPct' | 'games' | 'avgAtsMargin' | 'roiPct' | 'team';

interface LeagueTableProps {
  teams: TeamStats[];
  breakEvenPct: number;
  highContrast: boolean;
  onSelectTeam: (teamCode: string) => void;
}

export const LeagueTable: React.FC<LeagueTableProps> = ({
  teams,
  breakEvenPct,
  highContrast,
  onSelectTeam,
}) => {
  const [sortKey, setSortKey] = useState<SortKey>('netProfit');
  const [sortAsc, setSortAsc] = useState(false);

  // Clubs with no games under the current filters (a club group, a tight window, a split)
  // would sit in the table as all-zero rows, so they are hidden.
  const visibleTeams = useMemo(() => teams.filter((t) => t.games > 0), [teams]);
  const hiddenCount = teams.length - visibleTeams.length;

  const sortedTeams = useMemo(() => {
    const copy = [...visibleTeams];
    copy.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'team') {
        cmp = a.team.localeCompare(b.team);
      } else {
        cmp = a[sortKey] - b[sortKey];
      }
      return sortAsc ? cmp : -cmp;
    });
    return copy;
  }, [visibleTeams, sortKey, sortAsc]);

  const maxAbsProfit = useMemo(() => {
    let max = 100;
    for (const t of visibleTeams) {
      const abs = Math.abs(t.netProfit);
      if (abs > max) max = abs;
    }
    return max;
  }, [visibleTeams]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(key === 'team');
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <span aria-hidden="true" style={{ opacity: 0.3 }}>↕</span>;
    return <span aria-hidden="true">{sortAsc ? '▲' : '▼'}</span>;
  };

  return (
    <section className="panel" aria-label="League-Wide ATS Ledger">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">League-Wide Against-The-Spread Ledger</h2>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.8125rem', color: 'var(--ink-secondary)' }}>
            Select a team to see its game-by-game bankroll curve and home/road splits. Break-even cover rate: {breakEvenPct.toFixed(2)}%.
          </p>
        </div>
      </div>

      <div className="table-wrap">
        <table className="ledger-table">
          <thead>
            <tr>
              <th>
                <button type="button" className="sort-btn" onClick={() => handleSort('team')}>
                  Team {renderSortIcon('team')}
                </button>
              </th>
              <th className="num">
                <button type="button" className="sort-btn" onClick={() => handleSort('games')}>
                  Games {renderSortIcon('games')}
                </button>
              </th>
              <th className="num">ATS Record</th>
              <th className="num">
                <button type="button" className="sort-btn" onClick={() => handleSort('coverPct')}>
                  Cover % {renderSortIcon('coverPct')}
                </button>
              </th>
              <th className="num">
                <button type="button" className="sort-btn" onClick={() => handleSort('avgAtsMargin')}>
                  Avg ATS Margin {renderSortIcon('avgAtsMargin')}
                </button>
              </th>
              <th className="num">
                <button type="button" className="sort-btn" onClick={() => handleSort('netProfit')}>
                  Net Profit (£) {renderSortIcon('netProfit')}
                </button>
              </th>
              <th className="num">
                <button type="button" className="sort-btn" onClick={() => handleSort('roiPct')}>
                  ROI % {renderSortIcon('roiPct')}
                </button>
              </th>
              <th style={{ minWidth: '150px' }}>Profit vs £0</th>
            </tr>
          </thead>
          <tbody>
            {sortedTeams.map((t) => {
              const info = NFL_TEAMS[t.team];
              const isPos = t.netProfit > 0.005;
              const isNeg = t.netProfit < -0.005;
              const cls = isPos ? 'pos' : isNeg ? 'neg' : 'neutral';
              const arrow = isPos ? '▲' : isNeg ? '▼' : '—';
              const barPct = Math.min(50, (Math.abs(t.netProfit) / maxAbsProfit) * 50);

              return (
                <tr
                  key={t.team}
                  onClick={() => onSelectTeam(t.team)}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectTeam(t.team);
                    }
                  }}
                  aria-label={`Inspect ${info?.fullName || t.team}, ${t.wins}-${t.losses}-${t.pushes}, ${formatCurrency(t.netProfit)}`}
                >
                  <td>
                    <span className="team-badge">{t.team}</span>
                    <span style={{ fontWeight: 500 }}>{info?.fullName || t.team}</span>
                    {t.isSmallSample && t.decided > 0 && (
                      <span className="badge-small-sample" style={{ marginLeft: '0.45rem' }} title="Fewer than 15 decided games">
                        n &lt; 15
                      </span>
                    )}
                  </td>
                  <td className="num tabular-nums">{t.games}</td>
                  <td className="num tabular-nums">
                    {t.wins}-{t.losses}-{t.pushes}
                  </td>
                  <td className={`num tabular-nums ${t.coverPct >= breakEvenPct ? 'pos' : t.decided > 0 ? 'neg' : 'neutral'}`}>
                    {t.decided > 0 ? `${t.coverPct.toFixed(1)}%` : '—'}
                  </td>
                  <td className={`num tabular-nums ${t.avgAtsMargin > 0 ? 'pos' : t.avgAtsMargin < 0 ? 'neg' : 'neutral'}`}>
                    {t.games > 0 ? `${t.avgAtsMargin > 0 ? '+' : ''}${t.avgAtsMargin.toFixed(1)}` : '—'}
                  </td>
                  <td className={`num tabular-nums ${cls}`} style={{ fontWeight: 600 }}>
                    <span aria-hidden="true" style={{ fontSize: '0.7rem', marginRight: '0.2rem' }}>{arrow}</span>
                    {formatCurrency(t.netProfit)}
                  </td>
                  <td className={`num tabular-nums ${cls}`}>
                    {t.decided > 0 ? `${t.roiPct > 0 ? '+' : ''}${t.roiPct.toFixed(1)}%` : '—'}
                  </td>
                  <td>
                    <svg
                      width="100%"
                      height="18"
                      viewBox="0 0 120 18"
                      role="img"
                      aria-label={`Net profit bar: ${formatCurrency(t.netProfit)}`}
                    >
                      <defs>
                        <pattern id="hatch-neg" width="4" height="4" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                          <line x1="0" y1="0" x2="0" y2="4" stroke="#A62639" strokeWidth="2" />
                        </pattern>
                        <pattern id="hatch-pos" width="4" height="4" patternTransform="rotate(-45 0 0)" patternUnits="userSpaceOnUse">
                          <line x1="0" y1="0" x2="0" y2="4" stroke="#1B6B44" strokeWidth="2" />
                        </pattern>
                      </defs>
                      <line x1="60" y1="0" x2="60" y2="18" stroke="#6B7280" strokeWidth="1" />
                      {isPos && (
                        <rect
                          x="60"
                          y="3"
                          width={(barPct / 50) * 58}
                          height="12"
                          fill={highContrast ? 'url(#hatch-pos)' : '#1B6B44'}
                          stroke="#1B6B44"
                          strokeWidth={highContrast ? 1 : 0}
                        />
                      )}
                      {isNeg && (
                        <rect
                          x={60 - (barPct / 50) * 58}
                          y="3"
                          width={(barPct / 50) * 58}
                          height="12"
                          fill={highContrast ? 'url(#hatch-neg)' : '#A62639'}
                          stroke="#A62639"
                          strokeWidth={highContrast ? 1 : 0}
                        />
                      )}
                    </svg>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Card layout for narrow screens: no sideways scrolling */}
      <div className="ledger-cards">
        {sortedTeams.map((t) => {
          const info = NFL_TEAMS[t.team];
          const isPos = t.netProfit > 0.005;
          const isNeg = t.netProfit < -0.005;
          const cls = isPos ? 'pos' : isNeg ? 'neg' : 'neutral';
          const barPct = Math.min(50, (Math.abs(t.netProfit) / maxAbsProfit) * 50);
          return (
            <button
              type="button"
              key={t.team}
              className="ledger-card"
              onClick={() => onSelectTeam(t.team)}
              aria-label={`Inspect ${info?.fullName || t.team}, ${t.wins}-${t.losses}-${t.pushes}, ${formatCurrency(t.netProfit)}`}
            >
              <div className="ledger-card-head">
                <span className="team-badge">{t.team}</span>
                <span className="ledger-card-name">{info?.fullName || t.team}</span>
                {t.isSmallSample && t.decided > 0 && (
                  <span className="badge-small-sample" title="Fewer than 15 decided games">
                    n &lt; 15
                  </span>
                )}
              </div>
              <div className="ledger-card-grid">
                <div>
                  <div className="ledger-card-label">Games</div>
                  <div className="tabular-nums">{t.games}</div>
                </div>
                <div>
                  <div className="ledger-card-label">ATS Record</div>
                  <div className="tabular-nums">{t.wins}-{t.losses}-{t.pushes}</div>
                </div>
                <div>
                  <div className="ledger-card-label">Cover %</div>
                  <div className={`tabular-nums ${t.coverPct >= breakEvenPct ? 'pos' : t.decided > 0 ? 'neg' : 'neutral'}`}>
                    {t.decided > 0 ? `${t.coverPct.toFixed(1)}%` : '—'}
                  </div>
                </div>
                <div>
                  <div className="ledger-card-label">Avg ATS Margin</div>
                  <div className={`tabular-nums ${t.avgAtsMargin > 0 ? 'pos' : t.avgAtsMargin < 0 ? 'neg' : 'neutral'}`}>
                    {t.games > 0 ? `${t.avgAtsMargin > 0 ? '+' : ''}${t.avgAtsMargin.toFixed(1)}` : '—'}
                  </div>
                </div>
                <div>
                  <div className="ledger-card-label">Net Profit</div>
                  <div className={`tabular-nums ${cls}`} style={{ fontWeight: 600 }}>
                    {formatCurrency(t.netProfit)}
                  </div>
                </div>
                <div>
                  <div className="ledger-card-label">ROI %</div>
                  <div className={`tabular-nums ${cls}`}>
                    {t.decided > 0 ? `${t.roiPct > 0 ? '+' : ''}${t.roiPct.toFixed(1)}%` : '—'}
                  </div>
                </div>
              </div>
              <div className="ledger-card-bar" aria-hidden="true">
                <span className="ledger-card-bar-zero" />
                {isPos && (
                  <span
                    className="ledger-card-bar-fill pos-bar"
                    style={{ left: '50%', width: `${barPct}%`, background: highContrast ? 'repeating-linear-gradient(-45deg, #1B6B44 0 2px, transparent 2px 4px)' : '#1B6B44' }}
                  />
                )}
                {isNeg && (
                  <span
                    className="ledger-card-bar-fill neg-bar"
                    style={{ left: `${50 - barPct}%`, width: `${barPct}%`, background: highContrast ? 'repeating-linear-gradient(45deg, #A62639 0 2px, transparent 2px 4px)' : '#A62639' }}
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>
      {hiddenCount > 0 && (
        <p style={{ margin: '0.75rem 0 0', fontSize: '0.8125rem', color: 'var(--ink-secondary)' }}>
          {hiddenCount} {hiddenCount === 1 ? 'club has' : 'clubs have'} no games under these filters and {hiddenCount === 1 ? 'is' : 'are'} hidden.
        </p>
      )}
    </section>
  );
};
