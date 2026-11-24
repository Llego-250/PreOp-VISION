/**
 * ModelAssetAdapter — the ONLY place Three.js scene objects are held (SRS §9.2/§9.3).
 *
 * - Maps anatomy IDs ⇄ meshes using the manifest's scene_node_ids / mesh_ids only.
 * - Applies serialisable store state (visibility, opacity, highlight) imperatively,
 *   so React never re-renders per frame (§9.4).
 * - Owns per-mesh material clones so opacity/highlight never leak between components,
 *   and disposes them (and geometry GPU buffers) on teardown (§9.4, R-08).
 */
import {
  Box3,
  Color,
  Mesh,
  Vector3,
  type Intersection,
  type Material,
  type MeshStandardMaterial,
  type Object3D,
} from 'three';
import type { CapabilityIndex } from './capabilities';

export interface AdapterViewState {
  selectedId: string | null;
  emphasisIds: string[];
  hiddenIds: string[];
  visibleSet: string[] | null;
  opacity: Record<string, number>;
}

export type PickResult =
  { kind: 'hit'; anatomyId: string } | { kind: 'blocked' } | { kind: 'none' };

interface BaseLook {
  opacity: number;
  transparent: boolean;
  depthWrite: boolean;
  emissive: Color | null;
  emissiveIntensity: number;
}

const HIGHLIGHT = new Color('#e0383b');
const SELECTED_INTENSITY = 0.55;
const EMPHASIS_INTENSITY = 0.3;

/** Original (loader-owned) material per mesh, so re-created adapters always clone from pristine state. */
const originalMaterial = new WeakMap<Mesh, Material | Material[]>();

const isStandard = (m: Material): m is MeshStandardMaterial => 'emissive' in m;
const materialsOf = (mesh: Mesh): Material[] =>
  Array.isArray(mesh.material) ? mesh.material : [mesh.material];

function collectMeshes(object: Object3D): Mesh[] {
  const out: Mesh[] = [];
  object.traverse((child) => {
    if ((child as Mesh).isMesh) out.push(child as Mesh);
  });
  return out;
}

export class ModelAssetAdapter {
  private readonly meshesById = new Map<string, Mesh[]>();
  /** Most specific anatomy ID per mesh (what a click resolves to). */
  private readonly idByMesh = new Map<Object3D, string>();
  /** Every anatomy ID that maps a mesh (an organ and its part can share meshes). */
  private readonly idsByMesh = new Map<Mesh, string[]>();
  private readonly contextMeshes: Mesh[] = [];
  private readonly base = new Map<Material, BaseLook>();
  private readonly clones: Material[] = [];
  private disposed = false;

  readonly root: Object3D;
  readonly index: CapabilityIndex;
  /** Nodes the manifest references but the scene lacks (should be empty for a validated asset). */
  readonly missingNodes: string[] = [];

  constructor(root: Object3D, index: CapabilityIndex) {
    this.root = root;
    this.index = index;

    for (const component of Object.values(index.components)) {
      const meshes = new Set<Mesh>();
      for (const nodeId of new Set([...component.sceneNodeIds, ...component.meshIds])) {
        const node = root.getObjectByName(nodeId);
        if (!node) {
          this.missingNodes.push(nodeId);
          continue;
        }
        collectMeshes(node).forEach((m) => meshes.add(m));
      }
      if (meshes.size === 0) continue;
      this.meshesById.set(component.anatomyId, [...meshes]);
      meshes.forEach((m) =>
        this.idsByMesh.set(m, [...(this.idsByMesh.get(m) ?? []), component.anatomyId]),
      );
    }
    for (const [mesh, ids] of this.idsByMesh) {
      const mostSpecific = [...ids].sort(
        (a, b) => this.meshes(a).length - this.meshes(b).length,
      )[0];
      if (mostSpecific) this.idByMesh.set(mesh, mostSpecific);
    }

    for (const mesh of collectMeshes(root)) {
      if (!originalMaterial.has(mesh)) originalMaterial.set(mesh, mesh.material);
      const original = originalMaterial.get(mesh) as Material | Material[];
      const cloned = Array.isArray(original) ? original.map((m) => m.clone()) : original.clone();
      mesh.material = cloned;
      for (const material of materialsOf(mesh)) {
        this.clones.push(material);
        this.base.set(material, {
          opacity: material.opacity,
          transparent: material.transparent,
          depthWrite: material.depthWrite,
          emissive: isStandard(material) ? material.emissive.clone() : null,
          emissiveIntensity: isStandard(material) ? material.emissiveIntensity : 0,
        });
      }
      if (!this.idByMesh.has(mesh)) this.contextMeshes.push(mesh);
    }
  }

