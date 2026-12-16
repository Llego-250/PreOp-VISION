import {
  BufferAttribute,
  CanvasTexture,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { GpuQualityPreset } from '@/features/viewer/gpuProfile';
import { XpbdRope } from './xpbdRope';

export const ROPE_PARTICLE_COUNT = 30;

/**
 * Imperative Three.js controller for the Phase 0 surgical cutting & XPBD spike (ADR 0001).
 * Owns mutable CanvasTextures, instanced blood pools, morph progress, and XPBD rope state
 * outside React so ESLint react-hooks/immutability stays clean and React never re-renders per frame.
 */
export class SpikeFieldController {
  readonly skinGeo: PlaneGeometry;
  readonly fatGeo: PlaneGeometry;
  readonly skinMat: MeshPhysicalMaterial;
  readonly fatMat: MeshPhysicalMaterial;
  readonly dropletGeo: SphereGeometry;
  readonly dropletMat: MeshPhysicalMaterial;
  readonly ropeSphereGeo: SphereGeometry;
  readonly ropeMat: MeshStandardMaterial;
  readonly maxBloodDroplets: number;
  readonly rope: XpbdRope;

  private readonly maskSize: number;
  private readonly colorCtx: CanvasRenderingContext2D | null;
  private readonly alphaCtx: CanvasRenderingContext2D | null;
  private readonly colorTex: CanvasTexture;
  private readonly alphaTex: CanvasTexture;

  private readonly dropletPos: Float32Array;
  private readonly dropletVel: Float32Array;
  private readonly dropletLife: Float32Array;
  private nextDropletIdx = 0;
  private readonly dummy = new Object3D();
  private readonly zeroMat = new Matrix4().makeScale(0, 0, 0);
  private readonly tmpMat = new Matrix4();
  private readonly tmpVec = new Vector3();

  private cutProgress = 0;
  private sweepT = 0;

  constructor(preset: GpuQualityPreset) {
    this.maskSize = preset.maskResolution;
    this.maxBloodDroplets = preset.maxBloodDroplets;
    this.rope = new XpbdRope(ROPE_PARTICLE_COUNT, 0.08, [0.006, 0.012, -0.008]);

    // Curved McBurney skin patch with pre-authored wound-parting morph target
    this.skinGeo = new PlaneGeometry(0.14, 0.12, 36, 32);
    const pos = this.skinGeo.attributes.position as BufferAttribute;
    const morphPositions = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = -(x * x * 1.4 + y * y * 1.1);
      pos.setZ(i, z);

      const along = x * 0.78 + y * 0.62;
      const across = -x * 0.62 + y * 0.78;
      const inWindow = Math.exp(-along * along * 900) * Math.exp(-across * across * 2400);
      const sign = across >= 0 ? 1 : -1;
      const pull = sign * 0.011 * inWindow;

      morphPositions[i * 3] = x + -0.62 * pull;
      morphPositions[i * 3 + 1] = y + 0.78 * pull;
      morphPositions[i * 3 + 2] = z + 0.003 * inWindow;
    }
    pos.needsUpdate = true;
    this.skinGeo.morphAttributes.position = [new BufferAttribute(morphPositions, 3)];
    this.skinGeo.computeVertexNormals();

    // Subcutaneous fat slab beneath skin
    this.fatGeo = new PlaneGeometry(0.138, 0.118, 20, 18);
    const fatPos = this.fatGeo.attributes.position as BufferAttribute;
    for (let i = 0; i < fatPos.count; i += 1) {
      const x = fatPos.getX(i);
      const y = fatPos.getY(i);
      fatPos.setZ(i, -(x * x * 1.4 + y * y * 1.1) - 0.006);
    }
    fatPos.needsUpdate = true;
    this.fatGeo.computeVertexNormals();

    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = this.maskSize;
    colorCanvas.height = this.maskSize;
    this.colorCtx = colorCanvas.getContext('2d');

    const alphaCanvas = document.createElement('canvas');
    alphaCanvas.width = this.maskSize;
    alphaCanvas.height = this.maskSize;
    this.alphaCtx = alphaCanvas.getContext('2d');

    this.colorTex = new CanvasTexture(colorCanvas);
    this.colorTex.colorSpace = SRGBColorSpace;
    this.alphaTex = new CanvasTexture(alphaCanvas);

    this.skinMat = new MeshPhysicalMaterial({
      map: this.colorTex,
      alphaMap: this.alphaTex,
      alphaTest: 0.45,
      side: DoubleSide,
      roughness: 0.52,
      clearcoat: preset.enableClearcoat ? 0.25 : 0,
      clearcoatRoughness: 0.25,
    });

    this.fatMat = new MeshPhysicalMaterial({
      color: '#e5be58',
      roughness: 0.42,
      clearcoat: preset.enableClearcoat ? 0.7 : 0,
      clearcoatRoughness: 0.12,
    });

    this.dropletGeo = new SphereGeometry(0.0014, 6, 5);
    this.dropletMat = new MeshPhysicalMaterial({
      color: '#8f0c0c',
      roughness: 0.14,
      clearcoat: preset.enableClearcoat ? 1.0 : 0,
      clearcoatRoughness: 0.05,
    });

    this.ropeSphereGeo = new SphereGeometry(0.0042, 8, 6);
    this.ropeMat = new MeshStandardMaterial({ color: '#c94c4c', roughness: 0.35 });

    this.dropletPos = new Float32Array(this.maxBloodDroplets * 3);
    this.dropletVel = new Float32Array(this.maxBloodDroplets * 3);
    this.dropletLife = new Float32Array(this.maxBloodDroplets);

    this.reset(null);
  }

  getCutPercent(): number {
    return Math.round(this.cutProgress * 100);
  }

  reset(skinMesh: Mesh | null): void {
    const size = this.maskSize;
    if (this.colorCtx) {
      this.colorCtx.fillStyle = '#ddb09c';
      this.colorCtx.fillRect(0, 0, size, size);
      this.colorCtx.save();
      this.colorCtx.strokeStyle = 'rgba(70, 95, 160, 0.55)';
      this.colorCtx.lineWidth = Math.max(2, size / 256);
      this.colorCtx.setLineDash([size * 0.02, size * 0.015]);
      this.colorCtx.beginPath();
      this.colorCtx.moveTo(size * 0.34, size * 0.38);
      this.colorCtx.lineTo(size * 0.66, size * 0.62);
      this.colorCtx.stroke();
      this.colorCtx.restore();
      this.colorTex.needsUpdate = true;
    }
    if (this.alphaCtx) {
      this.alphaCtx.fillStyle = '#ffffff';
      this.alphaCtx.fillRect(0, 0, size, size);
      this.alphaTex.needsUpdate = true;
    }
    this.cutProgress = 0;
    this.sweepT = 0;
    this.dropletLife.fill(0);
    this.rope.reset();
    if (skinMesh?.morphTargetInfluences) {
      skinMesh.morphTargetInfluences[0] = 0;
    }
  }

  stampCutAtUv(u: number, v: number, worldPt?: Vector3): void {
    const size = this.maskSize;
    const cx = u * size;
    const cy = (1 - v) * size;
    const rBlood = size * 0.026;
    const rCut = size * 0.013;

    if (this.colorCtx) {
      const grad = this.colorCtx.createRadialGradient(cx, cy, rCut * 0.5, cx, cy, rBlood);
      grad.addColorStop(0, 'rgba(110, 8, 12, 0.92)');
      grad.addColorStop(0.55, 'rgba(145, 16, 20, 0.55)');
      grad.addColorStop(1, 'rgba(145, 16, 20, 0)');
      this.colorCtx.fillStyle = grad;
      this.colorCtx.beginPath();
      this.colorCtx.arc(cx, cy, rBlood, 0, Math.PI * 2);
      this.colorCtx.fill();
      this.colorTex.needsUpdate = true;
    }

    if (this.alphaCtx) {
      this.alphaCtx.fillStyle = '#000000';
      this.alphaCtx.beginPath();
      this.alphaCtx.arc(cx, cy, rCut, 0, Math.PI * 2);
      this.alphaCtx.fill();
      this.alphaTex.needsUpdate = true;
    }

    this.cutProgress = Math.min(1, this.cutProgress + 0.018);

    const idx = this.nextDropletIdx;
    this.nextDropletIdx = (idx + 1) % this.maxBloodDroplets;
    const j = idx * 3;
    this.dropletPos[j] = worldPt ? worldPt.x : (u - 0.5) * 0.14;
    this.dropletPos[j + 1] = worldPt ? worldPt.y : (v - 0.5) * 0.12;
    this.dropletPos[j + 2] = worldPt ? worldPt.z + 0.002 : 0.022;
    this.dropletVel[j] = (Math.random() - 0.5) * 0.025;
    this.dropletVel[j + 1] = (Math.random() - 0.3) * 0.025;
    this.dropletVel[j + 2] = 0.015 + Math.random() * 0.02;
    this.dropletLife[idx] = 1.0;
  }

  stepFrame(
    delta: number,
    autoCut: boolean,
    skinMesh: Mesh | null,
    ropeBeads: InstancedMesh | null,
    droplets: InstancedMesh | null,
  ): void {
    if (autoCut) {
      this.sweepT += delta * 0.45;
      const t = this.sweepT % 1;
      const u = 0.34 + t * 0.32;
      const v = 1 - (0.38 + t * 0.24);
      this.stampCutAtUv(u, v);
      const grabX = 0.012 + Math.sin(this.sweepT * 3.1) * 0.025;
      const grabY = 0.005 + Math.cos(this.sweepT * 2.2) * 0.02;
      this.rope.setTipGrab(true, grabX, grabY, 0.016);
    } else {
      this.rope.setTipGrab(false);
    }

    if (skinMesh?.morphTargetInfluences) {
      const cur = skinMesh.morphTargetInfluences[0] ?? 0;
      skinMesh.morphTargetInfluences[0] = cur + (this.cutProgress - cur) * 0.12;
    }

    this.rope.step(delta, 6);
    if (ropeBeads) {
      for (let i = 0; i < this.rope.count; i += 1) {
        const j = i * 3;
        this.tmpVec.set(
          this.rope.positions[j] ?? 0,
          this.rope.positions[j + 1] ?? 0,
          this.rope.positions[j + 2] ?? 0,
        );
        const scale = 0.72 + (1 - i / this.rope.count) * 0.45;
        this.tmpMat.makeScale(scale, scale, scale);
        this.tmpMat.setPosition(this.tmpVec);
        ropeBeads.setMatrixAt(i, this.tmpMat);
      }
      ropeBeads.instanceMatrix.needsUpdate = true;
    }

    if (droplets) {
      const clampedDt = Math.min(delta, 1 / 30);
      for (let i = 0; i < this.maxBloodDroplets; i += 1) {
        const life = this.dropletLife[i] ?? 0;
        if (life <= 0) {
          droplets.setMatrixAt(i, this.zeroMat);
          continue;
        }
        const nextLife = life - clampedDt * 0.95;
        this.dropletLife[i] = nextLife;
        const j = i * 3;
        const vx = this.dropletVel[j] ?? 0;
        const vy = (this.dropletVel[j + 1] ?? 0) - 0.18 * clampedDt;
        const vz = this.dropletVel[j + 2] ?? 0;
        this.dropletVel[j + 1] = vy;
        const px = (this.dropletPos[j] ?? 0) + vx * clampedDt;
        const py = (this.dropletPos[j + 1] ?? 0) + vy * clampedDt;
        const pz = (this.dropletPos[j + 2] ?? 0) + vz * clampedDt;
        this.dropletPos[j] = px;
        this.dropletPos[j + 1] = py;
        this.dropletPos[j + 2] = pz;
        this.dummy.position.set(px, py, pz);
        this.dummy.scale.setScalar(Math.max(0.01, nextLife));
        this.dummy.updateMatrix();
        droplets.setMatrixAt(i, this.dummy.matrix);
      }
      droplets.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.skinGeo.dispose();
    this.fatGeo.dispose();
    this.colorTex.dispose();
    this.alphaTex.dispose();
    this.skinMat.dispose();
    this.fatMat.dispose();
    this.dropletGeo.dispose();
    this.dropletMat.dispose();
    this.ropeSphereGeo.dispose();
    this.ropeMat.dispose();
  }
}
