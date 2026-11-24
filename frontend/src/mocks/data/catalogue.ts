/**
 * Mock anatomy catalogue — DEMO CONTENT, NOT CLINICALLY REVIEWED.
 * Shapes follow backend apps/anatomy serializers. The reviewer placeholder
 * "[Clinical reviewer]" stays until D-06 names a reviewer.
 */
import type { RelationType } from '@/api/schemas';

export const REVIEWER = '[Clinical reviewer]';
export const REVIEW_DATE = '2026-11-12';

export interface MockSystem {
  id: string;
  name: string;
  description: string;
  displayOrder: number;
}

export const systems: MockSystem[] = [
  {
    id: 'cardiovascular',
    name: 'Cardiovascular',
    description: 'Heart and blood vessels.',
    displayOrder: 1,
  },
  { id: 'respiratory', name: 'Respiratory', description: 'Airways and lungs.', displayOrder: 2 },
  {
    id: 'digestive',
    name: 'Digestive',
    description: 'Alimentary tract and accessory digestive organs.',
    displayOrder: 3,
  },
  { id: 'urinary', name: 'Urinary', description: 'Kidneys, ureters and bladder.', displayOrder: 4 },
  {
    id: 'nervous',
    name: 'Nervous',
    description: 'Brain, spinal cord, nerves and plexuses.',
    displayOrder: 5,
  },
  {
    id: 'musculoskeletal',
    name: 'Musculoskeletal',
    description: 'Bones, joints and muscles.',
    displayOrder: 6,
  },
];

export interface MockStructure {
  id: string;
  name: string;
  systemId: string;
  parentId: string | null;
  bodyRegion: string;
  structureGroup: string;
  synonyms: string[];
  description: string;
  location: string;
  function: string;
  reviewState: 'published' | 'draft' | 'retired';
  version: number;
  relations: { type: RelationType; targetId: string; notes?: string }[];
}

const S = (
  id: string,
  name: string,
  systemId: string,
  bodyRegion: string,
  structureGroup: string,
  extra: Partial<
    Omit<MockStructure, 'id' | 'name' | 'systemId' | 'bodyRegion' | 'structureGroup'>
  > = {},
): MockStructure => ({
  id,
  name,
  systemId,
  parentId: null,
  bodyRegion,
  structureGroup,
  synonyms: [],
  description: '',
  location: '',
  function: '',
  reviewState: 'published',
  version: 1,
  relations: [],
  ...extra,
});

