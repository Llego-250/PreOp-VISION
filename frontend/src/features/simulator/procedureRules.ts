/**
 * Open-appendectomy procedure rules — the single source of truth for what each instrument does
 * to each structure, which actions are surgical errors, and when a step is complete.
 *
 * Pure and serialisable (no Three.js, no DOM, no store): the scene adapter maps pointer, webcam
 * and keyboard input to a {@link SurgicalInteraction}, and only renders the returned events.
 */
import type { InstrumentId } from './procedureConfig';
import type { ErrorCode, ErrorSeverity } from './scoringEngine';

export const WALL_LAYER_COUNT = 5;
/** Cut progress one pointer/webcam stroke adds to a wall layer. */
export const CUT_PROGRESS_PER_STROKE = 0.085;
/** Progress at which a wall layer counts as incised (6 strokes). */
export const LAYER_OPEN_THRESHOLD = 0.48;
/** Max distance (UV units, across the line) of a skin stroke from the McBurney guide line. */
const GUIDE_LINE_TOLERANCE = 0.22;

export type OrganId =
  | 'appendix'
  | 'mesoappendix'
  | 'appendicular_artery'
  | 'cecum'
  | 'terminal_ileum';

export type SurgicalTarget =
  | { kind: 'wall'; layerIndex: number }
  | { kind: 'organ'; organ: OrganId }
  /** The open wound as a whole (retraction, closure). */
  | { kind: 'wound' };

export interface SurgicalInteraction {
  tool: InstrumentId;
  target: SurgicalTarget;
  /** Texture coordinate of an aimed stroke; absent = one deliberate full-length incision. */
  uv?: { x: number; y: number };
}

export interface ProcedureState {
  /** Wall layers incised, from skin (1) to peritoneum (5). */
  openedWallLayers: number;
  wallCutProgress: readonly number[];
  retracted: boolean;
  appendixDelivered: boolean;
  mesoappendixClamped: boolean;
  mesoappendixDivided: boolean;
  arteryClamped: boolean;
  arteryLigated: boolean;
  arteryBleeding: boolean;
  baseLigated: boolean;
  appendixExcised: boolean;
  woundClosed: boolean;
}

export interface ErrorSpec {
  code: ErrorCode;
  severity: ErrorSeverity;
  title: string;
  whyItMatters: string;
  penaltyPoints: number;
}

export type BleedSource =
  | 'appendicular_artery'
  | 'mesoappendix'
  | 'cecal_injury'
  | 'ileal_injury';

export type ProcedureEvent =
  | { type: 'error'; error: ErrorSpec }
  | { type: 'bleed_started'; source: BleedSource; label: string; rateMlPerMin: number }
  | { type: 'bleed_stopped'; source: BleedSource }
  | { type: 'all_bleeds_stopped' }
  | { type: 'gauze_applied' }
  | { type: 'wall_stroke'; layerIndex: number }
  | { type: 'wall_layer_opened'; layerIndex: number }
  | { type: 'wound_retracted' }
  | { type: 'appendix_delivered' }
  | { type: 'mesoappendix_clamped' }
  | { type: 'mesoappendix_divided' }
  | { type: 'artery_clamped' }
  | { type: 'artery_ligated' }
  | { type: 'base_ligated' }
  | { type: 'appendix_excised' }
  | { type: 'wound_closed' }
  | { type: 'step_completed'; stepId: string; message?: string }
  | { type: 'step_assisted'; stepId: string }
  | { type: 'hint'; message: string };

export interface RuleResult {
  state: ProcedureState;
  events: ProcedureEvent[];
}

export function initialProcedureState(): ProcedureState {
  return {
    openedWallLayers: 0,
    wallCutProgress: Array<number>(WALL_LAYER_COUNT).fill(0),
    retracted: false,
    appendixDelivered: false,
    mesoappendixClamped: false,
    mesoappendixDivided: false,
    arteryClamped: false,
    arteryLigated: false,
    arteryBleeding: false,
    baseLigated: false,
    appendixExcised: false,
    woundClosed: false,
  };
}

