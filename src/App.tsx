import { oddsInWords } from './lib/summary';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CANONICAL_TEAM_CODES,
  NFL_TEAMS,
  type GameRecord,
  type GranularityMode,
  type SituationalFilter,
  type TimePoint,
} from './types/nfl';
import {
  americanToDecimal,
  breakEvenRate,
  computeLeagueStats,
  computeSituationalMatrix,
  formatCurrency,
} from './lib/analytics';
import { DualRangeSlider } from './components/DualRangeSlider';
import { LeagueTable } from './components/LeagueTable';
import { BankrollChart } from './components/BankrollChart';
import { SituationalMatrixView } from './components/SituationalMatrixView';
import { EditorialEssay } from './components/EditorialEssay';
import { TotalsPanel } from './components/TotalsPanel';
import { computeTotals } from './lib/totals';
import { MoneylinePanel } from './components/MoneylinePanel';
import { computeMoneyline } from './lib/moneyline';
import { parseGamesPayload } from './lib/validate';
import { NarrativeSummary } from './components/NarrativeSummary';
import { formatDecimalOdds, formatOdds, type OddsFormat } from './lib/oddsFormat';
import { CLUB_GROUPS, findClubGroup } from './lib/clubGroups';
import { TABS, tabFromHash, type TabId } from './lib/tabs';

type ViewMode = 'league' | 'team';
type VigPreset = '-105' | '-110' | '-115' | 'custom';

