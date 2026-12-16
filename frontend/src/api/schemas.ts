/**
 * Runtime-validated API contracts (camelCase after the HTTP boundary).
 *
 * Shapes marked [backend] mirror serializers that exist in /backend today.
 * Shapes marked [SRS §8.3] follow the SRS contract for apps the backend has not
 * built yet (study profiles, tours, progress, bookmarks, notes).
 * Shapes marked [proposed] back UI in the accepted mockups that the SRS does not
 * define yet; they are listed in frontend/README.md for backend follow-up.
 */
import { z } from 'zod';

const isoDate = z.string();
const nullableString = z
  .string()
  .nullable()
  .optional()
  .transform((v) => v ?? null);

export const paginated = <T extends z.ZodType>(item: T) =>
  z.object({
    count: z.number(),
    next: z.string().nullable(),
    previous: z.string().nullable(),
    results: z.array(item),
  });
export type Paginated<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

// --- Accounts [backend] ----------------------------------------------------------
export const RoleCode = z.enum([
  'learner',
  'clinician',
  'educator',
  'content_admin',
  'system_admin',
]);
export type RoleCode = z.infer<typeof RoleCode>;
export const LearnerLevel = z.enum(['beginner', 'intermediate', 'advanced']);
export type LearnerLevel = z.infer<typeof LearnerLevel>;

export const UserSchema = z.object({
  id: z.string(),
  email: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  displayName: z.string().default(''),
  institution: z.string().default(''),
  status: z.string(),
  roles: z.array(z.string()),
  learnerLevelPreference: z.string().default('intermediate'),
  defaultViewPreference: z.string().default('anterior_full_body'),
  showCoverageInTree: z.boolean().default(true),
  reduceMotion: z.boolean().default(false),
  notifyContentUpdates: z.boolean().default(true),
  createdAt: isoDate,
  updatedAt: isoDate,
});
export type User = z.infer<typeof UserSchema>;

export const AuthResponseSchema = z.object({
  user: UserSchema,
  tokens: z.object({ access: z.string(), refresh: z.string() }),
});
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

export const DetailSchema = z.object({ detail: z.string() });

export const WorkspaceMetaSchema = z.object({
  product: z.string(),
  educationalUseNotice: z.string(),
  missingContentFallback: z.string(),
  piiNoteWarning: z.string(),
  guestAccessEnabled: z.boolean(),
  maxNoteLength: z.number(),
  /** [proposed] shown as "Content v2.1" in footers. */
  contentSetVersion: z.string().optional(),
});
export type WorkspaceMeta = z.infer<typeof WorkspaceMetaSchema>;

// --- Anatomy catalogue [backend] -----------------------------------------------
export const AnatomySystemSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().default(''),
  displayOrder: z.number(),
  publicationStatus: z.string(),
  publishedStructureCount: z.number().default(0),
});
export type AnatomySystem = z.infer<typeof AnatomySystemSchema>;

export const AnatomyStructureSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  systemId: z.string(),
  systemName: z.string(),
  parentId: nullableString,
  bodyRegion: z.string().default(''),
  structureGroup: z.string().default(''),
  synonyms: z.array(z.string()).default([]),
  reviewState: z.string(),
  version: z.number(),
  clinicalReviewer: nullableString,
  reviewDate: nullableString,
  hasPublishedStudyProfile: z.boolean().default(false),
});
export type AnatomyStructureSummary = z.infer<typeof AnatomyStructureSummarySchema>;

export const RelationType = z.enum([
  'anterior_to',
  'posterior_to',
  'superior_to',
  'inferior_to',
  'medial_to',
  'lateral_to',
  'supplies',
  'drains_to',
  'innervates',
  'part_of',
  'adjacent_to',
]);
export type RelationType = z.infer<typeof RelationType>;

export const AnatomyStructureDetailSchema = AnatomyStructureSummarySchema.extend({
  description: z.string(),
  location: z.string(),
  function: z.string(),
  relatedStructures: z.array(
    z.object({
      id: z.string(),
      relationType: RelationType,
      targetId: z.string(),
      targetName: z.string(),
      notes: z.string().default(''),
    }),
  ),
  incomingRelations: z.array(
    z.object({
      id: z.string(),
      relationType: RelationType,
      sourceId: z.string(),
      sourceName: z.string(),
      notes: z.string().default(''),
    }),
  ),
  children: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      slug: z.string(),
      bodyRegion: z.string(),
      structureGroup: z.string(),
      version: z.number(),
    }),
  ),
  educationalUseNotice: z.string(),
});
export type AnatomyStructureDetail = z.infer<typeof AnatomyStructureDetailSchema>;

