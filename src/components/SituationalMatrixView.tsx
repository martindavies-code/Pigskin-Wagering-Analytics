import React from 'react';
import type { SituationalMatrix } from '../types/nfl';
import { formatCurrency } from '../lib/analytics';

interface SituationalMatrixViewProps {
  matrix: SituationalMatrix;
  teamLabel: string;
  breakEvenPct: number;
}

export const SituationalMatrixView: React.FC<SituationalMatrixViewProps> = ({
  matrix,
  teamLabel,
  breakEvenPct,
}) => {
  const cells = [matrix.homeFav, matrix.homeDog, matrix.roadFav, matrix.roadDog];

  return (
    <section className="panel" aria-label="2x2 Situational Split Matrix">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Situational Split Matrix — {teamLabel}</h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.8125rem', color: 'var(--ink-secondary)' }}>
            Strict Home/Road Favourite/Underdog splits (excludes neutral-site and pick&apos;em games).
          </p>
        </div>
      </div>

      <div className="matrix-grid">
        {cells.map((cell) => {
          const decided = cell.wins + cell.losses;
          const isPos = cell.netProfit > 0.005;
          const isNeg = cell.netProfit < -0.005;
          const cls = isPos ? 'pos' : isNeg ? 'neg' : 'neutral';
          return (
            <div key={cell.label} className="matrix-cell">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.5rem' }}>
                <strong style={{ fontSize: '0.9375rem' }}>{cell.label}</strong>
                <span className="tabular-nums" style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)' }}>
                  n = {cell.games}
                </span>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem 1.5rem', alignItems: 'baseline' }}>
                <div>
                  <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', color: 'var(--ink-secondary)' }}>ATS Record</div>
                  <div className="tabular-nums" style={{ fontSize: '1.125rem', fontWeight: 600 }}>
                    {cell.wins}-{cell.losses}-{cell.pushes}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', color: 'var(--ink-secondary)' }}>Cover %</div>
                  <div className={`tabular-nums ${cell.coverPct >= breakEvenPct ? 'pos' : decided > 0 ? 'neg' : 'neutral'}`} style={{ fontSize: '1.125rem', fontWeight: 600 }}>
                    {decided > 0 ? `${cell.coverPct.toFixed(1)}%` : '—'}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', color: 'var(--ink-secondary)' }}>Net P&amp;L</div>
                  <div className={`tabular-nums ${cls}`} style={{ fontSize: '1.125rem', fontWeight: 600 }}>
                    {formatCurrency(cell.netProfit)}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
