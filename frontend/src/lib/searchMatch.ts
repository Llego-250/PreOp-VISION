import type { AnatomyStructureSummary } from '@/api/schemas';

export type MatchReason =
  { kind: 'name' } | { kind: 'synonym'; synonym: string } | { kind: 'system' };

/** Explain why a structure matched a query (FR-006: name, approved synonym or system). */
export function matchReason(
  structure: Pick<AnatomyStructureSummary, 'name' | 'synonyms'>,
  query: string,
): MatchReason {
  const q = query.trim().toLowerCase();
  if (!q || structure.name.toLowerCase().includes(q)) return { kind: 'name' };
  const synonym = structure.synonyms.find((s) => s.toLowerCase().includes(q));
  return synonym ? { kind: 'synonym', synonym } : { kind: 'system' };
}

/** Relevance order for quick search: exact name, name prefix, word prefix, other name match, synonym, system. */
export function rankByRelevance<T extends Pick<AnatomyStructureSummary, 'name' | 'synonyms'>>(
  items: T[],
  query: string,
): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  const score = (item: T) => {
    const name = item.name.toLowerCase();
    if (name === q) return 0;
    if (name.startsWith(q)) return 1;
    if (name.split(/[\s—-]+/).some((w) => w.startsWith(q))) return 2;
    if (name.includes(q)) return 3;
    if (item.synonyms.some((s) => s.toLowerCase() === q)) return 4;
    if (item.synonyms.some((s) => s.toLowerCase().includes(q))) return 5;
    return 6;
  };
  return items
    .map((item, index) => ({ item, index, s: score(item) }))
    .sort((a, b) => a.s - b.s || a.index - b.index)
    .map((x) => x.item);
}
