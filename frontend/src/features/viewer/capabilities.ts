/**
 * Capability gating (SRS §2.4, §7.3, FR-023/024/030/034/035, 05-capability-gating.md).
 * Capabilities come ONLY from the model manifest — never from mesh names or geometry.
 * Pure and serialisable: safe to keep in the store and to unit-test.
 */
import type { ManifestComponent, ModelManifest } from '@/api/schemas';

export type Operation = 'select' | 'highlight' | 'hide' | 'isolate' | 'opacity';

const FLAG: Record<Operation, keyof ManifestComponent['capabilities']> = {
  select: 'selectable',
  highlight: 'highlightable',
  hide: 'hideable',
  isolate: 'isolatable',
  opacity: 'opacityAdjustable',
};

const MANIFEST_REASON_KEY: Record<Operation, string> = {
  select: 'selectable',
  highlight: 'highlightable',
  hide: 'hideable',
  isolate: 'isolatable',
  opacity: 'opacityAdjustable',
};

export interface CapabilityIndex {
  modelId: string;
  modelVersion: string;
  isFusedMesh: boolean;
  /** anatomyId → component */
  components: Record<string, ManifestComponent>;
  /** visibility-group name → component anatomy IDs */
  groups: Record<string, string[]>;
  /** scene node / mesh name → anatomyId (the only way a hit resolves to an ID) */
  nodeToAnatomy: Record<string, string>;
}

export type DenialReason =
  | 'no-model'
  | 'text-only'
  | 'fused-mesh'
  | 'not-declared'
  | 'no-isolation-group'
  | 'version-mismatch';

export type CapabilityCheck =
  | { allowed: true }
  | {
      allowed: false;
      reason: DenialReason;
      /** server-authored user-facing text, when provided */ message?: string;
    };

export function buildCapabilityIndex(manifest: ModelManifest): CapabilityIndex {
  const components: Record<string, ManifestComponent> = {};
  const nodeToAnatomy: Record<string, string> = {};
  const nodeCount = (c: ManifestComponent) => new Set([...c.sceneNodeIds, ...c.meshIds]).size;
  for (const component of manifest.components) {
    components[component.anatomyId] = component;
    for (const id of [...component.sceneNodeIds, ...component.meshIds]) {
      // A node may belong to an organ and to one of its parts; hits resolve to the most specific (fewest nodes).
      const current = nodeToAnatomy[id];
      const currentComponent = current ? components[current] : undefined;
      if (!currentComponent || nodeCount(component) < nodeCount(currentComponent))
        nodeToAnatomy[id] = component.anatomyId;
    }
  }
  const groups: Record<string, string[]> = {};
  for (const group of manifest.visibilityGroups) {
    // Ignore group members that the manifest does not actually map (validated manifests never do this).
    groups[group.name] = group.componentIds.filter((id) => id in components);
  }
  return {
    modelId: manifest.modelId,
    modelVersion: manifest.modelVersion,
    isFusedMesh: manifest.isFusedMesh,
    components,
    groups,
    nodeToAnatomy,
  };
}

export function isMapped(index: CapabilityIndex | null, anatomyId: string): boolean {
  return Boolean(index?.components[anatomyId]);
}

/** Resolve a hit-tested node/mesh name to an anatomy ID, or null (FR-024: never guess). */
export function resolveNode(index: CapabilityIndex | null, nodeName: string): string | null {
  return index?.nodeToAnatomy[nodeName] ?? null;
}

/** Smallest declared visibility group containing the component (FR-030). */
export function isolationGroupFor(index: CapabilityIndex | null, anatomyId: string): string | null {
  if (!index) return null;
  let best: string | null = null;
  for (const [name, ids] of Object.entries(index.groups)) {
    if (!ids.includes(anatomyId)) continue;
    if (best === null || ids.length < (index.groups[best]?.length ?? Infinity)) best = name;
  }
  return best;
}

export function checkCapability(
  index: CapabilityIndex | null,
  anatomyId: string | null,
  operation: Operation,
): CapabilityCheck {
  if (!index || !anatomyId) return { allowed: false, reason: 'no-model' };
  if (index.isFusedMesh) return { allowed: false, reason: 'fused-mesh' };
  const component = index.components[anatomyId];
  if (!component) return { allowed: false, reason: 'text-only' };
  if (!component.capabilities[FLAG[operation]]) {
    return {
      allowed: false,
      reason: 'not-declared',
      message: component.disabledReasons[MANIFEST_REASON_KEY[operation]],
    };
  }
  if (operation === 'isolate' && !isolationGroupFor(index, anatomyId))
    return { allowed: false, reason: 'no-isolation-group' };
  return { allowed: true };
}

/** A group operation is allowed only when every member supports it. */
export function checkGroupCapability(
  index: CapabilityIndex | null,
  groupName: string | null,
  operation: Operation,
): CapabilityCheck {
  if (!index) return { allowed: false, reason: 'no-model' };
  const ids = groupName ? index.groups[groupName] : undefined;
  if (!ids || ids.length === 0) return { allowed: false, reason: 'text-only' };
  for (const id of ids) {
    const check = checkCapability(index, id, operation === 'isolate' ? 'select' : operation);
    // Ligaments that follow their layer (hideable=false) may still be hidden with the whole layer.
    if (!check.allowed && !(operation === 'hide' && check.reason === 'not-declared')) return check;
  }
  return { allowed: true };
}

/** Clamp to the FR-033 range: 10–100 %, 10 % steps. */
export function clampOpacity(value: number): number {
  const stepped = Math.round(value * 10) / 10;
  return Math.min(1, Math.max(0.1, stepped));
}
