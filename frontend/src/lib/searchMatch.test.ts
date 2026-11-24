import { describe, expect, it } from 'vitest';
import { matchReason, rankByRelevance } from './searchMatch';

const s = (name: string, synonyms: string[] = []) => ({ name, synonyms });

describe('search matching (FR-006)', () => {
  it('explains name, synonym and system matches', () => {
    expect(matchReason(s('Hepatic portal vein', ['portal vein']), 'hepatic')).toEqual({
      kind: 'name',
    });
    expect(
      matchReason(s('Ligamentum teres hepatis', ['round ligament of liver']), 'round'),
    ).toEqual({ kind: 'synonym', synonym: 'round ligament of liver' });
    expect(matchReason(s('Heart'), 'cardio')).toEqual({ kind: 'system' });
  });

  it('ranks exact and prefix name matches first', () => {
    const ranked = rankByRelevance(
      [
        s('Bare area of liver'),
        s('Liver'),
        s('Ligamentum teres hepatis', ['round ligament of liver']),
        s('Left lobe'),
      ],
      'liver',
    );
    expect(ranked.map((r) => r.name)).toEqual([
      'Liver',
      'Bare area of liver',
      'Ligamentum teres hepatis',
      'Left lobe',
    ]);
  });
});