export interface TreeNode {
  id: string;
  name: string;
  slug: string;
  bodyRegion: string;
  structureGroup: string;
  version: number;
  children: TreeNode[];
}
const TreeNodeSchema: z.ZodType<TreeNode> = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  bodyRegion: z.string(),
  structureGroup: z.string(),
  version: z.number(),
  get children() {
    return z.array(TreeNodeSchema);
  },
});
export const AnatomyTreeSchema = z.object({
  systems: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      description: z.string().default(''),
      displayOrder: z.number(),
      structures: z.array(TreeNodeSchema),
    }),
  ),
});
export type AnatomyTree = z.infer<typeof AnatomyTreeSchema>;

// --- Model manifest [backend] build_manifest_document() --------------------------
export const CapabilityKey = z.enum([
  'selectable',
  'highlightable',
  'hideable',
  'isolatable',
  'opacityAdjustable',
]);
export type CapabilityKey = z.infer<typeof CapabilityKey>;
const vec3 = z.tuple([z.number(), z.number(), z.number()]);
export type Vec3 = z.infer<typeof vec3>;

export const ManifestComponentSchema = z.object({
  anatomyId: z.string(),
  displayName: z.string(),
  sceneNodeIds: z.array(z.string()),
  meshIds: z.array(z.string()),
  laterality: z.string().default('midline'),
  anatomicalSystem: z.string(),
  region: z.string().default(''),
  parentAnatomyId: nullableString,
  capabilities: z.object({
    selectable: z.boolean(),
    highlightable: z.boolean(),
    hideable: z.boolean(),
    isolatable: z.boolean(),
    opacityAdjustable: z.boolean(),
    layerMembership: z.array(z.string()).default([]),
  }),
  disabledReasons: z.record(z.string(), z.string()).default({}),
  validationStatus: z.string(),
});
export type ManifestComponent = z.infer<typeof ManifestComponentSchema>;

export const CameraSchema = z.object({
  position: vec3,
  target: vec3,
  fov: z.number().optional(),
  near: z.number().optional(),
  far: z.number().optional(),
});
export type CameraConfig = z.infer<typeof CameraSchema>;

export const ModelManifestSchema = z.object({
  modelId: z.string(),
  modelVersion: z.string(),
  displayName: z.string(),
  anatomicalScope: z.string().default(''),
  assetUri: z.string(),
  publishedFormat: z.string().default('glb'),
  fileSize: z.number(),
  checksum: z.string().default(''),
  isFusedMesh: z.boolean(),
  unitsAndScale: z.record(z.string(), z.unknown()).default({}),
  coordinateSystem: z.record(z.string(), z.unknown()).default({}),
  defaultCamera: CameraSchema,
  components: z.array(ManifestComponentSchema),
  capabilities: z.record(z.string(), z.boolean()).default({}),
  visibilityGroups: z.array(
    z.object({
      name: z.string(),
      componentIds: z.array(z.string()),
      dependencyRules: z.unknown().optional(),
    }),
  ),
  bounds: z.object({ min: vec3, max: vec3 }).partial().default({}),
  licenseAndProvenance: z.record(z.string(), z.unknown()).default({}),
  reviewStatus: z.record(z.string(), z.unknown()).default({}),
});
export type ModelManifest = z.infer<typeof ModelManifestSchema>;

// --- Organ study [SRS §6, §8.3] ---------------------------------------------------
const SECTION_TYPE_ALIASES: Record<string, string> = {
  location_and_surface_anatomy: 'location',
  parts_and_subdivisions: 'parts',
  anatomical_variations: 'variations',
  surgical_anatomy_notes: 'surgical_anatomy',
  key_facts_summary: 'key_facts',
};

const SectionTypeEnum = z.enum([
  'overview',
  'location',
  'parts',
  'relations',
  'arterial_supply',
  'venous_drainage',
  'lymphatic_drainage',
  'innervation',
  'function',
  'variations',
  'surgical_anatomy',
  'key_facts',
  'references',
]);

export const SectionType = z.preprocess(
  (value) => (typeof value === 'string' ? (SECTION_TYPE_ALIASES[value] ?? value) : value),
  SectionTypeEnum,
);
export type SectionType = z.infer<typeof SectionTypeEnum>;

export const SegmentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), text: z.string() }),
  z.object({ type: z.literal('structure'), anatomyId: z.string(), label: z.string() }),
]);
export type Segment = z.infer<typeof SegmentSchema>;

export interface BranchNode {
  anatomyId: string | null;
  label: string;
  children: BranchNode[];
}
const BranchNodeSchema: z.ZodType<BranchNode> = z.object({
  anatomyId: z.string().nullable(),
  label: z.string(),
  get children() {
    return z.array(BranchNodeSchema);
  },
});

