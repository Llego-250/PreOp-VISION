import type { SectionType } from '@/api/schemas';

export type Facet = 'external' | 'internal' | 'vessels' | 'nerves' | 'surrounding';

/** Topic tabs over the fixed 13 sections (study guide header). */
export const FACET_SECTIONS: Record<Facet, SectionType[]> = {
  external: ['overview', 'location'],
  internal: ['parts', 'function', 'variations'],
  vessels: ['arterial_supply', 'venous_drainage', 'lymphatic_drainage'],
  nerves: ['innervation'],
  surrounding: ['relations', 'surgical_anatomy'],
};

export const FACETS = Object.keys(FACET_SECTIONS) as Facet[];

export function facetOf(type: SectionType | undefined): Facet | null {
  if (!type) return null;
  return FACETS.find((f) => FACET_SECTIONS[f].includes(type)) ?? null;
}
