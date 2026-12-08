import { describe, expect, it } from 'vitest';
import { TABS, tabFromHash } from './tabs';

describe('tabFromHash', () => {
  it('defaults to analysis for empty or missing hashes', () => {
    expect(tabFromHash('')).toBe('analysis');
    expect(tabFromHash('#')).toBe('analysis');
    expect(tabFromHash('#/')).toBe('analysis');
  });

  it('resolves each tab hash', () => {
    expect(tabFromHash('#/analysis')).toBe('analysis');
    expect(tabFromHash('#/clubs')).toBe('clubs');
    expect(tabFromHash('#/essay')).toBe('essay');
  });

  it('tolerates missing leading slash, trailing slash and case', () => {
    expect(tabFromHash('#clubs')).toBe('clubs');
    expect(tabFromHash('#/clubs/')).toBe('clubs');
    expect(tabFromHash('#/ESSAY')).toBe('essay');
  });

  it('falls back to analysis for unknown sections', () => {
    expect(tabFromHash('#/tables')).toBe('analysis');
    expect(tabFromHash('#random')).toBe('analysis');
  });
});

describe('TABS', () => {
  it('has unique ids and matching hashes', () => {
    const ids = TABS.map((t) => t.id);
    expect(new Set(ids).size).toBe(TABS.length);
    for (const t of TABS) {
      expect(tabFromHash(t.hash)).toBe(t.id);
    }
  });
});
