import { z } from 'zod';
import { http } from './http';
import {
  ActivitySchema,
  AnatomyStructureDetailSchema,
  AnatomyStructureSummarySchema,
  AnatomySystemSchema,
  AnatomyTreeSchema,
  AuthResponseSchema,
  BookmarkSchema,
  DetailSchema,
  GuidedTourSchema,
  GuidedTourSummarySchema,
  LearningResourceSchema,
  ModelManifestSchema,
  RecommendationSchema,
  SimulationBenchmarkResponseSchema,
  SimulationRunSchema,
  StudyNoteSchema,
  StudyProfileSchema,
  StudyProfileSummarySchema,
  StudyProgressSchema,
  StudyTimeSchema,
  TermSchema,
  UserSchema,
  WorkspaceMetaSchema,
  paginated,
  type RoleCode,
  type User,
} from './schemas';

// --- Auth & account [backend apps/accounts] ---------------------------------------
export interface RegisterInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  role: Extract<RoleCode, 'learner' | 'clinician' | 'educator'>;
  termsAccepted: boolean;
}

export const authApi = {
  login: (input: { email: string; password: string; rememberMe: boolean }) =>
    http.post('/auth/login/', { body: input, schema: AuthResponseSchema, auth: false }),
  register: (input: RegisterInput) =>
    http.post('/auth/register/', { body: input, schema: AuthResponseSchema, auth: false }),
  logout: (refresh: string | null) =>
    http.post('/auth/logout/', { body: { refresh: refresh ?? '' }, schema: DetailSchema }),
  me: () => http.get('/users/me/', { schema: UserSchema }),
  updateMe: (
    patch: Partial<Omit<User, 'id' | 'email' | 'status' | 'roles' | 'createdAt' | 'updatedAt'>>,
  ) => http.patch('/users/me/', { body: patch, schema: UserSchema }),
  deleteMe: () => http.delete('/users/me/'),
  changePassword: (input: { currentPassword: string; newPassword: string }) =>
    http.post('/users/me/change-password/', { body: input, schema: DetailSchema }),
};

export const metaApi = {
  get: () => http.get('/meta/', { schema: WorkspaceMetaSchema, auth: false }),
};

// --- Catalogue & manifest [backend apps/anatomy, apps/assets] ------------------------
export interface StructureFilters {
  search?: string;
  system?: string;
  parent?: string;
  bodyRegion?: string;
  pageSize?: number;
}

export const anatomyApi = {
  systems: () =>
    http.get('/anatomy/systems/', {
      schema: paginated(AnatomySystemSchema),
      query: { pageSize: 100 },
    }),
  structures: (filters: StructureFilters, signal?: AbortSignal) =>
    http.get('/anatomy/structures/', {
      schema: paginated(AnatomyStructureSummarySchema),
      query: { ...filters },
      signal,
    }),
  structure: (id: string, model?: { modelId: string; modelVersion: string }) =>
    http.get(`/anatomy/structures/${encodeURIComponent(id)}/`, {
      schema: AnatomyStructureDetailSchema,
      query: { ...model },
    }),
  tree: () => http.get('/anatomy/tree/', { schema: AnatomyTreeSchema }),
  /** [proposed] organ glossary for the Learn page. */
  terms: (structureId: string) =>
    http.get('/anatomy/terms/', { schema: z.array(TermSchema), query: { structure: structureId } }),
};

export const modelApi = {
  manifest: (modelId: string, version?: string) =>
    http.get(`/models/${encodeURIComponent(modelId)}/manifest/`, {
      schema: ModelManifestSchema,
      query: { version },
    }),
};

// --- Organ study [SRS §8.3] ------------------------------------------------------------
export const studyApi = {
  profiles: (filters: { structure?: string; system?: string } = {}) =>
    http.get('/study-profiles/', {
      schema: paginated(StudyProfileSummarySchema),
      query: { ...filters, pageSize: 100 },
    }),
  profile: (id: string) =>
    http.get(`/study-profiles/${encodeURIComponent(id)}/`, { schema: StudyProfileSchema }),
  tours: (filters: { structure?: string } = {}) =>
    http.get('/tours/', {
      schema: paginated(GuidedTourSummarySchema),
      query: { ...filters, pageSize: 100 },
    }),
  tour: (id: string) => http.get(`/tours/${encodeURIComponent(id)}/`, { schema: GuidedTourSchema }),
  /** [proposed] Learn page catalogue. */
  resources: () =>
    http.get('/learning-resources/', {
      schema: paginated(LearningResourceSchema),
      query: { pageSize: 100 },
    }),
};

