import type {
  IFastWorldAdapter,
  IFastWorldStats,
  ObstacleDef,
  PhysicsBodyInit,
  PhysicsBodyTransform,
  PhysicsCollisionPair,
  SpatialNeighbor,
  UniverseDimensions,
  Vec3,
} from '../../contracts/scientificContracts';

/**
 * Phase 2 FastWorld SoA Deterministic Spatial Physics Engine (`provenance: 'provisional-phase2'`).
 *
 * Designed around zero-allocation Structure-of-Arrays (SoA) TypedArrays and a flat
 * cell-linked-list 3D spatial hash table so large populations advance deterministically
 * and expose O(1)-amortized radius neighbor queries for spatial information markets.
 *
 * Implements both IPhysicsBackend and IFastWorldAdapter so canonical FastWorld from
 * franklinbaldo/papers can drop in cleanly.
 */
export class FastWorldPhysics implements IFastWorldAdapter {
  readonly id = 'fastworld' as const;
  readonly name = 'FastWorld SoA Spatial Engine';
  readonly label = 'FastWorld (SoA Deterministic)';
  readonly provenance = 'provisional-phase2' as const;
  readonly deterministicCrossPlatform = true;

  private halfX = 18;
  private halfY = 14;
  private halfZ = 18;
  private obstacles: ObstacleDef[] = [];

  // Structure-of-Arrays (SoA) contiguous TypedArrays
  private count = 0;
  private capacity = 0;
  private ids = new Int32Array(0);
  private px = new Float32Array(0);
  private py = new Float32Array(0);
  private pz = new Float32Array(0);
  private vx = new Float32Array(0);
  private vy = new Float32Array(0);
  private vz = new Float32Array(0);
  private rad = new Float32Array(0);
  private invMass = new Float32Array(0);
  private idToIndex = new Map<number, number>();

  // Flat 3D spatial hash linked list (zero per-tick Map/Array allocations)
  private readonly cellSize = 2.4;
  private readonly hashBuckets = 4096;
  private cellHead = new Int32Array(4096);
  private bodyNext = new Int32Array(0);
  private occupiedBuckets = 0;

  private readonly damping = 0.992;
  private readonly restitution = 0.78;
  private readonly maxSpeed = 12;

  getDescription(): string {
    return 'Zero-allocation Structure-of-Arrays spatial physics engine with flat cell-linked-list broadphase and fast O(1) neighbor search.';
  }

  getFastWorldStats(): IFastWorldStats {
    const bytes =
      this.ids.byteLength +
      this.px.byteLength * 8 +
      this.cellHead.byteLength +
      this.bodyNext.byteLength;
    return {
      activeBodies: this.count,
      occupiedGridCells: this.occupiedBuckets,
      soaBufferBytes: bytes,
    };
  }

  async init(dimensions: UniverseDimensions, obstacles: ObstacleDef[]): Promise<void> {
    this.halfX = dimensions.width * 0.5;
    this.halfY = dimensions.height * 0.5;
    this.halfZ = dimensions.depth * 0.5;
    this.obstacles = obstacles.map((o) => ({
      id: o.id,
      position: { ...o.position },
      halfExtents: { ...o.halfExtents },
      opticalOpacity: o.opticalOpacity,
    }));
  }

  private ensureCapacity(required: number): void {
    if (required <= this.capacity) return;
    const nextCap = Math.max(64, Math.ceil(required * 1.35));
    this.capacity = nextCap;
    this.ids = new Int32Array(nextCap);
    this.px = new Float32Array(nextCap);
    this.py = new Float32Array(nextCap);
    this.pz = new Float32Array(nextCap);
    this.vx = new Float32Array(nextCap);
    this.vy = new Float32Array(nextCap);
    this.vz = new Float32Array(nextCap);
    this.rad = new Float32Array(nextCap);
    this.invMass = new Float32Array(nextCap);
    this.bodyNext = new Int32Array(nextCap);
  }

  syncBodies(bodies: PhysicsBodyInit[]): void {
    this.ensureCapacity(bodies.length);
    this.count = bodies.length;
    this.idToIndex.clear();

    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      this.ids[i] = b.id;
      this.px[i] = b.position.x;
      this.py[i] = b.position.y;
      this.pz[i] = b.position.z;
      this.vx[i] = b.velocity.x;
      this.vy[i] = b.velocity.y;
      this.vz[i] = b.velocity.z;
      this.rad[i] = b.radius;
      this.invMass[i] = b.mass > 0 ? 1 / b.mass : 1;
      this.idToIndex.set(b.id, i);
    }

