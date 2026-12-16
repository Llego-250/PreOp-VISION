/**
 * Lightweight zero-allocation XPBD particle rope for appendix delivery (Ten Minute Physics #10/#12).
 * Keeps all state in flat Float32Arrays so GC pauses never disturb 60 fps on integrated GPUs.
 */
export class XpbdRope {
  readonly count: number;
  readonly segmentLength: number;
  readonly positions: Float32Array;
  private readonly prevPositions: Float32Array;
  private readonly invMass: Float32Array;
  private readonly pinOrigin: [number, number, number];
  private tipGrabbed = false;
  private readonly tipTarget: [number, number, number] = [0, 0, 0];

  constructor(
    count = 30,
    totalLength = 0.075,
    origin: [number, number, number] = [0, 0.015, 0.01],
  ) {
    this.count = Math.max(2, count);
    this.segmentLength = totalLength / (this.count - 1);
    this.pinOrigin = [...origin];
    this.positions = new Float32Array(this.count * 3);
    this.prevPositions = new Float32Array(this.count * 3);
    this.invMass = new Float32Array(this.count);
    this.reset();
  }

  reset(): void {
    for (let i = 0; i < this.count; i += 1) {
      const idx = i * 3;
      const x = this.pinOrigin[0] + i * this.segmentLength * 0.65;
      const y = this.pinOrigin[1] - i * this.segmentLength * 0.76;
      const z = this.pinOrigin[2];
      this.positions[idx] = x;
      this.positions[idx + 1] = y;
      this.positions[idx + 2] = z;
      this.prevPositions[idx] = x;
      this.prevPositions[idx + 1] = y;
      this.prevPositions[idx + 2] = z;
      this.invMass[i] = i === 0 ? 0 : 1; // Pin base to cecum
    }
    this.tipGrabbed = false;
  }

  setTipGrab(active: boolean, x = 0, y = 0, z = 0): void {
    this.tipGrabbed = active;
    if (active) {
      this.tipTarget[0] = x;
      this.tipTarget[1] = y;
      this.tipTarget[2] = z;
    }
  }

  step(dt: number, substeps = 6, gravity = -1.6): void {
    const clampedDt = Math.min(dt, 1 / 30);
    const h = clampedDt / substeps;
    const h2 = h * h;
    const damping = 0.985;
    const n = this.count;
    const pos = this.positions;
    const prev = this.prevPositions;
    const invM = this.invMass;
    const restLen = this.segmentLength;

    for (let s = 0; s < substeps; s += 1) {
      for (let i = 1; i < n; i += 1) {
        const idx = i * 3;
        const px = pos[idx] ?? 0;
        const py = pos[idx + 1] ?? 0;
        const pz = pos[idx + 2] ?? 0;
        const vx = (px - (prev[idx] ?? 0)) * damping;
        const vy = (py - (prev[idx + 1] ?? 0)) * damping;
        const vz = (pz - (prev[idx + 2] ?? 0)) * damping;
        prev[idx] = px;
        prev[idx + 1] = py;
        prev[idx + 2] = pz;
        pos[idx] = px + vx;
        pos[idx + 1] = py + vy + gravity * h2;
        pos[idx + 2] = pz + vz;
      }

      pos[0] = this.pinOrigin[0];
      pos[1] = this.pinOrigin[1];
      pos[2] = this.pinOrigin[2];

      if (this.tipGrabbed) {
        const tip = (n - 1) * 3;
        pos[tip] = this.tipTarget[0];
        pos[tip + 1] = this.tipTarget[1];
        pos[tip + 2] = this.tipTarget[2];
      }

      for (let i = 0; i < n - 1; i += 1) {
        const a = i * 3;
        const b = (i + 1) * 3;
        const w1 = invM[i] ?? 0;
        const w2 = this.tipGrabbed && i + 1 === n - 1 ? 0 : (invM[i + 1] ?? 0);
        const wSum = w1 + w2;
        if (wSum === 0) continue;

        const ax = pos[a] ?? 0;
        const ay = pos[a + 1] ?? 0;
        const az = pos[a + 2] ?? 0;
        const bx = pos[b] ?? 0;
        const by = pos[b + 1] ?? 0;
        const bz = pos[b + 2] ?? 0;

        const dx = bx - ax;
        const dy = by - ay;
        const dz = bz - az;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 1e-6) continue;

        const corr = (dist - restLen) / (dist * wSum);
        const cx = dx * corr;
        const cy = dy * corr;
        const cz = dz * corr;

        pos[a] = ax + cx * w1;
        pos[a + 1] = ay + cy * w1;
        pos[a + 2] = az + cz * w1;
        pos[b] = bx - cx * w2;
        pos[b + 1] = by - cy * w2;
        pos[b + 2] = bz - cz * w2;
      }
    }
  }
}
