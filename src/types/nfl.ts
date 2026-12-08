export interface GameRecord {
  game_id: string;
  season: number;
  week: number;
  game_type: 'REG' | 'WC' | 'DIV' | 'CON' | 'SB' | string;
  gameday: string;
  away_team: string;
  home_team: string;
  away_score: number;
  home_score: number;
  location: 'Home' | 'Neutral';
  result: number; // home_score - away_score
  spread_line: number; // positive = home favoured, negative = away favoured
  total_line?: number; // closing over/under line in points; absent on rows without one
  home_moneyline?: number; // closing American moneyline for the home team; absent before 2006 and on gaps
  away_moneyline?: number; // closing American moneyline for the away team
}

export type SituationalFilter =
  | 'all'
  | 'home_fav'
  | 'home_dog'
  | 'road_fav'
  | 'road_dog'
  | 'all_fav'
  | 'all_dog';

export type GranularityMode = 'season' | 'season_week';

export interface TimePoint {
  season: number;
  week: number;
}

export interface TeamInfo {
  code: string;
  city: string;
  name: string;
  fullName: string;
  conference: 'AFC' | 'NFC';
  division: string;
}

export const NFL_TEAMS: Record<string, TeamInfo> = {
  ARI: { code: 'ARI', city: 'Arizona', name: 'Cardinals', fullName: 'Arizona Cardinals', conference: 'NFC', division: 'West' },
  ATL: { code: 'ATL', city: 'Atlanta', name: 'Falcons', fullName: 'Atlanta Falcons', conference: 'NFC', division: 'South' },
  BAL: { code: 'BAL', city: 'Baltimore', name: 'Ravens', fullName: 'Baltimore Ravens', conference: 'AFC', division: 'North' },
  BUF: { code: 'BUF', city: 'Buffalo', name: 'Bills', fullName: 'Buffalo Bills', conference: 'AFC', division: 'East' },
  CAR: { code: 'CAR', city: 'Carolina', name: 'Panthers', fullName: 'Carolina Panthers', conference: 'NFC', division: 'South' },
  CHI: { code: 'CHI', city: 'Chicago', name: 'Bears', fullName: 'Chicago Bears', conference: 'NFC', division: 'North' },
  CIN: { code: 'CIN', city: 'Cincinnati', name: 'Bengals', fullName: 'Cincinnati Bengals', conference: 'AFC', division: 'North' },
  CLE: { code: 'CLE', city: 'Cleveland', name: 'Browns', fullName: 'Cleveland Browns', conference: 'AFC', division: 'North' },
  DAL: { code: 'DAL', city: 'Dallas', name: 'Cowboys', fullName: 'Dallas Cowboys', conference: 'NFC', division: 'East' },
  DEN: { code: 'DEN', city: 'Denver', name: 'Broncos', fullName: 'Denver Broncos', conference: 'AFC', division: 'West' },
  DET: { code: 'DET', city: 'Detroit', name: 'Lions', fullName: 'Detroit Lions', conference: 'NFC', division: 'North' },
  GB: { code: 'GB', city: 'Green Bay', name: 'Packers', fullName: 'Green Bay Packers', conference: 'NFC', division: 'North' },
  HOU: { code: 'HOU', city: 'Houston', name: 'Texans', fullName: 'Houston Texans', conference: 'AFC', division: 'South' },
  IND: { code: 'IND', city: 'Indianapolis', name: 'Colts', fullName: 'Indianapolis Colts', conference: 'AFC', division: 'South' },
  JAX: { code: 'JAX', city: 'Jacksonville', name: 'Jaguars', fullName: 'Jacksonville Jaguars', conference: 'AFC', division: 'South' },
  KC: { code: 'KC', city: 'Kansas City', name: 'Chiefs', fullName: 'Kansas City Chiefs', conference: 'AFC', division: 'West' },
  LA: { code: 'LA', city: 'Los Angeles', name: 'Rams', fullName: 'Los Angeles Rams', conference: 'NFC', division: 'West' },
  LAR: { code: 'LAR', city: 'Los Angeles', name: 'Rams', fullName: 'Los Angeles Rams', conference: 'NFC', division: 'West' },
  LAC: { code: 'LAC', city: 'Los Angeles', name: 'Chargers', fullName: 'Los Angeles Chargers', conference: 'AFC', division: 'West' },
  LV: { code: 'LV', city: 'Las Vegas', name: 'Raiders', fullName: 'Las Vegas Raiders', conference: 'AFC', division: 'West' },
  MIA: { code: 'MIA', city: 'Miami', name: 'Dolphins', fullName: 'Miami Dolphins', conference: 'AFC', division: 'East' },
  MIN: { code: 'MIN', city: 'Minnesota', name: 'Vikings', fullName: 'Minnesota Vikings', conference: 'NFC', division: 'North' },
  NE: { code: 'NE', city: 'New England', name: 'Patriots', fullName: 'New England Patriots', conference: 'AFC', division: 'East' },
  NO: { code: 'NO', city: 'New Orleans', name: 'Saints', fullName: 'New Orleans Saints', conference: 'NFC', division: 'South' },
  NYG: { code: 'NYG', city: 'New York', name: 'Giants', fullName: 'New York Giants', conference: 'NFC', division: 'East' },
  NYJ: { code: 'NYJ', city: 'New York', name: 'Jets', fullName: 'New York Jets', conference: 'AFC', division: 'East' },
  PHI: { code: 'PHI', city: 'Philadelphia', name: 'Eagles', fullName: 'Philadelphia Eagles', conference: 'NFC', division: 'East' },
  PIT: { code: 'PIT', city: 'Pittsburgh', name: 'Steelers', fullName: 'Pittsburgh Steelers', conference: 'AFC', division: 'North' },
  SEA: { code: 'SEA', city: 'Seattle', name: 'Seahawks', fullName: 'Seattle Seahawks', conference: 'NFC', division: 'West' },
  SF: { code: 'SF', city: 'San Francisco', name: '49ers', fullName: 'San Francisco 49ers', conference: 'NFC', division: 'West' },
  TB: { code: 'TB', city: 'Tampa Bay', name: 'Buccaneers', fullName: 'Tampa Bay Buccaneers', conference: 'NFC', division: 'South' },
  TEN: { code: 'TEN', city: 'Tennessee', name: 'Titans', fullName: 'Tennessee Titans', conference: 'AFC', division: 'South' },
  WAS: { code: 'WAS', city: 'Washington', name: 'Commanders', fullName: 'Washington Commanders', conference: 'NFC', division: 'East' },
};

