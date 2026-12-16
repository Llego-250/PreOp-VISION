import {
  Group,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  Object3D,
  Quaternion,
  SkinnedMesh,
  Vector3,
} from 'three';
import type { Landmark3D, TrackedHandFrame } from './handGesture';

/**
 * Exact 25-joint WebXR Input Profiles `generic-hand` mapping to MediaPipe 21 landmarks.
 * Verified against frontend/public/models/hands/right.glb: all 25 joints are direct children
 * of `Armature` (flat skeleton), with fingers extending along -Y, dorsal +X, pinky +Z.
 */
interface JointBinding {
  name: string;
  /** MediaPipe landmark index (0-20), or -1 if interpolated between wrist and child MCP. */
  mpIndex: number;
  /** Child MediaPipe index to aim this bone's direction vector toward. */
  aimMpIndex: number;
  /** For interpolated metacarpals: which MCP landmark to interpolate 28% toward from wrist (0). */
  interpMcpIndex?: number;
}

const WEBXR_JOINT_BINDINGS: readonly JointBinding[] = [
  { name: 'wrist', mpIndex: 0, aimMpIndex: 9 },
  { name: 'thumb-metacarpal', mpIndex: 1, aimMpIndex: 2 },
  { name: 'thumb-phalanx-proximal', mpIndex: 2, aimMpIndex: 3 },
  { name: 'thumb-phalanx-distal', mpIndex: 3, aimMpIndex: 4 },
  { name: 'thumb-tip', mpIndex: 4, aimMpIndex: 4 },

  { name: 'index-finger-metacarpal', mpIndex: -1, aimMpIndex: 5, interpMcpIndex: 5 },
  { name: 'index-finger-phalanx-proximal', mpIndex: 5, aimMpIndex: 6 },
  { name: 'index-finger-phalanx-intermediate', mpIndex: 6, aimMpIndex: 7 },
  { name: 'index-finger-phalanx-distal', mpIndex: 7, aimMpIndex: 8 },
  { name: 'index-finger-tip', mpIndex: 8, aimMpIndex: 8 },

  { name: 'middle-finger-metacarpal', mpIndex: -1, aimMpIndex: 9, interpMcpIndex: 9 },
  { name: 'middle-finger-phalanx-proximal', mpIndex: 9, aimMpIndex: 10 },
  { name: 'middle-finger-phalanx-intermediate', mpIndex: 10, aimMpIndex: 11 },
  { name: 'middle-finger-phalanx-distal', mpIndex: 11, aimMpIndex: 12 },
  { name: 'middle-finger-tip', mpIndex: 12, aimMpIndex: 12 },

  { name: 'ring-finger-metacarpal', mpIndex: -1, aimMpIndex: 13, interpMcpIndex: 13 },
  { name: 'ring-finger-phalanx-proximal', mpIndex: 13, aimMpIndex: 14 },
  { name: 'ring-finger-phalanx-intermediate', mpIndex: 14, aimMpIndex: 15 },
  { name: 'ring-finger-phalanx-distal', mpIndex: 15, aimMpIndex: 16 },
  { name: 'ring-finger-tip', mpIndex: 16, aimMpIndex: 16 },

  { name: 'pinky-finger-metacarpal', mpIndex: -1, aimMpIndex: 17, interpMcpIndex: 17 },
  { name: 'pinky-finger-phalanx-proximal', mpIndex: 17, aimMpIndex: 18 },
  { name: 'pinky-finger-phalanx-intermediate', mpIndex: 18, aimMpIndex: 19 },
  { name: 'pinky-finger-phalanx-distal', mpIndex: 19, aimMpIndex: 20 },
  { name: 'pinky-finger-tip', mpIndex: 20, aimMpIndex: 20 },
];

interface CachedJoint {
  binding: JointBinding;
  node: Object3D;
  restPos: Vector3;
  restQuat: Quaternion;
  restDir: Vector3;
}

