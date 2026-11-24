import { describe, expect, it } from 'vitest';
import { coverageBySystem, coveragePercent } from './coverage';

describe('coverage (FR-043 / TC-18)', () => {
  it('8 of 13 sections is 62 %', () => {
    expect(coveragePercent(8, 13)).toBe(62);
  });
  it('handles empty and over-full inputs', () => {
    expect(coveragePercent(0, 0)).toBe(0);
    expect(coveragePercent(20, 13)).toBe(100);
  });
  it('aggregates by system including unstarted profiles', () => {
    const result = coverageBySystem(
      [
        { id: 'a', systemId: 'digestive', systemName: 'Digestive', sectionCount: 13 },
        { id: 'b', systemId: 'digestive', systemName: 'Digestive', sectionCount: 13 },
        { id: 'c', systemId: 'cardiovascular', systemName: 'Cardiovascular', sectionCount: 13 },
      ],
      [
        { profileId: 'a', reviewed: 13 },
        { profileId: 'c', reviewed: 13 },
      ],
    );
    expect(result).toEqual([
      {
        systemId: 'cardiovascular',
        systemName: 'Cardiovascular',
        reviewed: 13,
        total: 13,
        percent: 100,
      },
      { systemId: 'digestive', systemName: 'Digestive', reviewed: 13, total: 26, percent: 50 },
    ]);
  });
});
