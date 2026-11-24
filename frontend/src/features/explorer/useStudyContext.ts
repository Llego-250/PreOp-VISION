import { useMemo } from 'react';
import { useStructure, useStudyProfiles } from '@/api/queries';
import type { StudyProfileSummary } from '@/api/schemas';
import { useAnatomyStore } from '@/stores/anatomyStore';

/** Published profile for a structure, or for its parent organ (e.g. Right lobe → Liver). */
export function useProfileFor(structureId: string | null): {
  profile: StudyProfileSummary | null;
  isLoading: boolean;
} {
  const profiles = useStudyProfiles();
  const structure = useStructure(structureId);
  return useMemo(() => {
    const list = profiles.data?.results ?? [];
    const own = list.find((p) => p.structureId === structureId);
    const parent = structure.data?.parentId
      ? list.find((p) => p.structureId === structure.data?.parentId)
      : undefined;
    return { profile: own ?? parent ?? null, isLoading: profiles.isLoading || structure.isLoading };
  }, [profiles.data, profiles.isLoading, structure.data, structure.isLoading, structureId]);
}

/** FR-047: 3D actions for content pinned to another model version are disabled with a reason. */
export function useModelCompatibility(
  target: { modelId: string; modelVersion: string } | null | undefined,
) {
  const model = useAnatomyStore((s) => s.model);
  if (!target || !model)
    return {
      compatible: true,
      expected: target?.modelVersion ?? '',
      loaded: model?.modelVersion ?? '',
    };
  return {
    compatible: target.modelId === model.modelId && target.modelVersion === model.modelVersion,
    expected: target.modelVersion,
    loaded: model.modelVersion,
  };
}
