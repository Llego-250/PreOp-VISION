import anchorsRaw from './appendectomyAnchors.json';
import type { OrganId } from './procedureRules';

export type CaseSeverity = 'uncomplicated' | 'gangrenous' | 'perforated';
export type InputMode = 'mouse' | 'webcam';
export type PatientStatus = 'stable' | 'compensating' | 'shock' | 'critical';
export type ScenarioOutcome = 'uncomplicated_completion' | 'complication_flag' | 'critical_event';

export type InstrumentId =
  | 'scalpel'
  | 'forceps'
  | 'scissors'
  | 'clamp'
  | 'retractor'
  | 'ligature'
  | 'needle_holder'
  | 'gauze';

export interface InstrumentSpec {
  id: InstrumentId;
  name: string;
  shortLabel: string;
  hotkey: string;
  role: string;
  /** Whether the 3D tool has hinged jaws/blades that animate on squeeze/click. */
  hinged: boolean;
}

export interface ProcedureStepSpec {
  id: string;
  index: number;
  title: string;
  shortTitle: string;
  recommendedTools: InstrumentId[];
  targetHint: string;
  clinicalTip: string;
  actionLabel: string;
}

export interface AppendectomyAnchors {
  version: string;
  assetUri: string;
  totalTriangles: number;
  anchors: {
    skinCenter: [number, number, number];
    appendixBase: [number, number, number];
    appendixTip: [number, number, number];
    appendixCutPlane: [number, number, number];
    appendixLengthM: number;
    mesoappendixClamp: [number, number, number];
    arteryLigation: [number, number, number];
    cecumCenter: [number, number, number];
    ileumCenter: [number, number, number];
  };
  wallLayers: string[];
  deepOrgans: string[];
}

export const APPENDECTOMY_ANCHORS = anchorsRaw as unknown as AppendectomyAnchors;

export const CONFIG_VERSION = '1.0.0';

export const EDUCATIONAL_DISCLAIMER =
  'Educational simulation on a generic anatomical model. Scores and simulated vitals reflect performance inside this training scenario only. Nothing on this screen predicts the outcome of any real patient or may be used for clinical decisions.';

export const INSTRUMENTS: readonly InstrumentSpec[] = [
  {
    id: 'scalpel',
    name: '#10 Scalpel',
    shortLabel: 'Scalpel',
    hotkey: '1',
    role: 'Incise skin at McBurney’s point, external oblique aponeurosis, peritoneum, and appendix base.',
    hinged: false,
  },
  {
    id: 'forceps',
    name: 'Tissue Forceps',
    shortLabel: 'Forceps',
    hotkey: '2',
    role: 'Lift peritoneum safely before incision and deliver the appendix tip into the wound.',
    hinged: true,
  },
  {
    id: 'retractor',
    name: 'Army-Navy Retractor',
    shortLabel: 'Retractor',
    hotkey: '3',
    role: 'Retract abdominal wall layers to expose the cecum and appendix clearly.',
    hinged: false,
  },
  {
    id: 'clamp',
    name: 'Kelly Haemostat',
    shortLabel: 'Clamp',
    hotkey: '4',
    role: 'Clamp the mesoappendix or control an active bleed from the appendicular artery.',
    hinged: true,
  },
  {
    id: 'scissors',
    name: 'Metzenbaum Scissors',
    shortLabel: 'Scissors',
    hotkey: '5',
    role: 'Split internal oblique/transversus along muscle fibres and divide clamped mesoappendix.',
    hinged: true,
  },
  {
    id: 'ligature',
    name: 'Suture Ligature',
    shortLabel: 'Ligature',
    hotkey: '6',
    role: 'Tie off the appendicular artery and perform simple ligation at the appendix base.',
    hinged: false,
  },
  {
    id: 'needle_holder',
    name: 'Needle Holder + Suture',
    shortLabel: 'Suture',
    hotkey: '7',
    role: 'Close abdominal wall layers and place skin closure stitches.',
    hinged: true,
  },
  {
    id: 'gauze',
    name: 'Surgical Gauze',
    shortLabel: 'Gauze',
    hotkey: '8',
    role: 'Blot pooled blood from the wound bed and apply temporary pressure to slow oozing.',
    hinged: false,
  },
] as const;

