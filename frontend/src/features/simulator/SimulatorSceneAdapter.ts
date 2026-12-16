import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Raycaster,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from 'three';
import type { GpuQualityPreset } from '@/features/viewer/gpuProfile';
import { XpbdRope } from '@/features/spike/xpbdRope';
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
  kind: 'skin' | 'fat' | 'aponeurosis' | 'muscle' | 'peritoneum';
}[] = [
  {
    name: 'wall_skin',
    baseColor: '#dfb49e',
    roughness: 0.48,
    coat: 0.24,
    fibreAngleRad: null,
    fibreColor: '',
    kind: 'skin',
  },
  {
    name: 'wall_camper_fat',
    baseColor: '#e7bd4b',
    roughness: 0.36,
    coat: 0.78,
    fibreAngleRad: null,
    fibreColor: '#c98e28',
    kind: 'fat',
  },
  {
    name: 'wall_eo_aponeurosis',
    baseColor: '#ebe5df',
    roughness: 0.32,
    coat: 0.8,
    fibreAngleRad: 0.68,
    fibreColor: '#c9bfb7',
    kind: 'aponeurosis',
  },
  {
    name: 'wall_io_ta_muscle',
    baseColor: '#9c2d31',
    roughness: 0.38,
    coat: 0.82,
    fibreAngleRad: -0.72,
    fibreColor: '#6d171b',
    kind: 'muscle',
  },
  {
    name: 'wall_peritoneum',
    baseColor: '#e2c5c0',
    roughness: 0.22,
    coat: 0.94,
    fibreAngleRad: null,
    fibreColor: '#c48f8b',
    kind: 'peritoneum',
  },
];

export const APPENDIX_ROPE_COUNT = 26;

/** Generates deterministic procedural wet-serosa vascular albedo + bump textures (zero CDN). */
function createOrganicTextures(): {
  serosaMap: CanvasTexture;
  serosaBump: CanvasTexture;
  fatMap: CanvasTexture;
} {
  const makeCanvas = (size: number) => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return { c, ctx: c.getContext('2d') };
  };

  // 1. Wet pink-salmon bowel/appendix serosa with fine branching capillaries
  const { c: sc, ctx: sctx } = makeCanvas(256);
  if (sctx) {
    sctx.fillStyle = '#cf7270';
    sctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 160; i += 1) {
      const x = (i * 67) % 256;
      const y = (i * 113) % 256;
      const r = 8 + (i % 18);
      sctx.fillStyle = i % 2 === 0 ? 'rgba(244, 175, 170, 0.16)' : 'rgba(150, 48, 52, 0.14)';
      sctx.beginPath();
      sctx.arc(x, y, r, 0, Math.PI * 2);
      sctx.fill();
    }
    // Fine branching subserosal capillaries
    sctx.strokeStyle = 'rgba(145, 22, 28, 0.42)';
    sctx.lineWidth = 1.2;
    for (let v = 0; v < 22; v += 1) {
      let x = (v * 37) % 256;
      let y = (v * 59) % 256;
      sctx.beginPath();
      sctx.moveTo(x, y);
      for (let s = 0; s < 5; s += 1) {
        x += Math.cos(v + s * 0.9) * 14;
        y += Math.sin(v * 1.3 + s * 0.7) * 14;
        sctx.lineTo(x, y);
      }
      sctx.stroke();
    }
  }
  const serosaMap = new CanvasTexture(sc);
  serosaMap.colorSpace = SRGBColorSpace;
  serosaMap.wrapS = RepeatWrapping;
  serosaMap.wrapT = RepeatWrapping;
  serosaMap.repeat.set(2, 2);

  // 2. Organic micro-bump map for wet specular breakup
  const { c: bc, ctx: bctx } = makeCanvas(256);
  if (bctx) {
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 240; i += 1) {
      const x = (i * 43) % 256;
      const y = (i * 89) % 256;
      const r = 4 + (i % 14);
      const grad = bctx.createRadialGradient(x, y, 1, x, y, r);
      grad.addColorStop(0, i % 2 === 0 ? 'rgba(225,225,225,0.45)' : 'rgba(40,40,40,0.4)');
      grad.addColorStop(1, 'rgba(128,128,128,0)');
      bctx.fillStyle = grad;
      bctx.beginPath();
      bctx.arc(x, y, r, 0, Math.PI * 2);
      bctx.fill();
    }
  }
  const serosaBump = new CanvasTexture(bc);
  serosaBump.wrapS = RepeatWrapping;
  serosaBump.wrapT = RepeatWrapping;
  serosaBump.repeat.set(2, 2);

  // 3. Mesoappendix lobulated adipose fat map
  const { c: fc, ctx: fctx } = makeCanvas(256);
  if (fctx) {
    fctx.fillStyle = '#e5be4f';
    fctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 140; i += 1) {
      const x = (i * 59) % 256;
      const y = (i * 97) % 256;
      const r = 6 + (i % 11);
      fctx.fillStyle = i % 2 === 0 ? 'rgba(255, 228, 128, 0.42)' : 'rgba(198, 134, 34, 0.35)';
      fctx.beginPath();
      fctx.arc(x, y, r, 0, Math.PI * 2);
      fctx.fill();
    }
    fctx.strokeStyle = 'rgba(170, 32, 34, 0.36)';
    fctx.lineWidth = 1;
    for (let v = 0; v < 14; v += 1) {
      const x = (v * 47) % 256;
      const y = (v * 73) % 256;
      fctx.beginPath();
      fctx.moveTo(x, y);
      fctx.quadraticCurveTo(x + 20, y - 12, x + 36, y + 14);
      fctx.stroke();
    }
  }
  const fatMap = new CanvasTexture(fc);
  fatMap.colorSpace = SRGBColorSpace;
  fatMap.wrapS = RepeatWrapping;
  fatMap.wrapT = RepeatWrapping;
  fatMap.repeat.set(2, 2);

  return { serosaMap, serosaBump, fatMap };
}