export function App() {
  const [games, setGames] = useState<GameRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Controls state
  const [granularity, setGranularity] = useState<GranularityMode>('season');
  const [startIdx, setStartIdx] = useState(0);
  const [endIdx, setEndIdx] = useState(0);
  const [activePreset, setActivePreset] = useState<string | null>('2026');

  const [situational, setSituational] = useState<SituationalFilter>('all');
  const [favDogSub, setFavDogSub] = useState<'all_fav' | 'all_dog'>('all_fav');
  const [clubGroup, setClubGroup] = useState<string>('');
  const [includePlayoffs, setIncludePlayoffs] = useState(false);
  const [includeNeutral, setIncludeNeutral] = useState(true);
  const [highContrast, setHighContrast] = useState(false);

  const [vigPreset, setVigPreset] = useState<VigPreset>('-110');
  const [customDecimal, setCustomDecimal] = useState(1.9091);
  const [oddsFormat, setOddsFormat] = useState<OddsFormat>('american');
  const [stake, setStake] = useState(100);

  const [viewMode, setViewMode] = useState<ViewMode>('league');
  const [selectedTeam, setSelectedTeam] = useState<string>('DEN');

  // Section tabs, routed by location hash so each tab is linkable on GitHub Pages
  const [tab, setTab] = useState<TabId>(() => tabFromHash(window.location.hash));
  const tabRef = useRef(tab);
  const tabAnchors = useRef<Array<HTMLAnchorElement | null>>([]);
  const scrollByTab = useRef<Record<TabId, number>>({ analysis: 0, clubs: 0, essay: 0 });

  const teamInspectorActive = tab === 'clubs' && viewMode === 'team';

  useEffect(() => {
    const onHashChange = () => {
      const next = tabFromHash(window.location.hash);
      if (next !== tabRef.current) {
        scrollByTab.current[tabRef.current] = window.scrollY;
        tabRef.current = next;
        setTab(next);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const y = scrollByTab.current[tab] || 0;
    requestAnimationFrame(() => window.scrollTo(0, y));
    const label = TABS.find((t) => t.id === tab)?.label || 'Analysis';
    document.title = `${label} — Pigskin Wagering Analytics`;
  }, [tab]);

  const goInspectTeam = (code: string) => {
    setSelectedTeam(code);
    setViewMode('team');
    if (tabRef.current !== 'clubs') window.location.hash = '#/clubs';
  };

  // Debounced live announcement
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${import.meta.env.BASE_URL}data/games.json`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: unknown) => {
        const { games: parsed } = parseGamesPayload(data);
        setGames(parsed);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err.message || 'Failed to load games dataset');
        setLoading(false);
      });
    return () => controller.abort();
  }, [reloadKey]);

  const availablePoints = useMemo<TimePoint[]>(() => {
    if (games.length === 0) return [];
    if (granularity === 'season') {
      const seasons = Array.from(new Set(games.map((g) => g.season))).sort((a, b) => a - b);
      return seasons.map((s) => ({ season: s, week: 1 }));
    }
    const seen = new Set<string>();
    const pts: TimePoint[] = [];
    for (const g of games) {
      const key = `${g.season}-${g.week}`;
      if (!seen.has(key)) {
        seen.add(key);
        pts.push({ season: g.season, week: g.week });
      }
    }
    pts.sort((a, b) => a.season - b.season || a.week - b.week);
    return pts;
  }, [games, granularity]);

  // Initialize range to latest season (2026) once data loads
  useEffect(() => {
    if (availablePoints.length === 0) return;
    const latestSeason = availablePoints[availablePoints.length - 1].season;
    const firstOfLatest = availablePoints.findIndex((p) => p.season === latestSeason);
    setStartIdx(firstOfLatest >= 0 ? firstOfLatest : 0);
    setEndIdx(availablePoints.length - 1);
    setActivePreset('2026');
  }, [availablePoints]);

  const decimalOdds = useMemo(() => {
    if (vigPreset === '-105') return americanToDecimal(-105);
    if (vigPreset === '-110') return americanToDecimal(-110);
    if (vigPreset === '-115') return americanToDecimal(-115);
    return customDecimal > 1.01 ? customDecimal : 1.9091;
  }, [vigPreset, customDecimal]);

  const breakEvenPct = useMemo(() => breakEvenRate(decimalOdds), [decimalOdds]);

  const startPt = useMemo(
    () => availablePoints[startIdx] || { season: 2026, week: 1 },
    [availablePoints, startIdx]
  );
  const endPt = useMemo(
    () => availablePoints[endIdx] || { season: 2026, week: 13 },
    [availablePoints, endIdx]
  );

  const analysisConfig = useMemo(
    () => ({
      start: startPt,
      end: endPt,
      granularity,
      situational,
      includePlayoffs,
      includeNeutral,
      decimalOdds,
      stake: stake > 0 ? stake : 100,
      clubGroup: !teamInspectorActive && clubGroup ? clubGroup : null,
    }),
    [startPt, endPt, granularity, situational, includePlayoffs, includeNeutral, decimalOdds, stake, clubGroup, teamInspectorActive]
  );

  const { teams, footnote, leagueAvgCurve } = useMemo(
    () => computeLeagueStats(games, analysisConfig),
    [games, analysisConfig]
  );

  const activeTeamStats = useMemo(
    () => teams.find((t) => t.team === selectedTeam) || teams[0],
    [teams, selectedTeam]
  );

  const topTeam = useMemo(() => {
    if (teams.length === 0) return null;
    return [...teams].sort((a, b) => b.netProfit - a.netProfit)[0];
  }, [teams]);

  const matrix = useMemo(
    () => computeSituationalMatrix(games, analysisConfig, teamInspectorActive ? selectedTeam : null),
    [games, analysisConfig, teamInspectorActive, selectedTeam]
  );

  const totals = useMemo(
    () => computeTotals(games, analysisConfig, teamInspectorActive ? selectedTeam : null),
    [games, analysisConfig, teamInspectorActive, selectedTeam]
  );

  const moneyline = useMemo(
    () => computeMoneyline(games, analysisConfig, teamInspectorActive ? selectedTeam : null),
    [games, analysisConfig, teamInspectorActive, selectedTeam]
  );

  // Debounced 300ms aria-live announcement
  useEffect(() => {
    if (teams.length === 0) return;
    const timer = setTimeout(() => {
      const spanText =
        granularity === 'season'
          ? `${startPt.season} to ${endPt.season}`
          : `${startPt.season} Week ${startPt.week} to ${endPt.season} Week ${endPt.week}`;
      if (teamInspectorActive && activeTeamStats) {
        setLiveAnnouncement(
          `Updated ${NFL_TEAMS[activeTeamStats.team]?.fullName || activeTeamStats.team} for ${spanText}: ${activeTeamStats.wins}-${activeTeamStats.losses}-${activeTeamStats.pushes} ATS, net profit ${formatCurrency(activeTeamStats.netProfit)}.`
        );
      } else if (topTeam) {
        setLiveAnnouncement(
          `Updated league ledger for ${spanText}, ${footnote.totalGamesInWindow} games. Top team: ${topTeam.team} at ${formatCurrency(topTeam.netProfit)}.`
        );
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [teams, teamInspectorActive, activeTeamStats, topTeam, startPt, endPt, granularity, footnote.totalGamesInWindow]);

  const latestSeasonLabel =
    availablePoints.length > 0 ? availablePoints[availablePoints.length - 1].season : 2026;

  const handlePreset = (preset: '2026' | 'last3' | 'last5' | 'since2002') => {
    if (availablePoints.length === 0) return;
    const latestSeason = availablePoints[availablePoints.length - 1].season;
    let targetStartSeason = latestSeason;
    if (preset === 'last3') targetStartSeason = latestSeason - 2;
    if (preset === 'last5') targetStartSeason = latestSeason - 4;
    if (preset === 'since2002') targetStartSeason = 2002;

    const idx = availablePoints.findIndex((p) => p.season >= targetStartSeason);
    setStartIdx(idx >= 0 ? idx : 0);
    setEndIdx(availablePoints.length - 1);
    setActivePreset(preset);
  };

  const handleSituationalClick = (mode: SituationalFilter) => {
    setSituational(mode);
  };

  const spanText =
    granularity === 'season'
      ? startPt.season === endPt.season
        ? `${startPt.season} season`
        : `${startPt.season}–${endPt.season} seasons`
      : `${startPt.season} week ${startPt.week} to ${endPt.season} week ${endPt.week}`;
  const oddsLabel = formatDecimalOdds(decimalOdds, oddsFormat);

  const kpiTeam = teamInspectorActive ? activeTeamStats : topTeam;
  const units = kpiTeam && stake > 0 ? kpiTeam.netProfit / stake : 0;

  return (
    <div className="app-shell">
      <header className="masthead">
        <div className="masthead-inner">
          <div>
            <div className="masthead-kicker">
              NFL Against-The-Spread Ledger ·{' '}
              {availablePoints.length > 0 ? `${availablePoints[0].season}–${latestSeasonLabel}` : '…'}
            </div>
            <h1 className="masthead-title">Pigskin Wagering Analytics</h1>
          </div>
          <div className="masthead-meta">
            Data: nflverse schedule &amp; closing lines · Odds {oddsLabel} · Break-even{' '}
            <span className="tabular-nums">{breakEvenPct.toFixed(2)}%</span>
          </div>
        </div>
      </header>

      <div className="sticky-controls" role="region" aria-label="Dashboard Controls">
        <div className="controls-inner">
          <div className="controls-row">
            <DualRangeSlider
              availablePoints={availablePoints}
              startIndex={startIdx}
              endIndex={endIdx}
              granularity={granularity}
              onGranularityChange={setGranularity}
              onRangeChange={(s, e) => {
                setStartIdx(s);
                setEndIdx(e);
                setActivePreset(null);
              }}
              onPreset={handlePreset}
              activePreset={activePreset}
            />

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
              <label htmlFor="vig-select" style={{ fontSize: '0.8125rem', color: 'var(--ink-secondary)' }}>
                Odds:
              </label>
              <select
                id="vig-select"
                className="select-control tabular-nums"
                value={vigPreset}
                onChange={(e) => setVigPreset(e.target.value as VigPreset)}
              >
                <option value="-105">{formatOdds(-105, oddsFormat)}</option>
                <option value="-110">{formatOdds(-110, oddsFormat)}</option>
                <option value="-115">{formatOdds(-115, oddsFormat)}</option>
                <option value="custom">Custom (decimal)</option>
              </select>

              {vigPreset === 'custom' && (
                <input
                  type="number"
                  step="0.01"
                  min="1.05"
                  max="10"
                  aria-label="Custom decimal odds"
                  className="number-control tabular-nums"
                  style={{ width: '74px' }}
                  value={customDecimal}
                  onChange={(e) => setCustomDecimal(Number(e.target.value))}
                />
              )}

              <label htmlFor="odds-format-select" style={{ fontSize: '0.8125rem', color: 'var(--ink-secondary)' }}>
                Format:
              </label>
              <select
                id="odds-format-select"
                className="select-control"
                value={oddsFormat}
                onChange={(e) => setOddsFormat(e.target.value as OddsFormat)}
              >
                <option value="american">American</option>
                <option value="decimal">Decimal</option>
                <option value="fractional">Fractional</option>
              </select>

              <label htmlFor="stake-input" style={{ fontSize: '0.8125rem', color: 'var(--ink-secondary)' }}>
                Stake (£):
              </label>
              <input
                id="stake-input"
                type="number"
                min="1"
                step="10"
                className="number-control tabular-nums"
                style={{ width: '78px' }}
                value={stake}
                onChange={(e) => setStake(Math.max(1, Number(e.target.value)))}
              />
            </div>
          </div>

          {!teamInspectorActive && (
          <div className="controls-row">
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
              <label htmlFor="club-group-select" style={{ fontSize: '0.8125rem', color: 'var(--ink-secondary)' }}>
                Club group:
              </label>
              <select
                id="club-group-select"
                className="select-control"
                value={clubGroup}
                onChange={(e) => setClubGroup(e.target.value)}
              >
                <option value="">All 32 clubs</option>
                {CLUB_GROUPS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label} ({g.teams.length})
                  </option>
                ))}
              </select>
              {findClubGroup(clubGroup) && (
                <span style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', flexBasis: '100%' }}>
                  {findClubGroup(clubGroup)?.note} Only bets on these clubs are counted, in every panel.
                </span>
              )}
            </div>
          </div>
          )}

          <div className="controls-row" style={{ justifyContent: 'space-between' }}>
            <div className="split-row">
              <div className="seg-group" role="group" aria-label="Situational Split Filter">
                {[
                  { id: 'all', label: 'All Games' },
                  { id: 'home_fav', label: 'Home Favourites' },
                  { id: 'home_dog', label: 'Home Underdogs' },
                  { id: 'road_fav', label: 'Road Favourites' },
                  { id: 'road_dog', label: 'Road Underdogs' },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`seg-btn ${situational === item.id ? 'active' : ''}`}
                    onClick={() => handleSituationalClick(item.id as SituationalFilter)}
                    aria-pressed={situational === item.id}
                  >
                    {item.label}
                  </button>
                ))}
                <button
                  type="button"
                  className={`seg-btn ${situational === 'all_fav' || situational === 'all_dog' ? 'active' : ''}`}
                  onClick={() => handleSituationalClick(favDogSub)}
                  aria-pressed={situational === 'all_fav' || situational === 'all_dog'}
                >
                  {favDogSub === 'all_fav' ? 'All Favourites' : 'All Underdogs'}
                </button>
              </div>

              {(situational === 'all_fav' || situational === 'all_dog') && (
                <div className="seg-group" role="group" aria-label="Favourites or Underdogs toggle">
                  <button
                    type="button"
                    className={`seg-btn ${situational === 'all_fav' ? 'active' : ''}`}
                    onClick={() => {
                      setFavDogSub('all_fav');
                      setSituational('all_fav');
                    }}
                  >
                    Favourites
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${situational === 'all_dog' ? 'active' : ''}`}
                    onClick={() => {
                      setFavDogSub('all_dog');
                      setSituational('all_dog');
                    }}
                  >
                    Underdogs
                  </button>
                </div>
              )}
            </div>

            <div className="toggle-row">
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={includePlayoffs}
                  onChange={(e) => setIncludePlayoffs(e.target.checked)}
                />
                Include Playoffs
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={includeNeutral}
                  onChange={(e) => setIncludeNeutral(e.target.checked)}
                />
                Include Neutral Sites
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={highContrast}
                  onChange={(e) => setHighContrast(e.target.checked)}
                />
                Hatched bars
              </label>

              {tab === 'clubs' && (
              <div className="seg-group" role="group" aria-label="View Mode">
                <button
                  type="button"
                  className={`seg-btn ${viewMode === 'league' ? 'active' : ''}`}
                  onClick={() => setViewMode('league')}
                  aria-pressed={viewMode === 'league'}
                >
                  League Overview
                </button>
                <button
                  type="button"
                  className={`seg-btn ${viewMode === 'team' ? 'active' : ''}`}
                  onClick={() => setViewMode('team')}
                  aria-pressed={viewMode === 'team'}
                >
                  Team Inspector
                </button>
              </div>
              )}
            </div>
          </div>
        </div>

        <nav className="tab-bar" role="tablist" aria-label="Site sections">
          {TABS.map((t, i) => (
            <a
              key={t.id}
              ref={(el) => {
                tabAnchors.current[i] = el;
              }}
              href={t.hash}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              className={`tab-link ${tab === t.id ? 'active' : ''}`}
              onKeyDown={(e) => {
                let next = -1;
                if (e.key === 'ArrowRight') next = (i + 1) % TABS.length;
                else if (e.key === 'ArrowLeft') next = (i - 1 + TABS.length) % TABS.length;
                else if (e.key === 'Home') next = 0;
                else if (e.key === 'End') next = TABS.length - 1;
                if (next >= 0) {
                  e.preventDefault();
                  tabAnchors.current[next]?.focus();
                  window.location.hash = TABS[next].hash;
                }
              }}
            >
              {t.label}
            </a>
          ))}
        </nav>
      </div>

      <main className="main-content">
        <div aria-live="polite" className="sr-only">
          {liveAnnouncement}
        </div>

        {loading && (
          <div className="panel" role="status">
            Loading nflverse schedule and closing spread ledger…
          </div>
        )}

        {error && (
          <div className="panel neg" role="alert">
            Error loading dataset: {error}{' '}
            <button
              type="button"
              className="seg-btn"
              onClick={() => {
                setError(null);
                setLoading(true);
                setReloadKey((k) => k + 1);
              }}
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && (
          <>
            {tab === 'analysis' && (
            <section role="tabpanel" id="panel-analysis" aria-labelledby="tab-analysis" className="tab-panel">
            <NarrativeSummary
              input={{
                mode: 'league',
                spanText,
                situational,
                includePlayoffs,
                includeNeutral,
                oddsLabel,
                breakEvenPct,
                stake: analysisConfig.stake,
                totalGames: footnote.totalGamesInWindow,
                teams,
                selectedTeam,
                matrix,
                totals,
                moneyline,
                clubGroup: analysisConfig.clubGroup,
              }}
            />

            <p className="essay-teaser">
              <a href="#/essay">Read the essay: what the closing lines say, in plain English →</a>
            </p>

            {/* KPI Summary Strip */}
            <section className="kpi-grid" aria-label="Key Performance Indicators">
              <div className="kpi-card">
                <div className="kpi-label">Selected window</div>
                <div className="kpi-value tabular-nums">
                  {granularity === 'season'
                    ? startPt.season === endPt.season
                      ? `${startPt.season} Season`
                      : `${startPt.season}–${endPt.season}`
                    : `${startPt.season} W${startPt.week} – ${endPt.season} W${endPt.week}`}
                </div>
                <div className="kpi-sub tabular-nums">
                  {footnote.totalGamesInWindow.toLocaleString()} games in window
                  {(footnote.neutralExcluded > 0 || footnote.pickemExcluded > 0) && (
                    <span>
                      {' '}
                      ({footnote.neutralExcluded} neutral, {footnote.pickemExcluded} pick&apos;em filtered)
                    </span>
                  )}
                </div>
              </div>

              <div className="kpi-card">
                <div className="kpi-label">
                  {teamInspectorActive ? 'Active Team ATS Record' : 'Most Profitable Club'}
                </div>
                <div className="kpi-value tabular-nums">
                  {kpiTeam ? (
                    <>
                      {kpiTeam.team} · {kpiTeam.wins}-{kpiTeam.losses}-{kpiTeam.pushes}
                    </>
                  ) : (
                    '—'
                  )}
                </div>
                <div className="kpi-sub tabular-nums">
                  {kpiTeam && kpiTeam.decided > 0 ? (
                    <>
                      Cover {kpiTeam.coverPct.toFixed(1)}% · luck alone: {oddsInWords(kpiTeam.pValue).replace(' times', '')}
                      {kpiTeam.isSmallSample && (
                        <span className="badge-small-sample" style={{ marginLeft: '0.4rem' }}>
                          Small sample (under 15)
                        </span>
                      )}
                    </>
                  ) : (
                    'No decided games'
                  )}
                </div>
              </div>

              <div className="kpi-card">
                <div className="kpi-label">Flat-Stake Net Profit</div>
                <div
                  className={`kpi-value tabular-nums ${
                    kpiTeam && kpiTeam.netProfit > 0.005
                      ? 'pos'
                      : kpiTeam && kpiTeam.netProfit < -0.005
                      ? 'neg'
                      : 'neutral'
                  }`}
                >
                  {kpiTeam ? formatCurrency(kpiTeam.netProfit) : '—'}
                </div>
                <div className="kpi-sub tabular-nums">
                  {units >= 0 ? '+' : ''}
                  {units.toFixed(2)} units at £{stake}/game
                </div>
              </div>

              <div className="kpi-card">
                <div className="kpi-label">ROI % vs Break-Even ({breakEvenPct.toFixed(2)}%)</div>
                <div
                  className={`kpi-value tabular-nums ${
                    kpiTeam && kpiTeam.roiPct > 0.005
                      ? 'pos'
                      : kpiTeam && kpiTeam.roiPct < -0.005
                      ? 'neg'
                      : 'neutral'
                  }`}
                >
                  {kpiTeam && kpiTeam.decided > 0
                    ? `${kpiTeam.roiPct > 0 ? '+' : ''}${kpiTeam.roiPct.toFixed(1)}%`
                    : '—'}
                </div>
                <div className="kpi-sub tabular-nums">
                  Avg ATS Margin: {kpiTeam ? `${kpiTeam.avgAtsMargin > 0 ? '+' : ''}${kpiTeam.avgAtsMargin.toFixed(1)} pts` : '—'}
                </div>
              </div>
            </section>

                <SituationalMatrixView
                  matrix={matrix}
                  teamLabel="League-Wide Aggregate"
                  breakEvenPct={breakEvenPct}
                />
                <TotalsPanel
                  result={totals}
                  mode="league"
                  teamLabel="League-Wide"
                  breakEvenPct={breakEvenPct}
                  oddsLabel={oddsLabel}
                  onSelectTeam={goInspectTeam}
                />
                <MoneylinePanel
                  result={moneyline}
                  mode="league"
                  teamLabel="League-Wide"
                  oddsFormat={oddsFormat}
                  hideTotal={situational === 'all' && !analysisConfig.clubGroup}
                  onSelectTeam={goInspectTeam}
                />
            </section>
            )}

            {tab === 'clubs' && (
            <section role="tabpanel" id="panel-clubs" aria-labelledby="tab-clubs" className="tab-panel">
            {viewMode === 'league' ? (
              <>
                <LeagueTable
                  teams={teams}
                  breakEvenPct={breakEvenPct}
                  highContrast={highContrast}
                  onSelectTeam={goInspectTeam}
                />
              </>
            ) : (
              <>
                <NarrativeSummary
                  input={{
                    mode: 'team',
                    spanText,
                    situational,
                    includePlayoffs,
                    includeNeutral,
                    oddsLabel,
                    breakEvenPct,
                    stake: analysisConfig.stake,
                    totalGames: footnote.totalGamesInWindow,
                    teams,
                    selectedTeam,
                    matrix,
                    totals,
                    moneyline,
                    clubGroup: analysisConfig.clubGroup,
                  }}
                />
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                  <div className="team-picker">
                    <button
                      type="button"
                      className="btn-chip"
                      onClick={() => setViewMode('league')}
                    >
                      ← Back to League Ledger
                    </button>
                    <label htmlFor="team-inspector-select" style={{ fontSize: '0.875rem', fontWeight: 600 }}>
                      Inspect Club:
                    </label>
                    <select
                      id="team-inspector-select"
                      className="select-control"
                      value={selectedTeam}
                      onChange={(e) => setSelectedTeam(e.target.value)}
                    >
                      {CANONICAL_TEAM_CODES.map((c) => (
                        <option key={c} value={c}>
                          {c} — {NFL_TEAMS[c]?.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {activeTeamStats && (
                  <BankrollChart
                    primaryTeam={activeTeamStats}
                    allTeams={teams}
                    leagueAvgCurve={leagueAvgCurve}
                  />
                )}

                <SituationalMatrixView
                  matrix={matrix}
                  teamLabel={NFL_TEAMS[selectedTeam]?.fullName || selectedTeam}
                  breakEvenPct={breakEvenPct}
                />
                <TotalsPanel
                  result={totals}
                  mode="team"
                  teamLabel={NFL_TEAMS[selectedTeam]?.fullName || selectedTeam}
                  breakEvenPct={breakEvenPct}
                  oddsLabel={oddsLabel}
                />
                <MoneylinePanel
                  result={moneyline}
                  mode="team"
                  teamLabel={NFL_TEAMS[selectedTeam]?.fullName || selectedTeam}
                  oddsFormat={oddsFormat}
                />
              </>
            )}
            </section>
            )}

            {tab === 'essay' && (
            <section role="tabpanel" id="panel-essay" aria-labelledby="tab-essay" className="tab-panel">
            <EditorialEssay games={games} oddsFormat={oddsFormat} />
            </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default App;
