import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  anatomyApi,
  meApi,
  metaApi,
  modelApi,
  simulationApi,
  studyApi,
  type SimulationRunCreateInput,
  type StructureFilters,
} from './endpoints';
import type { Bookmark, StudyNote, StudyProgress } from './schemas';

/** Query-key factory: one place to reason about cache invalidation. */
export const qk = {
  meta: ['meta'] as const,
  me: ['me'] as const,
  systems: ['anatomy', 'systems'] as const,
  tree: ['anatomy', 'tree'] as const,
  structures: (filters: StructureFilters) => ['anatomy', 'structures', filters] as const,
  structure: (id: string) => ['anatomy', 'structure', id] as const,
  terms: (structureId: string) => ['anatomy', 'terms', structureId] as const,
  manifest: (modelId: string, version?: string) => ['model', modelId, version ?? 'latest'] as const,
  profiles: (filters: object = {}) => ['study', 'profiles', filters] as const,
  profile: (id: string) => ['study', 'profile', id] as const,
  tours: (filters: object = {}) => ['study', 'tours', filters] as const,
  tour: (id: string) => ['study', 'tour', id] as const,
  resources: ['study', 'resources'] as const,
  progress: ['me', 'progress'] as const,
  bookmarks: ['me', 'bookmarks'] as const,
  notes: ['me', 'notes'] as const,
  activity: ['me', 'activity'] as const,
  studyTime: ['me', 'study-time'] as const,
  recommendations: ['me', 'recommendations'] as const,
  simulationBenchmarks: (procedureId = 'open-appendectomy') =>
    ['simulation', 'benchmarks', procedureId] as const,
  simulationRuns: (procedureId = 'open-appendectomy') =>
    ['me', 'simulation-runs', procedureId] as const,
};

const STATIC = 10 * 60_000; // published content changes only through a new version

export const useWorkspaceMeta = () =>
  useQuery({ queryKey: qk.meta, queryFn: metaApi.get, staleTime: Infinity });
export const useSystems = () =>
  useQuery({ queryKey: qk.systems, queryFn: anatomyApi.systems, staleTime: STATIC });
export const useAnatomyTree = () =>
  useQuery({ queryKey: qk.tree, queryFn: anatomyApi.tree, staleTime: STATIC });

export const useStructureSearch = (filters: StructureFilters, enabled = true) =>
  useQuery({
    queryKey: qk.structures(filters),
    queryFn: ({ signal }) => anatomyApi.structures(filters, signal),
    enabled,
    staleTime: STATIC,
    placeholderData: keepPreviousData,
  });

export const useStructure = (id: string | null) =>
  useQuery({
    queryKey: qk.structure(id ?? ''),
    queryFn: () => anatomyApi.structure(id as string),
    enabled: Boolean(id),
    staleTime: STATIC,
  });

export const useTerms = (structureId: string) =>
  useQuery({
    queryKey: qk.terms(structureId),
    queryFn: () => anatomyApi.terms(structureId),
    staleTime: STATIC,
  });

export const useManifest = (modelId: string, version?: string) =>
  useQuery({
    queryKey: qk.manifest(modelId, version),
    queryFn: () => modelApi.manifest(modelId, version),
    staleTime: Infinity,
    retry: 1,
  });

export const useStudyProfiles = (filters: { structure?: string; system?: string } = {}) =>
  useQuery({
    queryKey: qk.profiles(filters),
    queryFn: () => studyApi.profiles(filters),
    staleTime: STATIC,
  });

export const useStudyProfile = (id: string | null) =>
  useQuery({
    queryKey: qk.profile(id ?? ''),
    queryFn: () => studyApi.profile(id as string),
    enabled: Boolean(id),
    staleTime: STATIC,
  });

export const useTours = (filters: { structure?: string } = {}) =>
  useQuery({
    queryKey: qk.tours(filters),
    queryFn: () => studyApi.tours(filters),
    staleTime: STATIC,
  });