/**
 * Wraps the MIT WebXR `generic-hand` GLB (`right.glb`), replaces its default material
 * with a nitrile-blue surgical glove MeshPhysicalMaterial, and drives all 25 bones live
 * from MediaPipe's 21 3D world landmarks (zero allocations per frame).
 */
export class GlovedHandController {
  readonly root: Group;
  private readonly handPivot: Group;
  private readonly joints: CachedJoint[] = [];
  private readonly gloveMat: MeshPhysicalMaterial;
  private readonly wristRestPos = new Vector3();
  private readonly restPalmLen: number;

  // Scratch vectors/quaternions for zero-GC updates
  private readonly mappedPts: Vector3[] = Array.from({ length: 21 }, () => new Vector3());
  private readonly tmpPos = new Vector3();
  private readonly tmpDir = new Vector3();
  private readonly tmpDeltaQ = new Quaternion();
  private readonly tmpTargetQ = new Quaternion();
  private readonly pinchAnchorLocal = new Vector3();

  constructor(loadedHandScene: Group, enableClearcoat: boolean) {
    this.root = new Group();
    this.root.name = 'webxr_nitrile_gloved_hand';

    this.handPivot = new Group();
    // Orient Armature space (+X dorsal, -Y fingertips, +Z pinky) into supine surgical space
    // (+Y up toward ceiling, -Z fingertips forward over wound, +X pinky right, -X thumb left)
    const basis = new Matrix4().makeBasis(
      new Vector3(0, 1, 0), // Armature +X -> World +Y (back of hand facing up)
      new Vector3(0, 0, 1), // Armature +Y -> World +Z (wrist back toward surgeon)
      new Vector3(1, 0, 0), // Armature +Z -> World +X (pinky to right, thumb to left)
    );
    this.handPivot.quaternion.setFromRotationMatrix(basis);
    // Ergonomic scale so hand + instrument sit naturally beside the 14 cm incision without blocking view
    this.handPivot.scale.setScalar(0.55);

    const clone = loadedHandScene.clone(true);
    this.gloveMat = new MeshPhysicalMaterial({
      color: '#2d76c4',
      roughness: 0.44,
      metalness: 0.0,
      clearcoat: enableClearcoat ? 0.3 : 0,
      clearcoatRoughness: 0.28,
      sheen: enableClearcoat ? 0.4 : 0,
      sheenColor: '#93c5fd',
    });

    clone.traverse((child) => {
      if ((child as Mesh).isMesh) {
        const mesh = child as Mesh;
        mesh.material = this.gloveMat;
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        if ((mesh as SkinnedMesh).isSkinnedMesh) {
          mesh.frustumCulled = false;
        }
      }
    });

    this.handPivot.add(clone);
    this.root.add(this.handPivot);

    // Cache all 25 WebXR bones and their rest bind directions
    const byName = new Map<string, Object3D>();
    for (const b of WEBXR_JOINT_BINDINGS) {
      const node = clone.getObjectByName(b.name);
      if (node) byName.set(b.name, node);
    }

    const wristNode = byName.get('wrist');
    const midMcpNode = byName.get('middle-finger-phalanx-proximal');
    if (wristNode) this.wristRestPos.copy(wristNode.position);
    this.restPalmLen =
      wristNode && midMcpNode ? Math.max(0.05, wristNode.position.distanceTo(midMcpNode.position)) : 0.092;

    const indexTipNode = byName.get('index-finger-tip');
    const thumbTipNode = byName.get('thumb-tip');
    if (indexTipNode && thumbTipNode) {
      this.pinchAnchorLocal.addVectors(indexTipNode.position, thumbTipNode.position).multiplyScalar(0.5);
    } else {
      this.pinchAnchorLocal.set(0.01, -0.075, -0.04);
    }

    // Offset handPivot so the index/thumb pinch grip sits cleanly behind the tool tip at local [0,0,0]
    const pinchWorld = this.pinchAnchorLocal
      .clone()
      .applyQuaternion(this.handPivot.quaternion)
      .multiplyScalar(0.55);
    this.handPivot.position.set(-pinchWorld.x + 0.018, -pinchWorld.y + 0.032, -pinchWorld.z + 0.022);

    // Compute rest directions toward each bone's child joint
    const childByIndex = new Map<number, Object3D>();
    for (const b of WEBXR_JOINT_BINDINGS) {
      if (b.mpIndex >= 0) {
        const node = byName.get(b.name);
        if (node) childByIndex.set(b.mpIndex, node);
      }
    }

    for (const b of WEBXR_JOINT_BINDINGS) {
      const node = byName.get(b.name);
      if (!node) continue;
      const aimNode = childByIndex.get(b.aimMpIndex);
      const restDir = new Vector3(0, -1, 0);
      if (aimNode && aimNode !== node) {
        restDir.subVectors(aimNode.position, node.position);
        if (restDir.lengthSq() > 1e-8) restDir.normalize();
        else restDir.set(0, -1, 0);
      }
      this.joints.push({
        binding: b,
        node,
        restPos: node.position.clone(),
        restQuat: node.quaternion.clone(),
        restDir,
      });
    }
  }