  /** Resolve a hit object to an anatomy ID by walking up to a mapped node. Never guesses (FR-024). */
  resolve(object: Object3D | null): string | null {
    for (let current = object; current; current = current.parent) {
      const id = this.idByMesh.get(current);
      if (id) return id;
      if (current === this.root) break;
    }
    return null;
  }

  meshes(anatomyId: string): Mesh[] {
    return this.meshesById.get(anatomyId) ?? [];
  }

  /** World-space bounds of the visible meshes for these IDs (for framing). */
  box(anatomyIds: string[], visibleOnly = true): Box3 | null {
    const box = new Box3();
    let found = false;
    for (const id of anatomyIds) {
      for (const mesh of this.meshes(id)) {
        if (visibleOnly && !mesh.visible) continue;
        mesh.updateWorldMatrix(true, false);
        box.expandByObject(mesh);
        found = true;
      }
    }
    return found ? box : null;
  }

  center(anatomyId: string): Vector3 | null {
    return this.box([anatomyId], false)?.getCenter(new Vector3()) ?? null;
  }

  isVisible(anatomyId: string): boolean {
    return this.meshes(anatomyId).some((m) => m.visible);
  }

  apply(state: AdapterViewState): void {
    if (this.disposed) return;
    const emphasis = new Set(state.emphasisIds);
    const hidden = new Set(state.hiddenIds);
    const isolated = state.visibleSet ? new Set(state.visibleSet) : null;
    for (const [mesh, ids] of this.idsByMesh) {
      // Hidden if ANY mapping ID is hidden; under isolation, visible if ANY mapping ID is in the set.
      const visible =
        !ids.some((id) => hidden.has(id)) && (!isolated || ids.some((id) => isolated.has(id)));
      const factor = Math.min(...ids.map((id) => state.opacity[id] ?? 1));
      const intensity = ids.includes(state.selectedId ?? '')
        ? SELECTED_INTENSITY
        : ids.some((id) => emphasis.has(id))
          ? EMPHASIS_INTENSITY
          : 0;
      mesh.visible = visible;
      for (const material of materialsOf(mesh)) this.style(material, factor, intensity);
    }
    // Unmapped context meshes (e.g. the translucent body shell) are hidden during isolation/presets.
    for (const mesh of this.contextMeshes) mesh.visible = state.visibleSet === null;
  }

  private style(material: Material, opacityFactor: number, highlight: number) {
    const base = this.base.get(material);
    if (!base) return;
    const opacity = base.opacity * opacityFactor;
    const transparent = base.transparent || opacity < 1;
    if (material.transparent !== transparent) material.needsUpdate = true;
    material.transparent = transparent;
    material.opacity = opacity;
    material.depthWrite = transparent ? false : base.depthWrite;
    if (isStandard(material) && base.emissive) {
      if (highlight > 0) {
        material.emissive.copy(HIGHLIGHT);
        material.emissiveIntensity = highlight;
      } else {
        material.emissive.copy(base.emissive);
        material.emissiveIntensity = base.emissiveIntensity;
      }
    }
  }

  /**
   * Decide what a click hit. Hidden objects are skipped; translucent unmapped meshes
   * can be clicked through; an opaque unmapped mesh blocks and assigns no ID (FR-024).
   */
  pick(intersections: Pick<Intersection, 'object'>[]): PickResult {
    for (const { object } of intersections) {
      if (!this.isEffectivelyVisible(object)) continue;
      const id = this.resolve(object);
      if (id) return { kind: 'hit', anatomyId: id };
      const material = (object as Mesh).material as Material | undefined;
      const seeThrough =
        material && !Array.isArray(material) && material.transparent && material.opacity < 1;
      if (!seeThrough) return { kind: 'blocked' };
    }
    return { kind: 'none' };
  }

  private isEffectivelyVisible(object: Object3D): boolean {
    for (let current: Object3D | null = object; current; current = current.parent) {
      if (!current.visible) return false;
    }
    return true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const mesh of collectMeshes(this.root)) {
      const original = originalMaterial.get(mesh);
      if (original) mesh.material = original;
      mesh.geometry.dispose(); // GPU buffers; CPU data stays for a cached re-mount
    }
    this.clones.forEach((m) => m.dispose());
    this.clones.length = 0;
  }
}
