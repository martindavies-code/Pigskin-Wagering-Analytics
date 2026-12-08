/** Section tabs for the single-page app. Hash routes keep each tab linkable on GitHub Pages. */
export type TabId = 'analysis' | 'clubs' | 'essay';

export interface TabDef {
  id: TabId;
  label: string;
  hash: string;
}

export const TABS: readonly TabDef[] = [
  { id: 'analysis', label: 'Analysis', hash: '#/analysis' },
  { id: 'clubs', label: 'Clubs', hash: '#/clubs' },
  { id: 'essay', label: 'Essay', hash: '#/essay' },
];

/** Resolve a location.hash to a tab. Anything unrecognised falls back to Analysis. */
export function tabFromHash(hash: string): TabId {
  const segment = hash.replace(/^#\/?/, '').split('/')[0].toLowerCase();
  if (segment === 'clubs') return 'clubs';
  if (segment === 'essay') return 'essay';
  return 'analysis';
}
