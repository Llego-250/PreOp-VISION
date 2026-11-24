/**
 * Mock organ study profiles — DEMO CONTENT, NOT CLINICALLY REVIEWED (D-06).
 * Follows SRS §6.2: the same 13 sections in the same order for every organ.
 * Sections without content use status 'not_provided' (FR-012) — never inferred text.
 */
import type {
  Block,
  Segment,
  SectionType,
  StudyLayer,
  StudyProfile,
  StudySection,
  ViewPreset,
} from '@/api/schemas';
import { REVIEWER, REVIEW_DATE } from './catalogue';

export const MODEL_ID = 'fullbody-ref';
export const MODEL_VERSION = '3.2';
export const EDUCATIONAL_NOTICE =
  'Educational anatomy study tool · Generic reference anatomy · Not for patient-specific planning';

export const SECTION_ORDER: { type: SectionType; title: string }[] = [
  { type: 'overview', title: 'Overview' },
  { type: 'location', title: 'Location and surface anatomy' },
  { type: 'parts', title: 'Parts and subdivisions' },
  { type: 'relations', title: 'Relations' },
  { type: 'arterial_supply', title: 'Arterial supply' },
  { type: 'venous_drainage', title: 'Venous drainage' },
  { type: 'lymphatic_drainage', title: 'Lymphatic drainage' },
  { type: 'innervation', title: 'Innervation' },
  { type: 'function', title: 'Function' },
  { type: 'variations', title: 'Anatomical variations' },
  { type: 'surgical_anatomy', title: 'Surgical anatomy notes' },
  { type: 'key_facts', title: 'Key facts summary' },
  { type: 'references', title: 'References' },
];

// --- tiny authoring DSL ------------------------------------------------------------
const t = (text: string): Segment => ({ type: 'text', text });
const ref = (anatomyId: string, label: string): Segment => ({
  type: 'structure',
  anatomyId,
  label,
});
const p = (...segments: Segment[]): Block => ({ type: 'paragraph', segments });
const list = (...items: Segment[][]): Block => ({ type: 'list', items });
const facts = (...items: [string, string][]): Block => ({
  type: 'facts',
  items: items.map(([label, value]) => ({ label, value })),
});
const callouts = (...items: { title: string; segments: Segment[] }[]): Block => ({
  type: 'callouts',
  items,
});

type SectionContent = {
  blocks: Block[];
  presetId?: string;
  references?: StudySection['references'];
};

function buildSections(
  prefix: string,
  content: Partial<Record<SectionType, SectionContent>>,
): StudySection[] {
  return SECTION_ORDER.map(({ type, title }, index) => {
    const c = content[type];
    const blocks = c?.blocks ?? [];
    const linked = new Set<string>();
    const walk = (segments: Segment[]) =>
      segments.forEach((s) => s.type === 'structure' && linked.add(s.anatomyId));
    for (const block of blocks) {
      if (block.type === 'paragraph') walk(block.segments);
      if (block.type === 'list') block.items.forEach(walk);
      if (block.type === 'callouts') block.items.forEach((item) => walk(item.segments));
      if (block.type === 'branching') {
        const visit = (nodes: typeof block.nodes) =>
          nodes.forEach((n) => {
            if (n.anatomyId) linked.add(n.anatomyId);
            visit(n.children);
          });
        visit(block.nodes);
      }
    }
    return {
      id: `${prefix}-s${String(index + 1).padStart(2, '0')}`,
      sectionType: type,
      order: index + 1,
      title,
      status: c ? 'approved' : 'not_provided',
      blocks,
      linkedStructureIds: [...linked],
      viewPresetId: c?.presetId ?? null,
      references: c?.references ?? [],
    };
  });
}

const preset = (
  id: string,
  name: string,
  camera: { position: [number, number, number]; target: [number, number, number] },
  opts: Partial<Pick<ViewPreset, 'visibleIds' | 'isolatedGroup' | 'opacity' | 'selectedId'>> = {},
): ViewPreset => ({
  id,
  name,
  modelId: MODEL_ID,
  modelVersion: MODEL_VERSION,
  camera,
  visibleIds: opts.visibleIds ?? null,
  isolatedGroup: opts.isolatedGroup ?? null,
  opacity: opts.opacity ?? [],
  selectedId: opts.selectedId ?? null,
});

const LIVER_SURFACE = [
  'liver-right-lobe',
  'liver-left-lobe',
  'liver-caudate-lobe',
  'falciform-ligament',
];
const fade = (ids: string[], opacity: number) => ids.map((anatomyId) => ({ anatomyId, opacity }));
const LIVER_GROUP = 'Liver and hepatobiliary';