// --- Current user's private study data [SRS §8.3] — always /users/me, never a user ID --
export const meApi = {
  progress: () =>
    http.get('/users/me/study-progress/', {
      schema: paginated(StudyProgressSchema),
      query: { pageSize: 100 },
    }),
  saveProgress: (
    profileId: string,
    input: { profileVersion: number; reviewedSectionIds: string[] },
  ) =>
    http.put(`/users/me/study-progress/${encodeURIComponent(profileId)}/`, {
      body: input,
      schema: StudyProgressSchema,
    }),
  bookmarks: () =>
    http.get('/users/me/bookmarks/', {
      schema: paginated(BookmarkSchema),
      query: { pageSize: 100 },
    }),
  addBookmark: (structureId: string) =>
    http.post('/users/me/bookmarks/', { body: { structureId }, schema: BookmarkSchema }),
  removeBookmark: (bookmarkId: string) =>
    http.delete(`/users/me/bookmarks/${encodeURIComponent(bookmarkId)}/`),
  notes: () =>
    http.get('/users/me/notes/', { schema: paginated(StudyNoteSchema), query: { pageSize: 100 } }),
  createNote: (input: { structureId: string; text: string }) =>
    http.post('/users/me/notes/', { body: input, schema: StudyNoteSchema }),
  updateNote: (id: string, text: string) =>
    http.patch(`/users/me/notes/${encodeURIComponent(id)}/`, {
      body: { text },
      schema: StudyNoteSchema,
    }),
  deleteNote: (id: string) => http.delete(`/users/me/notes/${encodeURIComponent(id)}/`),
  /** [proposed] */
  activity: () =>
    http.get('/users/me/activity/', { schema: paginated(ActivitySchema), query: { pageSize: 50 } }),
  clearActivity: () => http.delete('/users/me/activity/'),
  studyTime: () =>
    http.get('/users/me/study-time/', { schema: StudyTimeSchema, query: { range: 'week' } }),
  recommendations: () =>
    http.get('/users/me/recommendations/', { schema: z.array(RecommendationSchema) }),
};

// --- Surgical Simulation [SRS v2.1 SIM-007] -------------------------------------------
export interface SimulationRunCreateInput {
  procedureId: string;
  configVersion: string;
  caseSeverity: 'uncomplicated' | 'gangrenous' | 'perforated';
  inputMode: 'mouse' | 'webcam';
  durationSeconds: number;
  completedSteps: number;
  totalSteps: number;
  /** Steps performed by the assist button (earn no credit). */
  assistedSteps: number;
  stepsInOrder: boolean;
  antibioticGiven: boolean;
  estimatedBloodLossMl: number;
  peakAtlsClass: 1 | 2 | 3 | 4;
  finalSimulatedStatus: 'stable' | 'compensating' | 'shock' | 'critical';
  scenarioOutcome: 'uncomplicated_completion' | 'complication_flag' | 'critical_event';
  overallScore: number;
  subscores: {
    safety: number;
    procedure: number;
    efficiency: number;
    /** null = not measured (no hand/pointer movement was tracked). */
    dexterity: number | null;
    outcome: number;
  };
  motionMetrics: Record<string, unknown>;
  criticalErrors: Record<string, unknown>[];
  vitalsSummary: Record<string, unknown>;
}

export const simulationApi = {
  benchmarks: (procedureId = 'open-appendectomy') =>
    http.get('/simulation/benchmarks/', {
      schema: SimulationBenchmarkResponseSchema,
      query: { procedureId },
    }),
  runs: (procedureId = 'open-appendectomy') =>
    http.get('/users/me/simulation-runs/', {
      schema: paginated(SimulationRunSchema),
      query: { procedureId, pageSize: 20 },
    }),
  saveRun: (input: SimulationRunCreateInput) =>
    http.post('/users/me/simulation-runs/', { body: input, schema: SimulationRunSchema }),
  deleteRun: (runId: string) =>
    http.delete(`/users/me/simulation-runs/${encodeURIComponent(runId)}/`),
};