  /** Resets hand back to neutral open surgical pose. */
  resetPose(): void {
    for (const j of this.joints) {
      j.node.position.copy(j.restPos);
      j.node.quaternion.copy(j.restQuat);
    }
  }

  /**
   * Drives all 25 WebXR bones directly from the user's live MediaPipe 21 3D world landmarks.
   */
  applyTrackedHand(frame: TrackedHandFrame): void {
    const wLms = frame.worldLandmarks;
    if (!frame.detected || wLms.length < 21) return;

    const wrist = wLms[0]!;
    const midMcp = wLms[9]!;
    const mpPalmLen = Math.max(
      0.035,
      Math.hypot(midMcp.x - wrist.x, midMcp.y - wrist.y, midMcp.z - wrist.z),
    );
    const scale = Math.max(0.7, Math.min(1.45, this.restPalmLen / mpPalmLen));

    // Convert MediaPipe camera-space world landmarks (metres) into Armature rest coordinates:
    //   MP mirrored +x (right) -> Armature +Z (pinky side)
    //   MP +y (down in image -> wrist-ward when hand points up) -> Armature +Y (wrist-ward)
    //   MP -z (toward camera / palm-dorsal depth) -> Armature +X (dorsal)
    for (let i = 0; i < 21; i += 1) {
      const lm: Landmark3D = wLms[i]!;
      const dx = (lm.x - wrist.x) * scale;
      const dy = (lm.y - wrist.y) * scale;
      const dz = (lm.z - wrist.z) * scale;
      this.mappedPts[i]!.set(
        this.wristRestPos.x - dz * 0.9,
        this.wristRestPos.y + dy,
        this.wristRestPos.z - dx, // mirrored selfie X -> +Z pinky
      );
    }

    const lerpPos = 0.45;
    const slerpRot = 0.45;

    for (const j of this.joints) {
      const b = j.binding;
      if (b.mpIndex >= 0) {
        this.tmpPos.copy(this.mappedPts[b.mpIndex]!);
      } else if (b.interpMcpIndex !== undefined) {
        this.tmpPos.lerpVectors(this.mappedPts[0]!, this.mappedPts[b.interpMcpIndex]!, 0.28);
      } else {
        this.tmpPos.copy(j.restPos);
      }

      j.node.position.lerp(this.tmpPos, lerpPos);

      // Aim bone from its own landmark toward its child landmark
      if (b.aimMpIndex !== b.mpIndex) {
        this.tmpDir.subVectors(this.mappedPts[b.aimMpIndex]!, this.tmpPos);
        if (this.tmpDir.lengthSq() > 1e-7) {
          this.tmpDir.normalize();
          this.tmpDeltaQ.setFromUnitVectors(j.restDir, this.tmpDir);
          this.tmpTargetQ.copy(this.tmpDeltaQ).multiply(j.restQuat);
          j.node.quaternion.slerp(this.tmpTargetQ, slerpRot);
        }
      }
    }
  }

  dispose(): void {
    this.gloveMat.dispose();
  }
}