export const BlockSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('paragraph'), segments: z.array(SegmentSchema) }),
  z.object({ type: z.literal('list'), items: z.array(z.array(SegmentSchema)) }),
  z.object({ type: z.literal('branching'), title: z.string(), nodes: z.array(BranchNodeSchema) }),
  z.object({
    type: z.literal('callouts'),
    items: z.array(z.object({ title: z.string(), segments: z.array(SegmentSchema) })),
  }),
  z.object({
    type: z.literal('facts'),
    items: z.array(z.object({ label: z.string(), value: z.string() })),
  }),
]);
export type Block = z.infer<typeof BlockSchema>;

export const ReferenceSchema = z.object({
  citation: z.string(),
  edition: z.string().default(''),
  accessedAt: z.string().default(''),
});
export type Reference = z.infer<typeof ReferenceSchema>;

export const StudySectionSchema = z.object({
  id: z.string(),
  sectionType: SectionType,
  order: z.number(),
  title: z.string(),
  /** 'not_provided' renders the FR-012 fallback; nothing is inferred. */
  status: z.enum(['approved', 'not_provided']),
  blocks: z.array(BlockSchema).default([]),
  linkedStructureIds: z.array(z.string()).default([]),
  viewPresetId: z.string().nullable().default(null),
  references: z.array(ReferenceSchema).default([]),
});
export type StudySection = z.infer<typeof StudySectionSchema>;

export const ViewPresetSchema = z.object({
  id: z.string(),
  name: z.string(),
  modelId: z.string(),
  modelVersion: z.string(),
  camera: CameraSchema,
  /** null = keep every component visible. */
  visibleIds: z.array(z.string()).nullable().default(null),
  isolatedGroup: z.string().nullable().default(null),
  opacity: z.array(z.object({ anatomyId: z.string(), opacity: z.number() })).default([]),
  selectedId: z.string().nullable().default(null),
});
export type ViewPreset = z.infer<typeof ViewPresetSchema>;

export const StudyLayerSchema = z.object({
  label: z.string(),
  /** Manifest visibility-group name; null = not separately addressable in this model version. */
  groupName: z.string().nullable(),
  color: z.string(),
});
export type StudyLayer = z.infer<typeof StudyLayerSchema>;

export const StudyProfileSummarySchema = z.object({
  id: z.string(),
  structureId: z.string(),
  structureName: z.string(),
  systemId: z.string(),
  systemName: z.string(),
  title: z.string(),
  version: z.number(),
  contentVersion: z.string(),
  modelId: z.string(),
  modelVersion: z.string(),
  learnerLevel: LearnerLevel,
  estimatedMinutes: z.number(),
  sectionCount: z.number(),
  clinicalReviewer: z.string(),
  reviewDate: z.string(),
});
export type StudyProfileSummary = z.infer<typeof StudyProfileSummarySchema>;

export const StudyProfileSchema = StudyProfileSummarySchema.extend({
  subtitle: z.string(),
  overview: z.object({
    functions: z.array(z.object({ title: z.string(), text: z.string() })),
    location: z.object({ text: z.string(), regionLabel: z.string() }),
    highlight: z
      .object({
        title: z.string(),
        items: z.array(
          z.object({
            value: z.string(),
            label: z.string(),
            tone: z.enum(['default', 'accent']).default('default'),
          }),
        ),
      })
      .nullable()
      .default(null),
  }),
  sections: z.array(StudySectionSchema),
  surroundings: z.array(z.object({ aspect: z.string(), text: z.string() })).default([]),
  layers: z.array(StudyLayerSchema).default([]),
  hotspotIds: z.array(z.string()).default([]),
  presets: z.array(ViewPresetSchema).default([]),
  tourIds: z.array(z.string()).default([]),
  educationalUseNotice: z.string(),
});
export type StudyProfile = z.infer<typeof StudyProfileSchema>;

export const TourStepSchema = z.object({
  order: z.number(),
  title: z.string(),
  text: z.string(),
  targetIds: z.array(z.string()),
  viewPresetId: z.string().nullable().default(null),
});
export type TourStep = z.infer<typeof TourStepSchema>;

export const GuidedTourSummarySchema = z.object({
  id: z.string(),
  profileId: z.string(),
  structureId: z.string(),
  title: z.string(),
  headline: z.string(),
  description: z.string(),
  version: z.number(),
  modelId: z.string(),
  modelVersion: z.string(),
  estimatedMinutes: z.number(),
  stepCount: z.number(),
});
export type GuidedTourSummary = z.infer<typeof GuidedTourSummarySchema>;

export const GuidedTourSchema = GuidedTourSummarySchema.extend({
  steps: z.array(TourStepSchema),
  presets: z.array(ViewPresetSchema).default([]),
});
export type GuidedTour = z.infer<typeof GuidedTourSchema>;

