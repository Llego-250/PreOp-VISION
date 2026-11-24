/** Mock guided tours (FR-041) — authored, ordered, unscored. DEMO CONTENT. */
import type { GuidedTour, LearningResource, Term, ViewPreset } from '@/api/schemas';
import { MODEL_ID, MODEL_VERSION, liverPresets } from './profiles';

const presetById = new Map(liverPresets.map((p) => [p.id, p]));
const pick = (...ids: string[]): ViewPreset[] =>
  ids.map((id) => presetById.get(id)).filter((p): p is ViewPreset => Boolean(p));

const kidneyPresets: ViewPreset[] = [
  {
    id: 'kidney-anterior',
    name: 'Kidneys anterior',
    modelId: MODEL_ID,
    modelVersion: MODEL_VERSION,
    camera: { position: [0, 1.06, 0.6], target: [0, 1.04, -0.06] },
    visibleIds: ['kidney-right', 'kidney-left', 'aorta', 'inferior-vena-cava', 'urinary-bladder'],
    isolatedGroup: null,
    opacity: [],
    selectedId: 'kidney-right',
  },
  {
    id: 'kidney-hilum',
    name: 'Renal hilum',
    modelId: MODEL_ID,
    modelVersion: MODEL_VERSION,
    camera: { position: [0.18, 1.05, 0.25], target: [-0.06, 1.035, -0.06] },
    visibleIds: ['kidney-right', 'inferior-vena-cava', 'aorta', 'liver-right-lobe'],
    isolatedGroup: null,
    opacity: [{ anatomyId: 'liver-right-lobe', opacity: 0.2 }],
    selectedId: 'kidney-right',
  },
];

const pancreasPresets: ViewPreset[] = [
  {
    id: 'pancreas-anterior',
    name: 'Pancreas and duodenum',
    modelId: MODEL_ID,
    modelVersion: MODEL_VERSION,
    camera: { position: [0.03, 1.08, 0.42], target: [0.03, 1.04, 0.0] },
    visibleIds: [
      'pancreas',
      'duodenum',
      'hepatic-portal-vein',
      'common-bile-duct',
      'coeliac-trunk',
      'aorta',
      'stomach',
    ],
    isolatedGroup: null,
    opacity: [{ anatomyId: 'stomach', opacity: 0.25 }],
    selectedId: 'pancreas',
  },
];