export const CANONICAL_TEAM_CODES = [
  'ARI', 'ATL', 'BAL', 'BUF', 'CAR', 'CHI', 'CIN', 'CLE',
  'DAL', 'DEN', 'DET', 'GB', 'HOU', 'IND', 'JAX', 'KC',
  'LAC', 'LAR', 'LV', 'MIA', 'MIN', 'NE', 'NO', 'NYG',
  'NYJ', 'PHI', 'PIT', 'SEA', 'SF', 'TB', 'TEN', 'WAS',
];

export type AtsOutcome = 'W' | 'L' | 'P';

export interface TeamGamePoint {
  game_id: string;
  season: number;
  week: number;
  gameday: string;
  opponent: string;
  isHome: boolean;
  location: 'Home' | 'Neutral';
  teamScore: number;
  oppScore: number;
  teamSpread: number; // negative = team favoured, positive = team underdog
  outcome: AtsOutcome;
  atsMargin: number;
  gameProfit: number;
  runningProfit: number;
}

export interface TeamStats {
  team: string;
  games: number;
  wins: number;
  losses: number;
  pushes: number;
  decided: number;
  coverPct: number;
  avgAtsMargin: number;
  netProfit: number;
  roiPct: number;
  pValue: number;
  isSmallSample: boolean;
  gamePoints: TeamGamePoint[];
}

export interface SituationalBucket {
  label: string;
  wins: number;
  losses: number;
  pushes: number;
  games: number;
  coverPct: number;
  netProfit: number;
  roiPct: number;
}

export interface SituationalMatrix {
  homeFav: SituationalBucket;
  homeDog: SituationalBucket;
  roadFav: SituationalBucket;
  roadDog: SituationalBucket;
}

export interface FilterFootnote {
  totalGamesInWindow: number;
  neutralExcluded: number;
  pickemExcluded: number;
}
