import { useEffect, useMemo, useState } from 'react';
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
  const [includePlayoffs, setIncludePlayoffs] = useState(false);
  const [includeNeutral, setIncludeNeutral] = useState(true);
  const [highContrast, setHighContrast] = useState(false);

  const [vigPreset, setVigPreset] = useState<VigPreset>('-110');
  const [customDecimal, setCustomDecimal] = useState(1.9091);
  const [stake, setStake] = useState(100);

  const [viewMode, setViewMode] = useState<ViewMode>('league');
  const [selectedTeam, setSelectedTeam] = useState<string>('DEN');

  // Debounced live announcement
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/games.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: GameRecord[]) => {
        setGames(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message || 'Failed to load games dataset');
        setLoading(false);
      });
  }, []);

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

  const startPt = availablePoints[startIdx] || { season: 2026, week: 1 };
  const endPt = availablePoints[endIdx] || { season: 2026, week: 13 };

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
    }),
    [startPt, endPt, granularity, situational, includePlayoffs, includeNeutral, decimalOdds, stake]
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
    () => computeSituationalMatrix(games, analysisConfig, viewMode === 'team' ? selectedTeam : null),
    [games, analysisConfig, viewMode, selectedTeam]
  );

  // Debounced 300ms aria-live announcement
  useEffect(() => {
    if (teams.length === 0) return;
    const timer = setTimeout(() => {
      const spanText =
        granularity === 'season'
          ? `${startPt.season} to ${endPt.season}`
          : `${startPt.season} Week ${startPt.week} to ${endPt.season} Week ${endPt.week}`;
      if (viewMode === 'team' && activeTeamStats) {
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
  }, [teams, viewMode, activeTeamStats, topTeam, startPt, endPt, granularity, footnote.totalGamesInWindow]);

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

  const kpiTeam = viewMode === 'team' ? activeTeamStats : topTeam;
  const units = kpiTeam && stake > 0 ? kpiTeam.netProfit / stake : 0;

  return (
    <div className="app-shell">
      <header className="masthead">
        <div className="masthead-inner">
          <div>
            <div className="masthead-kicker">NFL Against-The-Spread Ledger · 1999–2026</div>
            <h1 className="masthead-title">Pigskin Wagering Analytics</h1>
          </div>
          <nav className="masthead-nav" aria-label="Page sections">
            <a href="#summary">01 Summary</a>
            <a href="#ledger">02 {viewMode === 'league' ? 'League Ledger' : 'Bankroll Curve'}</a>
            <a href="#splits">03 Situational Splits</a>
            <a href="#editorial">04 Editorial</a>
            <a href="#methodology">05 Methodology</a>
          </nav>
          <div className="masthead-meta">
            nflverse closing lines · Vig {vigPreset === 'custom' ? `${decimalOdds.toFixed(2)} dec` : vigPreset} · Break-even{' '}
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
                Vig:
              </label>
              <select
                id="vig-select"
                className="select-control tabular-nums"
                value={vigPreset}
                onChange={(e) => setVigPreset(e.target.value as VigPreset)}
              >
                <option value="-105">-105 (1.952)</option>
                <option value="-110">-110 (1.909)</option>
                <option value="-115">-115 (1.870)</option>
                <option value="custom">Custom</option>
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

          <div className="controls-row" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.65rem' }}>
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

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.85rem', fontSize: '0.8125rem' }}>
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
                Hatch Bars
              </label>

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
            </div>
          </div>
        </div>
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
            Error loading dataset: {error}
          </div>
        )}

        {!loading && !error && (
          <>
            {/* Section 01: Executive Summary */}
            <section id="summary" className="section-block" aria-label="Executive Summary">
              <div className="section-header">
                <div>
                  <div className="section-kicker">Section 01 · Executive Summary</div>
                  <h2 className="section-heading">Window &amp; Headline Performance</h2>
                </div>
              </div>
              <div className="kpi-grid" aria-label="Key Performance Indicators">
              <div className="kpi-card">
                <div className="kpi-label">Selected Span &amp; Sample</div>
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
                  {viewMode === 'team' ? 'Active Team ATS Record' : 'Top Performing Club'}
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
                      Cover {kpiTeam.coverPct.toFixed(1)}% · p = {kpiTeam.pValue.toFixed(3)}
                      {kpiTeam.isSmallSample && (
                        <span className="badge-small-sample" style={{ marginLeft: '0.4rem' }}>
                          Small Sample: n &lt; 15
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
              </div>
            </section>

            {/* Section 02: Primary Analysis (League Ledger or Team Inspector) */}
            <section id="ledger" className="section-block" aria-label="Primary Analysis">
              <div className="section-header">
                <div>
                  <div className="section-kicker">
                    Section 02 · {viewMode === 'league' ? 'League-Wide Standings' : 'Franchise Deep Dive'}
                  </div>
                  <h2 className="section-heading">
                    {viewMode === 'league'
                      ? '32-Team Against-The-Spread Ledger'
                      : `${NFL_TEAMS[selectedTeam]?.fullName || selectedTeam} — Cumulative Bankroll`}
                  </h2>
                </div>
              </div>

              {viewMode === 'league' ? (
                <LeagueTable
                  teams={teams}
                  breakEvenPct={breakEvenPct}
                  highContrast={highContrast}
                  onSelectTeam={(code) => {
                    setSelectedTeam(code);
                    setViewMode('team');
                  }}
                />
              ) : (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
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
                </>
              )}
            </section>

            {/* Section 03: Situational Splits */}
            <section id="splits" className="section-block" aria-label="Situational Splits">
              <div className="section-header">
                <div>
                  <div className="section-kicker">Section 03 · Situational Asymmetries</div>
                  <h2 className="section-heading">Home &amp; Road · Favourite &amp; Underdog Matrix</h2>
                </div>
              </div>
              <SituationalMatrixView
                matrix={matrix}
                teamLabel={
                  viewMode === 'team'
                    ? NFL_TEAMS[selectedTeam]?.fullName || selectedTeam
                    : 'League-Wide Aggregate'
                }
                breakEvenPct={breakEvenPct}
              />
            </section>

            {/* Section 04: Editorial Analysis */}
            <section id="editorial" className="section-block" aria-label="Editorial Analysis">
              <div className="section-header">
                <div>
                  <div className="section-kicker">Section 04 · Broadsheet Essay</div>
                  <h2 className="section-heading">Market Efficiency &amp; The 2026 Ledger</h2>
                </div>
              </div>
              <EditorialEssay
                games={games}
                oddsFormat={vigPreset === 'custom' ? 'decimal' : 'american'}
              />
            </section>
          </>
        )}
      </main>

      {/* Section 05: Methodology & Data Hygiene Footer */}
      <footer id="methodology" className="site-footer" aria-label="Methodology and Data Hygiene">
        <div className="footer-inner">
          <div>
            <h3>05 · Data Source &amp; Canonical Sign</h3>
            <p>
              Backed by Lee Sharpe&apos;s open-source <code>nflverse</code> schedule and closing spread dataset, refreshed weekly. Positive <code>spread_line</code> indicates the home team is favoured; negative indicates the away team is favoured.
            </p>
          </div>
          <div>
            <h3>Franchise Continuity &amp; Filtering</h3>
            <p>
              Historical codes are unified under current franchises (<code>STL</code>/<code>LA</code> → <code>LAR</code>, <code>SD</code> → <code>LAC</code>, <code>OAK</code> → <code>LV</code>, <code>WSH</code> → <code>WAS</code>). Unplayed fixtures are excluded. Neutral-site and pick&apos;em games are included in &ldquo;All Games&rdquo; and excluded from strict Home/Road buckets.
            </p>
          </div>
          <div>
            <h3>Pricing &amp; Statistical Noise</h3>
            <p>
              Default -110 vig (decimal 1.909) requires a 52.38% cover rate to break even. Pushes return £0 and are excluded from Cover % and ROI denominators. Two-sided binomial p-values test against a 50% null hypothesis.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