export const PROCEDURE_STEPS: readonly ProcedureStepSpec[] = [
  {
    id: 'skin_incision',
    index: 0,
    title: 'Skin Incision (McBurney’s Point)',
    shortTitle: 'Skin incision',
    recommendedTools: ['scalpel'],
    targetHint: 'Drag the #10 Scalpel along the dashed oblique line on the skin.',
    clinicalTip: 'McBurney’s point lies one-third of the way from the right ASIS to the umbilicus.',
    actionLabel: 'Complete skin incision',
  },
  {
    id: 'open_wall_layers',
    index: 1,
    title: 'Open Abdominal Wall Layers',
    shortTitle: 'Wall layers',
    recommendedTools: ['scalpel', 'scissors', 'forceps'],
    targetHint:
      'Incise Camper’s fat → External oblique aponeurosis along fibres → split muscle → lift & incise peritoneum.',
    clinicalTip:
      'Gridiron approach splits external oblique, internal oblique, and transversus along fibre planes to reduce hernia risk.',
    actionLabel: 'Open next wall layer',
  },
  {
    id: 'retract_wound',
    index: 2,
    title: 'Retract Wound Edges',
    shortTitle: 'Retract',
    recommendedTools: ['retractor'],
    targetHint: 'Select the Army-Navy Retractor and drag/click across the wound edge to widen exposure.',
    clinicalTip: 'Steady retraction reveals the cecum, taeniae coli, and right iliac fossa.',
    actionLabel: 'Apply retraction',
  },
  {
    id: 'deliver_appendix',
    index: 3,
    title: 'Deliver the Appendix',
    shortTitle: 'Deliver appendix',
    recommendedTools: ['forceps'],
    targetHint: 'Use Tissue Forceps to grasp the appendix tip and bring it into the operative window.',
    clinicalTip: 'Follow the taeniae coli down the cecum to locate the base of the appendix safely.',
    actionLabel: 'Deliver appendix tip',
  },
  {
    id: 'clamp_divide_mesoappendix',
    index: 4,
    title: 'Clamp & Divide Mesoappendix',
    shortTitle: 'Mesoappendix',
    recommendedTools: ['clamp', 'scissors'],
    targetHint: 'Apply Kelly Haemostat to the yellow mesoappendix first, then divide it with Metzenbaum Scissors.',
    clinicalTip: 'Dividing the mesoappendix before clamping risks brisk mesenteric oozing.',
    actionLabel: 'Clamp / divide mesoappendix',
  },
  {
    id: 'ligate_artery',
    index: 5,
    title: 'Ligate Appendicular Artery',
    shortTitle: 'Ligate artery',
    recommendedTools: ['ligature', 'clamp'],
    targetHint: 'Select Suture Ligature and tie off the red appendicular artery cleanly (or clamp first if bleeding!).',
    clinicalTip:
      'Cutting the appendicular artery before ligation triggers active haemorrhage (~180 mL/min simulated) requiring immediate clamp + tie.',
    actionLabel: 'Ligate appendicular artery',
  },
  {
    id: 'ligate_excise_base',
    index: 6,
    title: 'Ligate Base & Excise Appendix',
    shortTitle: 'Excise appendix',
    recommendedTools: ['ligature', 'scalpel', 'scissors'],
    targetHint: 'Place a simple ligature at the appendix base, then divide distally with Scalpel or Scissors to remove the specimen.',
    clinicalTip: 'WSES 2020 Statement 4.11 (Grade 1A): simple ligation is recommended over stump inversion.',
    actionLabel: 'Ligate base / excise specimen',
  },
  {
    id: 'close_layers',
    index: 7,
    title: 'Close Abdominal Wall & Skin',
    shortTitle: 'Close wound',
    recommendedTools: ['needle_holder'],
    targetHint: 'Use Needle Holder + Suture along the wound to close deep layers and place skin stitches.',
    clinicalTip: 'Verify haemostasis (no active bleeding) before final skin closure.',
    actionLabel: 'Place closure sutures',
  },
] as const;