    this.rebuildSpatialGrid();
  }

  applyImpulse(bodyId: number, impulse: Vec3): void {
    const i = this.idToIndex.get(bodyId);
    if (i === undefined) return;
    const im = this.invMass[i];
    this.vx[i] += impulse.x * im;
    this.vy[i] += impulse.y * im;
    this.vz[i] += impulse.z * im;
  }

  private hashCell(gx: number, gy: number, gz: number): number {
    // Deterministic spatial prime hash masked to power-of-2 bucket count
    const h = (Math.imul(gx, 73856093) ^ Math.imul(gy, 19349663) ^ Math.imul(gz, 83492791)) >>> 0;
    return h & (this.hashBuckets - 1);
  }

  private rebuildSpatialGrid(): void {
    this.cellHead.fill(-1);
    let occupied = 0;
    const invCell = 1 / this.cellSize;

    for (let i = 0; i < this.count; i++) {
      const gx = Math.floor(this.px[i] * invCell);
      const gy = Math.floor(this.py[i] * invCell);
      const gz = Math.floor(this.pz[i] * invCell);
      const bucket = this.hashCell(gx, gy, gz);
      const prev = this.cellHead[bucket];
      if (prev === -1) occupied++;
      this.bodyNext[i] = prev;
      this.cellHead[bucket] = i;
    }
    this.occupiedBuckets = occupied;
  }

  step(dt: number): PhysicsCollisionPair[] {
    const n = this.count;
    const maxSpeedSq = this.maxSpeed * this.maxSpeed;
    const damp = this.damping;
    const rest = this.restitution;

    // 1. Contiguous SoA Euler integration + cubic walls + obstacle AABB resolution
    for (let i = 0; i < n; i++) {
      let vx = this.vx[i] * damp;
      let vy = this.vy[i] * damp;
      let vz = this.vz[i] * damp;

      const sSq = vx * vx + vy * vy + vz * vz;
      if (sSq > maxSpeedSq) {
        const sc = this.maxSpeed / Math.sqrt(sSq);
        vx *= sc;
        vy *= sc;
        vz *= sc;
      }

      let x = this.px[i] + vx * dt;
      let y = this.py[i] + vy * dt;
      let z = this.pz[i] + vz * dt;
      const r = this.rad[i];

      const bx = this.halfX - r;
      const by = this.halfY - r;
      const bz = this.halfZ - r;

      if (x > bx) { x = bx; vx = -Math.abs(vx) * rest; }
      else if (x < -bx) { x = -bx; vx = Math.abs(vx) * rest; }
      if (y > by) { y = by; vy = -Math.abs(vy) * rest; }
      else if (y < -by) { y = -by; vy = Math.abs(vy) * rest; }
      if (z > bz) { z = bz; vz = -Math.abs(vz) * rest; }
      else if (z < -bz) { z = -bz; vz = Math.abs(vz) * rest; }

      for (let o = 0; o < this.obstacles.length; o++) {
        const obs = this.obstacles[o];
        const cx = Math.max(obs.position.x - obs.halfExtents.x, Math.min(x, obs.position.x + obs.halfExtents.x));
        const cy = Math.max(obs.position.y - obs.halfExtents.y, Math.min(y, obs.position.y + obs.halfExtents.y));
        const cz = Math.max(obs.position.z - obs.halfExtents.z, Math.min(z, obs.position.z + obs.halfExtents.z));
        const dx = x - cx;
        const dy = y - cy;
        const dz = z - cz;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < r * r) {
          const d = Math.sqrt(dSq);
          const nx = d > 1e-6 ? dx / d : 0;
          const ny = d > 1e-6 ? dy / d : 1;
          const nz = d > 1e-6 ? dz / d : 0;
          const pen = r - d;
          x += nx * pen;
          y += ny * pen;
          z += nz * pen;
          const vn = vx * nx + vy * ny + vz * nz;
          if (vn < 0) {
            vx -= (1 + rest) * vn * nx;
            vy -= (1 + rest) * vn * ny;
            vz -= (1 + rest) * vn * nz;
          }
        }
      }

      this.px[i] = x;
      this.py[i] = y;
      this.pz[i] = z;
      this.vx[i] = vx;
      this.vy[i] = vy;
      this.vz[i] = vz;
    }

    // 2. Rebuild flat spatial hash table & resolve sphere-sphere collisions
    this.rebuildSpatialGrid();
    const collisions: PhysicsCollisionPair[] = [];
    const invCell = 1 / this.cellSize;

    for (let i = 0; i < n; i++) {
      const gx = Math.floor(this.px[i] * invCell);
      const gy = Math.floor(this.py[i] * invCell);
      const gz = Math.floor(this.pz[i] * invCell);

      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          for (let oz = -1; oz <= 1; oz++) {
            const bucket = this.hashCell(gx + ox, gy + oy, gz + oz);
            let j = this.cellHead[bucket];
            while (j !== -1) {
              if (j > i) {
                const dx = this.px[j] - this.px[i];
                const dy = this.py[j] - this.py[i];
                const dz = this.pz[j] - this.pz[i];
                const minDist = this.rad[i] + this.rad[j];
                const dSq = dx * dx + dy * dy + dz * dz;
                if (dSq < minDist * minDist && dSq > 1e-8) {
                  const d = Math.sqrt(dSq);
                  const nx = dx / d;
                  const ny = dy / d;
                  const nz = dz / d;
                  const overlap = (minDist - d) * 0.5;
                  this.px[i] -= nx * overlap;
                  this.py[i] -= ny * overlap;
                  this.pz[i] -= nz * overlap;
                  this.px[j] += nx * overlap;
                  this.py[j] += ny * overlap;
                  this.pz[j] += nz * overlap;

                  const rvx = this.vx[j] - this.vx[i];
                  const rvy = this.vy[j] - this.vy[i];
                  const rvz = this.vz[j] - this.vz[i];
                  const relN = rvx * nx + rvy * ny + rvz * nz;
                  if (relN < 0) {
                    const jImp = (-(1 + rest) * relN) / (this.invMass[i] + this.invMass[j]);
                    this.vx[i] -= jImp * this.invMass[i] * nx;
                    this.vy[i] -= jImp * this.invMass[i] * ny;
                    this.vz[i] -= jImp * this.invMass[i] * nz;
                    this.vx[j] += jImp * this.invMass[j] * nx;
                    this.vy[j] += jImp * this.invMass[j] * ny;
                    this.vz[j] += jImp * this.invMass[j] * nz;
                  }
                  collisions.push({ bodyA: this.ids[i], bodyB: this.ids[j] });
                }
              }
              j = this.bodyNext[j];
            }
          }
        }
      }
    }

    return collisions;
  }

  /**
   * Fast O(1)-amortized spatial neighborhood query using the flat cell-linked-list.
   */
  queryNeighbors(bodyId: number, radius: number): SpatialNeighbor[] {
    const i = this.idToIndex.get(bodyId);
    if (i === undefined || radius <= 0) return [];

    const out: SpatialNeighbor[] = [];
    const seen = new Set<number>();
    const rSq = radius * radius;
    const invCell = 1 / this.cellSize;
    const span = Math.max(1, Math.ceil(radius * invCell));

    const gx = Math.floor(this.px[i] * invCell);
    const gy = Math.floor(this.py[i] * invCell);
    const gz = Math.floor(this.pz[i] * invCell);

    for (let ox = -span; ox <= span; ox++) {
      for (let oy = -span; oy <= span; oy++) {
        for (let oz = -span; oz <= span; oz++) {
          const bucket = this.hashCell(gx + ox, gy + oy, gz + oz);
          let j = this.cellHead[bucket];
          while (j !== -1) {
            if (j !== i && !seen.has(j)) {
              const dx = this.px[j] - this.px[i];
              const dy = this.py[j] - this.py[i];
              const dz = this.pz[j] - this.pz[i];
              const dSq = dx * dx + dy * dy + dz * dz;
              if (dSq <= rSq) {
                seen.add(j);
                out.push({ id: this.ids[j], distance: Math.sqrt(dSq) });
              }
            }
            j = this.bodyNext[j];
          }
        }
      }
    }

    return out;
  }

  readTransforms(): PhysicsBodyTransform[] {
    const out: PhysicsBodyTransform[] = new Array(this.count);
    for (let i = 0; i < this.count; i++) {
      out[i] = {
        id: this.ids[i],
        position: { x: this.px[i], y: this.py[i], z: this.pz[i] },
        velocity: { x: this.vx[i], y: this.vy[i], z: this.vz[i] },
        orientation: { x: 0, y: 0, z: 0, w: 1 },
      };
    }
    return out;
  }

  dispose(): void {
    this.count = 0;
    this.idToIndex.clear();
  }
}