export const useTour = (id: string | null) =>
  useQuery({
    queryKey: qk.tour(id ?? ''),
    queryFn: () => studyApi.tour(id as string),
    enabled: Boolean(id),
    staleTime: STATIC,
  });

export const useLearningResources = () =>
  useQuery({ queryKey: qk.resources, queryFn: studyApi.resources, staleTime: STATIC });

export const useStudyProgress = () => useQuery({ queryKey: qk.progress, queryFn: meApi.progress });
export const useBookmarks = () => useQuery({ queryKey: qk.bookmarks, queryFn: meApi.bookmarks });
export const useNotes = () => useQuery({ queryKey: qk.notes, queryFn: meApi.notes });
export const useActivity = () => useQuery({ queryKey: qk.activity, queryFn: meApi.activity });
export const useStudyTime = () => useQuery({ queryKey: qk.studyTime, queryFn: meApi.studyTime });
export const useRecommendations = () =>
  useQuery({ queryKey: qk.recommendations, queryFn: meApi.recommendations });

/** Progress for one profile, derived from the list query. */
export function useProfileProgress(
  profileId: string | null | undefined,
): StudyProgress | undefined {
  const { data } = useStudyProgress();
  return profileId ? data?.results.find((p) => p.profileId === profileId) : undefined;
}

/** FR-043: toggle a section reviewed. Optimistic so the badge updates within NFR-003's 300 ms. */
export function useToggleSectionReviewed() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      profileId: string;
      profileVersion: number;
      reviewedSectionIds: string[];
    }) => meApi.saveProgress(input.profileId, input),
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: qk.progress });
      const previous = qc.getQueryData<{ results: StudyProgress[] }>(qk.progress);
      qc.setQueryData<{ results: StudyProgress[] } & Record<string, unknown>>(
        qk.progress,
        (old) => {
          if (!old) return old;
          return {
            ...old,
            results: old.results.map((p) => {
              if (p.profileId !== input.profileId) return p;
              const reviewed = input.reviewedSectionIds.length;
              return {
                ...p,
                reviewedSectionIds: input.reviewedSectionIds,
                reviewed,
                percent: Math.round((reviewed / p.total) * 100),
              };
            }),
          };
        },
      );
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) qc.setQueryData(qk.progress, context.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.progress }),
  });
}

export function useToggleBookmark() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { structureId: string; bookmark: Bookmark | undefined }) => {
      if (input.bookmark) {
        await meApi.removeBookmark(input.bookmark.id);
        return null;
      }
      return meApi.addBookmark(input.structureId);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.bookmarks }),
  });
}

export function useSaveNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { structureId: string; text: string; existing: StudyNote | undefined }) =>
      input.existing ? meApi.updateNote(input.existing.id, input.text) : meApi.createNote(input),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.notes }),
  });
}

export function useDeleteNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => meApi.deleteNote(id),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.notes }),
  });
}

export function useClearActivity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: meApi.clearActivity,
    onSettled: () => qc.invalidateQueries({ queryKey: qk.activity }),
  });
}

export const useSimulationBenchmarks = (procedureId = 'open-appendectomy') =>
  useQuery({
    queryKey: qk.simulationBenchmarks(procedureId),
    queryFn: () => simulationApi.benchmarks(procedureId),
    staleTime: STATIC,
  });

export const useSimulationRuns = (procedureId = 'open-appendectomy') =>
  useQuery({
    queryKey: qk.simulationRuns(procedureId),
    queryFn: () => simulationApi.runs(procedureId),
  });

export function useSaveSimulationRun(procedureId = 'open-appendectomy') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SimulationRunCreateInput) => simulationApi.saveRun(input),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.simulationRuns(procedureId) }),
  });
}

export function useDeleteSimulationRun(procedureId = 'open-appendectomy') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (runId: string) => simulationApi.deleteRun(runId),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.simulationRuns(procedureId) }),
  });
}
