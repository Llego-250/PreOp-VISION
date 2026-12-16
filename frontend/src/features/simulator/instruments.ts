import {
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  RepeatWrapping,
  RingGeometry,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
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
 * Builds clean, realistic brushed-steel procedural surgical instruments + precision surface
 * aiming reticle at local origin [0,0,0]. Zero obstructing hand mesh — works seamlessly with
 * both Mouse and real MediaPipe Webcam Pinch-to-Operate tracking.
 */
export function createSurgicalToolRig(_enableClearcoat: boolean): ActiveToolRig {
  const root = new Group();
  root.name = 'active_tool_rig';

  const steelMat = new MeshStandardMaterial({
    color: '#e2e8f0',
    metalness: 0.92,
    roughness: 0.18,
  });
  const satinSteelMat = new MeshStandardMaterial({
    color: '#b8c4d0',
    metalness: 0.88,
    roughness: 0.28,
  });
  const goldRingMat = new MeshStandardMaterial({
    color: '#d4a63a',
    metalness: 0.92,
    roughness: 0.22,
  });
  const sutureMat = new MeshStandardMaterial({
    color: '#1d4ed8',
    roughness: 0.52,
  });
  const gauzeMat = new MeshStandardMaterial({
    color: '#f5f2ea',
    roughness: 0.92,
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

  // Surface-snapped precision aiming ring directly at instrument tip [0, 0, 0]
  const reticle = new Mesh(track(new RingGeometry(0.0028, 0.0044, 24)), reticleMat);
  reticle.rotation.x = -Math.PI / 2;
  reticle.position.set(0, 0.001, 0);
  reticle.renderOrder = 20;
  root.add(reticle);

  const toolGroups = new Map<InstrumentId, Group>();
  const hingedPairs = new Map<InstrumentId, [Group, Group]>();

  // 1. #10 Bard-Parker Scalpel (ribbed handle + curved surgical blade at tip)
  const scalpel = new Group();
  const scalpelHandle = new Mesh(track(new BoxGeometry(0.0062, 0.0022, 0.088)), satinSteelMat);
  scalpelHandle.position.set(0.009, 0.032, 0.046);
  scalpelHandle.rotation.set(-0.62, 0.16, 0);
  const scalpelNeck = new Mesh(track(new BoxGeometry(0.0038, 0.0018, 0.018)), steelMat);
  scalpelNeck.position.set(0.003, 0.011, 0.016);
  scalpelNeck.rotation.set(-0.62, 0.16, 0);
  const scalpelBlade = new Mesh(track(new BoxGeometry(0.0008, 0.0058, 0.02)), steelMat);
  scalpelBlade.position.set(0.001, 0.0042, 0.007);
  scalpelBlade.rotation.set(-0.48, 0.16, 0);
  scalpel.add(scalpelHandle, scalpelNeck, scalpelBlade);
  toolGroups.set('scalpel', scalpel);

  // 2. Adson Tissue Forceps (serrated hinged twin arms)
  const forceps = new Group();
  const fLeft = new Group();
  const fRight = new Group();
  fLeft.position.set(0.006, 0.056, 0.052);
  fRight.position.set(0.006, 0.056, 0.052);
  const armGeo = track(new BoxGeometry(0.0024, 0.0018, 0.082));
  const fArmL = new Mesh(armGeo, steelMat);
  fArmL.position.set(-0.0035, -0.027, -0.028);
  fArmL.rotation.x = -0.75;
  const fArmR = new Mesh(armGeo, steelMat);
  fArmR.position.set(0.0035, -0.027, -0.028);
  fArmR.rotation.x = -0.75;
  fLeft.add(fArmL);
  fRight.add(fArmR);
  forceps.add(fLeft, fRight);
  toolGroups.set('forceps', forceps);
  hingedPairs.set('forceps', [fLeft, fRight]);

  // 3. Army-Navy Retractor (double-ended bent stainless steel blade)
  const retractor = new Group();
  const retShaft = new Mesh(track(new BoxGeometry(0.013, 0.0022, 0.094)), steelMat);
  retShaft.position.set(0.006, 0.035, 0.042);
  retShaft.rotation.x = -0.65;
  const retLip = new Mesh(track(new BoxGeometry(0.014, 0.016, 0.0022)), steelMat);
  retLip.position.set(0.006, 0.002, 0.001);
  const retBackLip = new Mesh(track(new BoxGeometry(0.014, 0.014, 0.0022)), steelMat);
  retBackLip.position.set(0.006, 0.064, 0.081);
  retractor.add(retShaft, retLip, retBackLip);
  toolGroups.set('retractor', retractor);

  const buildHingedTool = (
    id: InstrumentId,
    jawLen: number,
    jawWidth: number,
    goldRings = false,
    withNeedle = false,
  ) => {
    const grp = new Group();
    const pivotY = 0.019;
    const pivotZ = 0.017;
    const halfA = new Group();
    const halfB = new Group();
    halfA.position.set(0, pivotY, pivotZ);
    halfB.position.set(0, pivotY, pivotZ);

    const bladeGeo = track(new BoxGeometry(jawWidth, 0.0018, jawLen));
    const shankGeo = track(new CylinderGeometry(0.0017, 0.0017, 0.068, 8));
    const ringGeo = track(new TorusGeometry(0.0086, 0.0017, 8, 18));
    const ringMat = goldRings ? goldRingMat : satinSteelMat;

    const makeHalf = (side: -1 | 1) => {
      const h = side < 0 ? halfA : halfB;
      const jaw = new Mesh(bladeGeo, steelMat);
      jaw.position.set(side * 0.0012, -pivotY * 0.5, -pivotZ * 0.5);
      jaw.rotation.x = -0.8;
      const shank = new Mesh(shankGeo, satinSteelMat);
      shank.position.set(side * 0.0052, 0.023, 0.023);
      shank.rotation.x = 0.78;
      const ring = new Mesh(ringGeo, ringMat);
      ring.position.set(side * 0.0102, 0.051, 0.049);
      h.add(jaw, shank, ring);
    };
    makeHalf(-1);
    makeHalf(1);

    const pin = new Mesh(track(new CylinderGeometry(0.0022, 0.0022, 0.005, 8)), satinSteelMat);
    pin.position.set(0, pivotY, pivotZ);
    grp.add(halfA, halfB, pin);

    if (withNeedle) {
      const needle = new Mesh(
        track(new TorusGeometry(0.0074, 0.00068, 6, 18, Math.PI * 1.15)),
        steelMat,
      );
      needle.position.set(0.003, 0.002, -0.002);
      needle.rotation.set(0.4, 0.6, 0.2);
      const threadCurve = new CatmullRomCurve3([
        new Vector3(0.009, 0.004, -0.002),
        new Vector3(0.019, 0.013, 0.011),
        new Vector3(0.025, 0.026, 0.029),
      ]);
      const thread = new Mesh(track(new TubeGeometry(threadCurve, 12, 0.0005, 6, false)), sutureMat);
      grp.add(needle, thread);
    }

    toolGroups.set(id, grp);
    hingedPairs.set(id, [halfA, halfB]);
  };

  buildHingedTool('clamp', 0.023, 0.0032, false, false);
  buildHingedTool('scissors', 0.026, 0.0019, true, false);
  buildHingedTool('needle_holder', 0.02, 0.0036, true, true);

  // 6. Silk Suture Ligature loop + knot pusher
  const ligature = new Group();
  const ligLoop = new Mesh(track(new TorusGeometry(0.0085, 0.0009, 8, 20)), sutureMat);
  ligLoop.rotation.x = Math.PI / 2;
  ligLoop.position.set(0, 0.003, 0);
  const ligTail = new Mesh(track(new CylinderGeometry(0.0011, 0.0011, 0.068, 8)), sutureMat);
  ligTail.position.set(0, 0.032, 0.023);
  ligTail.rotation.x = 0.65;
  ligature.add(ligLoop, ligTail);
  toolGroups.set('ligature', ligature);

  // 8. Surgical Gauze swab held on sponge forceps
  const gauze = new Group();
  const pad = new Mesh(track(new BoxGeometry(0.024, 0.006, 0.024)), gauzeMat);
  pad.position.set(0, 0.003, 0);
  const stem = new Mesh(track(new CylinderGeometry(0.0019, 0.0019, 0.064, 8)), steelMat);
  stem.position.set(0, 0.028, 0.022);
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
        reticleMat.opacity = 0.85;
        reticle.scale.setScalar(1.0);
      } else {
        reticleMat.opacity = 0.3;
        reticle.scale.setScalar(0.85);
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      steelMat.dispose();
      satinSteelMat.dispose();
      goldRingMat.dispose();
      sutureMat.dispose();
      gauzeMat.dispose();
      reticleMat.dispose();
    },
  };
}

function makeFloorTileTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#dce2e6';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#c5ced4';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(130, 150, 165, 0.14)';
    for (let i = 0; i < 180; i += 1) {
      const x = (i * 53) % 256;
      const y = (i * 97) % 256;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

function makeDrapeFabricTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#186772';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 256; i += 4) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
    // Sterile drape reinforcement border lines
    ctx.strokeStyle = 'rgba(15, 72, 82, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, 220, 220);
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function makeMonitorScreenTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0c1522';
    ctx.fillRect(0, 0, 256, 160);
    // Subtle monitor grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 256; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 160);
      ctx.stroke();
    }
    // Green ECG waveform
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 10; x < 180; x += 2) {
      const m = x % 44;
      const y = m === 18 ? 42 : m === 20 ? 18 : m === 22 ? 52 : m === 26 ? 34 : 38;
      if (x === 10) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // Cyan pleth waveform
    ctx.strokeStyle = '#38bdf8';
    ctx.beginPath();
    for (let x = 10; x < 180; x += 2) {
      const y = 88 - Math.sin(x * 0.14) * 10 - Math.sin(x * 0.28) * 3;
      if (x === 10) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // Amber arterial waveform
    ctx.strokeStyle = '#fb7185';
    ctx.beginPath();
    for (let x = 10; x < 180; x += 2) {
      const y = 132 - Math.abs(Math.sin(x * 0.11)) * 12;
      if (x === 10) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.font = 'bold 20px monospace';
    ctx.fillStyle = '#4ade80';
    ctx.fillText('78', 194, 44);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('99%', 194, 92);
    ctx.fillStyle = '#fb7185';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('118/76', 188, 134);
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/**
 * Full realistic Operating Theatre environment (~4,500 tris, UHD-620 friendly):
 * - Tiled OR room shell (floor, walls, observation window, wall gas panel, ceiling LEDs)
 * - Hydraulic surgical table + draped supine patient torso with textured fenestrated drape
 * - Dual-arm overhead surgical theatre lamps
 * - Anaesthesia workstation (gas cylinders, ventilator bellows, breathing hose, display)
 * - Bedside vitals monitor on mobile boom stand
 * - IV pole with hanging saline bag & infusion pump
 * - Mayo instrument stand + stainless kidney specimen basin + 3-tier back surgical trolley
 * - Suction canister & floor kick bucket
 */
export function createOperatingRoomProps(): { group: Group; dispose: () => void } {
  const group = new Group();
  group.name = 'operating_room_props';

  const geometries: { dispose: () => void }[] = [];
  const materials: { dispose: () => void }[] = [];
  const textures: { dispose: () => void }[] = [];
  const trackG = <T extends { dispose: () => void }>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackM = <T extends { dispose: () => void }>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackT = <T extends { dispose: () => void }>(t: T): T => {
    textures.push(t);
    return t;
  };

  const floorTex = trackT(makeFloorTileTexture());
  const drapeTex = trackT(makeDrapeFabricTexture());
  const monitorTex = trackT(makeMonitorScreenTexture());

  // Shared clinical materials
  const steelMat = trackM(
    new MeshStandardMaterial({ color: '#d8e0e8', metalness: 0.86, roughness: 0.22 }),
  );
  const darkMetalMat = trackM(
    new MeshStandardMaterial({ color: '#3b434d', metalness: 0.65, roughness: 0.42 }),
  );
  const whitePlasticMat = trackM(
    new MeshStandardMaterial({ color: '#eef2f5', roughness: 0.38, metalness: 0.05 }),
  );
  const wallMat = trackM(
    new MeshStandardMaterial({ color: '#e4e8e9', roughness: 0.82, side: DoubleSide }),
  );
  const accentWallMat = trackM(
    new MeshStandardMaterial({ color: '#cbd9dc', roughness: 0.78, side: DoubleSide }),
  );
  const drapeMat = trackM(
    new MeshStandardMaterial({
      map: drapeTex,
      roughness: 0.86,
      metalness: 0,
      side: DoubleSide,
    }),
  );
  const darkDrapeMat = trackM(
    new MeshStandardMaterial({ color: '#114f58', roughness: 0.88, side: DoubleSide }),
  );
  const padMat = trackM(new MeshStandardMaterial({ color: '#2b3038', roughness: 0.68 }));
  const glassMat = trackM(
    new MeshPhysicalMaterial({
      color: '#bcd4de',
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.42,
    }),
  );

  // =========================================================================
  // 1. OPERATING THEATRE ROOM SHELL (3.6m x 2.5m x 3.8m)
  // =========================================================================
  const floorY = -0.82;
  const floor = new Mesh(
    trackG(new PlaneGeometry(3.8, 4.0)),
    trackM(new MeshStandardMaterial({ map: floorTex, roughness: 0.65, metalness: 0.05 })),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, floorY, 0);
  floor.receiveShadow = true;
  group.add(floor);

  // Back wall (behind patient's head, -Z) + observation window + gas panel
  const backWall = new Mesh(trackG(new PlaneGeometry(3.8, 2.6)), accentWallMat);
  backWall.position.set(0, floorY + 1.3, -1.75);
  group.add(backWall);

  const obsFrame = new Mesh(trackG(new BoxGeometry(1.5, 0.82, 0.06)), darkMetalMat);
  obsFrame.position.set(0.35, 0.45, -1.73);
  const obsGlass = new Mesh(trackG(new PlaneGeometry(1.4, 0.74)), glassMat);
  obsGlass.position.set(0.35, 0.45, -1.69);
  group.add(obsFrame, obsGlass);

  // Wall medical gas outlet panel (O2 green, Vacuum yellow, N2O blue)
  const gasPanel = new Mesh(trackG(new BoxGeometry(0.46, 0.22, 0.04)), whitePlasticMat);
  gasPanel.position.set(-0.92, 0.12, -1.72);
  group.add(gasPanel);
  const gasColors = ['#16a34a', '#eab308', '#2563eb'];
  const outletGeo = trackG(new CylinderGeometry(0.025, 0.025, 0.02, 12));
  gasColors.forEach((col, i) => {
    const o = new Mesh(
      outletGeo,
      trackM(new MeshStandardMaterial({ color: col, roughness: 0.4 })),
    );
    o.rotation.x = Math.PI / 2;
    o.position.set(-1.05 + i * 0.13, 0.12, -1.69);
    group.add(o);
  });

  // Wall surgical clock & timeout whiteboard on back wall
  const clockFrame = new Mesh(trackG(new CylinderGeometry(0.14, 0.14, 0.03, 20)), darkMetalMat);
  clockFrame.rotation.x = Math.PI / 2;
  clockFrame.position.set(-0.92, 0.65, -1.72);
  const clockFace = new Mesh(trackG(new CylinderGeometry(0.12, 0.12, 0.034, 20)), whitePlasticMat);
  clockFace.rotation.x = Math.PI / 2;
  clockFace.position.set(-0.92, 0.65, -1.715);
  const boardFrame = new Mesh(trackG(new BoxGeometry(0.72, 0.46, 0.025)), steelMat);
  boardFrame.position.set(1.22, 0.42, -1.72);
  const boardFace = new Mesh(trackG(new PlaneGeometry(0.66, 0.4)), whitePlasticMat);
  boardFace.position.set(1.22, 0.42, -1.704);
  group.add(clockFrame, clockFace, boardFrame, boardFace);

  // Side walls (left -X, right +X)
  const sideWallGeo = trackG(new PlaneGeometry(4.0, 2.6));
  const leftWall = new Mesh(sideWallGeo, wallMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-1.85, floorY + 1.3, 0);
  const rightWall = new Mesh(sideWallGeo, wallMat);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(1.85, floorY + 1.3, 0);
  group.add(leftWall, rightWall);

  // Ceiling + recessed laminar-flow surgical diffuser & LED panels
  const ceiling = new Mesh(trackG(new PlaneGeometry(3.8, 4.0)), whitePlasticMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 1.72, 0);
  group.add(ceiling);

  const ledMat = trackM(
    new MeshStandardMaterial({ color: '#ffffff', emissive: '#f1f8ff', emissiveIntensity: 0.7 }),
  );
  const ledGeo = trackG(new BoxGeometry(0.95, 0.02, 0.22));
  for (const [lx, lz] of [
    [-0.75, -0.5],
    [0.75, -0.5],
    [-0.75, 0.55],
    [0.75, 0.55],
  ] as const) {
    const panel = new Mesh(ledGeo, ledMat);
    panel.position.set(lx, 1.7, lz);
    group.add(panel);
  }

  // =========================================================================
  // 2. SURGICAL TABLE + DRAPED SUPINE PATIENT + FENESTRATED RLQ DRAPE
  // =========================================================================
  const tableTop = new Mesh(trackG(new BoxGeometry(0.64, 0.075, 1.78)), padMat);
  tableTop.position.set(-0.08, -0.09, -0.05);
  const tableFrame = new Mesh(trackG(new BoxGeometry(0.66, 0.03, 1.8)), steelMat);
  tableFrame.position.set(-0.08, -0.14, -0.05);
  const pedestal = new Mesh(trackG(new CylinderGeometry(0.11, 0.13, 0.62, 16)), steelMat);
  pedestal.position.set(-0.08, -0.46, -0.05);
  const basePlate = new Mesh(trackG(new BoxGeometry(0.56, 0.06, 0.88)), darkMetalMat);
  basePlate.position.set(-0.08, floorY + 0.03, -0.05);
  group.add(tableTop, tableFrame, pedestal, basePlate);

  // Side stainless steel table rails + left IV armboard
  const railGeo = trackG(new CylinderGeometry(0.008, 0.008, 1.65, 8));
  for (const rx of [-0.42, 0.26]) {
    const rail = new Mesh(railGeo, steelMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(rx, -0.11, -0.05);
    group.add(rail);
  }
  const armBoard = new Mesh(trackG(new BoxGeometry(0.42, 0.035, 0.14)), padMat);
  armBoard.position.set(-0.56, -0.09, -0.35);
  group.add(armBoard);

  // Draped patient upper torso, chest/ether-screen tent, lower legs & deep cavity liner
  const chestMound = new Mesh(trackG(new CylinderGeometry(0.17, 0.19, 0.5, 16)), drapeMat);
  chestMound.rotation.x = Math.PI / 2;
  chestMound.scale.set(1.25, 1, 0.48);
  chestMound.position.set(-0.08, 0.02, -0.44);
  const legMound = new Mesh(trackG(new CylinderGeometry(0.16, 0.14, 0.74, 16)), drapeMat);
  legMound.rotation.x = Math.PI / 2;
  legMound.scale.set(1.15, 1, 0.44);
  legMound.position.set(-0.08, -0.01, 0.56);
  // Warm dark retroperitoneal cavity liner cleanly below deep organs (y = -0.044 < -0.0324)
  const cavityLiner = new Mesh(
    trackG(new BoxGeometry(0.56, 0.04, 0.52)),
    trackM(new MeshStandardMaterial({ color: '#3b1114', roughness: 0.72 })),
  );
  cavityLiner.position.set(-0.08, -0.056, 0);
  // Anaesthesia ether screen separating sterile surgical field from head
  const etherScreen = new Mesh(trackG(new BoxGeometry(0.68, 0.34, 0.015)), darkDrapeMat);
  etherScreen.position.set(-0.08, 0.18, -0.66);
  const etherBar = new Mesh(trackG(new CylinderGeometry(0.007, 0.007, 0.72, 8)), steelMat);
  etherBar.rotation.z = Math.PI / 2;
  etherBar.position.set(-0.08, 0.35, -0.66);
  group.add(chestMound, legMound, cavityLiner, etherScreen, etherBar);

  // Precision rectangular fenestrated sterile drape fitting exact table width (no Mayo overlap)
  const drapeShape = new Shape();
  drapeShape.moveTo(-0.41, -0.58);
  drapeShape.lineTo(0.25, -0.58);
  drapeShape.lineTo(0.25, 0.58);
  drapeShape.lineTo(-0.41, 0.58);
  drapeShape.closePath();
  const fenestration = new Path();
  fenestration.absarc(0, 0, 0.076, 0, Math.PI * 2, true);
  drapeShape.holes.push(fenestration);
  const drapeSheet = new Mesh(trackG(new ShapeGeometry(drapeShape, 28)), drapeMat);
  drapeSheet.name = 'surgical_drape';
  drapeSheet.rotation.x = -Math.PI / 2;
  drapeSheet.position.set(0, 0.0545, 0);
  drapeSheet.receiveShadow = true;

  // Sterile adhesive fenestration cuff around RLQ surgical window
  const drapeCuff = new Mesh(
    trackG(new RingGeometry(0.074, 0.092, 32)),
    trackM(new MeshStandardMaterial({ color: '#0f4f59', roughness: 0.72, side: DoubleSide })),
  );
  drapeCuff.rotation.x = -Math.PI / 2;
  drapeCuff.position.set(0, 0.0558, 0);

  // Side drape skirts hanging cleanly from table edges down toward floor
  const skirtGeo = trackG(new PlaneGeometry(1.48, 0.46));
  const skirtL = new Mesh(skirtGeo, darkDrapeMat);
  skirtL.rotation.y = Math.PI / 2;
  skirtL.position.set(-0.41, -0.175, 0);
  const skirtR = new Mesh(skirtGeo, darkDrapeMat);
  skirtR.rotation.y = -Math.PI / 2;
  skirtR.position.set(0.25, -0.175, 0);
  group.add(drapeSheet, drapeCuff, skirtL, skirtR);

  // =========================================================================
  // 3. DUAL-ARM OVERHEAD SURGICAL THEATRE LAMPS
  // =========================================================================
  const ceilingHub = new Mesh(trackG(new CylinderGeometry(0.08, 0.08, 0.32, 16)), whitePlasticMat);
  ceilingHub.position.set(-0.05, 1.56, -0.2);
  group.add(ceilingHub);

  const buildSurgicalLamp = (pos: [number, number, number], targetOffset: [number, number]) => {
    const lampGrp = new Group();
    lampGrp.position.set(pos[0], pos[1], pos[2]);
    lampGrp.rotation.set(targetOffset[0], 0, targetOffset[1]);
    const shell = new Mesh(trackG(new CylinderGeometry(0.2, 0.15, 0.045, 22)), whitePlasticMat);
    const rim = new Mesh(trackG(new TorusGeometry(0.2, 0.012, 8, 24)), steelMat);
    rim.rotation.x = Math.PI / 2;
    const lens = new Mesh(trackG(new CylinderGeometry(0.17, 0.17, 0.01, 20)), ledMat);
    lens.position.y = -0.022;
    const handle = new Mesh(trackG(new CylinderGeometry(0.011, 0.013, 0.09, 10)), drapeMat);
    handle.position.y = -0.065;
    lampGrp.add(shell, rim, lens, handle);
    group.add(lampGrp);
  };
  buildSurgicalLamp([0.05, 0.88, 0.02], [0.06, -0.05]);
  buildSurgicalLamp([-0.42, 0.96, -0.35], [0.24, 0.25]);

  // Articulated ceiling boom arms
  const armCurve1 = new CatmullRomCurve3([
    new Vector3(-0.05, 1.44, -0.2),
    new Vector3(0.22, 1.25, -0.1),
    new Vector3(0.05, 0.92, 0.02),
  ]);
  const armCurve2 = new CatmullRomCurve3([
    new Vector3(-0.05, 1.44, -0.2),
    new Vector3(-0.45, 1.28, -0.32),
    new Vector3(-0.42, 1.0, -0.35),
  ]);
  group.add(
    new Mesh(trackG(new TubeGeometry(armCurve1, 14, 0.018, 8, false)), whitePlasticMat),
    new Mesh(trackG(new TubeGeometry(armCurve2, 14, 0.018, 8, false)), whitePlasticMat),
  );

  // =========================================================================
  // 4. ANAESTHESIA WORKSTATION (head-left of table)
  // =========================================================================
  const anes = new Group();
  anes.position.set(-0.98, floorY, -0.95);
  anes.rotation.y = 0.42;

  const anesBody = new Mesh(trackG(new BoxGeometry(0.56, 1.22, 0.48)), whitePlasticMat);
  anesBody.position.set(0, 0.66, 0);
  const anesShelf = new Mesh(trackG(new BoxGeometry(0.6, 0.035, 0.56)), steelMat);
  anesShelf.position.set(0, 0.86, 0.04);
  // Ventilator bellows glass dome
  const bellowsDome = new Mesh(trackG(new CylinderGeometry(0.075, 0.075, 0.22, 16)), glassMat);
  bellowsDome.position.set(-0.16, 1.0, 0.12);
  const bellowsCore = new Mesh(
    trackG(new CylinderGeometry(0.055, 0.055, 0.14, 14)),
    trackM(new MeshStandardMaterial({ color: '#d4d8dd', roughness: 0.5 })),
  );
  bellowsCore.position.set(-0.16, 0.97, 0.12);
  // Ventilator screen
  const ventScreen = new Mesh(
    trackG(new BoxGeometry(0.32, 0.22, 0.03)),
    trackM(new MeshStandardMaterial({ color: '#1b2638', emissive: '#0c233a', emissiveIntensity: 0.7 })),
  );
  ventScreen.position.set(0.09, 1.38, 0.05);
  // Gas cylinders (O2 green, N2O blue)
  const cylGeo = trackG(new CylinderGeometry(0.055, 0.055, 0.58, 14));
  const o2Cyl = new Mesh(
    cylGeo,
    trackM(new MeshStandardMaterial({ color: '#15803d', roughness: 0.35, metalness: 0.3 })),
  );
  o2Cyl.position.set(-0.34, 0.36, -0.06);
  const n2oCyl = new Mesh(
    cylGeo,
    trackM(new MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.35, metalness: 0.3 })),
  );
  n2oCyl.position.set(-0.34, 0.36, 0.09);
  anes.add(anesBody, anesShelf, bellowsDome, bellowsCore, ventScreen, o2Cyl, n2oCyl);
  group.add(anes);

  // Corrugated breathing circuit hose running from anaesthesia machine to patient head
  const hoseCurve = new CatmullRomCurve3([
    new Vector3(-0.72, 0.02, -0.78),
    new Vector3(-0.55, 0.14, -0.82),
    new Vector3(-0.24, 0.16, -0.74),
  ]);
  group.add(
    new Mesh(
      trackG(new TubeGeometry(hoseCurve, 16, 0.011, 8, false)),
      trackM(new MeshStandardMaterial({ color: '#60a5fa', roughness: 0.6 })),
    ),
  );

  // =========================================================================
  // 5. BEDSIDE PATIENT VITALS MONITOR ON STAND (head-right)
  // =========================================================================
  const monGroup = new Group();
  monGroup.position.set(0.68, floorY, -0.92);
  monGroup.rotation.y = -0.52;

  const monPole = new Mesh(trackG(new CylinderGeometry(0.018, 0.022, 1.35, 10)), steelMat);
  monPole.position.set(0, 0.7, 0);
  const monBase = new Mesh(trackG(new CylinderGeometry(0.24, 0.24, 0.04, 10)), darkMetalMat);
  monBase.position.set(0, 0.03, 0);
  const monBezel = new Mesh(trackG(new BoxGeometry(0.42, 0.3, 0.07)), darkMetalMat);
  monBezel.position.set(0, 1.35, 0);
  const monDisplay = new Mesh(
    trackG(new PlaneGeometry(0.38, 0.25)),
    trackM(new MeshBasicMaterial({ map: monitorTex })),
  );
  monDisplay.position.set(0, 1.35, 0.037);
  monGroup.add(monPole, monBase, monBezel, monDisplay);
  group.add(monGroup);

  // =========================================================================
  // 6. IV DRIP STAND WITH SALINE BAG & INFUSION PUMP (left of table)
  // =========================================================================
  const ivGroup = new Group();
  ivGroup.position.set(-0.78, floorY, -0.18);
  const ivPole = new Mesh(trackG(new CylinderGeometry(0.01, 0.012, 1.72, 10)), steelMat);
  ivPole.position.set(0, 0.88, 0);
  const ivBase = new Mesh(trackG(new CylinderGeometry(0.19, 0.19, 0.03, 10)), darkMetalMat);
  ivBase.position.set(0, 0.02, 0);
  const ivCross = new Mesh(trackG(new CylinderGeometry(0.006, 0.006, 0.26, 8)), steelMat);
  ivCross.rotation.z = Math.PI / 2;
  ivCross.position.set(0, 1.72, 0);
  const salineBag = new Mesh(
    trackG(new BoxGeometry(0.09, 0.16, 0.04)),
    trackM(
      new MeshPhysicalMaterial({
        color: '#e0f2fe',
        roughness: 0.18,
        transparent: true,
        opacity: 0.72,
      }),
    ),
  );
  salineBag.position.set(0.09, 1.56, 0);
  const pumpBox = new Mesh(trackG(new BoxGeometry(0.14, 0.16, 0.1)), whitePlasticMat);
  pumpBox.position.set(0.04, 1.05, 0.03);
  ivGroup.add(ivPole, ivBase, ivCross, salineBag, pumpBox);
  group.add(ivGroup);

  // IV drip tubing running from saline pump to patient's left armboard
  const ivTubeCurve = new CatmullRomCurve3([
    new Vector3(-0.74, 0.16, -0.15),
    new Vector3(-0.68, 0.04, -0.24),
    new Vector3(-0.56, -0.05, -0.34),
  ]);
  group.add(
    new Mesh(
      trackG(new TubeGeometry(ivTubeCurve, 12, 0.0045, 6, false)),
      trackM(new MeshStandardMaterial({ color: '#bae6fd', roughness: 0.35 })),
    ),
  );

  // =========================================================================
  // 7. MAYO INSTRUMENT STAND + KIDNEY BASIN + BACK INSTRUMENT TROLLEY (right)
  // =========================================================================
  const mayoTray = new Mesh(trackG(new BoxGeometry(0.28, 0.016, 0.42)), steelMat);
  mayoTray.position.set(0.46, 0.075, 0.05);
  const mayoMat = new Mesh(trackG(new BoxGeometry(0.26, 0.004, 0.38)), drapeMat);
  mayoMat.position.set(0.46, 0.085, 0.05);
  const mayoPole = new Mesh(trackG(new CylinderGeometry(0.014, 0.016, 0.9, 10)), steelMat);
  mayoPole.position.set(0.58, -0.37, 0.05);
  const mayoFoot = new Mesh(trackG(new BoxGeometry(0.36, 0.025, 0.42)), steelMat);
  mayoFoot.position.set(0.46, floorY + 0.02, 0.05);
  // Stainless kidney specimen basin on Mayo stand (where excised appendix lands!)
  const basin = new Mesh(trackG(new CylinderGeometry(0.06, 0.046, 0.026, 16)), steelMat);
  basin.scale.set(1.25, 1, 0.75);
  basin.position.set(0.41, 0.098, 0.05);
  // Spare gauze stack & extra stainless instruments laid out neatly on Mayo stand
  const spareGauze = new Mesh(
    trackG(new BoxGeometry(0.065, 0.02, 0.065)),
    trackM(new MeshStandardMaterial({ color: '#f5f2ea', roughness: 0.9 })),
  );
  spareGauze.position.set(0.49, 0.098, -0.07);
  const trayInstGeo = trackG(new BoxGeometry(0.008, 0.003, 0.14));
  const trayInst1 = new Mesh(trayInstGeo, steelMat);
  trayInst1.position.set(0.41, 0.09, -0.06);
  const trayInst2 = new Mesh(trayInstGeo, steelMat);
  trayInst2.position.set(0.435, 0.09, -0.065);
  trayInst2.rotation.y = 0.08;
  group.add(mayoTray, mayoMat, mayoPole, mayoFoot, basin, spareGauze, trayInst1, trayInst2);

  // 3-tier back instrument trolley further right
  const trolley = new Group();
  trolley.position.set(1.08, floorY, 0.25);
  trolley.rotation.y = -0.25;
  const shelfGeo = trackG(new BoxGeometry(0.68, 0.022, 0.44));
  for (const sy of [0.16, 0.52, 0.88]) {
    const sh = new Mesh(shelfGeo, steelMat);
    sh.position.set(0, sy, 0);
    trolley.add(sh);
  }
  const legGeo = trackG(new CylinderGeometry(0.011, 0.011, 0.94, 8));
  for (const [lx, lz] of [
    [-0.31, -0.19],
    [0.31, -0.19],
    [-0.31, 0.19],
    [0.31, 0.19],
  ] as const) {
    const leg = new Mesh(legGeo, steelMat);
    leg.position.set(lx, 0.48, lz);
    trolley.add(leg);
  }
  // Sterile instrument pack + steel bowls on top shelf
  const pack = new Mesh(trackG(new BoxGeometry(0.26, 0.06, 0.22)), drapeMat);
  pack.position.set(-0.14, 0.92, 0);
  const bowl = new Mesh(trackG(new CylinderGeometry(0.09, 0.065, 0.07, 16)), steelMat);
  bowl.position.set(0.16, 0.92, 0.02);
  trolley.add(pack, bowl);
  group.add(trolley);

  // =========================================================================
  // 8. SURGICAL SUCTION CANISTER & STAINLESS KICK BUCKET
  // =========================================================================
  const bucket = new Mesh(trackG(new CylinderGeometry(0.13, 0.1, 0.26, 16)), steelMat);
  bucket.position.set(0.46, floorY + 0.14, 0.62);
  const suctionBase = new Mesh(trackG(new BoxGeometry(0.24, 0.54, 0.24)), whitePlasticMat);
  suctionBase.position.set(-0.74, floorY + 0.28, 0.52);
  const suctionJar = new Mesh(trackG(new CylinderGeometry(0.065, 0.065, 0.24, 14)), glassMat);
  suctionJar.position.set(-0.74, floorY + 0.67, 0.52);
  const suctionFluid = new Mesh(
    trackG(new CylinderGeometry(0.058, 0.058, 0.09, 14)),
    trackM(new MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.25 })),
  );
  suctionFluid.position.set(-0.74, floorY + 0.6, 0.52);

  // Electrosurgery (Bovie) generator tower near foot-right
  const bovieCart = new Group();
  bovieCart.position.set(0.84, floorY, 0.82);
  bovieCart.rotation.y = -0.58;
  const bovieStand = new Mesh(trackG(new BoxGeometry(0.38, 0.72, 0.34)), whitePlasticMat);
  bovieStand.position.set(0, 0.38, 0);
  const bovieUnit = new Mesh(trackG(new BoxGeometry(0.34, 0.16, 0.3)), darkMetalMat);
  bovieUnit.position.set(0, 0.82, 0);
  const bovieLed = new Mesh(
    trackG(new BoxGeometry(0.22, 0.05, 0.01)),
    trackM(new MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.8 })),
  );
  bovieLed.position.set(0, 0.83, 0.152);
  bovieCart.add(bovieStand, bovieUnit, bovieLed);

  group.add(bucket, suctionBase, suctionJar, suctionFluid, bovieCart);

  return {
    group,
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