export const liverPresets: ViewPreset[] = [
  preset(
    'liver-anterior',
    'Anterior surface',
    { position: [-0.02, 1.15, 0.44], target: [-0.02, 1.12, 0.02] },
    {
      isolatedGroup: LIVER_GROUP,
      visibleIds: [...LIVER_SURFACE, 'gallbladder'],
      selectedId: 'liver-right-lobe',
    },
  ),
  preset(
    'liver-visceral',
    'Visceral surface',
    { position: [-0.03, 0.86, 0.3], target: [-0.02, 1.1, 0.0] },
    {
      isolatedGroup: LIVER_GROUP,
      visibleIds: [
        ...LIVER_SURFACE,
        'gallbladder',
        'hepatic-portal-vein',
        'hepatic-artery-proper',
        'common-bile-duct',
        'inferior-vena-cava',
      ],
      selectedId: 'liver-caudate-lobe',
    },
  ),
  preset(
    'liver-portal-triad',
    'Portal triad',
    { position: [0.14, 1.06, 0.3], target: [-0.025, 1.095, 0.01] },
    {
      isolatedGroup: LIVER_GROUP,
      visibleIds: [
        ...LIVER_SURFACE,
        'hepatic-portal-vein',
        'hepatic-artery-proper',
        'common-hepatic-artery',
        'right-hepatic-artery',
        'left-hepatic-artery',
        'common-bile-duct',
        'common-hepatic-duct',
        'cystic-duct',
        'gallbladder',
      ],
      opacity: fade(['liver-right-lobe', 'liver-left-lobe', 'liver-caudate-lobe'], 0.3),
      selectedId: 'hepatic-portal-vein',
    },
  ),
  preset(
    'liver-hepatic-veins',
    'Hepatic veins → IVC',
    { position: [-0.02, 1.22, 0.36], target: [-0.03, 1.15, -0.01] },
    {
      isolatedGroup: LIVER_GROUP,
      visibleIds: [...LIVER_SURFACE, 'hepatic-veins', 'inferior-vena-cava'],
      opacity: [
        ...fade(['liver-right-lobe', 'liver-left-lobe', 'liver-caudate-lobe'], 0.25),
        { anatomyId: 'hepatic-veins', opacity: 0.8 },
      ],
      selectedId: 'hepatic-veins',
    },
  ),
  preset(
    'liver-segments',
    'Segments I–VIII',
    { position: [-0.02, 1.15, 0.44], target: [-0.02, 1.12, 0.02] },
    {
      isolatedGroup: LIVER_GROUP,
      visibleIds: [...LIVER_SURFACE, 'couinaud-segments', 'hepatic-portal-vein', 'hepatic-veins'],
      opacity: [
        ...fade(['liver-right-lobe', 'liver-left-lobe', 'liver-caudate-lobe'], 0.35),
        { anatomyId: 'couinaud-segments', opacity: 0.6 },
      ],
      selectedId: 'couinaud-segments',
    },
  ),
  preset(
    'liver-arteries',
    'Hepatic arteries',
    { position: [0.1, 1.12, 0.36], target: [-0.02, 1.1, 0.0] },
    {
      isolatedGroup: LIVER_GROUP,
      visibleIds: [
        ...LIVER_SURFACE,
        'coeliac-trunk',
        'common-hepatic-artery',
        'gastroduodenal-artery',
        'hepatic-artery-proper',
        'right-hepatic-artery',
        'left-hepatic-artery',
        'cystic-artery',
        'gallbladder',
      ],
      opacity: fade(['liver-right-lobe', 'liver-left-lobe', 'liver-caudate-lobe'], 0.3),
      selectedId: 'hepatic-artery-proper',
    },
  ),
  preset(
    'liver-biliary',
    'Biliary tree',
    { position: [-0.12, 1.02, 0.32], target: [-0.035, 1.075, 0.03] },
    {
      isolatedGroup: LIVER_GROUP,
      visibleIds: [
        ...LIVER_SURFACE,
        'gallbladder',
        'cystic-duct',
        'common-hepatic-duct',
        'common-bile-duct',
      ],
      opacity: fade(['liver-right-lobe', 'liver-left-lobe', 'liver-caudate-lobe'], 0.3),
      selectedId: 'gallbladder',
    },
  ),
  preset(
    'liver-portal-systemic',
    'Portal–systemic anastomoses',
    { position: [0.0, 1.15, 0.7], target: [0.0, 1.1, 0.0] },
    {
      visibleIds: [
        'hepatic-portal-vein',
        'inferior-vena-cava',
        'oesophagus',
        'stomach',
        'liver-right-lobe',
        'liver-left-lobe',
        'large-intestine',
      ],
      opacity: fade(['liver-right-lobe', 'liver-left-lobe', 'stomach', 'large-intestine'], 0.3),
      selectedId: 'hepatic-portal-vein',
    },
  ),
];