const ERRORS = {
  wrongSkinInstrument: {
    code: 'wrong_instrument',
    severity: 'warning',
    title: 'Wrong instrument for skin incision',
    whyItMatters: 'Use the #10 Scalpel for a clean skin incision at McBurney’s point.',
    penaltyPoints: 5,
  },
  offTargetIncision: {
    code: 'off_target_incision',
    severity: 'warning',
    title: 'Incision drifted outside McBurney’s zone',
    whyItMatters:
      'Stay aligned along the oblique McBurney line to access the right iliac fossa directly.',
    penaltyPoints: 6,
  },
  cecalInjury: {
    code: 'cecal_injury',
    severity: 'critical',
    title: 'Iatrogenic cecal wall injury',
    whyItMatters:
      'Bowel wall injury increases contamination, abscess, and leak risk; requires immediate inspection & repair.',
    penaltyPoints: 22,
  },
  ilealInjury: {
    code: 'ileal_injury',
    severity: 'critical',
    title: 'Iatrogenic terminal ileum injury',
    whyItMatters: 'Small-bowel injury risks enteric contamination and post-operative sepsis.',
    penaltyPoints: 22,
  },
  unligatedArteryCut: {
    code: 'unligated_artery_cut',
    severity: 'critical',
    title: 'Appendicular artery divided before ligation',
    whyItMatters:
      'Active arterial haemorrhage (~180 mL/min simulated). Apply Kelly Clamp (4) or Suture Ligature (6) immediately to restore haemostasis!',
    penaltyPoints: 30,
  },
  unclampedMesoCut: {
    code: 'unclamped_mesoappendix_cut',
    severity: 'critical',
    title: 'Mesoappendix divided before clamping',
    whyItMatters: 'Dividing unclamped mesentery causes brisk oozing; clamp the mesoappendix first.',
    penaltyPoints: 18,
  },
  missedStumpLigation: {
    code: 'missed_stump_ligation',
    severity: 'critical',
    title: 'Appendix base divided before ligation',
    whyItMatters: 'Unligated appendiceal stump risks enteric leak and abscess (WSES 2020 Statement 4.11).',
    penaltyPoints: 25,
  },
} as const satisfies Record<string, ErrorSpec>;

const isSharp = (tool: InstrumentId) => tool === 'scalpel' || tool === 'scissors';

/** Distance of a skin stroke from the dashed McBurney guide line painted on the skin texture. */
function distanceFromGuideLine(uv: { x: number; y: number }): number {
  return Math.abs((uv.x - 0.5) * 0.62 + (1 - uv.y - 0.5) * -0.78);
}

/** Accumulates state changes and events for one rule evaluation. */
class Outcome {
  state: ProcedureState;
  readonly events: ProcedureEvent[] = [];

  constructor(state: ProcedureState) {
    this.state = state;
  }

  set(patch: Partial<ProcedureState>): void {
    this.state = { ...this.state, ...patch };
  }

  emit(event: ProcedureEvent): void {
    this.events.push(event);
  }

  error(error: ErrorSpec): void {
    this.emit({ type: 'error', error });
  }

  result(): RuleResult {
    return { state: this.state, events: this.events };
  }
}

function openLayer(out: Outcome, layerIndex: number, message?: string): void {
  const progress = [...out.state.wallCutProgress];
  progress[layerIndex] = 1;
  out.set({
    wallCutProgress: progress,
    openedWallLayers: Math.max(out.state.openedWallLayers, layerIndex + 1),
  });
  out.emit({ type: 'wall_layer_opened', layerIndex });
  if (layerIndex === 0) out.emit({ type: 'step_completed', stepId: 'skin_incision', message });
  if (layerIndex === WALL_LAYER_COUNT - 1) {
    out.emit({ type: 'step_completed', stepId: 'open_wall_layers', message });
  }
}

function cutWall(out: Outcome, interaction: SurgicalInteraction, layerIndex: number): void {
  const { state } = out;
  // Only the top closed layer can be cut; opened layers and layers below a closed one are ignored.
  if (layerIndex !== state.openedWallLayers || layerIndex >= WALL_LAYER_COUNT) return;
  if (layerIndex === 0 && interaction.tool !== 'scalpel') {
    out.error(ERRORS.wrongSkinInstrument);
    return;
  }
  if (!interaction.uv) {
    openLayer(out, layerIndex);
    return;
  }
  if (layerIndex === 0 && distanceFromGuideLine(interaction.uv) > GUIDE_LINE_TOLERANCE) {
    out.error(ERRORS.offTargetIncision);
  }
  const progress = [...state.wallCutProgress];
  progress[layerIndex] = Math.min(1, (progress[layerIndex] ?? 0) + CUT_PROGRESS_PER_STROKE);
  out.set({ wallCutProgress: progress });
  out.emit({ type: 'wall_stroke', layerIndex });
  if ((progress[layerIndex] ?? 0) >= LAYER_OPEN_THRESHOLD) openLayer(out, layerIndex);
}

