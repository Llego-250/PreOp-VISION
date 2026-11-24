import type { AnatomyStructureSummary } from '@/api/schemas';

export type MatchReason = { kind: 'name' } | { kind: 'synonym'; synonym: string } | { kind: 'system' };

/** Explain why a structure matched a query (FR-006: name, approved synonym or system). */
export function matchReason(structure: Pick<AnatomyStructureSummary, 'name' | 'synonyms'>, query: string): MatchReason {
  const q = query.trim().toLowerCase();
  if (!q || structure.name.toLowerCase().includes(q)) return { kind: 'name' };
  const synonym = structure.synonyms.find((s) => s.toLowerCase().includes(q));
  return synonym ? { kind: 'synonym', synonym } : { kind: 'system' };
}