export const structures: MockStructure[] = [
  // --- Digestive --------------------------------------------------------------------
  S('liver', 'Liver', 'digestive', 'Abdomen', 'organ', {
    version: 3,
    synonyms: ['hepar'],
    description:
      'The largest internal organ and gland, lying mainly in the right upper quadrant beneath the diaphragm.',
    location:
      'Right hypochondrium and epigastrium, extending into the left hypochondrium; protected by the lower ribs.',
    function: 'Metabolism, bile production, protein synthesis, storage and detoxification.',
    relations: [
      { type: 'adjacent_to', targetId: 'gallbladder' },
      { type: 'inferior_to', targetId: 'diaphragm' },
      { type: 'adjacent_to', targetId: 'hepatic-portal-vein' },
      { type: 'anterior_to', targetId: 'inferior-vena-cava' },
      { type: 'adjacent_to', targetId: 'stomach' },
    ],
  }),
  S('liver-right-lobe', 'Right lobe', 'digestive', 'Abdomen', 'part', {
    parentId: 'liver',
    description: 'The largest anatomical lobe, to the right of the falciform ligament anteriorly.',
    location: 'Right hypochondrium, beneath the right dome of the diaphragm.',
    relations: [{ type: 'part_of', targetId: 'liver' }],
  }),
  S('liver-left-lobe', 'Left lobe', 'digestive', 'Abdomen', 'part', {
    parentId: 'liver',
    description: 'The smaller, flatter lobe to the left of the falciform ligament.',
    location: 'Epigastrium and left hypochondrium, anterior to the stomach.',
    relations: [
      { type: 'part_of', targetId: 'liver' },
      { type: 'anterior_to', targetId: 'stomach' },
    ],
  }),
  S('liver-caudate-lobe', 'Caudate lobe', 'digestive', 'Abdomen', 'part', {
    parentId: 'liver',
    description:
      'A small lobe on the posterior visceral surface, between the IVC and the fissure for the ligamentum venosum (segment I).',
    location: 'Posterosuperior visceral surface, beside the inferior vena cava.',
    relations: [
      { type: 'part_of', targetId: 'liver' },
      { type: 'anterior_to', targetId: 'inferior-vena-cava' },
    ],
  }),
  S('liver-quadrate-lobe', 'Quadrate lobe', 'digestive', 'Abdomen', 'part', {
    parentId: 'liver',
    description:
      'A rectangular area of the visceral surface between the gallbladder fossa and the fissure for the ligamentum teres.',
    location: 'Anteroinferior visceral surface, anterior to the porta hepatis.',
    relations: [
      { type: 'part_of', targetId: 'liver' },
      { type: 'adjacent_to', targetId: 'gallbladder' },
    ],
  }),
  S('falciform-ligament', 'Falciform ligament', 'digestive', 'Abdomen', 'ligament', {
    parentId: 'liver',
    description:
      'A sickle-shaped peritoneal fold attaching the liver to the anterior abdominal wall and diaphragm.',
    location:
      'Anterior and superior surface of the liver, marking the division between right and left anatomical lobes.',
    relations: [{ type: 'part_of', targetId: 'liver' }],
  }),
  S('couinaud-segments', 'Couinaud segments', 'digestive', 'Abdomen', 'region', {
    parentId: 'liver',
    synonyms: ['liver segments', 'hepatic segments'],
    description:
      'Eight functionally independent liver segments (I–VIII), each with its own portal pedicle and hepatic venous drainage.',
    location:
      'Throughout the liver parenchyma; defined by the hepatic veins and portal vein branching.',
    relations: [{ type: 'part_of', targetId: 'liver' }],
  }),
  S('porta-hepatis', 'Porta hepatis', 'digestive', 'Abdomen', 'region', {
    parentId: 'liver',
    synonyms: ['hilum of liver'],
    description:
      'Transverse fissure on the visceral surface where the portal triad enters and the hepatic ducts leave.',
    location: 'Visceral surface of the liver, between the caudate and quadrate lobes.',
    relations: [{ type: 'part_of', targetId: 'liver' }],
  }),
  S('bare-area-of-liver', 'Bare area of liver', 'digestive', 'Abdomen', 'region', {
    parentId: 'liver',
    synonyms: ['bare area'],
    description:
      'Posterior region of the liver not covered by peritoneum, in direct contact with the diaphragm.',
    location: 'Posterior diaphragmatic surface, bounded by the coronary ligament layers.',
    relations: [
      { type: 'part_of', targetId: 'liver' },
      { type: 'adjacent_to', targetId: 'diaphragm' },
    ],
  }),
  S('ligamentum-teres-hepatis', 'Ligamentum teres hepatis', 'digestive', 'Abdomen', 'ligament', {
    parentId: 'liver',
    synonyms: ['round ligament of liver', 'ligamentum teres'],
    description:
      'Remnant of the fetal umbilical vein, running in the free edge of the falciform ligament.',
    location:
      'Free inferior edge of the falciform ligament, into its fissure on the visceral surface.',
    relations: [{ type: 'part_of', targetId: 'liver' }],
  }),
  S('gallbladder', 'Gallbladder', 'digestive', 'Abdomen', 'organ', {
    synonyms: ['gall bladder', 'cholecyst'],
    description: 'A pear-shaped sac that stores and concentrates bile.',
    location:
      'Gallbladder fossa on the visceral surface of the liver; fundus near the tip of the right 9th costal cartilage.',
    function:
      'Stores and concentrates bile; contracts to release it into the duodenum after meals.',
    relations: [
      { type: 'adjacent_to', targetId: 'liver' },
      { type: 'adjacent_to', targetId: 'duodenum' },
    ],
  }),
  S('cystic-duct', 'Cystic duct', 'digestive', 'Abdomen', 'duct', {
    description: 'Connects the neck of the gallbladder to the common hepatic duct.',
    relations: [{ type: 'drains_to', targetId: 'common-bile-duct' }],
  }),
  S('common-hepatic-duct', 'Common hepatic duct', 'digestive', 'Abdomen', 'duct', {
    description: 'Formed by the union of the right and left hepatic ducts at the porta hepatis.',
    relations: [{ type: 'drains_to', targetId: 'common-bile-duct' }],
  }),
  S('common-bile-duct', 'Common bile duct', 'digestive', 'Abdomen', 'duct', {
    synonyms: ['bile duct', 'CBD'],
    description:
      'Formed by the cystic and common hepatic ducts; descends behind the duodenum to the major duodenal papilla.',
    location:
      'Free edge of the lesser omentum, then posterior to the first part of the duodenum and the pancreatic head.',
    relations: [{ type: 'drains_to', targetId: 'duodenum' }],
  }),
  S('oesophagus', 'Oesophagus', 'digestive', 'Thorax', 'organ', {
    synonyms: ['esophagus', 'gullet'],
    description: 'Muscular tube conveying food from the pharynx to the stomach.',
    location: 'Posterior mediastinum, passing through the diaphragm at about T10.',
  }),
  S('stomach', 'Stomach', 'digestive', 'Abdomen', 'organ', {
    synonyms: ['gaster'],
    description: 'A J-shaped muscular sac between the oesophagus and duodenum.',
    location: 'Left upper quadrant and epigastrium, beneath the left dome of the diaphragm.',
    function: 'Stores food, begins protein digestion and mixes chyme.',
    relations: [{ type: 'posterior_to', targetId: 'liver-left-lobe' }],
  }),
  S('duodenum', 'Duodenum', 'digestive', 'Abdomen', 'organ', {
    description:
      'The first, C-shaped part of the small intestine, curving around the head of the pancreas.',
    location: 'Mostly retroperitoneal, at about L1–L3.',
  }),
  S('pancreas', 'Pancreas', 'digestive', 'Abdomen', 'organ', {
    description:
      'A retroperitoneal gland with exocrine (digestive enzymes) and endocrine (hormones) functions.',
    location:
      'Across the posterior abdominal wall at about L1–L2, head in the duodenal curve, tail toward the spleen.',
    function: 'Secretes digestive enzymes and bicarbonate; produces insulin and glucagon.',
    relations: [{ type: 'adjacent_to', targetId: 'duodenum' }],
  }),
  S('small-intestine', 'Small intestine', 'digestive', 'Abdomen', 'organ', {
    description: 'Duodenum, jejunum and ileum: the main site of digestion and absorption.',
  }),
  S('large-intestine', 'Large intestine', 'digestive', 'Abdomen', 'organ', {
    synonyms: ['colon'],
    description: 'Caecum, colon, rectum and anal canal.',
  }),
  S('hepatic-lymph-nodes', 'Hepatic lymph nodes', 'digestive', 'Abdomen', 'lymphatic', {
    // Draft: must never appear in search or the tree (FR-007, TC-05).
    reviewState: 'draft',
    description: 'Nodes along the hepatic vessels at the porta hepatis.',
  }),

  // --- Cardiovascular -----------------------------------------------------------------
  S('heart', 'Heart', 'cardiovascular', 'Thorax', 'organ', {
    version: 2,
    synonyms: ['cor'],
    description: 'A four-chambered muscular pump within the pericardium.',
    location: 'Middle mediastinum, two-thirds to the left of the midline, behind the sternum.',
    function: 'Pumps blood through the pulmonary and systemic circulations.',
    relations: [
      { type: 'superior_to', targetId: 'diaphragm' },
      { type: 'adjacent_to', targetId: 'aorta' },
    ],
  }),
  S('aorta', 'Aorta', 'cardiovascular', 'Thorax', 'vessel', {
    description:
      'The main systemic artery, from the left ventricle to its bifurcation at about L4.',
  }),
  S('coeliac-trunk', 'Coeliac trunk', 'cardiovascular', 'Abdomen', 'vessel', {
    synonyms: ['celiac trunk', 'celiac artery'],
    description: 'The first major anterior branch of the abdominal aorta, at about T12.',
    relations: [
      { type: 'supplies', targetId: 'liver' },
      { type: 'supplies', targetId: 'stomach' },
    ],
  }),
  S('common-hepatic-artery', 'Common hepatic artery', 'cardiovascular', 'Abdomen', 'vessel', {
    description:
      'Branch of the coeliac trunk running to the right along the upper border of the pancreas.',
    relations: [{ type: 'supplies', targetId: 'liver' }],
  }),
  S('gastroduodenal-artery', 'Gastroduodenal artery', 'cardiovascular', 'Abdomen', 'vessel', {
    description:
      'Branch of the common hepatic artery passing behind the first part of the duodenum.',
  }),
  S('hepatic-artery-proper', 'Hepatic artery proper', 'cardiovascular', 'Abdomen', 'vessel', {
    synonyms: ['proper hepatic artery'],
    description:
      'Continuation of the common hepatic artery after the gastroduodenal branch; ascends in the hepatoduodenal ligament.',
    relations: [{ type: 'supplies', targetId: 'liver' }],
  }),
  S('right-hepatic-artery', 'Right hepatic artery', 'cardiovascular', 'Abdomen', 'vessel', {
    description:
      'Terminal branch of the hepatic artery proper supplying the functional right liver.',
    relations: [{ type: 'supplies', targetId: 'liver-right-lobe' }],
  }),
  S('left-hepatic-artery', 'Left hepatic artery', 'cardiovascular', 'Abdomen', 'vessel', {
    description:
      'Terminal branch of the hepatic artery proper supplying the functional left liver.',
    relations: [{ type: 'supplies', targetId: 'liver-left-lobe' }],
  }),
  S('cystic-artery', 'Cystic artery', 'cardiovascular', 'Abdomen', 'vessel', {
    description: 'Usually arises from the right hepatic artery within the hepatocystic triangle.',
    relations: [{ type: 'supplies', targetId: 'gallbladder' }],
  }),
  S('hepatic-portal-vein', 'Hepatic portal vein', 'cardiovascular', 'Abdomen', 'vessel', {
    synonyms: ['portal vein'],
    description:
      'Formed behind the pancreatic neck by the superior mesenteric and splenic veins; carries nutrient-rich blood to the liver.',
    location:
      'Posterior to the pancreatic neck, ascending in the hepatoduodenal ligament to the porta hepatis.',
    relations: [{ type: 'drains_to', targetId: 'liver' }],
  }),
  S('hepatic-veins', 'Hepatic veins', 'cardiovascular', 'Abdomen', 'vessel', {
    description:
      'Right, middle and left hepatic veins draining the liver into the inferior vena cava.',
    relations: [{ type: 'drains_to', targetId: 'inferior-vena-cava' }],
  }),
  S('inferior-vena-cava', 'Inferior vena cava', 'cardiovascular', 'Abdomen', 'vessel', {
    synonyms: ['IVC'],
    description: 'Returns blood from the lower body to the right atrium.',
    location: 'Right of the aorta on the posterior abdominal wall; grooves the posterior liver.',
  }),
  S('splenic-vein', 'Splenic vein', 'cardiovascular', 'Abdomen', 'vessel', {
    description: 'Runs behind the pancreas to join the superior mesenteric vein.',
  }),
  S('superior-mesenteric-vein', 'Superior mesenteric vein', 'cardiovascular', 'Abdomen', 'vessel', {
    synonyms: ['SMV'],
    description: 'Drains the midgut; joins the splenic vein to form the portal vein.',
  }),
  S(
    'superior-mesenteric-artery',
    'Superior mesenteric artery',
    'cardiovascular',
    'Abdomen',
    'vessel',
    {
      synonyms: ['SMA'],
      description: 'Second anterior branch of the abdominal aorta, supplying the midgut.',
    },
  ),
  S('left-gastric-artery', 'Left gastric artery', 'cardiovascular', 'Abdomen', 'vessel', {
    description: 'Smallest branch of the coeliac trunk, along the lesser curvature of the stomach.',
  }),
  S(
    'left-anterior-descending-artery',
    'Left anterior descending artery',
    'cardiovascular',
    'Thorax',
    'vessel',
    {
      synonyms: ['LAD', 'anterior interventricular artery'],
      parentId: 'heart',
      description: 'Branch of the left coronary artery in the anterior interventricular groove.',
    },
  ),
  S('coronary-sinus', 'Coronary sinus', 'cardiovascular', 'Thorax', 'vessel', {
    parentId: 'heart',
    description: 'Collects most cardiac venous blood and opens into the right atrium.',
  }),
  S('renal-artery', 'Renal artery', 'cardiovascular', 'Abdomen', 'vessel', {
    description: 'Lateral branch of the abdominal aorta to each kidney.',
  }),

  // --- Respiratory ----------------------------------------------------------------------
  S('trachea', 'Trachea', 'respiratory', 'Thorax', 'organ', {
    synonyms: ['windpipe'],
    description: 'Cartilaginous airway from the larynx to the carina at about T4/5.',
  }),
  S('lung-right', 'Right lung', 'respiratory', 'Thorax', 'organ', {
    description: 'Three-lobed lung in the right pleural cavity.',
  }),
  S('lung-left', 'Left lung', 'respiratory', 'Thorax', 'organ', {
    description: 'Two-lobed lung in the left pleural cavity, with a cardiac notch.',
    location: 'Left pleural cavity, from the root of the neck to the diaphragm.',
    function: 'Gas exchange between inspired air and pulmonary capillary blood.',
  }),

  // --- Urinary ----------------------------------------------------------------------------
  S('kidney-right', 'Right kidney', 'urinary', 'Abdomen', 'organ', {
    description:
      'Bean-shaped retroperitoneal organ; usually slightly lower than the left because of the liver.',
    location: 'Retroperitoneal, posterior abdominal wall, about T12–L3.',
    function: 'Filters blood, forms urine, and regulates fluid, electrolytes and blood pressure.',
    relations: [{ type: 'posterior_to', targetId: 'liver' }],
  }),
  S('kidney-left', 'Left kidney', 'urinary', 'Abdomen', 'organ', {
    description: 'Bean-shaped retroperitoneal organ at about T11–L2.',
  }),
  S('renal-hilum', 'Renal hilum', 'urinary', 'Abdomen', 'region', {
    synonyms: ['hilum of kidney'],
    description:
      'Medial fissure where the renal vein, artery and pelvis enter or leave the kidney.',
  }),
  S('urinary-bladder', 'Urinary bladder', 'urinary', 'Pelvis', 'organ', {
    synonyms: ['bladder'],
    description: 'Distensible muscular reservoir for urine.',
  }),

  // --- Nervous ------------------------------------------------------------------------------
  S('brain', 'Brain', 'nervous', 'Head and neck', 'organ', {
    description: 'Cerebrum, cerebellum and brainstem within the cranial cavity.',
  }),
  S('spinal-cord', 'Spinal cord', 'nervous', 'Thorax', 'organ', {
    description: 'Extends from the medulla to about L1/L2 within the vertebral canal.',
  }),
  S('vagus-nerve', 'Vagus nerve', 'nervous', 'Thorax', 'nerve', {
    synonyms: ['CN X', 'cranial nerve X'],
    description:
      'Tenth cranial nerve; major parasympathetic supply to thoracic and abdominal viscera.',
  }),
  S('hepatic-branch-of-vagus', 'Vagus nerve — hepatic branch', 'nervous', 'Abdomen', 'nerve', {
    parentId: 'vagus-nerve',
    synonyms: ['hepatic branch of vagus'],
    description:
      'Branch of the anterior vagal trunk contributing parasympathetic fibres to the hepatic plexus.',
    relations: [{ type: 'innervates', targetId: 'liver' }],
  }),
  S('hepatic-plexus', 'Hepatic plexus', 'nervous', 'Abdomen', 'nerve', {
    description:
      'Autonomic plexus derived from the coeliac plexus, accompanying the hepatic artery and portal vein.',
    relations: [{ type: 'innervates', targetId: 'liver' }],
  }),
  S('coeliac-plexus', 'Coeliac plexus', 'nervous', 'Abdomen', 'nerve', {
    synonyms: ['celiac plexus', 'solar plexus'],
    description: 'Autonomic plexus around the coeliac trunk.',
  }),
  S('phrenic-nerve', 'Phrenic nerve', 'nervous', 'Thorax', 'nerve', {
    description:
      'C3–C5; motor to the diaphragm and sensory to central diaphragmatic pleura and peritoneum.',
  }),

  // --- Musculoskeletal -------------------------------------------------------------------------
  S('diaphragm', 'Diaphragm', 'musculoskeletal', 'Thorax', 'muscle', {
    description:
      'Musculotendinous dome separating the thoracic and abdominal cavities; the principal muscle of inspiration.',
    location: 'Between thorax and abdomen; right dome higher than the left.',
    function: 'Contracts to increase thoracic volume during inspiration.',
    relations: [{ type: 'superior_to', targetId: 'liver' }],
  }),
  // Structures segmented separately in the Open Anatomy 3D reference model (demo content).
  S('vermiform-appendix', 'Vermiform appendix', 'digestive', 'Abdomen', 'organ', {
    synonyms: ['appendix'],
    description: 'A narrow blind-ended tube arising from the posteromedial wall of the caecum.',
    location: "Right iliac fossa; its base lies deep to McBurney's point.",
  }),
  S('ureter-left', 'Left ureter', 'urinary', 'Abdomen', 'duct', { description: 'Muscular tube carrying urine from the left renal pelvis to the bladder.' }),
  S('ureter-right', 'Right ureter', 'urinary', 'Abdomen', 'duct', { description: 'Muscular tube carrying urine from the right renal pelvis to the bladder.' }),
  S('main-bronchi', 'Main bronchi', 'respiratory', 'Thorax', 'organ', {
    synonyms: ['principal bronchi'],
    description: 'Right and left main bronchi arising at the tracheal bifurcation (carina).',
  }),
  S('larynx', 'Larynx', 'respiratory', 'Head and neck', 'organ', {
    synonyms: ['voice box'],
    description: 'Cartilaginous airway segment containing the vocal folds, from about C3 to C6.',
  }),
  S('cerebellum', 'Cerebellum', 'nervous', 'Head and neck', 'organ', { description: 'Posterior cranial fossa structure coordinating movement and balance.' }),
  S('brainstem', 'Brainstem', 'nervous', 'Head and neck', 'organ', {
    synonyms: ['brain stem'],
    description: 'Midbrain, pons and medulla, connecting the cerebrum with the spinal cord.',
  }),
  S('superior-vena-cava', 'Superior vena cava', 'cardiovascular', 'Thorax', 'vessel', {
    synonyms: ['SVC'],
    description: 'Returns blood from the head, neck and upper limbs to the right atrium.',
  }),
  S('coronary-arteries', 'Coronary arteries', 'cardiovascular', 'Thorax', 'vessel', {
    parentId: 'heart',
    description: 'Right and left coronary arteries and their branches supplying the myocardium.',
  }),
];

export const structureById = new Map(structures.map((s) => [s.id, s]));
export const systemById = new Map(systems.map((s) => [s.id, s]));