// --- /users/me [SRS §8.3] -----------------------------------------------------------
export const StudyProgressSchema = z.object({
  profileId: z.string(),
  profileVersion: z.number(),
  latestProfileVersion: z.number(),
  structureId: z.string(),
  structureName: z.string(),
  systemId: z.string(),
  systemName: z.string(),
  reviewedSectionIds: z.array(z.string()),
  reviewed: z.number(),
  total: z.number(),
  percent: z.number(),
  lastOpenedAt: z.string().nullable(),
});
export type StudyProgress = z.infer<typeof StudyProgressSchema>;

export const BookmarkSchema = z.object({
  id: z.string(),
  structureId: z.string(),
  structureName: z.string(),
  systemId: z.string(),
  systemName: z.string(),
  createdAt: z.string(),
});
export type Bookmark = z.infer<typeof BookmarkSchema>;

export const StudyNoteSchema = z.object({
  id: z.string(),
  structureId: z.string(),
  structureName: z.string(),
  text: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type StudyNote = z.infer<typeof StudyNoteSchema>;

// --- [proposed] activity, study time, recommendations, learning resources --------
export const ActivityKind = z.enum(['studied', 'tour', 'viewed', 'searched', 'completed_profile']);
export const ActivitySchema = z.object({
  id: z.string(),
  kind: ActivityKind,
  title: z.string(),
  detail: z.string(),
  occurredAt: z.string(),
  /** Where "Revisit" goes. */
  target: z.object({
    type: z.enum(['structure', 'profile_section', 'tour', 'search']),
    id: z.string(),
    sectionId: z.string().nullable().default(null),
  }),
});
export type Activity = z.infer<typeof ActivitySchema>;

export const StudyTimeSchema = z.object({
  totalMinutes: z.number(),
  organCount: z.number(),
  days: z.array(z.object({ date: z.string(), minutes: z.number() })),
});
export type StudyTime = z.infer<typeof StudyTimeSchema>;

export const RecommendationSchema = z.object({
  id: z.string(),
  kind: z.enum(['profile', 'tour']),
  targetId: z.string(),
  structureId: z.string(),
  title: z.string(),
  meta: z.string(),
});
export type Recommendation = z.infer<typeof RecommendationSchema>;

export const LearningResourceSchema = z.object({
  id: z.string(),
  kind: z.enum(['study_guide', 'guided_tour', 'diagram']),
  title: z.string(),
  meta: z.string(),
  structureId: z.string(),
  profileId: z.string().nullable().default(null),
  tourId: z.string().nullable().default(null),
  presetId: z.string().nullable().default(null),
});
export type LearningResource = z.infer<typeof LearningResourceSchema>;

export const TermSchema = z.object({
  term: z.string(),
  definition: z.string(),
  structureId: z.string(),
});
export type Term = z.infer<typeof TermSchema>;

// --- Surgical Simulation [SRS v2.1 SIM-007] ----------------------------------------
export const SimulationSubscoresSchema = z.object({
  safety: z.number().min(0).max(100),
  procedure: z.number().min(0).max(100),
  efficiency: z.number().min(0).max(100),
  dexterity: z.number().min(0).max(100).nullable(),
  outcome: z.number().min(0).max(100),
});

export const SimulationRunSchema = z.object({
  id: z.string(),
  procedureId: z.string(),
  configVersion: z.string(),
  caseSeverity: z.enum(['uncomplicated', 'gangrenous', 'perforated']),
  inputMode: z.enum(['mouse', 'webcam']),
  durationSeconds: z.number(),
  completedSteps: z.number(),
  totalSteps: z.number(),
  assistedSteps: z.number(),
  stepsInOrder: z.boolean(),
  antibioticGiven: z.boolean(),
  estimatedBloodLossMl: z.number(),
  peakAtlsClass: z.number(),
  finalSimulatedStatus: z.enum(['stable', 'compensating', 'shock', 'critical']),
  scenarioOutcome: z.enum(['uncomplicated_completion', 'complication_flag', 'critical_event']),
  overallScore: z.number(),
  subscores: SimulationSubscoresSchema,
  motionMetrics: z.record(z.string(), z.unknown()),
  criticalErrors: z.array(z.record(z.string(), z.unknown())),
  vitalsSummary: z.record(z.string(), z.unknown()),
  isReferenceRun: z.boolean(),
  createdAt: z.string(),
});
export type SimulationRun = z.infer<typeof SimulationRunSchema>;

export const SimulationBenchmarkResponseSchema = z.object({
  procedureId: z.string(),
  configVersion: z.string(),
  referenceRunCount: z.number(),
  benchmark: z.object({
    source: z.string(),
    overallScore: z.number(),
    durationSeconds: z.number(),
    pathLengthM: z.number(),
    movementCount: z.number(),
    maxBloodLossMl: z.number(),
    criticalErrors: z.number(),
  }),
});
export type SimulationBenchmarkResponse = z.infer<typeof SimulationBenchmarkResponseSchema>;