function retract(out: Outcome): void {
  if (out.state.openedWallLayers < WALL_LAYER_COUNT) {
    out.emit({
      type: 'hint',
      message: 'Open every wall layer, including the peritoneum, before retracting.',
    });
    return;
  }
  if (out.state.retracted) return;
  out.set({ retracted: true });
  out.emit({ type: 'wound_retracted' });
  out.emit({
    type: 'step_completed',
    stepId: 'retract_wound',
    message: 'Wound edges retracted wide — cecum and appendix exposed.',
  });
}

function closeWound(out: Outcome): void {
  if (!out.state.appendixExcised) {
    out.emit({ type: 'hint', message: 'Remove the appendix before closing the wound.' });
    return;
  }
  if (out.state.woundClosed) return;
  out.set({ woundClosed: true, arteryBleeding: false });
  out.emit({ type: 'all_bleeds_stopped' });
  out.emit({ type: 'wound_closed' });
  out.emit({
    type: 'step_completed',
    stepId: 'close_layers',
    message: 'Abdominal wall layers and skin closed with interrupted sutures.',
  });
}

function clampArtery(out: Outcome): void {
  const wasBleeding = out.state.arteryBleeding;
  if (out.state.arteryClamped && !wasBleeding) return;
  out.set({ arteryClamped: true, arteryBleeding: false });
  if (wasBleeding) out.emit({ type: 'bleed_stopped', source: 'appendicular_artery' });
  out.emit({ type: 'artery_clamped' });
}

function ligateArtery(out: Outcome): void {
  const wasBleeding = out.state.arteryBleeding;
  if (out.state.arteryLigated && !wasBleeding) return;
  out.set({ arteryLigated: true, arteryBleeding: false });
  if (wasBleeding) out.emit({ type: 'bleed_stopped', source: 'appendicular_artery' });
  out.emit({ type: 'artery_ligated' });
  out.emit({
    type: 'step_completed',
    stepId: 'ligate_artery',
    message: 'Appendicular artery ligated — haemostasis confirmed.',
  });
}

function clampMesoappendix(out: Outcome): void {
  if (out.state.mesoappendixClamped) return;
  out.set({ mesoappendixClamped: true });
  out.emit({ type: 'mesoappendix_clamped' });
}

function divideMesoappendix(out: Outcome): void {
  if (out.state.mesoappendixDivided) return;
  if (!out.state.mesoappendixClamped) {
    out.error(ERRORS.unclampedMesoCut);
    out.emit({
      type: 'bleed_started',
      source: 'mesoappendix',
      label: 'Unclamped mesoappendix ooze',
      rateMlPerMin: 45,
    });
  }
  out.set({ mesoappendixDivided: true });
  out.emit({ type: 'mesoappendix_divided' });
  out.emit({ type: 'step_completed', stepId: 'clamp_divide_mesoappendix' });
}

function deliverAppendix(out: Outcome): void {
  if (out.state.appendixDelivered) return;
  out.set({ appendixDelivered: true });
  out.emit({ type: 'appendix_delivered' });
  out.emit({
    type: 'step_completed',
    stepId: 'deliver_appendix',
    message: 'Appendix delivered into operative window.',
  });
}

function ligateBase(out: Outcome): void {
  if (out.state.baseLigated) return;
  out.set({ baseLigated: true });
  out.emit({ type: 'base_ligated' });
}

function exciseAppendix(out: Outcome): void {
  if (out.state.appendixExcised) return;
  if (!out.state.baseLigated) out.error(ERRORS.missedStumpLigation);
  out.set({ appendixExcised: true });
  out.emit({ type: 'appendix_excised' });
  out.emit({
    type: 'step_completed',
    stepId: 'ligate_excise_base',
    message: 'Appendix divided at base — specimen removed to tray.',
  });
}