/**
 * Imperative Three.js controller owning all simulator GPU resources, organic tissue maps,
 * UV cut masks, in-wound retractors/clamps/ligatures, XPBD appendix, blood pool & jets,
 * vitals engine, and motion tracking (ADR 0001).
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
  private readonly organicTex: {
    serosaMap: CanvasTexture;
    serosaBump: CanvasTexture;
    fatMap: CanvasTexture;
  };

  private readonly raycaster = new Raycaster();
  private readonly rayOrigin = new Vector3();
  private readonly rayDown = new Vector3(0, -1, 0);
  private lastWebcamPinching = false;
  private lastWebcamActionSec = -1;

  // Dynamic surgical hardware & realism meshes
  private readonly ropeMesh: InstancedMesh;
  private readonly dropletsMesh: InstancedMesh;
  private readonly stitchesMesh: InstancedMesh;
  private readonly bloodPoolMesh: Mesh;
  private readonly retractorPairGroup: Group;
  private readonly retractorLeft: Group;
  private readonly retractorRight: Group;
  private readonly arteryLigatureGroup: Group;
  private readonly baseLigatureGroup: Group;
  private readonly mesoClampGroup: Group;

  private readonly dropletPos: Float32Array;
  private readonly dropletVel: Float32Array;
  private readonly dropletLife: Float32Array;
  private nextDropletIdx = 0;

  private readonly dummy = new Object3D();
  private readonly zeroMat = new Matrix4().makeScale(0, 0, 0);
  private readonly tmpMat = new Matrix4();
  private readonly tmpVec = new Vector3();
  private readonly tmpNext = new Vector3();
  private readonly tmpDir = new Vector3();
  private readonly tmpQuat = new Quaternion();
  private readonly upVec = new Vector3(0, 1, 0);

  private readonly geometriesToDispose: { dispose: () => void }[] = [];
  private readonly materialsToDispose: { dispose: () => void }[] = [];

  private elapsedSec = 0;
  private lastTelemetrySyncSec = 0;
  private squeezeAmount = 0;
  private targetSqueeze = 0;
  private arteryBleedPulseAccum = 0;
  private excisedLiftProgress = 0;
  private woundBloodPoolLevel = 0;
  private toolWorldPos = new Vector3(0, 0.085, 0.02);
  private toolTargetPos = new Vector3(0, 0.085, 0.02);
  private disposed = false;

  constructor(loadedScene: Group, preset: GpuQualityPreset, severity: CaseSeverity) {
    this.preset = preset;
    this.root = new Group();
    this.root.name = 'appendectomy_simulator_root';

    const fieldClone = loadedScene.clone(true);
    this.root.add(fieldClone);

    this.organicTex = createOrganicTextures();

    // Full clinical Operating Theatre room & props
    this.orProps = createOperatingRoomProps();
    this.root.add(this.orProps.group);

    // Clean precision surgical instruments + aiming reticle (no obstructing hand mesh)
    this.toolRig = createSurgicalToolRig(preset.enableClearcoat);
    this.toolRig.root.position.copy(this.toolWorldPos);
    this.root.add(this.toolRig.root);

    // Upgrade deep BodyParts3D organs to realistic wet organic MeshPhysicalMaterials
    const wallNames = new Set(WALL_LAYER_CONFIGS.map((w) => w.name));
    fieldClone.traverse((child) => {
      if (!(child as Mesh).isMesh) return;
      const mesh = child as Mesh;
      if (wallNames.has(mesh.name)) return;

      mesh.castShadow = preset.enableShadows;
      mesh.receiveShadow = true;

      const isArtery = mesh.name.includes('artery');
      const isMeso = mesh.name.includes('mesoappendix');
      const isAppendix = mesh.name.includes('appendix') && !isMeso;

      const mat = new MeshPhysicalMaterial({
        color: isArtery
          ? new Color('#c9181d')
          : isMeso
            ? new Color('#f3d375')
            : isAppendix
              ? new Color(CASE_SEVERITY_INFO[severity].tint)
              : new Color('#e89996'),
        map: isArtery ? null : isMeso ? this.organicTex.fatMap : this.organicTex.serosaMap,
        bumpMap: this.organicTex.serosaBump,
        bumpScale: isArtery ? 0.0004 : 0.0014,
        roughness: isArtery ? 0.24 : isMeso ? 0.36 : 0.32,
        metalness: 0,
        clearcoat: preset.enableClearcoat ? 0.92 : 0,
        clearcoatRoughness: 0.07,
        sheen: preset.enableClearcoat ? 0.32 : 0,
        sheenColor: new Color(isMeso ? '#fff0b8' : '#ffd0d4'),
      });
      this.materialsToDispose.push(mat);
      mesh.material = mat;
      this.deepMeshes.set(mesh.name, mesh);
      this.interactableMeshes.push(mesh);
    });

    // UV-paintable realistic 5-layer McBurney abdominal wall stack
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
        bumpMap: this.organicTex.serosaBump,
        bumpScale: cfg.kind === 'skin' ? 0.0005 : 0.0012,
        alphaTest: 0.45,
        side: DoubleSide,
        roughness: cfg.roughness,
        clearcoat: preset.enableClearcoat ? cfg.coat : 0,
        clearcoatRoughness: cfg.kind === 'skin' ? 0.25 : 0.1,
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
      this.paintInitialWallLayer(state, cfg.fibreColor, cfg.kind);
      this.wallLayers.push(state);
      this.interactableMeshes.push(mesh);
    });

    // Dynamic glossy wound-bed blood pool inside the surgical cavity (responds to bleeding & gauze blot)
    const poolGeo = new CircleGeometry(0.036, 24);
    const poolMat = new MeshPhysicalMaterial({
      color: '#6b060a',
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: preset.enableClearcoat ? 1.0 : 0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.geometriesToDispose.push(poolGeo);
    this.materialsToDispose.push(poolMat);
    this.bloodPoolMesh = new Mesh(poolGeo, poolMat);
    this.bloodPoolMesh.rotation.x = -Math.PI / 2;
    this.bloodPoolMesh.position.set(0.004, -0.004, 0.006);
    this.bloodPoolMesh.visible = false;
    this.root.add(this.bloodPoolMesh);

    // Physical twin stainless Army-Navy retractors locked into wound margins (Step 3)
    const steelMat = new MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.92, roughness: 0.18 });
    this.materialsToDispose.push(steelMat);
    this.retractorPairGroup = new Group();
    this.retractorLeft = new Group();
    this.retractorRight = new Group();
    const bladeGeo = new BoxGeometry(0.014, 0.022, 0.0022);
    const handleGeo = new BoxGeometry(0.013, 0.0022, 0.075);
    this.geometriesToDispose.push(bladeGeo, handleGeo);

    for (const [grp, side] of [
      [this.retractorLeft, -1],
      [this.retractorRight, 1],
    ] as const) {
      const blade = new Mesh(bladeGeo, steelMat);
      blade.position.set(0, -0.008, 0);
      const handle = new Mesh(handleGeo, steelMat);
      handle.position.set(0, 0.004, side * 0.038);
      handle.rotation.x = side * 0.15;
      grp.add(blade, handle);
      grp.rotation.y = -0.68;
      this.retractorPairGroup.add(grp);
    }
    this.retractorPairGroup.position.set(0, APPENDECTOMY_ANCHORS.anchors.skinCenter[1], 0);
    this.retractorPairGroup.visible = false;
    this.root.add(this.retractorPairGroup);

    // Smooth continuous XPBD soft appendix (elongated overlapping wet serosal capsules!)
    const base = APPENDECTOMY_ANCHORS.anchors.appendixBase;
    this.rope = new XpbdRope(
      APPENDIX_ROPE_COUNT,
      Math.max(0.058, APPENDECTOMY_ANCHORS.anchors.appendixLengthM),
      [base[0], base[1], base[2]],
    );
    const segGeo = new CylinderGeometry(0.0044, 0.0042, 0.0052, 10);
    const segMat = new MeshPhysicalMaterial({
      color: new Color(CASE_SEVERITY_INFO[severity].tint),
      map: this.organicTex.serosaMap,
      bumpMap: this.organicTex.serosaBump,
      bumpScale: 0.0014,
      roughness: 0.3,
      clearcoat: preset.enableClearcoat ? 0.94 : 0,
      clearcoatRoughness: 0.06,
      sheen: preset.enableClearcoat ? 0.35 : 0,
    });
    this.geometriesToDispose.push(segGeo);
    this.materialsToDispose.push(segMat);
    this.ropeMesh = new InstancedMesh(segGeo, segMat, APPENDIX_ROPE_COUNT);
    this.ropeMesh.visible = false;
    this.ropeMesh.castShadow = preset.enableShadows;
    this.root.add(this.ropeMesh);

    // Pulsing instanced arterial blood droplets
    const dropletGeo = new SphereGeometry(0.0017, 6, 5);
    const dropletMat = new MeshPhysicalMaterial({
      color: '#8c080c',
      roughness: 0.1,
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

    // Interrupted nylon skin sutures (Step 8)
    const stitchGeo = new TorusGeometry(0.0048, 0.0007, 6, 12, Math.PI);
    const stitchMat = new MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.45 });
    this.geometriesToDispose.push(stitchGeo);
    this.materialsToDispose.push(stitchMat);
    this.stitchesMesh = new InstancedMesh(stitchGeo, stitchMat, 10);
    this.stitchesMesh.visible = false;
    this.root.add(this.stitchesMesh);

    // Silk suture ligatures with crossed knot tails (Steps 6 & 7)
    const silkMat = new MeshStandardMaterial({ color: '#1e293b', roughness: 0.55 });
    const tieRingGeo = new TorusGeometry(0.0052, 0.0009, 8, 18);
    const knotTailGeo = new CylinderGeometry(0.00055, 0.00055, 0.011, 6);
    this.geometriesToDispose.push(tieRingGeo, knotTailGeo);
    this.materialsToDispose.push(silkMat);

    const buildSilkTie = (scale: number) => {
      const grp = new Group();
      const ring = new Mesh(tieRingGeo, silkMat);
      const t1 = new Mesh(knotTailGeo, silkMat);
      t1.position.set(0.004, 0.006, 0.002);
      t1.rotation.set(0.3, 0, -0.45);
      const t2 = new Mesh(knotTailGeo, silkMat);
      t2.position.set(-0.004, 0.006, -0.002);
      t2.rotation.set(-0.25, 0, 0.45);
      grp.add(ring, t1, t2);
      grp.scale.setScalar(scale);
      grp.visible = false;
      return grp;
    };

    this.arteryLigatureGroup = buildSilkTie(0.9);
    this.arteryLigatureGroup.position.set(...APPENDECTOMY_ANCHORS.anchors.arteryLigation);
    this.root.add(this.arteryLigatureGroup);

    this.baseLigatureGroup = buildSilkTie(1.3);
    this.baseLigatureGroup.position.set(...APPENDECTOMY_ANCHORS.anchors.appendixCutPlane);
    this.root.add(this.baseLigatureGroup);

    // Physical miniature stainless Kelly haemostat clamped on mesoappendix (Step 5)
    this.mesoClampGroup = new Group();
    const jawGeo = new BoxGeometry(0.0032, 0.002, 0.022);
    const shaftGeo = new CylinderGeometry(0.0014, 0.0014, 0.055, 8);
    this.geometriesToDispose.push(jawGeo, shaftGeo);
    const clampJaw = new Mesh(jawGeo, steelMat);
    const clampShaft = new Mesh(shaftGeo, steelMat);
    clampShaft.position.set(0.015, 0.024, 0.018);
    clampShaft.rotation.set(0.65, 0, -0.48);
    this.mesoClampGroup.add(clampJaw, clampShaft);
    this.mesoClampGroup.position.set(...APPENDECTOMY_ANCHORS.anchors.mesoappendixClamp);
    this.mesoClampGroup.visible = false;
    this.root.add(this.mesoClampGroup);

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
    kind: 'skin' | 'fat' | 'aponeurosis' | 'muscle' | 'peritoneum',
  ): void {
    const size = layer.colorCanvas.width;
    const c = layer.colorCtx;
    const a = layer.alphaCtx;
    if (c) {
      c.fillStyle = layer.baseColor;
      c.fillRect(0, 0, size, size);

      if (kind === 'skin') {
        // Subtle skin tone variation + Betadine/povidone-iodine amber antiseptic prep wash
        const prepGrad = c.createRadialGradient(
          size * 0.5,
          size * 0.5,
          size * 0.04,
          size * 0.5,
          size * 0.5,
          size * 0.42,
        );
        prepGrad.addColorStop(0, 'rgba(180, 92, 26, 0.34)');
        prepGrad.addColorStop(0.68, 'rgba(196, 110, 32, 0.22)');
        prepGrad.addColorStop(1, 'rgba(196, 110, 32, 0)');
        c.fillStyle = prepGrad;
        c.fillRect(0, 0, size, size);

        // Fine natural skin micro-grain
        c.fillStyle = 'rgba(120, 74, 58, 0.08)';
        for (let i = 0; i < 220; i += 1) {
          c.fillRect(((i * 61) % 997) * (size / 997), ((i * 137) % 991) * (size / 991), 2, 2);
        }

        // Gentian-violet surgical skin marker dashed McBurney incision guide
        c.save();
        c.strokeStyle = 'rgba(79, 45, 148, 0.78)';
        c.lineWidth = Math.max(2.5, size / 190);
        c.setLineDash([size * 0.024, size * 0.015]);
        c.beginPath();
        c.moveTo(size * 0.3, size * 0.34);
        c.lineTo(size * 0.7, size * 0.66);
        c.stroke();
        c.restore();
      } else if (kind === 'fat') {
        // Rich lobulated golden-yellow subcutaneous adipose tissue + micro-capillaries
        for (let i = 0; i < 200; i += 1) {
          const rx = ((i * 73) % 97) / 97;
          const ry = ((i * 41) % 89) / 89;
          const r = size * (0.016 + (i % 5) * 0.004);
          const g = c.createRadialGradient(rx * size - r * 0.25, ry * size - r * 0.25, r * 0.1, rx * size, ry * size, r);
          g.addColorStop(0, 'rgba(255, 232, 134, 0.65)');
          g.addColorStop(0.75, 'rgba(225, 172, 52, 0.45)');
          g.addColorStop(1, 'rgba(166, 98, 28, 0.42)');
          c.fillStyle = g;
          c.beginPath();
          c.arc(rx * size, ry * size, r, 0, Math.PI * 2);
          c.fill();
        }
        c.strokeStyle = 'rgba(175, 28, 32, 0.32)';
        c.lineWidth = Math.max(1, size / 350);
        for (let v = 0; v < 18; v += 1) {
          const x = ((v * 53) % 89) * (size / 89);
          const y = ((v * 31) % 83) * (size / 83);
          c.beginPath();
          c.moveTo(x, y);
          c.quadraticCurveTo(x + size * 0.04, y - size * 0.03, x + size * 0.08, y + size * 0.04);
          c.stroke();
        }
      } else if (kind === 'aponeurosis' || kind === 'muscle') {
        // Dense anatomical fibre bundles along clinical split orientation
        c.save();
        c.translate(size / 2, size / 2);
        c.rotate(layer.fibreAngleRad ?? 0);
        const step = Math.max(5, size / 64);
        for (let y = -size; y < size; y += step) {
          c.strokeStyle = y % (step * 3) === 0 ? 'rgba(255,255,255,0.22)' : fibreColor;
          c.globalAlpha = kind === 'muscle' ? 0.58 : 0.45;
          c.lineWidth = Math.max(1.5, size / 210);
          c.beginPath();
          c.moveTo(-size, y);
          c.lineTo(size, y);
          c.stroke();
        }
        c.restore();
      } else if (kind === 'peritoneum') {
        // Glossy wet translucent serosa with fine pink vessels
        c.strokeStyle = 'rgba(182, 52, 58, 0.38)';
        c.lineWidth = Math.max(1.2, size / 320);
        for (let v = 0; v < 24; v += 1) {
          const x = ((v * 43) % 97) * (size / 97);
          const y = ((v * 67) % 89) * (size / 89);
          c.beginPath();
          c.moveTo(x, y);
          c.bezierCurveTo(
            x + size * 0.04,
            y - size * 0.02,
            x + size * 0.02,
            y + size * 0.05,
            x + size * 0.07,
            y + size * 0.06,
          );
          c.stroke();
        }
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
    this.woundBloodPoolLevel = 0;
    this.vitals.reset();
    this.motion.reset();
    this.rope.reset();
    this.dropletLife.fill(0);

    WALL_LAYER_CONFIGS.forEach((cfg, idx) => {
      const layer = this.wallLayers[idx];
      if (layer) this.paintInitialWallLayer(layer, cfg.fibreColor, cfg.kind);
    });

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
      artery.material.color.set('#c9181d');
    }

    this.ropeMesh.visible = false;
    this.stitchesMesh.visible = false;
    this.bloodPoolMesh.visible = false;
    this.retractorPairGroup.visible = false;
    this.arteryLigatureGroup.visible = false;
    this.baseLigatureGroup.visible = false;
    this.mesoClampGroup.visible = false;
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
   * Drives the surgical instrument directly from MediaPipe's 21 real hand landmarks (with ZERO
   * obstructing 3D hand mesh), snapping onto the tissue surface via raycasting and triggering
   * real surgical cutting/retracting/clamping/ligating/suturing on Pinch.
   */
  applyWebcamHandFrame(frame: TrackedHandFrame): void {
    if (!frame.detected) {
      this.lastWebcamPinching = false;
      this.toolRig.setReticleState('idle');
      return;
    }

    const x = frame.aimX * 0.082;
    const z = -frame.aimY * 0.072;

    this.root.updateMatrixWorld(true);
    this.rayOrigin.set(x, 0.25, z);
    this.raycaster.set(this.rayOrigin, this.rayDown);

    const visibleTargets = this.interactableMeshes.filter((m) => m.visible);
    const hits = this.raycaster.intersectObjects(visibleTargets, false);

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

    if (frame.pinching && store.phase === 'active') {
      const justPinched = !this.lastWebcamPinching;
      const tool = store.activeTool;
      const isContinuous = tool === 'scalpel' || tool === 'scissors' || tool === 'gauze';
      const canFire =
        justPinched || (isContinuous && this.elapsedSec - this.lastWebcamActionSec >= 0.06);

      if (canFire) {
        this.lastWebcamActionSec = this.elapsedSec;
        if (surfaceHit) {
          this.handleMeshInteraction(
            surfaceHit.object.name,
            surfaceHit.point,
            surfaceHit.uv ? { x: surfaceHit.uv.x, y: surfaceHit.uv.y } : undefined,
          );
        } else if (justPinched) {
          this.tryProximityOrganAction(this.toolTargetPos);
        }
      }
    }

    this.lastWebcamPinching = frame.pinching;
  }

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

  private emitDroplets(origin: Vector3, count: number, upwardBoost = 0.045): void {
    for (let k = 0; k < count; k += 1) {
      const idx = this.nextDropletIdx;
      this.nextDropletIdx = (idx + 1) % this.preset.maxBloodDroplets;
      const j = idx * 3;
      this.dropletPos[j] = origin.x + (Math.random() - 0.5) * 0.004;
      this.dropletPos[j + 1] = origin.y + 0.002;
      this.dropletPos[j + 2] = origin.z + (Math.random() - 0.5) * 0.004;
      this.dropletVel[j] = (Math.random() - 0.5) * 0.055;
      this.dropletVel[j + 1] = upwardBoost + Math.random() * 0.048;
      this.dropletVel[j + 2] = (Math.random() - 0.5) * 0.055;
      this.dropletLife[idx] = 0.85 + Math.random() * 0.4;
    }
    this.woundBloodPoolLevel = Math.min(1, this.woundBloodPoolLevel + count * 0.012);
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
        layer.colorCtx.globalAlpha = 0.38;
        layer.colorCtx.fillStyle = layer.baseColor;
        layer.colorCtx.beginPath();
        layer.colorCtx.arc(cx, cy, size * 0.05, 0, Math.PI * 2);
        layer.colorCtx.fill();
        layer.colorCtx.restore();
        layer.colorTex.needsUpdate = true;
      }
      this.woundBloodPoolLevel = Math.max(0, this.woundBloodPoolLevel - 0.14);
      return;
    }

    const rBlood = size * 0.036;
    const rCut = size * 0.022;
    if (layer.colorCtx) {
      const grad = layer.colorCtx.createRadialGradient(cx, cy, rCut * 0.45, cx, cy, rBlood);
      grad.addColorStop(0, 'rgba(92, 6, 10, 0.96)');
      grad.addColorStop(0.5, 'rgba(138, 12, 18, 0.65)');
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
    this.emitDroplets(worldPt, 2, 0.032);
  }

  private openWallLayerCleanly(layerIndex: number): void {
    const layer = this.wallLayers[layerIndex];
    if (!layer) return;
    const size = layer.colorCanvas.width;
    if (layer.colorCtx) {
      layer.colorCtx.save();
      // Deep coagulated wound rim + crimson edge ooze
      layer.colorCtx.strokeStyle = 'rgba(104, 8, 12, 0.9)';
      layer.colorCtx.lineWidth = size * 0.068;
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
      layer.alphaCtx.lineWidth = size * 0.082;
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
    this.woundBloodPoolLevel = Math.min(1, this.woundBloodPoolLevel + 0.09);
  }

  handleMeshInteraction(meshName: string, worldPt: Vector3, uv?: { x: number; y: number }): void {
    const store = useSimulatorStore.getState();
    if (store.phase !== 'active') return;
    const tool = store.activeTool;

    this.setPointerTarget(worldPt, true);

    if (tool === 'gauze') {
      const topLayer = this.wallLayers[Math.min(store.openedWallLayers, this.wallLayers.length - 1)];
      if (topLayer && uv) this.stampWallLayer(topLayer, uv.x, uv.y, worldPt, 'blot');
      else this.woundBloodPoolLevel = Math.max(0, this.woundBloodPoolLevel - 0.18);
      const damped = this.vitals.applyGauzePressure();
      if (damped > 0) {
        store.appendLog(
          'vitals',
          'Surgical gauze pressure applied — pooled blood blotted and active oozing halved.',
        );
      }
      return;
    }

    const wallLayer = this.wallLayers.find((w) => w.name === meshName);
    if (wallLayer) {
      if (tool === 'needle_holder' && store.appendixExcised) {
        this.performStepAction('close_layers');
        return;
      }

      if (tool === 'retractor' && store.openedWallLayers >= 2) {
        this.performStepAction('retract_wound');
        return;
      }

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
          if (wallLayer.layerIndex === 0) {
            const distFromLine = Math.abs((uv.x - 0.5) * 0.62 + (1 - uv.y - 0.5) * -0.78);
            if (distFromLine > 0.22) {
              store.recordError({
                code: 'off_target_incision',
                severity: 'warning',
                title: 'Incision drifted outside McBurney’s zone',
                whyItMatters:
                  'Stay aligned along the oblique McBurney line to access the right iliac fossa directly.',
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

      if (tool === 'forceps' && wallLayer.layerIndex === 4 && store.openedWallLayers < 5) {
        this.openWallLayerCleanly(4);
        store.setWallLayerOpened(5);
        store.completeStep(
          'open_wall_layers',
          'Peritoneum lifted with forceps and opened safely — appendix field exposed.',
        );
        return;
      }

      if (
        store.openedWallLayers >= 4 &&
        (tool === 'forceps' || tool === 'clamp' || tool === 'ligature')
      ) {
        this.tryProximityOrganAction(worldPt);
      }
      return;
    }

    if (meshName === 'FMA14541_cecum_icj' && (tool === 'scalpel' || tool === 'scissors')) {
      this.vitals.addBleed('cecal_injury', 'Cecal serosal tear', 30);
      this.emitDroplets(worldPt, 12, 0.05);
      store.recordError({
        code: 'cecal_injury',
        severity: 'critical',
        title: 'Iatrogenic cecal wall injury',
        whyItMatters:
          'Bowel wall injury increases contamination, abscess, and leak risk; requires immediate inspection & repair.',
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

  triggerArterialBleed(): void {
    const store = useSimulatorStore.getState();
    store.setAnatomicalFlag('arteryBleeding', true);
    this.vitals.addBleed('appendicular_artery', 'Appendicular artery (unligated)', 180);
    this.emitDroplets(new Vector3(...APPENDECTOMY_ANCHORS.anchors.arteryLigation), 22, 0.095);
    store.recordError({
      code: 'unligated_artery_cut',
      severity: 'critical',
      title: 'Appendicular artery divided before ligation',
      whyItMatters:
        'Active pulsing arterial haemorrhage (~180 mL/min simulated). Apply Kelly Clamp (4) or Suture Ligature (6) immediately!',
      penaltyPoints: 30,
    });
  }

  private clampArtery(): void {
    const store = useSimulatorStore.getState();
    store.setAnatomicalFlag('arteryClamped', true);
    store.setAnatomicalFlag('arteryBleeding', false);
    const stopped = this.vitals.stopBleed('appendicular_artery');
    this.arteryLigatureGroup.visible = true;
    store.appendLog(
      'vitals',
      stopped
        ? 'Kelly Haemostat applied to appendicular artery — arterial jet controlled! Secure with silk ligature.'
        : 'Appendicular artery clamped — ready for silk ligature.',
    );
  }

  private clampMesoappendix(): void {
    const store = useSimulatorStore.getState();
    store.setAnatomicalFlag('mesoappendixClamped', true);
    this.vitals.stopBleed('mesoappendix');
    this.mesoClampGroup.visible = true;
    store.appendLog(
      'step',
      'Kelly Haemostat locked across mesoappendix — safe to divide with Metzenbaum Scissors.',
    );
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
    store.completeStep('clamp_divide_mesoappendix', 'Mesoappendix divided cleanly.');
  }

  private ligateAppendixBase(): void {
    const store = useSimulatorStore.getState();
    store.setAnatomicalFlag('baseLigated', true);
    this.baseLigatureGroup.visible = true;
    store.appendLog(
      'step',
      'Simple silk ligature secured at appendix base (WSES 2020 Statement 4.11) — ready to excise.',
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
    this.mesoClampGroup.visible = false;
    this.setMeshVisible('FMA14542_appendix_stump', true);
    this.setMeshVisible('FMA14542_appendix_excised', true);
    this.excisedLiftProgress = 0.01;
    this.emitDroplets(new Vector3(...APPENDECTOMY_ANCHORS.anchors.appendixCutPlane), 8, 0.04);
    store.setAnatomicalFlag('appendixExcised', true);
    store.completeStep(
      'ligate_excise_base',
      'Appendix excised — stump capped and specimen transferred to kidney basin on Mayo stand.',
    );
  }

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
      for (let i = 0; i < 5; i += 1) {
        if (this.wallLayers[i] && this.wallLayers[i]!.cutProgress < 1) {
          this.openWallLayerCleanly(i);
        }
      }
      store.setWallLayerOpened(5);
      store.setRetractionAmount(1);
      this.retractorPairGroup.visible = true;
      store.completeStep(
        'retract_wound',
        'Twin Army-Navy retractors positioned — cecum and appendix clearly exposed.',
      );
      return;
    }

    if (stepId === 'deliver_appendix') {
      store.setAnatomicalFlag('appendixDelivered', true);
      this.ropeMesh.visible = true;
      this.setMeshVisible('FMA14542_vermiform_appendix', false);
      const tip = APPENDECTOMY_ANCHORS.anchors.appendixTip;
      this.rope.setTipGrab(true, tip[0] * 0.4, tip[1] + 0.032, tip[2] * 0.4);
      store.completeStep('deliver_appendix', 'Appendix delivered into operative window (live XPBD).');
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
      this.arteryLigatureGroup.visible = true;
      const artery = this.deepMeshes.get('FMA14811_appendicular_artery');
      if (artery && artery.material instanceof MeshPhysicalMaterial) {
        artery.material.color.set('#5a1820');
      }
      store.completeStep('ligate_artery', 'Appendicular artery ligated with silk tie — haemostasis confirmed.');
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
      this.vitals.stopAllBleeds();
      this.retractorPairGroup.visible = false;
      this.woundBloodPoolLevel = 0;
      store.setRetractionAmount(0);
      store.setClosureProgress(1);

      // Re-approximate skin edges visually so the interrupted nylon sutures close cleanly
      const skin = this.wallLayers[0];
      if (skin?.alphaCtx && skin.colorCtx) {
        const size = skin.colorCanvas.width;
        skin.alphaCtx.fillStyle = '#ffffff';
        skin.alphaCtx.fillRect(0, 0, size, size);
        skin.alphaTex.needsUpdate = true;
        // Faint closed incision line
        skin.colorCtx.save();
        skin.colorCtx.strokeStyle = 'rgba(135, 36, 38, 0.85)';
        skin.colorCtx.lineWidth = Math.max(2, size / 180);
        skin.colorCtx.beginPath();
        skin.colorCtx.moveTo(size * 0.3, size * 0.34);
        skin.colorCtx.lineTo(size * 0.7, size * 0.66);
        skin.colorCtx.stroke();
        skin.colorCtx.restore();
        skin.colorTex.needsUpdate = true;
      }

      this.stitchesMesh.visible = true;
      const skinY = APPENDECTOMY_ANCHORS.anchors.skinCenter[1] + 0.0015;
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
      store.completeStep(
        'close_layers',
        'All abdominal wall layers closed and skin approximated with interrupted nylon sutures.',
      );
    }
  }

  stepFrame(delta: number): void {
    if (this.disposed) return;
    const dt = Math.min(delta, 1 / 20);
    const store = useSimulatorStore.getState();

    // Smooth precision tool tracking & hinge blade animation
    this.toolWorldPos.lerp(this.toolTargetPos, 0.28);
    this.toolRig.root.position.copy(this.toolWorldPos);
    this.squeezeAmount += (this.targetSqueeze - this.squeezeAmount) * 0.25;
    this.toolRig.setSqueeze(this.squeezeAmount);
    this.targetSqueeze *= 0.85;

    // Blend Blender morph targets ("open") + animate physical Army-Navy retractor spread
    const closedBlend = store.closureProgress;
    let avgOpen = 0;
    for (const layer of this.wallLayers) {
      if (!layer.mesh.morphTargetInfluences) continue;
      const openGoal =
        closedBlend > 0.5
          ? 0.0
          : Math.min(1, layer.cutProgress * 0.52 + store.retractionAmount * 0.52);
      const cur = layer.mesh.morphTargetInfluences[0] ?? 0;
      const next = cur + (openGoal - cur) * 0.12;
      layer.mesh.morphTargetInfluences[0] = next;
      avgOpen = next;
    }

    if (this.retractorPairGroup.visible) {
      const spread = 0.015 + avgOpen * 0.02;
      this.retractorLeft.position.set(-0.62 * spread, 0, -0.78 * spread);
      this.retractorRight.position.set(0.62 * spread, 0, 0.78 * spread);
    }

    // Dynamic glossy wound-bed blood pool
    const showPool = this.woundBloodPoolLevel > 0.05 && store.openedWallLayers >= 3 && closedBlend < 0.5;
    this.bloodPoolMesh.visible = showPool;
    if (showPool) {
      const poolScale = 0.35 + this.woundBloodPoolLevel * 0.85;
      this.bloodPoolMesh.scale.set(poolScale, poolScale, 1);
    }

    // Subtle organic breathing motion on deep bowel structures
    const cecum = this.deepMeshes.get('FMA14541_cecum_icj');
    if (cecum) {
      cecum.position.y = Math.sin(this.elapsedSec * 1.15) * 0.0008;
    }

    // Step live 26-segment continuous XPBD appendix oriented along its curve
    if (this.ropeMesh.visible) {
      const tip = APPENDECTOMY_ANCHORS.anchors.appendixTip;
      const sway = Math.sin(this.elapsedSec * 2.1) * 0.004;
      this.rope.setTipGrab(true, tip[0] * 0.35 + sway, tip[1] + 0.032, tip[2] * 0.35);
      this.rope.step(dt, 5, -1.4);
      for (let i = 0; i < this.rope.count; i += 1) {
        const j = i * 3;
        const jNext = Math.min(this.rope.count - 1, i + 1) * 3;
        this.tmpVec.set(
          this.rope.positions[j] ?? 0,
          this.rope.positions[j + 1] ?? 0,
          this.rope.positions[j + 2] ?? 0,
        );
        this.tmpNext.set(
          this.rope.positions[jNext] ?? 0,
          this.rope.positions[jNext + 1] ?? 0,
          this.rope.positions[jNext + 2] ?? 0,
        );
        this.tmpDir.subVectors(this.tmpNext, this.tmpVec);
        if (this.tmpDir.lengthSq() > 1e-8) {
          this.tmpDir.normalize();
          this.tmpQuat.setFromUnitVectors(this.upVec, this.tmpDir);
        }
        const taper = 0.85 + (1 - i / this.rope.count) * 0.3;
        this.tmpMat.compose(this.tmpVec, this.tmpQuat, this.tmpDir.set(taper, 1.25, taper));
        this.ropeMesh.setMatrixAt(i, this.tmpMat);
      }
      this.ropeMesh.instanceMatrix.needsUpdate = true;
    }

    // Animate excised appendix specimen landing smoothly into the stainless kidney basin on Mayo stand
    if (this.excisedLiftProgress > 0 && this.excisedLiftProgress < 1) {
      this.excisedLiftProgress = Math.min(1, this.excisedLiftProgress + dt * 0.65);
      const excised = this.deepMeshes.get('FMA14542_appendix_excised');
      if (excised) {
        const t = this.excisedLiftProgress;
        excised.position.set(t * 0.39, Math.sin(t * Math.PI) * 0.12 + t * 0.088, t * 0.06);
      }
    }

    // HR-synchronized systolic pulsing arterial blood jets when unligated artery is bleeding
    if (store.phase === 'active' && store.arteryBleeding) {
      const beatInterval = 60 / Math.max(60, store.vitals.hr);
      this.arteryBleedPulseAccum += dt;
      if (this.arteryBleedPulseAccum >= beatInterval * 0.5) {
        this.arteryBleedPulseAccum = 0;
        this.emitDroplets(new Vector3(...APPENDECTOMY_ANCHORS.anchors.arteryLigation), 6, 0.11);
      }
    }

    // Step instanced blood droplets under gravity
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
      const vy = (this.dropletVel[j + 1] ?? 0) - 0.38 * dt;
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
    this.toolRig.dispose();
    this.organicTex.serosaMap.dispose();
    this.organicTex.serosaBump.dispose();
    this.organicTex.fatMap.dispose();
    for (const w of this.wallLayers) {
      w.colorTex.dispose();
      w.alphaTex.dispose();
      w.material.dispose();
    }
    this.geometriesToDispose.forEach((g) => g.dispose());
    this.materialsToDispose.forEach((m) => m.dispose());
  }
}