/** Abdominal wall layers from superficial (index 0) to deep, as named in the field asset. */
export const WALL_LAYER_LABELS: readonly string[] = [
  'Skin',
  'Subcutaneous fat',
  'External oblique aponeurosis',
  'Internal oblique & transversus',
  'Peritoneum',
];

/** Deep structures a trainee can operate on (keyboard targets and webcam proximity). */
export const ORGAN_TARGETS = [
  { organ: 'appendix', label: 'Appendix', anchor: 'appendixTip' },
  { organ: 'mesoappendix', label: 'Mesoappendix', anchor: 'mesoappendixClamp' },
  { organ: 'appendicular_artery', label: 'Appendicular artery', anchor: 'arteryLigation' },
  { organ: 'cecum', label: 'Cecum', anchor: 'cecumCenter' },
  { organ: 'terminal_ileum', label: 'Terminal ileum', anchor: 'ileumCenter' },
] as const satisfies readonly {
  organ: OrganId;
  label: string;
  anchor: keyof AppendectomyAnchors['anchors'];
}[];

export const WSES_2020_CONTEXT = {
  citation: 'WSES Jerusalem Guidelines 2020 Update (Di Saverio et al., World J Emerg Surg 2020;15:27)',
  overallOpenComplicationPct: 11.1,
  overallLaparoscopicComplicationPct: 8.7,
  mortalityBySeverity: {
    uncomplicated: '<0.1% (acute non-gangrenous appendicitis)',
    gangrenous: '~0.6% (gangrenous appendicitis)',
    perforated: '~5% (perforated appendicitis)',
  } as Record<CaseSeverity, string>,
  stumpLeakRate:
    '~0.5–1.0% (rare but serious; simple ligation recommended over stump inversion, Statement 4.11 Grade 1A)',
  antibioticGuidance:
    'A single pre-operative broad-spectrum dose 0–60 min before incision reduces wound infection and intra-abdominal abscess (Statement 7.1).',
  separationNotice:
    'These are published averages across real patient populations and do NOT describe or predict your simulated run.',
} as const;

export const CASE_SEVERITY_INFO: Record<
  CaseSeverity,
  { label: string; badge: string; tint: string; swellScale: number; description: string }
> = {
  uncomplicated: {
    label: 'Uncomplicated Acute Appendicitis',
    badge: 'Standard',
    tint: '#c95354',
    swellScale: 1.0,
    description: 'Mildly inflamed, intact vermiform appendix with clear tissue planes.',
  },
  gangrenous: {
    label: 'Gangrenous Appendicitis',
    badge: 'Elevated Risk',
    tint: '#873342',
    swellScale: 1.15,
    description: 'Friable dark-plum appendix wall; extra care needed to avoid cecal or base injury.',
  },
  perforated: {
    label: 'Perforated Appendicitis',
    badge: 'Complex',
    tint: '#782936',
    swellScale: 1.25,
    description: 'Swollen appendix with peritoneal contamination risk; pre-op antibiotics and gentle handling emphasized.',
  },
};

export const DEFAULT_REFERENCE_BENCHMARK = {
  source: 'PreOp Vision seeded instructor reference profile (v1.0)',
  overallScore: 90,
  durationSeconds: 180,
  pathLengthM: 2.4,
  movementCount: 32,
  maxBloodLossMl: 65,
  criticalErrors: 0,
};