export const tours: GuidedTour[] = [
  {
    id: 'tour-liver',
    profileId: 'prof-liver',
    structureId: 'liver',
    title: 'Hepatobiliary walkthrough',
    headline: 'The liver, from surface to porta hepatis',
    description:
      'Surface landmarks → lobes → relations → vessels → nerves. Eight steps, exit at any time.',
    version: 2,
    modelId: MODEL_ID,
    modelVersion: MODEL_VERSION,
    estimatedMinutes: 15,
    stepCount: 8,
    presets: pick(
      'liver-anterior',
      'liver-visceral',
      'liver-portal-triad',
      'liver-arteries',
      'liver-hepatic-veins',
      'liver-biliary',
    ),
    steps: [
      {
        order: 1,
        title: 'Surface landmarks',
        text: 'Start with the diaphragmatic surface: a large right lobe and a smaller, flatter left lobe beneath the diaphragm.',
        targetIds: ['liver-right-lobe', 'liver-left-lobe'],
        viewPresetId: 'liver-anterior',
      },
      {
        order: 2,
        title: 'Lobes on the visceral surface',
        text: 'Turn to the visceral surface to find the caudate lobe beside the IVC.',
        targetIds: ['liver-caudate-lobe', 'liver-right-lobe', 'liver-left-lobe'],
        viewPresetId: 'liver-visceral',
      },
      {
        order: 3,
        title: 'Falciform ligament',
        text: 'The falciform ligament marks the anatomical boundary between right and left lobes anteriorly.',
        targetIds: ['falciform-ligament'],
        viewPresetId: 'liver-anterior',
      },
      {
        order: 4,
        title: 'Portal triad at the porta hepatis',
        text: 'Portal vein posteriorly, hepatic artery anteromedially and bile duct anterolaterally enter or leave at the porta hepatis.',
        targetIds: ['hepatic-portal-vein', 'hepatic-artery-proper', 'common-bile-duct'],
        viewPresetId: 'liver-portal-triad',
      },
      {
        order: 5,
        title: 'Arterial supply',
        text: 'Follow the coeliac trunk to the common hepatic artery, then the proper hepatic artery and its right and left branches.',
        targetIds: [
          'coeliac-trunk',
          'common-hepatic-artery',
          'hepatic-artery-proper',
          'right-hepatic-artery',
          'left-hepatic-artery',
        ],
        viewPresetId: 'liver-arteries',
      },
      {
        order: 6,
        title: 'Hepatic veins to the IVC',
        text: 'Three hepatic veins drain into the inferior vena cava just below the diaphragm.',
        targetIds: ['hepatic-veins', 'inferior-vena-cava'],
        viewPresetId: 'liver-hepatic-veins',
      },
      {
        order: 7,
        title: 'Biliary tree',
        text: 'The cystic duct joins the common hepatic duct to form the common bile duct.',
        targetIds: ['gallbladder', 'cystic-duct', 'common-hepatic-duct', 'common-bile-duct'],
        viewPresetId: 'liver-biliary',
      },
      {
        order: 8,
        title: 'Innervation',
        text: 'The hepatic plexus follows the hepatic artery. It is described here but is not separately modelled in this asset.',
        targetIds: ['hepatic-plexus'],
        viewPresetId: null,
      },
    ],
  },
  {
    id: 'tour-kidney',
    profileId: 'prof-kidney',
    structureId: 'kidney-right',
    title: 'Kidney and renal hilum',
    headline: 'The kidney, from surface to hilum',
    description: 'Position → relations → hilum. Seven steps, exit at any time.',
    version: 1,
    modelId: MODEL_ID,
    modelVersion: MODEL_VERSION,
    estimatedMinutes: 12,
    stepCount: 7,
    presets: kidneyPresets,
    steps: [
      {
        order: 1,
        title: 'Position',
        text: 'Both kidneys lie retroperitoneally; the right is usually slightly lower.',
        targetIds: ['kidney-right', 'kidney-left'],
        viewPresetId: 'kidney-anterior',
      },
      {
        order: 2,
        title: 'Right kidney',
        text: 'The right kidney sits behind the liver and duodenum.',
        targetIds: ['kidney-right'],
        viewPresetId: 'kidney-anterior',
      },
      {
        order: 3,
        title: 'Great vessels',
        text: 'The aorta and IVC run between the kidneys.',
        targetIds: ['aorta', 'inferior-vena-cava'],
        viewPresetId: 'kidney-anterior',
      },
      {
        order: 4,
        title: 'Renal hilum',
        text: 'At the hilum, from front to back: renal vein, renal artery, renal pelvis.',
        targetIds: ['renal-hilum'],
        viewPresetId: 'kidney-hilum',
      },
      {
        order: 5,
        title: 'Renal artery',
        text: 'Arises from the lateral aorta at about L1–L2.',
        targetIds: ['renal-artery'],
        viewPresetId: 'kidney-hilum',
      },
      {
        order: 6,
        title: 'Relation to the liver',
        text: 'The right kidney lies posterior to the liver.',
        targetIds: ['kidney-right', 'liver-right-lobe'],
        viewPresetId: 'kidney-hilum',
      },
      {
        order: 7,
        title: 'Bladder',
        text: 'Urine passes down the ureters to the bladder in the pelvis.',
        targetIds: ['urinary-bladder'],
        viewPresetId: 'kidney-anterior',
      },
    ],
  },
  {
    id: 'tour-pancreas',
    profileId: 'prof-pancreas',
    structureId: 'pancreas',
    title: 'Pancreas — guided tour',
    headline: 'The pancreas and its neighbours',
    description: 'Head → neck → body → tail → vessels. Nine steps, exit at any time.',
    version: 1,
    modelId: MODEL_ID,
    modelVersion: MODEL_VERSION,
    estimatedMinutes: 14,
    stepCount: 9,
    presets: pancreasPresets,
    steps: [
      {
        order: 1,
        title: 'Overview',
        text: 'The pancreas lies across the posterior abdominal wall.',
        targetIds: ['pancreas'],
        viewPresetId: 'pancreas-anterior',
      },
      {
        order: 2,
        title: 'Head in the duodenal curve',
        text: 'The head sits within the C-shaped duodenum.',
        targetIds: ['pancreas', 'duodenum'],
        viewPresetId: 'pancreas-anterior',
      },
      {
        order: 3,
        title: 'Bile duct',
        text: 'The common bile duct passes behind or through the pancreatic head.',
        targetIds: ['common-bile-duct'],
        viewPresetId: 'pancreas-anterior',
      },
      {
        order: 4,
        title: 'Neck and portal vein',
        text: 'The portal vein forms behind the neck.',
        targetIds: ['hepatic-portal-vein'],
        viewPresetId: 'pancreas-anterior',
      },
      {
        order: 5,
        title: 'Superior mesenteric vein',
        text: 'One of the two tributaries forming the portal vein.',
        targetIds: ['superior-mesenteric-vein'],
        viewPresetId: null,
      },
      {
        order: 6,
        title: 'Splenic vein',
        text: 'Runs behind the body of the pancreas.',
        targetIds: ['splenic-vein'],
        viewPresetId: null,
      },
      {
        order: 7,
        title: 'Coeliac trunk',
        text: 'Lies just above the upper border of the pancreas.',
        targetIds: ['coeliac-trunk'],
        viewPresetId: 'pancreas-anterior',
      },
      {
        order: 8,
        title: 'Stomach',
        text: 'The stomach lies anterior, separated by the lesser sac.',
        targetIds: ['stomach'],
        viewPresetId: 'pancreas-anterior',
      },
      {
        order: 9,
        title: 'Aorta',
        text: 'The aorta lies posterior to the pancreas.',
        targetIds: ['aorta'],
        viewPresetId: 'pancreas-anterior',
      },
    ],
  },
];

