import React from 'react';
import type { GranularityMode, TimePoint } from '../types/nfl';

interface DualRangeSliderProps {
  availablePoints: TimePoint[]; // sorted chronologically
  startIndex: number;
  endIndex: number;
  granularity: GranularityMode;
  onGranularityChange: (mode: GranularityMode) => void;
  onRangeChange: (startIdx: number, endIdx: number) => void;
  onPreset: (preset: '2026' | 'last3' | 'last5' | 'since2002') => void;
  activePreset: string | null;
}

export const DualRangeSlider: React.FC<DualRangeSliderProps> = ({
  availablePoints,
  startIndex,
  endIndex,
  granularity,
  onGranularityChange,
  onRangeChange,
  onPreset,
  activePreset,
}) => {
  const maxIdx = Math.max(0, availablePoints.length - 1);
  const startPt = availablePoints[startIndex] || { season: 1999, week: 1 };
  const endPt = availablePoints[endIndex] || { season: 2026, week: 13 };

  const formatLabel = (pt: TimePoint) =>
    granularity === 'season'
      ? `${pt.season} Season`
      : `${pt.season} Wk ${pt.week}`;

  const leftPct = maxIdx > 0 ? (startIndex / maxIdx) * 100 : 0;
  const rightPct = maxIdx > 0 ? (endIndex / maxIdx) * 100 : 100;

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    isStart: boolean
  ) => {
    const step =
      e.key === 'PageUp' || e.key === 'PageDown'
        ? 5
        : e.key === 'Home' || e.key === 'End'
        ? maxIdx
        : 0;
    if (step === 0) return;

    e.preventDefault();
    const cur = isStart ? startIndex : endIndex;
    let next = cur;
    if (e.key === 'PageUp') next = Math.min(maxIdx, cur + 5);
    if (e.key === 'PageDown') next = Math.max(0, cur - 5);
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = maxIdx;

    if (isStart) {
      onRangeChange(Math.min(next, endIndex), endIndex);
    } else {
      onRangeChange(startIndex, Math.max(next, startIndex));
    }
  };

  return (
    <fieldset className="range-fieldset">
      <legend className="sr-only">Time Range Selection</legend>

      <div className="seg-group" role="group" aria-label="Time granularity">
        <button
          type="button"
          className={`seg-btn ${granularity === 'season' ? 'active' : ''}`}
          onClick={() => onGranularityChange('season')}
          aria-pressed={granularity === 'season'}
        >
          By Season
        </button>
        <button
          type="button"
          className={`seg-btn ${granularity === 'season_week' ? 'active' : ''}`}
          onClick={() => onGranularityChange('season_week')}
          aria-pressed={granularity === 'season_week'}
        >
          Season + Week
        </button>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <label htmlFor="start-select" className="sr-only">
          Start {granularity === 'season' ? 'Season' : 'Season and Week'}
        </label>
        <select
          id="start-select"
          className="select-control tabular-nums"
          value={startIndex}
          onChange={(e) => {
            const val = Number(e.target.value);
            onRangeChange(Math.min(val, endIndex), endIndex);
          }}
        >
          {availablePoints.map((pt, i) => (
            <option key={`s-${pt.season}-${pt.week}`} value={i} disabled={i > endIndex}>
              {formatLabel(pt)}
            </option>
          ))}
        </select>

        <div className="dual-slider-wrap">
          <div className="dual-slider-track" />
          <div
            className="dual-slider-fill"
            style={{ left: `${leftPct}%`, width: `${Math.max(0, rightPct - leftPct)}%` }}
          />
          <input
            type="range"
            className="dual-slider-input"
            min={0}
            max={maxIdx}
            step={1}
            value={startIndex}
            aria-label={granularity === 'season' ? 'Start Season' : 'Start Season and Week'}
            aria-valuemin={0}
            aria-valuemax={maxIdx}
            aria-valuenow={startIndex}
            aria-valuetext={formatLabel(startPt)}
            onKeyDown={(e) => handleKeyDown(e, true)}
            onChange={(e) => {
              const val = Number(e.target.value);
              onRangeChange(Math.min(val, endIndex), endIndex);
            }}
            style={{ zIndex: startIndex > maxIdx - 2 ? 5 : 3 }}
          />
          <input
            type="range"
            className="dual-slider-input"
            min={0}
            max={maxIdx}
            step={1}
            value={endIndex}
            aria-label={granularity === 'season' ? 'End Season' : 'End Season and Week'}
            aria-valuemin={0}
            aria-valuemax={maxIdx}
            aria-valuenow={endIndex}
            aria-valuetext={formatLabel(endPt)}
            onKeyDown={(e) => handleKeyDown(e, false)}
            onChange={(e) => {
              const val = Number(e.target.value);
              onRangeChange(startIndex, Math.max(val, startIndex));
            }}
            style={{ zIndex: 4 }}
          />
        </div>

        <label htmlFor="end-select" className="sr-only">
          End {granularity === 'season' ? 'Season' : 'Season and Week'}
        </label>
        <select
          id="end-select"
          className="select-control tabular-nums"
          value={endIndex}
          onChange={(e) => {
            const val = Number(e.target.value);
            onRangeChange(startIndex, Math.max(val, startIndex));
          }}
        >
          {availablePoints.map((pt, i) => (
            <option key={`e-${pt.season}-${pt.week}`} value={i} disabled={i < startIndex}>
              {formatLabel(pt)}
            </option>
          ))}
        </select>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
        {[
          { id: '2026', label: '2026 Season' },
          { id: 'last3', label: 'Last 3 Seasons' },
          { id: 'last5', label: 'Last 5 Seasons' },
          { id: 'since2002', label: 'Since 2002 Realignment' },
        ].map((p) => (
          <button
            key={p.id}
            type="button"
            className={`btn-chip ${activePreset === p.id ? 'active' : ''}`}
            onClick={() => onPreset(p.id as '2026' | 'last3' | 'last5' | 'since2002')}
          >
            {p.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
};
