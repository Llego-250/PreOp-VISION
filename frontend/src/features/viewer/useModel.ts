import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { modelApi } from '@/api/endpoints';
import { qk } from '@/api/queries';
import { config } from '@/app/config';
import { buildCapabilityIndex, isMapped, type CapabilityIndex } from './capabilities';

/** A model reference: an exact version (study content, ASSET-010) or the latest published one. */
export interface ModelRef {
  modelId: string;
  modelVersion?: string;
}

export const DEFAULT_MODEL: ModelRef = { modelId: config.defaultModelId };

/** Manifest + capability index for one model version; `null` waits (e.g. until a profile loads). */
export function useModel(ref: ModelRef | null) {
  const query = useQuery({
    queryKey: qk.manifest(ref?.modelId ?? '', ref?.modelVersion),
    queryFn: () => modelApi.manifest(ref!.modelId, ref!.modelVersion),
    enabled: Boolean(ref),
    staleTime: Infinity,
    retry: 1,
  });
  const index = useMemo<CapabilityIndex | null>(() => (query.data ? buildCapabilityIndex(query.data) : null), [query.data]);
  return { ...query, manifest: query.data, index };
}

/** The workspace's default full-body reference model (cached for the session). */
export function useDefaultModel() {
  return useModel(DEFAULT_MODEL);
}

/** True when the structure has no component in the default model (shown as "Text only"). */
export function useIsTextOnly() {
  const { index } = useDefaultModel();
  return (anatomyId: string) => (index ? !isMapped(index, anatomyId) : false);
}