export const liverLayers: StudyLayer[] = [
  { label: 'Liver surface', groupName: 'Liver surface', color: 'surface' },
  { label: 'Couinaud segments', groupName: 'Couinaud segments', color: 'couinaud' },
  { label: 'Hepatic arteries', groupName: 'Hepatic arteries', color: 'artery' },
  { label: 'Portal vein', groupName: 'Portal vein', color: 'portal' },
  { label: 'Hepatic veins', groupName: 'Hepatic veins', color: 'hepvein' },
  { label: 'Biliary tree', groupName: 'Biliary tree', color: 'biliary' },
  { label: 'Hepatic plexus', groupName: null, color: 'nerve' },
];

const textbookRefs = [
  {
    citation: 'Standring S (ed.). Gray’s Anatomy: The Anatomical Basis of Clinical Practice.',
    edition: '42nd ed., Elsevier, 2020',
    accessedAt: '2026-11-12',
  },
  {
    citation: 'Moore KL, Dalley AF, Agur AMR. Clinically Oriented Anatomy.',
    edition: '9th ed., Wolters Kluwer, 2022',
    accessedAt: '2026-11-12',
  },
];

// --- Liver: complete profile ---------------------------------------------------------
const liverSections = buildSections('liver', {
  overview: {
    presetId: 'liver-anterior',
    blocks: [
      p(
        t('The '),
        ref('liver', 'liver'),
        t(
          ' (hepar) is the largest internal organ and the largest gland in the body, weighing about 1.5 kg in adults. It sits in the right upper quadrant under the ',
        ),
        ref('diaphragm', 'diaphragm'),
        t(
          ', receives a dual blood supply, and drains bile to the duodenum through the biliary tree.',
        ),
      ),
      facts(
        ['System', 'Digestive (accessory organ)'],
        ['Region', 'Right upper quadrant · epigastrium'],
        ['Average mass', '≈1.5 kg (adult)'],
      ),
    ],
  },
  location: {
    presetId: 'liver-anterior',
    blocks: [
      p(
        t(
          'The liver occupies the right hypochondrium and epigastrium and extends into the left hypochondrium. Most of it lies under cover of the right ribs and costal cartilages; it moves down with the ',
        ),
        ref('diaphragm', 'diaphragm'),
        t(' on inspiration.'),
      ),
      list(
        [t('Upper border: about the 5th rib / intercostal space in the right midclavicular line.')],
        [
          t(
            'Inferior border: follows the right costal margin, crossing the epigastrium to the left.',
          ),
        ],
        [
          t('Fundus of the '),
          ref('gallbladder', 'gallbladder'),
          t(': near the tip of the right 9th costal cartilage.'),
        ],
      ),
    ],
  },
  parts: {
    presetId: 'liver-visceral',
    blocks: [
      p(
        t('Anatomically the liver has a '),
        ref('liver-right-lobe', 'right lobe'),
        t(' and a '),
        ref('liver-left-lobe', 'left lobe'),
        t(', separated anteriorly by the '),
        ref('falciform-ligament', 'falciform ligament'),
        t('. The visceral surface also shows the '),
        ref('liver-caudate-lobe', 'caudate lobe'),
        t(' and the '),
        ref('liver-quadrate-lobe', 'quadrate lobe'),
        t(' on either side of the '),
        ref('porta-hepatis', 'porta hepatis'),
        t('.'),
      ),
      p(
        t('Functionally it is divided into eight '),
        ref('couinaud-segments', 'Couinaud segments'),
        t(
          ', each with its own portal pedicle and hepatic venous drainage. Cantlie’s line — from the gallbladder fossa to the IVC — separates the functional right and left liver.',
        ),
      ),
      facts(
        ['Surfaces', 'Diaphragmatic, visceral'],
        ['Peritoneum-free', 'Bare area, gallbladder fossa, porta hepatis'],
      ),
    ],
  },
  relations: {
    presetId: 'liver-visceral',
    blocks: [
      callouts(
        {
          title: 'Anterior',
          segments: [ref('diaphragm', 'Diaphragm'), t(', anterior abdominal wall.')],
        },
        {
          title: 'Posterior',
          segments: [
            ref('inferior-vena-cava', 'IVC'),
            t(', '),
            ref('kidney-right', 'right kidney'),
            t(', right suprarenal gland, '),
            ref('oesophagus', 'oesophagus'),
            t(' (left lobe).'),
          ],
        },
        {
          title: 'Inferior (visceral)',
          segments: [
            ref('gallbladder', 'Gallbladder'),
            t(', '),
            ref('duodenum', 'duodenum'),
            t(', hepatic flexure of the colon, '),
            ref('stomach', 'stomach'),
            t('.'),
          ],
        },
        {
          title: 'Peritoneal attachments',
          segments: [
            ref('falciform-ligament', 'Falciform'),
            t(
              ', coronary and triangular ligaments; lesser omentum to the stomach and duodenum. The ',
            ),
            ref('bare-area-of-liver', 'bare area'),
            t(' lies directly on the diaphragm.'),
          ],
        },
      ),
    ],
  },
  arterial_supply: {
    presetId: 'liver-arteries',
    blocks: [
      p(
        t('The liver receives oxygenated blood from the '),
        ref('hepatic-artery-proper', 'proper hepatic artery'),
        t(', a continuation of the '),
        ref('common-hepatic-artery', 'common hepatic artery'),
        t(
          ' from the coeliac trunk. At the porta hepatis it divides into right and left hepatic arteries, which follow the portal venous branches into each functional half of the liver.',
        ),
      ),
      {
        type: 'branching',
        title: 'Branching pattern',
        nodes: [
          {
            anatomyId: 'coeliac-trunk',
            label: 'Coeliac trunk',
            children: [
              {
                anatomyId: 'common-hepatic-artery',
                label: 'Common hepatic artery',
                children: [
                  {
                    anatomyId: 'gastroduodenal-artery',
                    label: 'Gastroduodenal artery',
                    children: [],
                  },
                  {
                    anatomyId: 'hepatic-artery-proper',
                    label: 'Proper hepatic artery',
                    children: [
                      {
                        anatomyId: 'right-hepatic-artery',
                        label: 'Right hepatic artery',
                        children: [
                          { anatomyId: 'cystic-artery', label: 'Cystic artery', children: [] },
                        ],
                      },
                      {
                        anatomyId: 'left-hepatic-artery',
                        label: 'Left hepatic artery',
                        children: [],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      callouts(
        {
          title: 'Territory',
          segments: [
            t(
              'Right hepatic artery → segments V–VIII. Left hepatic artery → segments II–IV. Caudate lobe (I) receives branches from both.',
            ),
          ],
        },
        {
          title: 'Common variation',
          segments: [
            t('A replaced right hepatic artery may arise from the '),
            ref('superior-mesenteric-artery', 'superior mesenteric artery'),
            t('. See section 10 for sourced frequencies.'),
          ],
        },
      ),
    ],
  },
  venous_drainage: {
    presetId: 'liver-hepatic-veins',
    blocks: [
      p(
        t('The right, middle and left '),
        ref('hepatic-veins', 'hepatic veins'),
        t(' drain the liver into the '),
        ref('inferior-vena-cava', 'inferior vena cava'),
        t(
          ' just below the diaphragm. The caudate lobe drains directly into the IVC through small veins.',
        ),
      ),
      p(
        t('Inflow (≈75% of hepatic blood flow) arrives through the '),
        ref('hepatic-portal-vein', 'hepatic portal vein'),
        t(', formed behind the pancreatic neck by the '),
        ref('superior-mesenteric-vein', 'superior mesenteric'),
        t(' and '),
        ref('splenic-vein', 'splenic'),
        t(' veins.'),
      ),
    ],
  },
  lymphatic_drainage: {
    blocks: [
      p(
        t('Most hepatic lymph passes to nodes at the '),
        ref('porta-hepatis', 'porta hepatis'),
        t(', then to the coeliac nodes and the cisterna chyli.'),
      ),
      p(
        t('Lymph from the '),
        ref('bare-area-of-liver', 'bare area'),
        t(' can pass through the diaphragm to phrenic and posterior mediastinal nodes.'),
      ),
    ],
  },
  innervation: {
    blocks: [
      p(
        t('The '),
        ref('hepatic-plexus', 'hepatic plexus'),
        t(', derived from the '),
        ref('coeliac-plexus', 'coeliac plexus'),
        t(
          ', accompanies the hepatic artery and portal vein. It carries sympathetic fibres and parasympathetic fibres from the ',
        ),
        ref('hepatic-branch-of-vagus', 'hepatic branch of the vagus'),
        t('.'),
      ),
      p(
        t(
          'The capsule is sensitive to stretch; irritation of diaphragmatic peritoneum may be referred to the right shoulder via the ',
        ),
        ref('phrenic-nerve', 'phrenic nerve'),
        t(' (C3–C5).'),
      ),
    ],
  },
  function: {
    blocks: [
      list(
        [t('Metabolism of carbohydrate, lipid and protein; glycogen storage.')],
        [
          t('Bile production for fat emulsification, stored in the '),
          ref('gallbladder', 'gallbladder'),
          t('.'),
        ],
        [t('Synthesis of plasma proteins such as albumin and clotting factors.')],
        [t('Detoxification of drugs and toxins; conjugation of bilirubin.')],
        [t('Storage of vitamins (A, D, B12) and iron.')],
      ),
    ],
  },
  variations: {
    references: [
      {
        citation:
          'Hiatt JR, Gabbay J, Busuttil RW. Surgical anatomy of the hepatic arteries in 1000 cases. Ann Surg. 1994;220(1):50–52.',
        edition: '',
        accessedAt: '2026-11-12',
      },
    ],
    blocks: [
      p(
        t(
          'Hepatic arterial anatomy is variable. In a large donor series, roughly three in four people had the conventional pattern shown in section 5.',
        ),
      ),
      list(
        [
          t('Replaced or accessory right hepatic artery from the '),
          ref('superior-mesenteric-artery', 'SMA'),
          t(': about 1 in 10.'),
        ],
        [
          t('Replaced or accessory left hepatic artery from the '),
          ref('left-gastric-artery', 'left gastric artery'),
          t(': about 1 in 10.'),
        ],
        [t('Riedel’s lobe: a tongue-like inferior projection of the right lobe.')],
      ),
    ],
  },
  surgical_anatomy: {
    presetId: 'liver-portal-triad',
    blocks: [
      p(
        t(
          'Generic landmarks for review only. The hepatoduodenal ligament carries the portal triad: ',
        ),
        ref('hepatic-portal-vein', 'portal vein'),
        t(' posteriorly, '),
        ref('hepatic-artery-proper', 'hepatic artery'),
        t(' anteromedially and '),
        ref('common-bile-duct', 'bile duct'),
        t(' anterolaterally.'),
      ),
      callouts(
        {
          title: 'Hepatocystic triangle',
          segments: [
            t('Bounded by the '),
            ref('cystic-duct', 'cystic duct'),
            t(', '),
            ref('common-hepatic-duct', 'common hepatic duct'),
            t(' and inferior liver edge; usually contains the '),
            ref('cystic-artery', 'cystic artery'),
            t('.'),
          ],
        },
        {
          title: 'Structures at risk',
          segments: [
            ref('right-hepatic-artery', 'Right hepatic artery'),
            t(
              ' and variant arteries near the triangle; a replaced RHA typically runs behind the portal vein.',
            ),
          ],
        },
      ),
    ],
  },
  key_facts: {
    blocks: [
      list(
        [t('Largest internal organ and gland, ≈1.5 kg.')],
        [t('Dual supply: portal vein ≈75%, hepatic artery ≈25% of flow.')],
        [t('Eight Couinaud segments; Cantlie’s line divides functional right and left.')],
        [t('Portal triad in the hepatoduodenal ligament; hepatic veins drain to the IVC.')],
        [t('Bare area contacts the diaphragm without peritoneum.')],
      ),
    ],
  },
  references: {
    references: [
      ...textbookRefs,
      {
        citation: 'Couinaud C. Le foie: études anatomiques et chirurgicales.',
        edition: 'Masson, 1957',
        accessedAt: '2026-11-12',
      },
      {
        citation:
          'Hiatt JR, Gabbay J, Busuttil RW. Surgical anatomy of the hepatic arteries in 1000 cases. Ann Surg. 1994;220(1):50–52.',
        edition: '',
        accessedAt: '2026-11-12',
      },
    ],
    blocks: [p(t('Sources supporting this content set, with edition and access date.'))],
  },
});

export const liverProfile: StudyProfile = {
  id: 'prof-liver',
  structureId: 'liver',
  structureName: 'Liver',
  systemId: 'digestive',
  systemName: 'Digestive',
  title: 'Liver — complete profile',
  version: 3,
  contentVersion: '2.1',
  modelId: MODEL_ID,
  modelVersion: MODEL_VERSION,
  learnerLevel: 'intermediate',
  estimatedMinutes: 60,
  sectionCount: 13,
  clinicalReviewer: REVIEWER,
  reviewDate: REVIEW_DATE,
  subtitle: 'Hepar · the body’s largest internal organ and gland',
  overview: {
    functions: [
      {
        title: 'Metabolism',
        text: 'Carbohydrate, lipid and protein metabolism; glycogen storage.',
      },
      {
        title: 'Bile production',
        text: 'Secretes bile for fat emulsification, stored in the gallbladder.',
      },
      {
        title: 'Synthesis',
        text: 'Produces plasma proteins such as albumin and clotting factors.',
      },
      { title: 'Detoxification', text: 'Clears drugs, toxins and bilirubin from the blood.' },
    ],
    location: {
      text: 'Right upper quadrant, beneath the right dome of the diaphragm.',
      regionLabel: 'RUQ · Epigastrium',
    },
    highlight: {
      title: 'Dual blood supply',
      items: [
        { value: '~75%', label: 'Portal vein', tone: 'default' },
        { value: '~25%', label: 'Hepatic artery', tone: 'accent' },
      ],
    },
  },
  sections: liverSections,
  surroundings: [
    { aspect: 'Anterior', text: 'Diaphragm, anterior abdominal wall' },
    { aspect: 'Posterior', text: 'IVC, right kidney, right suprarenal gland' },
    { aspect: 'Inferior', text: 'Gallbladder, duodenum, hepatic flexure' },
    { aspect: 'Left', text: 'Stomach, oesophagus' },
  ],
  layers: liverLayers,
  hotspotIds: ['falciform-ligament', 'liver-right-lobe', 'liver-left-lobe', 'gallbladder'],
  presets: liverPresets,
  tourIds: ['tour-liver'],
  educationalUseNotice: EDUCATIONAL_NOTICE,
};

// --- Other organs: partial profiles (remaining sections follow FR-012) -----------------
function partialProfile(
  base: Pick<
    StudyProfile,
    | 'id'
    | 'structureId'
    | 'structureName'
    | 'systemId'
    | 'systemName'
    | 'title'
    | 'subtitle'
    | 'estimatedMinutes'
    | 'learnerLevel'
  > & {
    modelVersion?: string;
    version?: number;
    tourIds?: string[];
    functions: StudyProfile['overview']['functions'];
    location: StudyProfile['overview']['location'];
  },
  content: Partial<Record<SectionType, SectionContent>>,
): StudyProfile {
  return {
    id: base.id,
    structureId: base.structureId,
    structureName: base.structureName,
    systemId: base.systemId,
    systemName: base.systemName,
    title: base.title,
    version: base.version ?? 1,
    contentVersion: '2.1',
    modelId: MODEL_ID,
    modelVersion: base.modelVersion ?? MODEL_VERSION,
    learnerLevel: base.learnerLevel,
    estimatedMinutes: base.estimatedMinutes,
    sectionCount: 13,
    clinicalReviewer: REVIEWER,
    reviewDate: REVIEW_DATE,
    subtitle: base.subtitle,
    overview: { functions: base.functions, location: base.location, highlight: null },
    sections: buildSections(base.id.replace('prof-', ''), {
      references: { blocks: [], references: textbookRefs },
      ...content,
    }),
    surroundings: [],
    layers: [],
    hotspotIds: [],
    presets: [],
    tourIds: base.tourIds ?? [],
    educationalUseNotice: EDUCATIONAL_NOTICE,
  };
}

export const heartProfile = partialProfile(
  {
    id: 'prof-heart',
    structureId: 'heart',
    structureName: 'Heart',
    systemId: 'cardiovascular',
    systemName: 'Cardiovascular',
    title: 'Heart — complete profile',
    subtitle: 'Cor · the four-chambered pump of the circulation',
    estimatedMinutes: 70,
    learnerLevel: 'intermediate',
    version: 2,
    functions: [
      {
        title: 'Pulmonary circulation',
        text: 'Right heart pumps deoxygenated blood to the lungs.',
      },
      { title: 'Systemic circulation', text: 'Left heart pumps oxygenated blood to the body.' },
    ],
    location: {
      text: 'Middle mediastinum, behind the sternum, resting on the diaphragm.',
      regionLabel: 'Thorax · Mediastinum',
    },
  },
  {
    overview: {
      blocks: [
        p(
          t('The '),
          ref('heart', 'heart'),
          t(' is a muscular pump enclosed in the pericardium, with two atria and two ventricles.'),
        ),
      ],
    },
    location: {
      blocks: [
        p(
          t(
            'About two-thirds of the heart lies left of the midline, resting on the central tendon of the ',
          ),
          ref('diaphragm', 'diaphragm'),
          t('.'),
        ),
      ],
    },
    parts: {
      blocks: [
        list(
          [t('Right atrium and right ventricle.')],
          [t('Left atrium and left ventricle.')],
          [t('Atrioventricular, pulmonary and aortic valves.')],
        ),
      ],
    },
    relations: {
      blocks: [
        p(
          t('Anterior: sternum and costal cartilages. Posterior: '),
          ref('oesophagus', 'oesophagus'),
          t(' and descending '),
          ref('aorta', 'aorta'),
          t('. Lateral: lungs and pleura.'),
        ),
      ],
    },
    arterial_supply: {
      blocks: [
        p(
          t('Right and left coronary arteries from the aortic sinuses; the '),
          ref('left-anterior-descending-artery', 'left anterior descending artery'),
          t(' runs in the anterior interventricular groove.'),
        ),
      ],
    },
    venous_drainage: {
      blocks: [
        p(
          t('Most cardiac veins drain to the '),
          ref('coronary-sinus', 'coronary sinus'),
          t(', which opens into the right atrium.'),
        ),
      ],
    },
    innervation: {
      blocks: [
        p(
          t(
            'Cardiac plexus: sympathetic fibres increase rate and force; parasympathetic fibres from the ',
          ),
          ref('vagus-nerve', 'vagus nerve'),
          t(' slow the rate.'),
        ),
      ],
    },
    function: {
      blocks: [
        p(
          t(
            'Generates the pressure that drives blood through the pulmonary and systemic circulations.',
          ),
        ),
      ],
    },
    key_facts: {
      blocks: [
        list(
          [t('Four chambers, four valves.')],
          [t('Coronary arteries arise from the aortic sinuses.')],
          [t('Coronary sinus drains to the right atrium.')],
        ),
      ],
    },
  },
);

export const kidneyProfile = partialProfile(
  {
    id: 'prof-kidney',
    structureId: 'kidney-right',
    structureName: 'Right kidney',
    systemId: 'urinary',
    systemName: 'Urinary',
    title: 'Kidney — study profile',
    subtitle: 'Ren · retroperitoneal filter of the blood',
    estimatedMinutes: 45,
    learnerLevel: 'intermediate',
    tourIds: ['tour-kidney'],
    functions: [
      { title: 'Filtration', text: 'Forms urine from plasma filtrate.' },
      { title: 'Homeostasis', text: 'Regulates fluid, electrolytes and acid–base balance.' },
    ],
    location: {
      text: 'Retroperitoneal on the posterior abdominal wall, about T12–L3.',
      regionLabel: 'Flank · Retroperitoneum',
    },
  },
  {
    overview: {
      blocks: [
        p(
          t('The '),
          ref('kidney-right', 'right kidney'),
          t(' lies slightly lower than the left because of the '),
          ref('liver', 'liver'),
          t('.'),
        ),
      ],
    },
    location: {
      blocks: [
        p(t('Retroperitoneal, against the posterior abdominal wall; moves with respiration.')),
      ],
    },
    parts: {
      blocks: [
        p(
          t(
            'Cortex, medulla with renal pyramids, minor and major calyces, and the renal pelvis at the ',
          ),
          ref('renal-hilum', 'renal hilum'),
          t('.'),
        ),
      ],
    },
    relations: {
      blocks: [
        p(
          t('Anterior: '),
          ref('liver', 'liver'),
          t(', '),
          ref('duodenum', 'duodenum'),
          t(', hepatic flexure. Posterior: '),
          ref('diaphragm', 'diaphragm'),
          t(' and posterior abdominal wall muscles.'),
        ),
      ],
    },
    arterial_supply: {
      blocks: [
        p(
          t('The '),
          ref('renal-artery', 'renal artery'),
          t(' arises laterally from the '),
          ref('aorta', 'aorta'),
          t(' at about L1–L2.'),
        ),
      ],
    },
  },
);

export const stomachProfile = partialProfile(
  {
    id: 'prof-stomach',
    structureId: 'stomach',
    structureName: 'Stomach',
    systemId: 'digestive',
    systemName: 'Digestive',
    title: 'Stomach — study profile',
    subtitle: 'Gaster · the J-shaped reservoir of the alimentary tract',
    estimatedMinutes: 40,
    learnerLevel: 'beginner',
    // Targets an older model version: 3D actions are disabled with a reason (FR-047, TC-21).
    modelVersion: '3.1',
    functions: [{ title: 'Storage and mixing', text: 'Holds food and mixes it into chyme.' }],
    location: { text: 'Left upper quadrant and epigastrium.', regionLabel: 'LUQ · Epigastrium' },
  },
  {
    overview: {
      blocks: [
        p(
          t('The '),
          ref('stomach', 'stomach'),
          t(' lies between the '),
          ref('oesophagus', 'oesophagus'),
          t(' and '),
          ref('duodenum', 'duodenum'),
          t('.'),
        ),
      ],
    },
    location: {
      blocks: [
        p(
          t('Beneath the left dome of the '),
          ref('diaphragm', 'diaphragm'),
          t(', posterior to the '),
          ref('liver-left-lobe', 'left lobe of the liver'),
          t('.'),
        ),
      ],
    },
    arterial_supply: {
      blocks: [
        p(
          t('Branches of the '),
          ref('coeliac-trunk', 'coeliac trunk'),
          t(', including the '),
          ref('left-gastric-artery', 'left gastric artery'),
          t('.'),
        ),
      ],
    },
    surgical_anatomy: {
      blocks: [
        p(
          t(
            'Generic educational landmarks only: the lesser curvature carries the left gastric vessels.',
          ),
        ),
      ],
    },
  },
);

export const leftLungProfile = partialProfile(
  {
    id: 'prof-lung-left',
    structureId: 'lung-left',
    structureName: 'Left lung',
    systemId: 'respiratory',
    systemName: 'Respiratory',
    title: 'Left lung — study profile',
    subtitle: 'Pulmo sinister · two lobes and a cardiac notch',
    estimatedMinutes: 50,
    learnerLevel: 'intermediate',
    functions: [{ title: 'Gas exchange', text: 'Oxygen uptake and carbon dioxide removal.' }],
    location: { text: 'Left pleural cavity.', regionLabel: 'Thorax' },
  },
  {
    overview: {
      blocks: [
        p(
          t('The '),
          ref('lung-left', 'left lung'),
          t(' has superior and inferior lobes separated by the oblique fissure.'),
        ),
      ],
    },
    location: {
      blocks: [p(t('From the root of the neck to the '), ref('diaphragm', 'diaphragm'), t('.'))],
    },
    parts: {
      blocks: [
        list(
          [t('Superior lobe with lingula.')],
          [t('Inferior lobe.')],
          [t('Cardiac notch on the anterior border.')],
        ),
      ],
    },
    relations: {
      blocks: [p(t('Medial: '), ref('heart', 'heart'), t(' and '), ref('aorta', 'aorta'), t('.'))],
    },
    function: { blocks: [p(t('Gas exchange across the alveolar–capillary membrane.'))] },
  },
);

export const gallbladderProfile = partialProfile(
  {
    id: 'prof-gallbladder',
    structureId: 'gallbladder',
    structureName: 'Gallbladder',
    systemId: 'digestive',
    systemName: 'Digestive',
    title: 'Gallbladder — study profile',
    subtitle: 'Vesica biliaris · reservoir for bile',
    estimatedMinutes: 30,
    learnerLevel: 'intermediate',
    functions: [{ title: 'Bile storage', text: 'Stores and concentrates bile between meals.' }],
    location: {
      text: 'Gallbladder fossa on the visceral surface of the liver.',
      regionLabel: 'RUQ',
    },
  },
  {
    overview: {
      blocks: [
        p(
          t('The '),
          ref('gallbladder', 'gallbladder'),
          t(' drains through the '),
          ref('cystic-duct', 'cystic duct'),
          t(' into the '),
          ref('common-bile-duct', 'common bile duct'),
          t('.'),
        ),
      ],
    },
    arterial_supply: {
      blocks: [
        p(
          t('The '),
          ref('cystic-artery', 'cystic artery'),
          t(', usually from the '),
          ref('right-hepatic-artery', 'right hepatic artery'),
          t('.'),
        ),
      ],
    },
  },
);

export const pancreasProfile = partialProfile(
  {
    id: 'prof-pancreas',
    structureId: 'pancreas',
    structureName: 'Pancreas',
    systemId: 'digestive',
    systemName: 'Digestive',
    title: 'Pancreas — study profile',
    subtitle: 'Exocrine and endocrine gland of the upper abdomen',
    estimatedMinutes: 45,
    learnerLevel: 'advanced',
    tourIds: ['tour-pancreas'],
    functions: [
      { title: 'Exocrine', text: 'Digestive enzymes and bicarbonate.' },
      { title: 'Endocrine', text: 'Insulin and glucagon.' },
    ],
    location: {
      text: 'Posterior abdominal wall at about L1–L2.',
      regionLabel: 'Epigastrium · Retroperitoneum',
    },
  },
  {
    overview: {
      blocks: [
        p(
          t('The '),
          ref('pancreas', 'pancreas'),
          t(' lies across the posterior abdominal wall with its head in the curve of the '),
          ref('duodenum', 'duodenum'),
          t('.'),
        ),
      ],
    },
    relations: {
      blocks: [
        p(
          t('The '),
          ref('hepatic-portal-vein', 'portal vein'),
          t(' forms behind its neck; the '),
          ref('splenic-vein', 'splenic vein'),
          t(' runs behind its body.'),
        ),
      ],
    },
  },
);

export const profiles: StudyProfile[] = [
  liverProfile,
  heartProfile,
  kidneyProfile,
  stomachProfile,
  leftLungProfile,
  gallbladderProfile,
  pancreasProfile,
];
export const profileById = new Map(profiles.map((p) => [p.id, p]));
