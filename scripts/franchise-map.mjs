// Canonical franchise codes (nflverse current abbreviations).
// Shared by the data pipeline (fetch-games.mjs) and its tests.
export const FRANCHISE_MAP = {
  STL: 'LAR', // St. Louis Rams
  LA: 'LAR', // nflverse short form
  SD: 'LAC', // San Diego Chargers
  OAK: 'LV', // Oakland Raiders
  WSH: 'WAS', // Washington
};

export function mapTeam(code) {
  const clean = (code || '').trim();
  return FRANCHISE_MAP[clean] || clean;
}
