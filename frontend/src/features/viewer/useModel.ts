import { useMemo } from 'react';
import { useManifest } from '@/api/queries';
import { config } from '@/app/config';
import { buildCapabilityIndex, isMapped, type CapabilityIndex } from './capabilities';

/** Manifest + capability index for the default reference model (cached for the session). */
export function useDefaultModel() {
  const query = useManifest(config.defaultModelId);
  const index = useMemo<CapabilityIndex | null>(
    () => (query.data ? buildCapabilityIndex(query.data) : null),
    [query.data],
  );
  return { ...query, manifest: query.data, index };
}

/** True when the structure has no component in the loaded model (shown as "Text only"). */
export function useIsTextOnly() {
  const { index } = useDefaultModel();
  return (anatomyId: string) => (index ? !isMapped(index, anatomyId) : false);
}