function bowelInjury(out: Outcome, organ: 'cecum' | 'terminal_ileum'): void {
  if (organ === 'cecum') {
    out.error(ERRORS.cecalInjury);
    out.emit({ type: 'bleed_started', source: 'cecal_injury', label: 'Cecal serosal tear', rateMlPerMin: 30 });
  } else {
    out.error(ERRORS.ilealInjury);
    out.emit({
      type: 'bleed_started',
      source: 'ileal_injury',
      label: 'Terminal ileal injury',
      rateMlPerMin: 25,
    });
  }
}

function interactWithOrgan(out: Outcome, tool: InstrumentId, organ: OrganId): void {
  if (out.state.openedWallLayers < WALL_LAYER_COUNT) {
    out.emit({ type: 'hint', message: 'Open the abdominal wall down to the peritoneum first.' });
    return;
  }
  switch (organ) {
    case 'cecum':
    case 'terminal_ileum':
      if (isSharp(tool)) bowelInjury(out, organ);
      return;
    case 'appendicular_artery':
      if (isSharp(tool)) {
        const { arteryLigated, arteryClamped, arteryBleeding } = out.state;
        if (arteryLigated || arteryClamped || arteryBleeding) return;
        out.error(ERRORS.unligatedArteryCut);
        out.set({ arteryBleeding: true });
        out.emit({
          type: 'bleed_started',
          source: 'appendicular_artery',
          label: 'Appendicular artery (unligated)',
          rateMlPerMin: 180,
        });
      } else if (tool === 'clamp') clampArtery(out);
      else if (tool === 'ligature') ligateArtery(out);
      return;
    case 'mesoappendix':
      if (tool === 'clamp') clampMesoappendix(out);
      else if (isSharp(tool)) divideMesoappendix(out);
      return;
    case 'appendix':
      if (tool === 'forceps') deliverAppendix(out);
      else if (tool === 'ligature') ligateBase(out);
      else if (isSharp(tool)) exciseAppendix(out);
      return;
  }
}

/** Applies one instrument action to one structure. */
export function resolveInteraction(
  state: ProcedureState,
  interaction: SurgicalInteraction,
): RuleResult {
  const out = new Outcome(state);
  const { tool, target } = interaction;

  if (tool === 'gauze') {
    out.emit({ type: 'gauze_applied' });
    return out.result();
  }
  if (tool === 'retractor' && target.kind !== 'organ') {
    retract(out);
    return out.result();
  }
  if (tool === 'needle_holder' && target.kind !== 'organ') {
    closeWound(out);
    return out.result();
  }

  if (target.kind === 'organ') {
    interactWithOrgan(out, tool, target.organ);
  } else if (target.kind === 'wall') {
    if (isSharp(tool)) {
      cutWall(out, interaction, target.layerIndex);
    } else if (
      tool === 'forceps' &&
      target.layerIndex === WALL_LAYER_COUNT - 1 &&
      state.openedWallLayers === WALL_LAYER_COUNT - 1
    ) {
      openLayer(out, target.layerIndex, 'Peritoneum lifted with forceps and opened safely.');
    }
  }
  return out.result();
}

/**
 * Performs a step correctly on the trainee's behalf (the assist button). Emits `step_assisted`
 * so scoring can withhold credit for it.
 */
export function assistStep(state: ProcedureState, stepId: string): RuleResult {
  const out = new Outcome(state);
  const openRemainingLayers = () => {
    for (let i = out.state.openedWallLayers; i < WALL_LAYER_COUNT; i += 1) openLayer(out, i);
  };

  switch (stepId) {
    case 'skin_incision':
      if (out.state.openedWallLayers === 0) openLayer(out, 0);
      break;
    case 'open_wall_layers':
      openRemainingLayers();
      break;
    case 'retract_wound':
      openRemainingLayers();
      retract(out);
      break;
    case 'deliver_appendix':
      deliverAppendix(out);
      break;
    case 'clamp_divide_mesoappendix':
      if (!out.state.mesoappendixClamped) clampMesoappendix(out);
      divideMesoappendix(out);
      break;
    case 'ligate_artery':
      ligateArtery(out);
      break;
    case 'ligate_excise_base':
      if (!out.state.baseLigated) ligateBase(out);
      exciseAppendix(out);
      break;
    case 'close_layers':
      if (!out.state.appendixExcised) {
        out.emit({ type: 'hint', message: 'Remove the appendix before closing the wound.' });
        return out.result();
      }
      closeWound(out);
      break;
    default:
      return out.result();
  }
  out.emit({ type: 'step_assisted', stepId });
  return out.result();
}
