import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import type { InstrumentId } from './procedureConfig';

export interface ActiveToolRig {
  root: Group;
  setTool: (tool: InstrumentId) => void;
  setSqueeze: (amount: number) => void;
  setReticleState: (state: 'idle' | 'hover' | 'active') => void;
  dispose: () => void;
}

/**
 * Builds clean, low-poly brushed-steel procedural surgical instruments + a precision surface
 * aiming reticle at local origin [0,0,0]. The real 25-joint MIT WebXR gloved hand attaches
 * separately in Webcam mode so Mouse mode stays completely unobstructed over the incision.
 */
export function createSurgicalToolRig(_enableClearcoat: boolean): ActiveToolRig {
  const root = new Group();
  root.name = 'active_tool_rig';

  const steelMat = new MeshStandardMaterial({
    color: '#d4dce3',
    metalness: 0.88,
    roughness: 0.24,
  });
  const darkSteelMat = new MeshStandardMaterial({
    color: '#9aa7b4',
    metalness: 0.9,
    roughness: 0.28,
  });
  const sutureMat = new MeshStandardMaterial({
    color: '#2359a8',
    roughness: 0.55,
  });
  const gauzeMat = new MeshStandardMaterial({
    color: '#f2f0e8',
    roughness: 0.88,
  });
  const reticleMat = new MeshBasicMaterial({
    color: '#2e8b57',
    transparent: true,
    opacity: 0.85,
    side: DoubleSide,
    depthTest: false,
  });

  const geometries: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(g: T): T => {
    geometries.push(g);
    return g;
  };

  // Surface-snapped aiming ring directly under the instrument tip [0, 0, 0]
  const reticle = new Mesh(track(new RingGeometry(0.0032, 0.0048, 24)), reticleMat);
  reticle.rotation.x = -Math.PI / 2;
  reticle.position.set(0, 0.001, 0);
  reticle.renderOrder = 20;
  root.add(reticle);

  const toolGroups = new Map<InstrumentId, Group>();
  const hingedPairs = new Map<InstrumentId, [Group, Group]>();

  // 1. #10 Scalpel (cutting edge sits right at local origin [0,0,0])
  const scalpel = new Group();
  const scalpelHandle = new Mesh(track(new BoxGeometry(0.0055, 0.002, 0.072)), darkSteelMat);
  scalpelHandle.position.set(0.008, 0.026, 0.038);
  scalpelHandle.rotation.set(-0.6, 0.18, 0);
  const scalpelBlade = new Mesh(track(new BoxGeometry(0.0009, 0.005, 0.018)), steelMat);
  scalpelBlade.position.set(0.001, 0.004, 0.007);
  scalpelBlade.rotation.set(-0.5, 0.18, 0);
  scalpel.add(scalpelHandle, scalpelBlade);
  toolGroups.set('scalpel', scalpel);

  // 2. Tissue Forceps (hinged twin arms)
  const forceps = new Group();
  const fLeft = new Group();
  const fRight = new Group();
  fLeft.position.set(0.006, 0.052, 0.05);
  fRight.position.set(0.006, 0.052, 0.05);
  const armGeo = track(new BoxGeometry(0.0022, 0.0016, 0.074));
  const fArmL = new Mesh(armGeo, steelMat);
  fArmL.position.set(-0.0035, -0.025, -0.026);
  fArmL.rotation.x = -0.75;
  const fArmR = new Mesh(armGeo, steelMat);
  fArmR.position.set(0.0035, -0.025, -0.026);
  fArmR.rotation.x = -0.75;
  fLeft.add(fArmL);
  fRight.add(fArmR);
  forceps.add(fLeft, fRight);
  toolGroups.set('forceps', forceps);
  hingedPairs.set('forceps', [fLeft, fRight]);

  // 3. Army-Navy Retractor (bent stainless blade)
  const retractor = new Group();
  const retShaft = new Mesh(track(new BoxGeometry(0.011, 0.002, 0.082)), steelMat);
  retShaft.position.set(0.006, 0.03, 0.036);
  retShaft.rotation.x = -0.65;
  const retLip = new Mesh(track(new BoxGeometry(0.012, 0.013, 0.0022)), steelMat);
  retLip.position.set(0.006, 0.002, 0.001);
  retractor.add(retShaft, retLip);
  toolGroups.set('retractor', retractor);

  const buildHingedTool = (id: InstrumentId, jawLen: number, jawWidth: number, withNeedle = false) => {
    const grp = new Group();
    const pivotY = 0.018;
    const pivotZ = 0.016;
    const halfA = new Group();
    const halfB = new Group();
    halfA.position.set(0, pivotY, pivotZ);
    halfB.position.set(0, pivotY, pivotZ);

    const bladeGeo = track(new BoxGeometry(jawWidth, 0.0018, jawLen));
    const shankGeo = track(new CylinderGeometry(0.0016, 0.0016, 0.062, 8));
    const ringGeo = track(new TorusGeometry(0.008, 0.0016, 8, 16));

    const makeHalf = (side: -1 | 1) => {
      const h = side < 0 ? halfA : halfB;
      const jaw = new Mesh(bladeGeo, steelMat);
      jaw.position.set(side * 0.0012, -pivotY * 0.5, -pivotZ * 0.5);
      jaw.rotation.x = -0.8;
      const shank = new Mesh(shankGeo, darkSteelMat);
      shank.position.set(side * 0.005, 0.021, 0.021);
      shank.rotation.x = 0.78;
      const ring = new Mesh(ringGeo, darkSteelMat);
      ring.position.set(side * 0.0095, 0.046, 0.044);
      h.add(jaw, shank, ring);
    };
    makeHalf(-1);
    makeHalf(1);

    const pin = new Mesh(track(new CylinderGeometry(0.002, 0.002, 0.0048, 8)), darkSteelMat);
    pin.position.set(0, pivotY, pivotZ);
    grp.add(halfA, halfB, pin);

    if (withNeedle) {
      const needle = new Mesh(
        track(new TorusGeometry(0.007, 0.00065, 6, 16, Math.PI * 1.15)),
        steelMat,
      );
      needle.position.set(0.003, 0.002, -0.002);
      needle.rotation.set(0.4, 0.6, 0.2);
      const threadCurve = new CatmullRomCurve3([
        new Vector3(0.009, 0.004, -0.002),
        new Vector3(0.018, 0.012, 0.01),
        new Vector3(0.022, 0.022, 0.026),
      ]);
      const thread = new Mesh(track(new TubeGeometry(threadCurve, 12, 0.0005, 6, false)), sutureMat);
      grp.add(needle, thread);
    }

    toolGroups.set(id, grp);
    hingedPairs.set(id, [halfA, halfB]);
  };

  buildHingedTool('clamp', 0.022, 0.003);
  buildHingedTool('scissors', 0.024, 0.0019);
  buildHingedTool('needle_holder', 0.019, 0.0035, true);

  // 6. Suture Ligature loop
  const ligature = new Group();
  const ligLoop = new Mesh(track(new TorusGeometry(0.0085, 0.00085, 8, 20)), sutureMat);
  ligLoop.rotation.x = Math.PI / 2;
  ligLoop.position.set(0, 0.003, 0);
  const ligTail = new Mesh(track(new CylinderGeometry(0.0011, 0.0011, 0.065, 8)), sutureMat);
  ligTail.position.set(0, 0.03, 0.022);
  ligTail.rotation.x = 0.65;
  ligature.add(ligLoop, ligTail);
  toolGroups.set('ligature', ligature);

  // 8. Surgical Gauze swab
  const gauze = new Group();
  const pad = new Mesh(track(new BoxGeometry(0.022, 0.0055, 0.022)), gauzeMat);
  pad.position.set(0, 0.003, 0);
  const stem = new Mesh(track(new CylinderGeometry(0.0018, 0.0018, 0.058, 8)), steelMat);
  stem.position.set(0, 0.026, 0.02);
  stem.rotation.x = 0.65;
  gauze.add(pad, stem);
  toolGroups.set('gauze', gauze);

  for (const grp of toolGroups.values()) {
    grp.visible = false;
    root.add(grp);
  }

  let currentTool: InstrumentId = 'scalpel';
  const initial = toolGroups.get('scalpel');
  if (initial) initial.visible = true;

  return {
    root,
    setTool(tool) {
      currentTool = tool;
      for (const [id, grp] of toolGroups) {
        grp.visible = id === tool;
      }
    },
    setSqueeze(amount) {
      const s = Math.max(0, Math.min(1, amount));
      const pair = hingedPairs.get(currentTool);
      if (pair) {
        const openAngle = (1 - s) * 0.18;
        pair[0].rotation.y = openAngle;
        pair[1].rotation.y = -openAngle;
      }
    },
    setReticleState(state) {
      if (state === 'active') {
        reticleMat.color.set('#c9302f');
        reticleMat.opacity = 0.95;
        reticle.scale.setScalar(1.25);
      } else if (state === 'hover') {
        reticleMat.color.set('#2e8b57');
        reticleMat.opacity = 0.8;
        reticle.scale.setScalar(1.0);
      } else {
        reticleMat.opacity = 0.3;
        reticle.scale.setScalar(0.85);
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      steelMat.dispose();
      darkSteelMat.dispose();
      sutureMat.dispose();
      gauzeMat.dispose();
      reticleMat.dispose();
    },
  };
}

/**
 * Lightweight procedural Operating Room environment (<1,500 tris, ~5 draw calls)
 * providing clinical context around the patient's right lower quadrant without hurting UHD 620 FPS.
 */
export function createOperatingRoomProps(): { group: Group; dispose: () => void } {
  const group = new Group();
  group.name = 'operating_room_props';

  const geometries: { dispose: () => void }[] = [];
  const materials: { dispose: () => void }[] = [];
  const trackG = <T extends { dispose: () => void }>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackM = <T extends { dispose: () => void }>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Fenestrated surgical blue-green sterile drape framing the RLQ incision window
  const drapeMat = trackM(
    new MeshStandardMaterial({
      color: '#1b6d75',
      roughness: 0.88,
      metalness: 0,
      side: DoubleSide,
    }),
  );
  const drapeRing = new Mesh(trackG(new RingGeometry(0.088, 0.48, 36)), drapeMat);
  drapeRing.rotation.x = -Math.PI / 2;
  drapeRing.position.set(0, 0.056, 0);
  drapeRing.receiveShadow = true;
  group.add(drapeRing);

  // Padded operating table beneath the patient torso
  const tableMat = trackM(new MeshStandardMaterial({ color: '#3b2d30', roughness: 0.72 }));
  const tableTop = new Mesh(trackG(new BoxGeometry(0.62, 0.05, 1.35)), tableMat);
  tableTop.position.set(-0.08, -0.065, 0.02);
  group.add(tableTop);

  // Stainless Mayo instrument stand to the right of the surgical field
  const steelMat = trackM(
    new MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.82, roughness: 0.28 }),
  );
  const tray = new Mesh(trackG(new BoxGeometry(0.22, 0.012, 0.3)), steelMat);
  tray.position.set(0.28, 0.04, 0.08);
  const pole = new Mesh(trackG(new CylinderGeometry(0.012, 0.014, 0.4, 10)), steelMat);
  pole.position.set(0.36, -0.16, 0.08);
  group.add(tray, pole);

  // Overhead surgical lamp bezel above the field
  const lampBody = new Mesh(
    trackG(new CylinderGeometry(0.16, 0.14, 0.035, 20)),
    trackM(new MeshStandardMaterial({ color: '#f2edee', roughness: 0.32, metalness: 0.2 })),
  );
  lampBody.position.set(0, 0.56, -0.02);
  const lampGlow = new Mesh(
    trackG(new SphereGeometry(0.05, 12, 8)),
    trackM(
      new MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#fff6f5',
        emissiveIntensity: 0.85,
      }),
    ),
  );
  lampGlow.scale.set(2.4, 0.25, 2.4);
  lampGlow.position.set(0, 0.54, -0.02);
  group.add(lampBody, lampGlow);

  return {
    group,
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
