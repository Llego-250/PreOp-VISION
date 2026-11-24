import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { useStudyProfiles, useTours } from '@/api/queries';
import type { Activity } from '@/api/schemas';
import { paths } from '@/app/paths';
import { useAnatomyStore } from '@/stores/anatomyStore';

/** Open a structure in the workspace: selection goes through setSelected (single source of truth). */
export function useOpenStructure() {
  const navigate = useNavigate();
  return useCallback(
    (structureId: string) => {
      useAnatomyStore.getState().setSelected(structureId, 'panel');
      navigate(paths.explorer({ structure: structureId }));
    },
    [navigate],
  );
}

/** "Revisit" an activity entry at the place it happened. */
export function useRevisit() {
  const navigate = useNavigate();
  const openStructure = useOpenStructure();
  const profiles = useStudyProfiles();
  const tours = useTours();

  return useCallback(
    (activity: Activity) => {
      const { target } = activity;
      switch (target.type) {
        case 'profile_section': {
          const profile = profiles.data?.results.find((p) => p.id === target.id);
          if (profile) useAnatomyStore.getState().setSelected(profile.structureId, 'panel');
          navigate(
            paths.explorer({
              view: 'guide',
              profile: target.id,
              section: target.sectionId ?? undefined,
              structure: profile?.structureId,
            }),
          );
          return;
        }
        case 'tour': {
          const tour = tours.data?.results.find((item) => item.id === target.id);
          if (tour) useAnatomyStore.getState().setSelected(tour.structureId, 'panel');
          navigate(
            paths.explorer({
              view: 'organ',
              tour: target.id,
              profile: tour?.profileId,
              structure: tour?.structureId,
            }),
          );
          return;
        }
        case 'structure':
          openStructure(target.id);
          return;
        case 'search':
          navigate(paths.library(target.id));
          return;
      }
    },
    [navigate, openStructure, profiles.data, tours.data],
  );
}