export const tourById = new Map(tours.map((t) => [t.id, t]));

export const learningResources: LearningResource[] = [
  {
    id: 'res-liver-profile',
    kind: 'study_guide',
    title: 'Liver — complete profile',
    meta: '13 sections · Intermediate · ~60 min',
    structureId: 'liver',
    profileId: 'prof-liver',
    tourId: null,
    presetId: null,
  },
  {
    id: 'res-liver-tour',
    kind: 'guided_tour',
    title: 'Hepatobiliary walkthrough',
    meta: '8 steps · Unscored · ~15 min',
    structureId: 'liver',
    profileId: null,
    tourId: 'tour-liver',
    presetId: null,
  },
  {
    id: 'res-couinaud',
    kind: 'diagram',
    title: 'Couinaud segments',
    meta: 'Anterior and visceral views',
    structureId: 'liver',
    profileId: null,
    tourId: null,
    presetId: 'liver-segments',
  },
  {
    id: 'res-heart-profile',
    kind: 'study_guide',
    title: 'Heart — complete profile',
    meta: '13 sections · Intermediate · ~70 min',
    structureId: 'heart',
    profileId: 'prof-heart',
    tourId: null,
    presetId: null,
  },
  {
    id: 'res-kidney-tour',
    kind: 'guided_tour',
    title: 'Kidney and renal hilum',
    meta: '7 steps · Unscored · ~12 min',
    structureId: 'kidney-right',
    profileId: null,
    tourId: 'tour-kidney',
    presetId: null,
  },
  {
    id: 'res-portal-systemic',
    kind: 'diagram',
    title: 'Portal–systemic anastomoses',
    meta: 'Labelled schematic',
    structureId: 'liver',
    profileId: null,
    tourId: null,
    presetId: 'liver-portal-systemic',
  },
];

export const terms: Term[] = [
  {
    term: 'Porta hepatis',
    definition:
      'Transverse fissure on the visceral surface where the portal triad enters and hepatic ducts leave.',
    structureId: 'porta-hepatis',
  },
  {
    term: 'Bare area',
    definition:
      'Posterior region of the liver not covered by peritoneum, in direct contact with the diaphragm.',
    structureId: 'bare-area-of-liver',
  },
  {
    term: 'Ligamentum teres',
    definition:
      'Remnant of the fetal umbilical vein, running in the free edge of the falciform ligament.',
    structureId: 'ligamentum-teres-hepatis',
  },
  {
    term: 'Couinaud segment',
    definition:
      'One of eight functionally independent liver segments, each with its own portal pedicle.',
    structureId: 'couinaud-segments',
  },
  {
    term: 'Falciform ligament',
    definition: 'Peritoneal fold attaching the liver to the anterior abdominal wall.',
    structureId: 'falciform-ligament',
  },
];
