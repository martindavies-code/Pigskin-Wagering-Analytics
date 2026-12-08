import React, { useState, useMemo, useRef, useEffect } from 'react';
import { CANONICAL_TEAM_CODES, NFL_TEAMS, type TeamGamePoint, type TeamStats } from '../types/nfl';
import { formatCurrency, formatSpread } from '../lib/analytics';

interface BankrollChartProps {
  primaryTeam: TeamStats;
  allTeams: TeamStats[];
  leagueAvgCurve: { index: number; avgProfit: number }[];
}

const OVERLAY_STYLES = [
  { stroke: '#1B365D', dash: undefined, label: 'Primary' },
  { stroke: '#8C510A', dash: '6 3', label: 'Compare 1' },
  { stroke: '#4A5568', dash: '2 3', label: 'Compare 2' },
  { stroke: '#5E3C99', dash: '8 3 2 3', label: 'Compare 3' },
];

export const BankrollChart: React.FC<BankrollChartProps> = ({
  primaryTeam,
  allTeams,
  leagueAvgCurve,
}) => {
  const [compareTeams, setCompareTeams] = useState<string[]>([]);
  const figureRef = useRef<HTMLElement | null>(null);
  const [chartW, setChartW] = useState(820);
  useEffect(() => {
    const el = figureRef.current;
    if (!el) return;
    const update = () => setChartW(Math.max(280, Math.min(820, Math.round(el.clientWidth))));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [showLeagueAvg, setShowLeagueAvg] = useState(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const teamStatsMap = useMemo(() => {
    const m = new Map<string, TeamStats>();
    for (const t of allTeams) m.set(t.team, t);
    return m;
  }, [allTeams]);

  const activeSeries = useMemo(() => {
    const list: { team: string; points: TeamGamePoint[]; style: typeof OVERLAY_STYLES[0] }[] = [
      { team: primaryTeam.team, points: primaryTeam.gamePoints, style: OVERLAY_STYLES[0] },
    ];
    compareTeams.forEach((code, idx) => {
      const ts = teamStatsMap.get(code);
      if (ts && code !== primaryTeam.team) {
        list.push({
          team: code,
          points: ts.gamePoints,
          style: OVERLAY_STYLES[(idx + 1) % OVERLAY_STYLES.length],
        });
      }
    });
    return list;
  }, [primaryTeam, compareTeams, teamStatsMap]);

  const { maxGames, minY, maxY } = useMemo(() => {
    let maxG = 1;
    let minVal = 0;
    let maxVal = 0;
    for (const s of activeSeries) {
      if (s.points.length > maxG) maxG = s.points.length;
      for (const p of s.points) {
        if (p.runningProfit < minVal) minVal = p.runningProfit;
        if (p.runningProfit > maxVal) maxVal = p.runningProfit;
      }
    }
    if (showLeagueAvg) {
      for (const pt of leagueAvgCurve) {
        if (pt.avgProfit < minVal) minVal = pt.avgProfit;
        if (pt.avgProfit > maxVal) maxVal = pt.avgProfit;
      }
    }
    const pad = Math.max(100, (maxVal - minVal) * 0.12);
    return { maxGames: maxG, minY: minVal - pad, maxY: maxVal + pad };
  }, [activeSeries, leagueAvgCurve, showLeagueAvg]);

  const W = chartW;
  const H = chartW < 520 ? 260 : 320;
  const PAD_L = chartW < 520 ? 56 : 68;
  const PAD_R = 24;
  const PAD_T = 20;
  const PAD_B = 34;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const xScale = (gameIdx: number) =>
    PAD_L + (maxGames > 0 ? (gameIdx / maxGames) * plotW : 0);

  const yScale = (val: number) => {
    const span = maxY - minY || 1;
    return PAD_T + plotH - ((val - minY) / span) * plotH;
  };

  const zeroY = yScale(0);

  const buildStepPath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return '';
    let d = `M ${xScale(0).toFixed(1)} ${zeroY.toFixed(1)}`;
    for (let i = 0; i < pts.length; i++) {
      const px = xScale(pts[i].x).toFixed(1);
      const py = yScale(pts[i].y).toFixed(1);
      const prevY = i === 0 ? zeroY.toFixed(1) : yScale(pts[i - 1].y).toFixed(1);
      d += ` L ${px} ${prevY} L ${px} ${py}`;
    }
    return d;
  };

  const primaryStepPath = buildStepPath(
    primaryTeam.gamePoints.map((p, i) => ({ x: i + 1, y: p.runningProfit }))
  );

  const hoveredPoint =
    hoverIdx !== null && primaryTeam.gamePoints[hoverIdx]
      ? primaryTeam.gamePoints[hoverIdx]
      : null;

  const handleAddCompare = (code: string) => {
    if (!code || code === primaryTeam.team || compareTeams.includes(code)) return;
    if (compareTeams.length >= 3) return;
    setCompareTeams([...compareTeams, code]);
  };

  return (
    <section className="panel" aria-label="Cumulative Bankroll Curve">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">
            Cumulative Bankroll Curve — {NFL_TEAMS[primaryTeam.team]?.fullName || primaryTeam.team}
          </h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.8125rem', color: 'var(--ink-secondary)' }}>
            Game-by-game flat-stake profit/loss (£) anchored at £0.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
          <label style={{ fontSize: '0.8125rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <input
              type="checkbox"
              checked={showLeagueAvg}
              onChange={(e) => setShowLeagueAvg(e.target.checked)}
            />
            League Avg (dashed)
          </label>

          <select
            aria-label="Add comparison team"
            className="select-control"
            value=""
            onChange={(e) => handleAddCompare(e.target.value)}
            disabled={compareTeams.length >= 3}
          >
            <option value="">+ Compare Team ({compareTeams.length}/3)</option>
            {CANONICAL_TEAM_CODES.filter(
              (c) => c !== primaryTeam.team && !compareTeams.includes(c)
            ).map((c) => (
              <option key={c} value={c}>
                {c} — {NFL_TEAMS[c]?.name}
              </option>
            ))}
          </select>

          {compareTeams.map((c) => (
            <button
              key={c}
              type="button"
              className="btn-chip"
              onClick={() => setCompareTeams(compareTeams.filter((x) => x !== c))}
              title={`Remove ${c} comparison`}
            >
              {c} ×
            </button>
          ))}
        </div>
      </div>

      <figure
        ref={figureRef}
        role="img"
        aria-label={`Cumulative bankroll step-line chart for ${NFL_TEAMS[primaryTeam.team]?.fullName || primaryTeam.team}. Final net profit: ${formatCurrency(primaryTeam.netProfit)} across ${primaryTeam.games} games.`}
        style={{ margin: 0, position: 'relative' }}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <clipPath id="clip-above-zero">
              <rect x={PAD_L} y={PAD_T} width={plotW} height={Math.max(0, zeroY - PAD_T)} />
            </clipPath>
            <clipPath id="clip-below-zero">
              <rect x={PAD_L} y={zeroY} width={plotW} height={Math.max(0, PAD_T + plotH - zeroY)} />
            </clipPath>
          </defs>

          {/* Subtle profit/loss shading for primary team */}
          {primaryStepPath && (
            <>
              <path
                d={`${primaryStepPath} L ${xScale(primaryTeam.gamePoints.length).toFixed(1)} ${zeroY.toFixed(1)} L ${xScale(0).toFixed(1)} ${zeroY.toFixed(1)} Z`}
                fill="rgba(27, 107, 68, 0.08)"
                clipPath="url(#clip-above-zero)"
              />
              <path
                d={`${primaryStepPath} L ${xScale(primaryTeam.gamePoints.length).toFixed(1)} ${zeroY.toFixed(1)} L ${xScale(0).toFixed(1)} ${zeroY.toFixed(1)} Z`}
                fill="rgba(166, 38, 57, 0.08)"
                clipPath="url(#clip-below-zero)"
              />
            </>
          )}

          {/* Y-axis gridlines */}
          {[minY, (minY + 0) / 2, 0, (maxY + 0) / 2, maxY].map((val, idx) => {
            const y = yScale(val);
            if (y < PAD_T - 2 || y > PAD_T + plotH + 2) return null;
            const isZero = Math.abs(val) < 0.01;
            return (
              <g key={idx}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={PAD_L + plotW}
                  y2={y}
                  stroke={isZero ? '#132238' : '#D8D5CE'}
                  strokeWidth={isZero ? 1.5 : 1}
                  strokeDasharray={isZero ? undefined : '3 3'}
                />
                <text
                  x={PAD_L - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fontFamily="Inter, sans-serif"
                  fill={isZero ? '#132238' : '#4A5568'}
                  fontWeight={isZero ? 600 : 400}
                >
                  {val === 0 ? '£0' : `${val > 0 ? '+' : '-'}£${Math.abs(Math.round(val))}`}
                </text>
              </g>
            );
          })}

          {/* League Average Curve */}
          {showLeagueAvg && leagueAvgCurve.length > 0 && (
            <path
              d={buildStepPath(leagueAvgCurve.map((pt) => ({ x: pt.index, y: pt.avgProfit })))}
              fill="none"
              stroke="#6B7280"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
          )}

          {/* Team Curves */}
          {activeSeries.map((s) => (
            <path
              key={s.team}
              d={buildStepPath(s.points.map((p, i) => ({ x: i + 1, y: p.runningProfit })))}
              fill="none"
              stroke={s.style.stroke}
              strokeWidth={s.team === primaryTeam.team ? 2.25 : 1.75}
              strokeDasharray={s.style.dash}
            />
          ))}

          {/* Interactive hover targets for primary team */}
          {primaryTeam.gamePoints.map((pt, i) => {
            const cx = xScale(i + 1);
            const cy = yScale(pt.runningProfit);
            return (
              <g key={pt.game_id}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={hoverIdx === i ? 5 : 2.5}
                  fill={pt.outcome === 'W' ? '#1B6B44' : pt.outcome === 'L' ? '#A62639' : '#6B7280'}
                  stroke="#FFFFFF"
                  strokeWidth="1"
                />
                <rect
                  x={cx - Math.max(4, plotW / maxGames / 2)}
                  y={PAD_T}
                  width={Math.max(8, plotW / maxGames)}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(i)}
                  onClick={() => setHoverIdx(i)}
                />
              </g>
            );
          })}

          {/* X-axis label */}
          <text
            x={PAD_L + plotW / 2}
            y={H - 6}
            textAnchor="middle"
            fontSize="11"
            fill="#4A5568"
          >
            Games Played in Window (1 to {primaryTeam.games})
          </text>
        </svg>

        {/* Legend */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginTop: '0.5rem', fontSize: '0.8125rem' }}>
          {activeSeries.map((s) => (
            <span key={s.team} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <svg width="20" height="6" aria-hidden="true">
                <line
                  x1="0"
                  y1="3"
                  x2="20"
                  y2="3"
                  stroke={s.style.stroke}
                  strokeWidth="2.5"
                  strokeDasharray={s.style.dash}
                />
              </svg>
              <strong>{s.team}</strong>
            </span>
          ))}
          {showLeagueAvg && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: 'var(--ink-secondary)' }}>
              <svg width="20" height="6" aria-hidden="true">
                <line x1="0" y1="3" x2="20" y2="3" stroke="#6B7280" strokeWidth="1.5" strokeDasharray="4 4" />
              </svg>
              League Average
            </span>
          )}
        </div>

        {/* Hover Tooltip */}
        {hoveredPoint && (
          <div
            style={{
              marginTop: '0.65rem',
              padding: '0.6rem 0.85rem',
              background: 'var(--bg-paper)',
              border: '1px solid var(--border-stone)',
              fontSize: '0.8125rem',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.5rem 1.25rem',
            }}
          >
            <span className="tabular-nums"><strong>{hoveredPoint.gameday}</strong> (Wk {hoveredPoint.week}, {hoveredPoint.season})</span>
            <span>
              {hoveredPoint.location === 'Neutral' ? 'vs' : hoveredPoint.isHome ? 'vs' : '@'} <strong>{hoveredPoint.opponent}</strong>
            </span>
            <span className="tabular-nums">
              Line: <strong>{formatSpread(hoveredPoint.teamSpread)}</strong>
            </span>
            <span className="tabular-nums">
              Score: <strong>{hoveredPoint.teamScore}–{hoveredPoint.oppScore}</strong>
            </span>
            <span className={`tabular-nums ${hoveredPoint.outcome === 'W' ? 'pos' : hoveredPoint.outcome === 'L' ? 'neg' : 'neutral'}`}>
              ATS: <strong>{hoveredPoint.outcome}</strong> ({formatCurrency(hoveredPoint.gameProfit)})
            </span>
            <span className="tabular-nums">
              Running P&amp;L: <strong>{formatCurrency(hoveredPoint.runningProfit)}</strong>
            </span>
          </div>
        )}
      </figure>

      {/* Screen-reader accessible data table */}
      <div className="sr-only">
      <table>
        <caption>Game-by-game ATS results for {NFL_TEAMS[primaryTeam.team]?.fullName || primaryTeam.team}</caption>
        <thead>
          <tr>
            <th>Date</th>
            <th>Opponent</th>
            <th>Spread</th>
            <th>Score</th>
            <th>Outcome</th>
            <th>Running P&amp;L</th>
          </tr>
        </thead>
        <tbody>
          {primaryTeam.gamePoints.map((p) => (
            <tr key={p.game_id}>
              <td>{p.gameday}</td>
              <td>{p.isHome ? 'vs' : '@'} {p.opponent}</td>
              <td>{formatSpread(p.teamSpread)}</td>
              <td>{p.teamScore}-{p.oppScore}</td>
              <td>{p.outcome}</td>
              <td>{formatCurrency(p.runningProfit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </section>
  );
};
