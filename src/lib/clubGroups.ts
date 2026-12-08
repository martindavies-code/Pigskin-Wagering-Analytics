import { NFL_TEAMS, CANONICAL_TEAM_CODES } from '../types/nfl';

export interface ClubGroup {
  id: string;
  label: string;
  /** One line shown under the filter so the grouping is never a mystery. */
  note: string;
  teams: string[];
}

/** First 16 and last 16 clubs when sorted by nickname (49ers, Bears, ... Vikings). */
const byNickname = [...CANONICAL_TEAM_CODES].sort((a, b) => NFL_TEAMS[a].name.localeCompare(NFL_TEAMS[b].name, 'en'));

const WEST_OF_MISSISSIPPI = ['ARI', 'DAL', 'DEN', 'HOU', 'KC', 'LAC', 'LAR', 'LV', 'MIN', 'SEA', 'SF'];
const PRE_MERGER_NFL = ['ARI', 'ATL', 'CHI', 'CLE', 'DAL', 'DET', 'GB', 'IND', 'LAR', 'MIN', 'NO', 'NYG', 'PHI', 'PIT', 'SF', 'WAS'];
const ORIGINAL_AFL = ['BUF', 'CIN', 'DEN', 'KC', 'LAC', 'LV', 'MIA', 'NE', 'NYJ', 'TEN'];

export const CLUB_GROUPS: ClubGroup[] = [
  {
    id: 'west',
    label: 'West of the Mississippi',
    note: 'Clubs whose stadium is west of the Mississippi River: ARI, DAL, DEN, HOU, KC, LAC, LAR, LV, MIN, SEA, SF.',
    teams: WEST_OF_MISSISSIPPI,
  },
  {
    id: 'east',
    label: 'East of the Mississippi',
    note: 'The other 21 clubs. New Orleans counts as east: the Superdome is on the east bank.',
    teams: CANONICAL_TEAM_CODES.filter((c) => !WEST_OF_MISSISSIPPI.includes(c)),
  },
  {
    id: 'blue',
    label: 'Teams that play in blue',
    note: 'Blue (navy, royal or light) is the main colour: BUF, CAR, CHI, DAL, DET, HOU, IND, LAC, LAR, NE, NYG, SEA, TEN. A judgement call, so not scientific.',
    teams: ['BUF', 'CAR', 'CHI', 'DAL', 'DET', 'HOU', 'IND', 'LAC', 'LAR', 'NE', 'NYG', 'SEA', 'TEN'],
  },
  {
    id: 'alpha_first',
    label: 'First half of the alphabet',
    note: 'The 16 clubs from 49ers to Falcons when sorted by nickname.',
    teams: byNickname.slice(0, 16),
  },
  {
    id: 'alpha_second',
    label: 'Second half of the alphabet',
    note: 'The 16 clubs from Giants to Vikings when sorted by nickname.',
    teams: byNickname.slice(16),
  },
  {
    id: 'founders',
    label: 'NFL founders (1920s)',
    note: 'The four clubs playing before 1930: Cardinals (1920), Bears (1920), Packers (1921), Giants (1925). Only four, so expect noise.',
    teams: ['ARI', 'CHI', 'GB', 'NYG'],
  },
  {
    id: 'old_nfl',
    label: 'Pre-merger NFL (16)',
    note: 'The 16 clubs in the NFL in 1969, before the AFL merger, under their modern franchise names.',
    teams: PRE_MERGER_NFL,
  },
  {
    id: 'old_afl',
    label: 'Original AFL (10)',
    note: 'The ten clubs of the American Football League, 1960 to 1969, under their modern franchise names.',
    teams: ORIGINAL_AFL,
  },
  {
    id: 'birds',
    label: 'Teams named after birds',
    note: 'Cardinals, Falcons, Ravens, Eagles, Seahawks. Five clubs, so a small sample.',
    teams: ['ARI', 'ATL', 'BAL', 'PHI', 'SEA'],
  },
];

export function findClubGroup(id: string | null | undefined): ClubGroup | null {
  if (!id) return null;
  return CLUB_GROUPS.find((g) => g.id === id) ?? null;
}

/** True when the club passes the group filter (no group means every club). */
export function inClubGroup(id: string | null | undefined, team: string): boolean {
  const g = findClubGroup(id);
  return !g || g.teams.includes(team);
}
