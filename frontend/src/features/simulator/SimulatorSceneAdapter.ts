import {
  CanvasTexture,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  Raycaster,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from 'three';
import type { GpuQualityPreset } from '@/features/viewer/gpuProfile';
import { XpbdRope } from '@/features/spike/xpbdRope';
import { GlovedHandController } from './glovedHandRig';
import type { TrackedHandFrame } from './handGesture';
import {
  APPENDECTOMY_ANCHORS,
  CASE_SEVERITY_INFO,
  type CaseSeverity,
  type InstrumentId,
} from './procedureConfig';
import { MotionTracker } from './scoringEngine';
import { AtlsVitalsEngine } from './vitalsEngine';
import { createOperatingRoomProps, createSurgicalToolRig, type ActiveToolRig } from './instruments';
import { useSimulatorStore } from '@/stores/simulatorStore';

interface WallLayerPaintState {
  name: string;
  layerIndex: number;
  mesh: Mesh;
  colorCanvas: HTMLCanvasElement;
  colorCtx: CanvasRenderingContext2D | null;
  alphaCanvas: HTMLCanvasElement;
  alphaCtx: CanvasRenderingContext2D | null;
  colorTex: CanvasTexture;
  alphaTex: CanvasTexture;
  material: MeshPhysicalMaterial;
  cutProgress: number;
  baseColor: string;
  fibreAngleRad: number | null;
}

const WALL_LAYER_CONFIGS: readonly {
  name: string;
  baseColor: string;
  roughness: number;
  coat: number;
  fibreAngleRad: number | null;
  fibreColor: string;
  hasGuideLine?: boolean;
}[] = [
  {
    name: 'wall_skin',
    baseColor: '#dfb39e',
    roughness: 0.52,
    coat: 0.2,
    fibreAngleRad: null,
    fibreColor: '',
    hasGuideLine: true,
  },
  {
    name: 'wall_camper_fat',
    baseColor: '#e9c457',
    roughness: 0.44,
    coat: 0.65,
    fibreAngleRad: null,
    fibreColor: '#d9aa3c',
  },
  {
    name: 'wall_eo_aponeurosis',
    baseColor: '#e7e1dc',
    roughness: 0.36,
    coat: 0.72,
    fibreAngleRad: 0.68, // Superolateral to inferomedial
    fibreColor: '#c7bdb5',
  },
  {
    name: 'wall_io_ta_muscle',
    baseColor: '#a6383b',
    roughness: 0.42,
    coat: 0.75,
    fibreAngleRad: -0.72, // Perpendicular gridiron muscle fibres
    fibreColor: '#7d2225',
  },
  {
    name: 'wall_peritoneum',
    baseColor: '#dfc4bf',
    roughness: 0.26,
    coat: 0.88,
    fibreAngleRad: null,
    fibreColor: '#c7a49e',
  },
];

export const APPENDIX_ROPE_COUNT = 26;

/**
 * Imperative Three.js controller owning all simulator GPU resources, UV cut masks,
 * XPBD appendix rope, instanced blood droplets, sutures, ligatures, vitals engine,
 * and motion tracking (ADR 0001: never stores Three.js objects in Zustand).
 */
export class SimulatorSceneAdapter {
  readonly root: Group;
  readonly toolRig: ActiveToolRig;
  readonly vitals = new AtlsVitalsEngine();
  readonly motion = new MotionTracker();
  readonly rope: XpbdRope;

  private readonly preset: GpuQualityPreset;
  private readonly wallLayers: WallLayerPaintState[] = [];
  private readonly deepMeshes = new Map<string, Mesh>();
  private readonly interactableMeshes: Mesh[] = [];
  private readonly orProps: { group: Group; dispose: () => void };
  private readonly glovedHand: GlovedHandController | null = null;
  private readonly raycaster = new Raycaster();
  private readonly rayOrigin = new Vector3();
  private readonly rayDown = new Vector3(0, -1, 0);
  private lastWebcamPinching = false;
  private lastWebcamActionSec = -1;

  // Dynamic surgical visuals
  private readonly ropeMesh: InstancedMesh;
  private readonly dropletsMesh: InstancedMesh;
  private readonly stitchesMesh: InstancedMesh;
  private readonly arteryLigatureRing: Mesh;
  private readonly baseLigatureRing: Mesh;
  private readonly mesoClampMarker: Mesh;

  private readonly dropletPos: Float32Array;
  private readonly dropletVel: Float32Array;
  private readonly dropletLife: Float32Array;
  private nextDropletIdx = 0;

  private readonly dummy = new Object3D();
  private readonly zeroMat = new Matrix4().makeScale(0, 0, 0);
  private readonly tmpMat = new Matrix4();
  private readonly tmpVec = new Vector3();

  private readonly geometriesToDispose: { dispose: () => void }[] = [];
  private readonly materialsToDispose: { dispose: () => void }[] = [];

  private elapsedSec = 0;
  private lastTelemetrySyncSec = 0;
  private squeezeAmount = 0;
  private targetSqueeze = 0;
  private arteryBleedPulseAccum = 0;
  private excisedLiftProgress = 0;
  private toolWorldPos = new Vector3(0, 0.085, 0.02);
  private toolTargetPos = new Vector3(0, 0.085, 0.02);
  private disposed = false;

  constructor(
    loadedScene: Group,
    preset: GpuQualityPreset,
    severity: CaseSeverity,
    loadedHandScene?: Group,
  ) {
    this.preset = preset;
    this.root = new Group();
    this.root.name = 'appendectomy_simulator_root';

    const fieldClone = loadedScene.clone(true);
    this.root.add(fieldClone);

    // Operating room drapes, table, Mayo stand & lamp
    this.orProps = createOperatingRoomProps();
    this.root.add(this.orProps.group);

    // Articulated active tool + surface reticle; real MIT 25-joint gloved hand in Webcam mode
    this.toolRig = createSurgicalToolRig(preset.enableClearcoat);
    this.toolRig.root.position.copy(this.toolWorldPos);
    if (loadedHandScene) {
      this.glovedHand = new GlovedHandController(loadedHandScene, preset.enableClearcoat);
      this.glovedHand.root.visible = false; // Shown automatically when webcam detects user's hand
      this.toolRig.root.add(this.glovedHand.root);
    }
    this.root.add(this.toolRig.root);

    // Register deep organs and upgrade to wet MeshPhysicalMaterial
    const wallNames = new Set(WALL_LAYER_CONFIGS.map((w) => w.name));
    fieldClone.traverse((child) => {
      if (!(child as Mesh).isMesh) return;
      const mesh = child as Mesh;
      if (wallNames.has(mesh.name)) return;

      mesh.castShadow = preset.enableShadows;
      mesh.receiveShadow = true;
      const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const baseColor =
        srcMat && 'color' in srcMat && srcMat.color instanceof Color
          ? srcMat.color.clone()
          : new Color('#c26866');

      const mat = new MeshPhysicalMaterial({
        color: baseColor,
        roughness: mesh.name.includes('artery') ? 0.3 : 0.38,
        metalness: 0,
        clearcoat: preset.enableClearcoat ? 0.82 : 0,
        clearcoatRoughness: 0.1,
        sheen: preset.enableClearcoat ? 0.25 : 0,
        sheenColor: new Color('#ffd4d8'),
      });
      this.materialsToDispose.push(mat);
      mesh.material = mat;
      this.deepMeshes.set(mesh.name, mesh);
      this.interactableMeshes.push(mesh);
    });

    // Build UV-paintable canvas textures for all 5 curved abdominal wall layers
    WALL_LAYER_CONFIGS.forEach((cfg, idx) => {
      const obj = fieldClone.getObjectByName(cfg.name);
      if (!obj || !(obj as Mesh).isMesh) return;
      const mesh = obj as Mesh;
      mesh.receiveShadow = true;

      const size = preset.maskResolution;
      const colorCanvas = document.createElement('canvas');
      colorCanvas.width = size;
      colorCanvas.height = size;
      const colorCtx = colorCanvas.getContext('2d');

      const alphaCanvas = document.createElement('canvas');
      alphaCanvas.width = size;
      alphaCanvas.height = size;
      const alphaCtx = alphaCanvas.getContext('2d');

      const colorTex = new CanvasTexture(colorCanvas);
      colorTex.colorSpace = SRGBColorSpace;
      const alphaTex = new CanvasTexture(alphaCanvas);

      const mat = new MeshPhysicalMaterial({
        map: colorTex,
        alphaMap: alphaTex,
        alphaTest: 0.45,
        side: DoubleSide,
        roughness: cfg.roughness,
        clearcoat: preset.enableClearcoat ? cfg.coat : 0,
        clearcoatRoughness: 0.16,
      });
      mesh.material = mat;

      const state: WallLayerPaintState = {
        name: cfg.name,
        layerIndex: idx,
        mesh,
        colorCanvas,
        colorCtx,
        alphaCanvas,
        alphaCtx,
        colorTex,
        alphaTex,
        material: mat,
        cutProgress: 0,
        baseColor: cfg.baseColor,
        fibreAngleRad: cfg.fibreAngleRad,
      };
      this.paintInitialWallLayer(state, cfg.fibreColor, Boolean(cfg.hasGuideLine));
      this.wallLayers.push(state);
      this.interactableMeshes.push(mesh);
    });

    // XPBD 26-particle soft appendix rope pinned at real BodyParts3D cecal base
    const base = APPENDECTOMY_ANCHORS.anchors.appendixBase;
    this.rope = new XpbdRope(
      APPENDIX_ROPE_COUNT,
      Math.max(0.055, APPENDECTOMY_ANCHORS.anchors.appendixLengthM),
      [base[0], base[1], base[2]],
    );
    const ropeGeo = new SphereGeometry(0.0044, 8, 6);
    const ropeMat = new MeshPhysicalMaterial({
      color: new Color(CASE_SEVERITY_INFO[severity].tint),
      roughness: 0.34,
      clearcoat: preset.enableClearcoat ? 0.85 : 0,
      clearcoatRoughness: 0.08,
    });
    this.geometriesToDispose.push(ropeGeo);
    this.materialsToDispose.push(ropeMat);
    this.ropeMesh = new InstancedMesh(ropeGeo, ropeMat, APPENDIX_ROPE_COUNT);
    this.ropeMesh.visible = false; // Shown during Step 4-6 delivery until base excision
    this.ropeMesh.castShadow = preset.enableShadows;
    this.root.add(this.ropeMesh);

    // Instanced blood droplet pool
    const dropletGeo = new SphereGeometry(0.0016, 6, 5);
    const dropletMat = new MeshPhysicalMaterial({
      color: '#91090c',
      roughness: 0.12,
      clearcoat: preset.enableClearcoat ? 1.0 : 0,
      clearcoatRoughness: 0.04,
    });
    this.geometriesToDispose.push(dropletGeo);
    this.materialsToDispose.push(dropletMat);
    this.dropletsMesh = new InstancedMesh(dropletGeo, dropletMat, preset.maxBloodDroplets);
    this.root.add(this.dropletsMesh);
    this.dropletPos = new Float32Array(preset.maxBloodDroplets * 3);
    this.dropletVel = new Float32Array(preset.maxBloodDroplets * 3);
    this.dropletLife = new Float32Array(preset.maxBloodDroplets);

    // Instanced surgical closure stitches (up to 10 stitches along McBurney incision)
    const stitchGeo = new TorusGeometry(0.0045, 0.00075, 6, 12, Math.PI);
    const stitchMat = new MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.5 });
    this.geometriesToDispose.push(stitchGeo);
    this.materialsToDispose.push(stitchMat);
    this.stitchesMesh = new InstancedMesh(stitchGeo, stitchMat, 10);
    this.stitchesMesh.visible = false;
    this.root.add(this.stitchesMesh);

    // Visible ligature & clamp markers at anatomical anchor coordinates
    const tieGeo = new TorusGeometry(0.0052, 0.001, 8, 18);
    const tieMat = new MeshStandardMaterial({ color: '#2563eb', roughness: 0.45 });
    const clampMat = new MeshStandardMaterial({
      color: '#e2e8f0',
      metalness: 0.9,
      roughness: 0.2,
    });
    this.geometriesToDispose.push(tieGeo);
    this.materialsToDispose.push(tieMat, clampMat);

    this.arteryLigatureRing = new Mesh(tieGeo, tieMat);
    this.arteryLigatureRing.position.set(...APPENDECTOMY_ANCHORS.anchors.arteryLigation);
    this.arteryLigatureRing.visible = false;
    this.root.add(this.arteryLigatureRing);

    this.baseLigatureRing = new Mesh(tieGeo, tieMat);
    this.baseLigatureRing.position.set(...APPENDECTOMY_ANCHORS.anchors.appendixCutPlane);
    this.baseLigatureRing.scale.setScalar(1.3);
    this.baseLigatureRing.visible = false;
    this.root.add(this.baseLigatureRing);

    this.mesoClampMarker = new Mesh(tieGeo, clampMat);
    this.mesoClampMarker.position.set(...APPENDECTOMY_ANCHORS.anchors.mesoappendixClamp);
    this.mesoClampMarker.scale.set(1.5, 0.65, 1.5);
    this.mesoClampMarker.visible = false;
    this.root.add(this.mesoClampMarker);

    this.applyCaseSeverity(severity);
    this.resetAllVisuals();
  }

  applyCaseSeverity(severity: CaseSeverity): void {
    const info = CASE_SEVERITY_INFO[severity];
    const intact = this.deepMeshes.get('FMA14542_vermiform_appendix');
    if (intact) {
      intact.scale.setScalar(info.swellScale);
      if (intact.material instanceof MeshPhysicalMaterial) {
        intact.material.color.set(info.tint);
      }
    }
    if (this.ropeMesh.material instanceof MeshPhysicalMaterial) {
      this.ropeMesh.material.color.set(info.tint);
    }
  }

  private paintInitialWallLayer(
    layer: WallLayerPaintState,
    fibreColor: string,
    hasGuideLine: boolean,
  ): void {
    const size = layer.colorCanvas.width;
    const c = layer.colorCtx;
    const a = layer.alphaCtx;
    if (c) {
      c.fillStyle = layer.baseColor;
      c.fillRect(0, 0, size, size);

      // Subtle organic tissue grain / fat lobules / muscle fibre streaks
      if (layer.fibreAngleRad !== null && fibreColor) {
        c.save();
        c.translate(size / 2, size / 2);
        c.rotate(layer.fibreAngleRad);
        c.strokeStyle = fibreColor;
        c.globalAlpha = 0.45;
        c.lineWidth = Math.max(1.5, size / 220);
        for (let y = -size; y < size; y += Math.max(8, size / 44)) {
          c.beginPath();
          c.moveTo(-size, y);
          c.lineTo(size, y);
          c.stroke();
        }
        c.restore();
      } else if (fibreColor) {
        // Fat lobule stippling or peritoneal sheen speckles
        c.save();
        c.fillStyle = fibreColor;
        c.globalAlpha = 0.25;
        for (let i = 0; i < 90; i += 1) {
          const rx = ((i * 73) % 97) / 97;
          const ry = ((i * 41) % 89) / 89;
          c.beginPath();
          c.arc(rx * size, ry * size, size * 0.018, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }

      if (hasGuideLine) {
        c.save();
        c.strokeStyle = 'rgba(37, 99, 235, 0.72)';
        c.lineWidth = Math.max(2.5, size / 200);
        c.setLineDash([size * 0.025, size * 0.016]);
        c.beginPath();
        c.moveTo(size * 0.3, size * 0.34);
        c.lineTo(size * 0.7, size * 0.66);
        c.stroke();
        c.restore();
      }
      layer.colorTex.needsUpdate = true;
    }

    if (a) {
      a.fillStyle = '#ffffff';
      a.fillRect(0, 0, size, size);
      layer.alphaTex.needsUpdate = true;
    }
    layer.cutProgress = 0;
    if (layer.mesh.morphTargetInfluences) {
      layer.mesh.morphTargetInfluences[0] = 0;
    }
    layer.mesh.visible = true;
  }

  resetAllVisuals(): void {
    this.elapsedSec = 0;
    this.lastTelemetrySyncSec = 0;
    this.excisedLiftProgress = 0;
    this.vitals.reset();
    this.motion.reset();
    this.rope.reset();
    this.dropletLife.fill(0);

    WALL_LAYER_CONFIGS.forEach((cfg, idx) => {
      const layer = this.wallLayers[idx];
      if (layer) this.paintInitialWallLayer(layer, cfg.fibreColor, Boolean(cfg.hasGuideLine));
    });

    // Intact deep anatomy visible; pre-split pieces hidden until cut steps
    this.setMeshVisible('FMA14542_vermiform_appendix', true);
    this.setMeshVisible('FMA14542_appendix_stump', false);
    this.setMeshVisible('FMA14542_appendix_excised', false);
    this.setMeshVisible('FMA14546_mesoappendix_intact', true);
    this.setMeshVisible('FMA14546_mesoappendix_proximal', false);
    this.setMeshVisible('FMA14546_mesoappendix_distal', false);

    const excised = this.deepMeshes.get('FMA14542_appendix_excised');
    if (excised) excised.position.set(0, 0, 0);

    const artery = this.deepMeshes.get('FMA14811_appendicular_artery');
    if (artery && artery.material instanceof MeshPhysicalMaterial) {
      artery.material.color.set('#c4191c');
    }

    this.ropeMesh.visible = false;
    this.stitchesMesh.visible = false;
    this.arteryLigatureRing.visible = false;
    this.baseLigatureRing.visible = false;
    this.mesoClampMarker.visible = false;
  }

  private setMeshVisible(name: string, visible: boolean): void {
    const m = this.deepMeshes.get(name);
    if (m) m.visible = visible;
  }

  setTool(tool: InstrumentId): void {
    this.toolRig.setTool(tool);
    this.motion.recordToolSwitch();
  }

  setPointerTarget(worldPt: Vector3, activeSqueeze: boolean): void {
    this.toolTargetPos.set(worldPt.x, worldPt.y + 0.002, worldPt.z);
    this.targetSqueeze = activeSqueeze ? 1 : 0;
    this.toolRig.setReticleState(activeSqueeze ? 'active' : 'hover');
  }

  /**
   * Drives the real 25-joint MIT WebXR gloved hand from MediaPipe's 21 landmarks,
   * snaps the instrument tip to the tissue surface via raycasting, and triggers real
   * surgical interactions (cutting, retracting, delivering, clamping, ligating, suturing)
   * whenever the user pinches thumb + index finger together.
   */
  applyWebcamHandFrame(frame: TrackedHandFrame): void {
    if (!frame.detected) {
      if (this.glovedHand) this.glovedHand.root.visible = false;
      this.lastWebcamPinching = false;
      this.toolRig.setReticleState('idle');
      return;
    }

    if (this.glovedHand) {
      this.glovedHand.root.visible = true;
      this.glovedHand.applyTrackedHand(frame);
    }

    const x = frame.aimX * 0.082;
    const z = -frame.aimY * 0.072;

    // Surface-assisted raycast straight down onto the visible abdominal wall / deep organs
    this.root.updateMatrixWorld(true);
    this.rayOrigin.set(x, 0.25, z);
    this.raycaster.set(this.rayOrigin, this.rayDown);

    const visibleTargets = this.interactableMeshes.filter((m) => m.visible);
    const hits = this.raycaster.intersectObjects(visibleTargets, false);

    // Filter out already-cut transparent holes on upper wall layers by checking alpha mask
    const surfaceHit = hits.find((hit) => {
      const wl = this.wallLayers.find((w) => w.mesh === hit.object);
      if (!wl || !hit.uv || !wl.alphaCtx) return true;
      const px = Math.max(0, Math.min(wl.alphaCanvas.width - 1, Math.floor(hit.uv.x * wl.alphaCanvas.width)));
      const py = Math.max(
        0,
        Math.min(wl.alphaCanvas.height - 1, Math.floor((1 - hit.uv.y) * wl.alphaCanvas.height)),
      );
      const pixel = wl.alphaCtx.getImageData(px, py, 1, 1).data;
      return (pixel[0] ?? 255) > 100;
    });

    const store = useSimulatorStore.getState();
    const fallbackY = store.openedWallLayers >= 5 ? 0.018 : 0.056 - store.openedWallLayers * 0.005;

    if (surfaceHit) {
      this.toolTargetPos.set(surfaceHit.point.x, surfaceHit.point.y + 0.002, surfaceHit.point.z);
    } else {
      this.toolTargetPos.set(x, fallbackY, z);
    }

    this.targetSqueeze = frame.pinchStrength;
    this.toolRig.setReticleState(frame.pinching ? 'active' : 'hover');

    // Pinch-to-Operate: trigger real cutting / tool actions on tissue & organs!
    if (frame.pinching && store.phase === 'active') {
      const justPinched = !this.lastWebcamPinching;
      const tool = store.activeTool;
      const isContinuous = tool === 'scalpel' || tool === 'scissors' || tool === 'gauze';
      const canFire = justPinched || (isContinuous && this.elapsedSec - this.lastWebcamActionSec >= 0.06);

      if (canFire) {
        this.lastWebcamActionSec = this.elapsedSec;
        if (surfaceHit) {
          this.handleMeshInteraction(
            surfaceHit.object.name,
            surfaceHit.point,
            surfaceHit.uv ? { x: surfaceHit.uv.x, y: surfaceHit.uv.y } : undefined,
          );
        } else if (justPinched) {
          // If pinching directly over the wound cavity on a discrete step (retract/deliver/clamp/ligate),
          // check proximity to anatomical anchors so webcam users can easily perform fine organ steps
          this.tryProximityOrganAction(this.toolTargetPos);
        }
      }
    }

    this.lastWebcamPinching = frame.pinching;
  }

  /** Helps webcam users grab/clamp/ligate small vessels/appendix near anchor points on pinch. */
  private tryProximityOrganAction(pt: Vector3): void {
    const store = useSimulatorStore.getState();
    const tool = store.activeTool;
    const near = (anchor: [number, number, number], radius: number) =>
      Math.hypot(pt.x - anchor[0], pt.z - anchor[2]) <= radius;

    if (tool === 'retractor' && store.openedWallLayers >= 2 && near([0, 0, 0], 0.075)) {
      this.performStepAction('retract_wound');
    } else if (tool === 'forceps' && near(APPENDECTOMY_ANCHORS.anchors.appendixTip, 0.045)) {
      this.performStepAction('deliver_appendix');
    } else if (tool === 'clamp' && near(APPENDECTOMY_ANCHORS.anchors.mesoappendixClamp, 0.04)) {
      this.clampMesoappendix();
    } else if (tool === 'clamp' && store.arteryBleeding) {
      this.clampArtery();
    } else if (tool === 'ligature' && near(APPENDECTOMY_ANCHORS.anchors.arteryLigation, 0.045)) {
      this.performStepAction('ligate_artery');
    } else if (tool === 'ligature' && near(APPENDECTOMY_ANCHORS.anchors.appendixCutPlane, 0.045)) {
      this.ligateAppendixBase();
    } else if (tool === 'needle_holder' && store.appendixExcised && near([0, 0, 0], 0.075)) {
      this.performStepAction('close_layers');
    }
  }

  private emitDroplets(origin: Vector3, count: number, upwardBoost = 0.04): void {
    for (let k = 0; k < count; k += 1) {
      const idx = this.nextDropletIdx;
      this.nextDropletIdx = (idx + 1) % this.preset.maxBloodDroplets;
      const j = idx * 3;
      this.dropletPos[j] = origin.x + (Math.random() - 0.5) * 0.004;
      this.dropletPos[j + 1] = origin.y + 0.002;
      this.dropletPos[j + 2] = origin.z + (Math.random() - 0.5) * 0.004;
      this.dropletVel[j] = (Math.random() - 0.5) * 0.055;
      this.dropletVel[j + 1] = upwardBoost + Math.random() * 0.045;
      this.dropletVel[j + 2] = (Math.random() - 0.5) * 0.055;
      this.dropletLife[idx] = 0.85 + Math.random() * 0.4;
    }
  }

  private stampWallLayer(
    layer: WallLayerPaintState,
    u: number,
    v: number,
    worldPt: Vector3,
    mode: 'cut' | 'blot',
  ): void {
    const size = layer.colorCanvas.width;
    const cx = u * size;
    const cy = (1 - v) * size;

    if (mode === 'blot') {
      if (layer.colorCtx) {
        layer.colorCtx.save();
        layer.colorCtx.globalAlpha = 0.35;
        layer.colorCtx.fillStyle = layer.baseColor;
        layer.colorCtx.beginPath();
        layer.colorCtx.arc(cx, cy, size * 0.045, 0, Math.PI * 2);
        layer.colorCtx.fill();
        layer.colorCtx.restore();
        layer.colorTex.needsUpdate = true;
      }
      return;
    }

    const rBlood = size * 0.032;
    const rCut = size * 0.022;
    if (layer.colorCtx) {
      const grad = layer.colorCtx.createRadialGradient(cx, cy, rCut * 0.4, cx, cy, rBlood);
      grad.addColorStop(0, 'rgba(115, 10, 14, 0.92)');
      grad.addColorStop(0.55, 'rgba(148, 18, 22, 0.52)');
      grad.addColorStop(1, 'rgba(148, 18, 22, 0)');
      layer.colorCtx.fillStyle = grad;
      layer.colorCtx.beginPath();
      layer.colorCtx.arc(cx, cy, rBlood, 0, Math.PI * 2);
      layer.colorCtx.fill();
      layer.colorTex.needsUpdate = true;
    }
    if (layer.alphaCtx) {
      layer.alphaCtx.fillStyle = '#000000';
      layer.alphaCtx.beginPath();
      layer.alphaCtx.arc(cx, cy, rCut, 0, Math.PI * 2);
      layer.alphaCtx.fill();
      layer.alphaTex.needsUpdate = true;
    }
    layer.cutProgress = Math.min(1, layer.cutProgress + 0.085);
    this.vitals.addInstantBloodLoss(1.4);
    this.emitDroplets(worldPt, 2, 0.03);
  }

  /** Programmatically cuts a clean oblique McBurney slit across a wall layer (for step assist / completion). */
  private openWallLayerCleanly(layerIndex: number): void {
    const layer = this.wallLayers[layerIndex];
    if (!layer) return;
    const size = layer.colorCanvas.width;
    if (layer.colorCtx) {
      layer.colorCtx.save();
      layer.colorCtx.strokeStyle = 'rgba(128, 12, 16, 0.85)';
      layer.colorCtx.lineWidth = size * 0.055;
      layer.colorCtx.lineCap = 'round';
      layer.colorCtx.beginPath();
      layer.colorCtx.moveTo(size * 0.3, size * 0.34);
      layer.colorCtx.lineTo(size * 0.7, size * 0.66);
      layer.colorCtx.stroke();
      layer.colorCtx.restore();
      layer.colorTex.needsUpdate = true;
    }
    if (layer.alphaCtx) {
      layer.alphaCtx.save();
      layer.alphaCtx.strokeStyle = '#000000';
      layer.alphaCtx.lineWidth = size * 0.075;
      layer.alphaCtx.lineCap = 'round';
      layer.alphaCtx.beginPath();
      layer.alphaCtx.moveTo(size * 0.3, size * 0.34);
      layer.alphaCtx.lineTo(size * 0.7, size * 0.66);
      layer.alphaCtx.stroke();
      layer.alphaCtx.restore();
      layer.alphaTex.needsUpdate = true;
    }
    layer.cutProgress = 1;
    this.vitals.addInstantBloodLoss(layerIndex === 0 ? 12 : 8);
  }

  /** Handles direct 3D pointer interaction (click or drag) on any organ or wall layer mesh. */
  handleMeshInteraction(meshName: string, worldPt: Vector3, uv?: { x: number; y: number }): void {
    const store = useSimulatorStore.getState();
    if (store.phase !== 'active') return;
    const tool = store.activeTool;

    this.setPointerTarget(worldPt, true);

    // Gauze blots blood anywhere and slows active ooze
    if (tool === 'gauze') {
      const topLayer = this.wallLayers[Math.min(store.openedWallLayers, this.wallLayers.length - 1)];
      if (topLayer && uv) this.stampWallLayer(topLayer, uv.x, uv.y, worldPt, 'blot');
      const damped = this.vitals.applyGauzePressure();
      if (damped > 0) {
        store.appendLog('vitals', 'Surgical gauze pressure applied — active bleeding rate halved temporarily.');
      }
      return;
    }

    // Wall layers (Steps 1, 2, 3, 8)
    const wallLayer = this.wallLayers.find((w) => w.name === meshName);
    if (wallLayer) {
      // Step 8 closure with needle holder
      if (tool === 'needle_holder' && store.appendixExcised) {
        this.performStepAction('close_layers');
        return;
      }

      // Step 3 retraction
      if (tool === 'retractor' && store.openedWallLayers >= 2) {
        this.performStepAction('retract_wound');
        return;
      }

      // Cutting wall layers
      if (tool === 'scalpel' || tool === 'scissors') {
        if (wallLayer.layerIndex === 0 && tool !== 'scalpel') {
          store.recordError({
            code: 'wrong_instrument',
            severity: 'warning',
            title: 'Wrong instrument for skin incision',
            whyItMatters: 'Use the #10 Scalpel for a clean skin incision at McBurney’s point.',
            penaltyPoints: 5,
          });
          return;
        }
        if (uv) {
          // Check distance from oblique McBurney guide line on skin
          if (wallLayer.layerIndex === 0) {
            const distFromLine = Math.abs((uv.x - 0.5) * 0.62 + (1 - uv.y - 0.5) * -0.78);
            if (distFromLine > 0.22) {
              store.recordError({
                code: 'off_target_incision',
                severity: 'warning',
                title: 'Incision drifted outside McBurney’s zone',
                whyItMatters: 'Stay aligned along the oblique McBurney line to access the right iliac fossa directly.',
                penaltyPoints: 6,
              });
            }
          }
          this.stampWallLayer(wallLayer, uv.x, uv.y, worldPt, 'cut');
          if (wallLayer.cutProgress >= 0.48) {
            this.openWallLayerCleanly(wallLayer.layerIndex);
            store.setWallLayerOpened(wallLayer.layerIndex + 1);
            if (wallLayer.layerIndex === 0) {
              store.completeStep('skin_incision');
            } else if (wallLayer.layerIndex >= 4) {
              store.completeStep('open_wall_layers');
            }
          }
        }
        return;
      }

      // Forceps lifting peritoneum safely
      if (tool === 'forceps' && wallLayer.layerIndex === 4 && store.openedWallLayers < 5) {
        this.openWallLayerCleanly(4);
        store.setWallLayerOpened(5);
        store.completeStep(
          'open_wall_layers',
          'Peritoneum lifted with forceps and opened safely — appendix field exposed.',
        );
        return;
      }

      // If abdominal cavity is open and user pinches/clicks near a deep target with forceps/clamp/ligature
      if (store.openedWallLayers >= 4 && (tool === 'forceps' || tool === 'clamp' || tool === 'ligature')) {
        this.tryProximityOrganAction(worldPt);
      }
      return;
    }

    // Deep organ interactions (Steps 4–7 + clinical safety errors!)
    if (meshName === 'FMA14541_cecum_icj' && (tool === 'scalpel' || tool === 'scissors')) {
      this.vitals.addBleed('cecal_injury', 'Cecal serosal tear', 30);
      this.emitDroplets(worldPt, 12, 0.05);
      store.recordError({
        code: 'cecal_injury',
        severity: 'critical',
        title: 'Iatrogenic cecal wall injury',
        whyItMatters: 'Bowel wall injury increases contamination, abscess, and leak risk; requires immediate inspection & repair.',
        penaltyPoints: 22,
      });
      return;
    }

    if (meshName === 'FMA7208_terminal_ileum' && (tool === 'scalpel' || tool === 'scissors')) {
      this.vitals.addBleed('ileal_injury', 'Terminal ileal injury', 25);
      this.emitDroplets(worldPt, 10, 0.05);
      store.recordError({
        code: 'ileal_injury',
        severity: 'critical',
        title: 'Iatrogenic terminal ileum injury',
        whyItMatters: 'Small-bowel injury risks enteric contamination and post-operative sepsis.',
        penaltyPoints: 22,
      });
      return;
    }

    if (meshName === 'FMA14811_appendicular_artery') {
      if ((tool === 'scalpel' || tool === 'scissors') && !store.arteryLigated && !store.arteryClamped) {
        this.triggerArterialBleed();
        return;
      }
      if (tool === 'clamp') {
        this.clampArtery();
        return;
      }
      if (tool === 'ligature') {
        this.performStepAction('ligate_artery');
        return;
      }
    }

    if (meshName === 'FMA14546_mesoappendix_intact') {
      if (tool === 'clamp') {
        this.clampMesoappendix();
        return;
      }
      if (tool === 'scissors' || tool === 'scalpel') {
        this.divideMesoappendix();
        return;
      }
    }

    if (meshName === 'FMA14542_vermiform_appendix') {
      if (tool === 'forceps' && !store.appendixDelivered) {
        this.performStepAction('deliver_appendix');
        return;
      }
      if (tool === 'ligature') {
        this.ligateAppendixBase();
        return;
      }
      if (tool === 'scalpel' || tool === 'scissors') {
        this.exciseAppendix();
      }
    }
  }

  /** Triggered when student cuts unligated appendicular artery (critical safety event!). */
  triggerArterialBleed(): void {
    const store = useSimulatorStore.getState();
    store.setAnatomicalFlag('arteryBleeding', true);
    this.vitals.addBleed('appendicular_artery', 'Appendicular artery (unligated)', 180);
    this.emitDroplets(new Vector3(...APPENDECTOMY_ANCHORS.anchors.arteryLigation), 22, 0.09);
    store.recordError({
      code: 'unligated_artery_cut',
      severity: 'critical',
      title: 'Appendicular artery divided before ligation',
      whyItMatters:
        'Active arterial haemorrhage (~180 mL/min simulated). Apply Kelly Clamp (4) or Suture Ligature (6) immediately to restore haemostasis!',
      penaltyPoints: 30,
    });
  }

  private clampArtery(): void {
    const store = useSimulatorStore.getState();
    store.setAnatomicalFlag('arteryClamped', true);
    store.setAnatomicalFlag('arteryBleeding', false);
    const stopped = this.vitals.stopBleed('appendicular_artery');
    this.arteryLigatureRing.visible = true;
    store.appendLog(
      'vitals',
      stopped
        ? 'Kelly Haemostat applied to appendicular artery — active haemorrhage controlled! Now secure with Suture Ligature.'
        : 'Appendicular artery clamped — ready for Suture Ligature.',
    );
  }

  private clampMesoappendix(): void {
    const store = useSimulatorStore.getState();
    store.setAnatomicalFlag('mesoappendixClamped', true);
    this.vitals.stopBleed('mesoappendix');
    this.mesoClampMarker.visible = true;
    store.appendLog('step', 'Kelly Haemostat clamped across mesoappendix — safe to divide with Metzenbaum Scissors.');
  }

  private divideMesoappendix(): void {
    const store = useSimulatorStore.getState();
    if (!store.mesoappendixClamped) {
      this.vitals.addBleed('mesoappendix', 'Unclamped mesoappendix ooze', 45);
      this.emitDroplets(new Vector3(...APPENDECTOMY_ANCHORS.anchors.mesoappendixClamp), 14, 0.05);
      store.recordError({
        code: 'unclamped_mesoappendix_cut',
        severity: 'critical',
        title: 'Mesoappendix divided before clamping',
        whyItMatters: 'Dividing unclamped mesentery causes brisk oozing; clamp the mesoappendix first.',
        penaltyPoints: 18,
      });
    }
    this.setMeshVisible('FMA14546_mesoappendix_intact', false);
    this.setMeshVisible('FMA14546_mesoappendix_proximal', true);
    this.setMeshVisible('FMA14546_mesoappendix_distal', true);
    const prox = this.deepMeshes.get('FMA14546_mesoappendix_proximal');
    const dist = this.deepMeshes.get('FMA14546_mesoappendix_distal');
    if (prox) prox.position.set(-0.004, 0, -0.003);
    if (dist) dist.position.set(0.005, 0.002, 0.004);
    store.setAnatomicalFlag('mesoappendixDivided', true);
    store.completeStep('clamp_divide_mesoappendix', 'Mesoappendix divided cleanly (pre-split swap).');
  }

  private ligateAppendixBase(): void {
    const store = useSimulatorStore.getState();
    store.setAnatomicalFlag('baseLigated', true);
    this.baseLigatureRing.visible = true;
    store.appendLog(
      'step',
      'Simple ligature secured at appendix base (WSES 2020 Statement 4.11) — ready to excise specimen.',
    );
  }

  private exciseAppendix(): void {
    const store = useSimulatorStore.getState();
    if (!store.baseLigated) {
      store.recordError({
        code: 'missed_stump_ligation',
        severity: 'critical',
        title: 'Appendix base divided before ligation',
        whyItMatters:
          'Unligated appendiceal stump risks enteric leak and abscess (WSES 2020 Statement 4.11).',
        penaltyPoints: 25,
      });
    }
    this.setMeshVisible('FMA14542_vermiform_appendix', false);
    this.ropeMesh.visible = false;
    this.setMeshVisible('FMA14542_appendix_stump', true);
    this.setMeshVisible('FMA14542_appendix_excised', true);
    this.excisedLiftProgress = 0.01;
    this.emitDroplets(new Vector3(...APPENDECTOMY_ANCHORS.anchors.appendixCutPlane), 8, 0.04);
    store.setAnatomicalFlag('appendixExcised', true);
    store.completeStep(
      'ligate_excise_base',
      'Appendix divided at base — stump capped and excised specimen removed to tray.',
    );
  }

  /**
   * Executes or advances a canonical surgical step cleanly (supports keyboard accessibility,
   * guided step-action button, and direct 3D interaction consistently).
   */
  performStepAction(stepId: string): void {
    const store = useSimulatorStore.getState();
    if (store.phase !== 'active') return;

    if (stepId === 'skin_incision') {
      this.openWallLayerCleanly(0);
      store.setWallLayerOpened(1);
      store.completeStep('skin_incision');
      return;
    }

    if (stepId === 'open_wall_layers') {
      const nextLayer = Math.max(1, store.openedWallLayers);
      if (nextLayer < 5) {
        this.openWallLayerCleanly(nextLayer);
        store.setWallLayerOpened(nextLayer + 1);
        store.appendLog(
          'step',
          `Opened abdominal wall layer ${nextLayer + 1}/5 (${WALL_LAYER_CONFIGS[nextLayer]?.name.replace('wall_', '')}).`,
        );
        if (nextLayer + 1 >= 5) {
          store.completeStep('open_wall_layers');
        }
      } else {
        store.completeStep('open_wall_layers');
      }
      return;
    }

    if (stepId === 'retract_wound') {
      // Ensure layers are opened before wide retraction
      for (let i = 0; i < 5; i += 1) {
        if (this.wallLayers[i] && this.wallLayers[i]!.cutProgress < 1) {
          this.openWallLayerCleanly(i);
        }
      }
      store.setWallLayerOpened(5);
      store.setRetractionAmount(1);
      store.completeStep('retract_wound', 'Wound edges retracted wide — cecum and appendix exposed.');
      return;
    }

    if (stepId === 'deliver_appendix') {
      store.setAnatomicalFlag('appendixDelivered', true);
      this.ropeMesh.visible = true;
      this.setMeshVisible('FMA14542_vermiform_appendix', false);
      const tip = APPENDECTOMY_ANCHORS.anchors.appendixTip;
      this.rope.setTipGrab(true, tip[0] * 0.4, tip[1] + 0.032, tip[2] * 0.4);
      store.completeStep('deliver_appendix', 'Appendix delivered into operative window (live XPBD soft chain).');
      return;
    }

    if (stepId === 'clamp_divide_mesoappendix') {
      if (!store.mesoappendixClamped) {
        this.clampMesoappendix();
      } else if (!store.mesoappendixDivided) {
        this.divideMesoappendix();
      }
      return;
    }

    if (stepId === 'ligate_artery') {
      store.setAnatomicalFlag('arteryLigated', true);
      store.setAnatomicalFlag('arteryBleeding', false);
      this.vitals.stopBleed('appendicular_artery');
      this.arteryLigatureRing.visible = true;
      const artery = this.deepMeshes.get('FMA14811_appendicular_artery');
      if (artery && artery.material instanceof MeshPhysicalMaterial) {
        artery.material.color.set('#5a1820'); // Distal devascularised darkening
      }
      store.completeStep('ligate_artery', 'Appendicular artery ligated — haemostasis confirmed.');
      return;
    }

    if (stepId === 'ligate_excise_base') {
      if (!store.baseLigated) {
        this.ligateAppendixBase();
      } else if (!store.appendixExcised) {
        this.exciseAppendix();
      }
      return;
    }

    if (stepId === 'close_layers') {
      // Close wounds smoothly and display instanced stitches along McBurney incision
      this.vitals.stopAllBleeds();
      store.setRetractionAmount(0);
      store.setClosureProgress(1);
      this.stitchesMesh.visible = true;
      const skinY = APPENDECTOMY_ANCHORS.anchors.skinCenter[1] + 0.002;
      for (let i = 0; i < 10; i += 1) {
        const f = i / 9 - 0.5;
        const sx = f * 0.062;
        const sz = f * 0.048;
        this.dummy.position.set(sx, skinY - (sx * sx * 1.15 + sz * sz * 0.95), sz);
        this.dummy.rotation.set(0, -0.68, 0);
        this.dummy.scale.setScalar(1);
        this.dummy.updateMatrix();
        this.stitchesMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.stitchesMesh.instanceMatrix.needsUpdate = true;
      store.completeStep('close_layers', 'Abdominal wall layers and skin closed with interrupted sutures.');
    }
  }

  /** Called every animation frame inside R3F useFrame — zero React re-renders. */
  stepFrame(delta: number): void {
    if (this.disposed) return;
    const dt = Math.min(delta, 1 / 20);
    const store = useSimulatorStore.getState();

    // Smooth instrument + gloved hand tracking & hinge animation
    this.toolWorldPos.lerp(this.toolTargetPos, 0.25);
    this.toolRig.root.position.copy(this.toolWorldPos);
    this.squeezeAmount += (this.targetSqueeze - this.squeezeAmount) * 0.25;
    this.toolRig.setSqueeze(this.squeezeAmount);
    this.targetSqueeze *= 0.85;

    // Blend Blender morph targets ("open") across all 5 abdominal wall layers
    const closedBlend = store.closureProgress;
    for (const layer of this.wallLayers) {
      if (!layer.mesh.morphTargetInfluences) continue;
      const openGoal =
        closedBlend > 0.5
          ? 0.04
          : Math.min(1, layer.cutProgress * 0.55 + store.retractionAmount * 0.5);
      const cur = layer.mesh.morphTargetInfluences[0] ?? 0;
      layer.mesh.morphTargetInfluences[0] = cur + (openGoal - cur) * 0.12;
      // Hide fully retracted deeper walls? Keep visible parted so layers show realistically!
    }

    // Step live 26-particle XPBD appendix chain when delivered
    if (this.ropeMesh.visible) {
      const tip = APPENDECTOMY_ANCHORS.anchors.appendixTip;
      const sway = Math.sin(this.elapsedSec * 2.1) * 0.004;
      this.rope.setTipGrab(true, tip[0] * 0.35 + sway, tip[1] + 0.032, tip[2] * 0.35);
      this.rope.step(dt, 5, -1.4);
      for (let i = 0; i < this.rope.count; i += 1) {
        const j = i * 3;
        this.tmpVec.set(
          this.rope.positions[j] ?? 0,
          this.rope.positions[j + 1] ?? 0,
          this.rope.positions[j + 2] ?? 0,
        );
        const s = 0.72 + (1 - i / this.rope.count) * 0.42;
        this.tmpMat.makeScale(s, s, s);
        this.tmpMat.setPosition(this.tmpVec);
        this.ropeMesh.setMatrixAt(i, this.tmpMat);
      }
      this.ropeMesh.instanceMatrix.needsUpdate = true;
    }

    // Animate excised appendix specimen lifting smoothly out to the Mayo tray
    if (this.excisedLiftProgress > 0 && this.excisedLiftProgress < 1) {
      this.excisedLiftProgress = Math.min(1, this.excisedLiftProgress + dt * 0.65);
      const excised = this.deepMeshes.get('FMA14542_appendix_excised');
      if (excised) {
        const t = this.excisedLiftProgress;
        excised.position.set(t * 0.25, Math.sin(t * Math.PI) * 0.09 + t * 0.035, t * 0.06);
      }
    }

    // Pulsing arterial bleed emitter while unligated artery is actively bleeding
    if (store.phase === 'active' && store.arteryBleeding) {
      this.arteryBleedPulseAccum += dt;
      if (this.arteryBleedPulseAccum >= 0.14) {
        this.arteryBleedPulseAccum = 0;
        this.emitDroplets(new Vector3(...APPENDECTOMY_ANCHORS.anchors.arteryLigation), 4, 0.085);
      }
    }

    // Step instanced blood droplets under gravity (-Y supine)
    const count = this.preset.maxBloodDroplets;
    for (let i = 0; i < count; i += 1) {
      const life = this.dropletLife[i] ?? 0;
      if (life <= 0) {
        this.dropletsMesh.setMatrixAt(i, this.zeroMat);
        continue;
      }
      const nextLife = life - dt * 1.1;
      this.dropletLife[i] = nextLife;
      const j = i * 3;
      const vx = this.dropletVel[j] ?? 0;
      const vy = (this.dropletVel[j + 1] ?? 0) - 0.35 * dt;
      const vz = this.dropletVel[j + 2] ?? 0;
      this.dropletVel[j + 1] = vy;
      const px = (this.dropletPos[j] ?? 0) + vx * dt;
      const py = (this.dropletPos[j + 1] ?? 0) + vy * dt;
      const pz = (this.dropletPos[j + 2] ?? 0) + vz * dt;
      this.dropletPos[j] = px;
      this.dropletPos[j + 1] = py;
      this.dropletPos[j + 2] = pz;
      this.dummy.position.set(px, py, pz);
      this.dummy.scale.setScalar(Math.max(0.01, nextLife));
      this.dummy.updateMatrix();
      this.dropletsMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.dropletsMesh.instanceMatrix.needsUpdate = true;

    // Advance vitals & motion tracking while scenario is active
    if (store.phase === 'active') {
      this.elapsedSec += dt;
      this.motion.sample(this.toolWorldPos.x, this.toolWorldPos.y, this.toolWorldPos.z, dt);
      const vitalsSnap = this.vitals.step(dt);

      if (this.elapsedSec - this.lastTelemetrySyncSec >= 0.25) {
        this.lastTelemetrySyncSec = this.elapsedSec;
        store.syncTelemetry(
          this.elapsedSec,
          vitalsSnap,
          this.vitals.getHistory(),
          this.motion.snapshot(),
        );
      }
    }
  }

  dispose(): void {
    this.disposed = true;
    this.orProps.dispose();
    this.glovedHand?.dispose();
    this.toolRig.dispose();
    for (const w of this.wallLayers) {
      w.colorTex.dispose();
      w.alphaTex.dispose();
      w.material.dispose();
    }
    this.geometriesToDispose.forEach((g) => g.dispose());
    this.materialsToDispose.forEach((m) => m.dispose());
  }
}
