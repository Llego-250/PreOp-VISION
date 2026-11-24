import { isMapped, type CapabilityIndex } from '@/features/viewer/capabilities';

/**
 * Smallest declared visibility group that contains every mapped member of an organ
 * (the organ itself and its mapped children) — used by "Isolate <organ>".
 */
export function organGroupFor(
  index: CapabilityIndex | null,
  structureId: string,
  childIds: string[],
): string | null {
  if (!index) return null;
  const members = [structureId, ...childIds].filter((id) => isMapped(index, id));
  if (members.length === 0) return null;
  let best: string | null = null;
  for (const [name, ids] of Object.entries(index.groups)) {
    if (!members.every((m) => ids.includes(m))) continue;
    if (best === null || ids.length < (index.groups[best]?.length ?? Infinity)) best = name;
  }
  return best;
}
