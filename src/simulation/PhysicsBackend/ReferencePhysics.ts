import type {
  IPhysicsBackend,
  ObstacleDef,
  PhysicsBodyInit,
  PhysicsBodyTransform,
  PhysicsCollisionPair,
  UniverseDimensions,
  Vec3,
} from '../../contracts/scientificContracts';

interface RefBody {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  invMass: number;
}

/**
 * Deterministic pure-TypeScript ReferencePhysics backend.
 * Serves as the cross-platform reproducible baseline for Scientific Mode comparisons
 * and unit tests without requiring external WASM binaries.
 */
export class ReferencePhysics implements IPhysicsBackend {
  readonly id = 'reference' as const;
  readonly label = 'Reference Physics (Deterministic TS)';
  readonly provenance = 'provisional-phase1' as const;
  readonly deterministicCrossPlatform = true;

  private halfX = 20;
  private halfY = 20;
  private halfZ = 20;
  private obstacles: ObstacleDef[] = [];
  private bodies: RefBody[] = [];
  private bodyIndexById = new Map<number, number>();
  private readonly damping = 0.992;
  private readonly restitution = 0.78;
  private readonly maxSpeed = 12;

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

  syncBodies(bodies: PhysicsBodyInit[]): void {
    this.bodies = bodies.map((b) => ({
      id: b.id,
      x: b.position.x,
      y: b.position.y,
      z: b.position.z,
      vx: b.velocity.x,
      vy: b.velocity.y,
      vz: b.velocity.z,
      radius: b.radius,
      invMass: b.mass > 0 ? 1 / b.mass : 1,
    }));
    this.bodyIndexById.clear();
    for (let i = 0; i < this.bodies.length; i++) {
      this.bodyIndexById.set(this.bodies[i].id, i);
    }
  }

  applyImpulse(bodyId: number, impulse: Vec3): void {
    const idx = this.bodyIndexById.get(bodyId);
    if (idx === undefined) return;
    const b = this.bodies[idx];
    b.vx += impulse.x * b.invMass;
    b.vy += impulse.y * b.invMass;
    b.vz += impulse.z * b.invMass;
  }

  step(dt: number): PhysicsCollisionPair[] {
    const collisions: PhysicsCollisionPair[] = [];
    const n = this.bodies.length;

    // 1. Symplectic Euler integration + boundary & obstacle collisions
    for (let i = 0; i < n; i++) {
      const b = this.bodies[i];
      b.vx *= this.damping;
      b.vy *= this.damping;
      b.vz *= this.damping;

      const speedSq = b.vx * b.vx + b.vy * b.vy + b.vz * b.vz;
      if (speedSq > this.maxSpeed * this.maxSpeed) {
        const scale = this.maxSpeed / Math.sqrt(speedSq);
        b.vx *= scale;
        b.vy *= scale;
        b.vz *= scale;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;

      // Cubic universe boundary reflection
      const bx = this.halfX - b.radius;
      const by = this.halfY - b.radius;
      const bz = this.halfZ - b.radius;
      if (b.x > bx) { b.x = bx; b.vx = -Math.abs(b.vx) * this.restitution; }
      else if (b.x < -bx) { b.x = -bx; b.vx = Math.abs(b.vx) * this.restitution; }
      if (b.y > by) { b.y = by; b.vy = -Math.abs(b.vy) * this.restitution; }
      else if (b.y < -by) { b.y = -by; b.vy = Math.abs(b.vy) * this.restitution; }
      if (b.z > bz) { b.z = bz; b.vz = -Math.abs(b.vz) * this.restitution; }
      else if (b.z < -bz) { b.z = -bz; b.vz = Math.abs(b.vz) * this.restitution; }

      // Obstacle AABB resolution
      for (let o = 0; o < this.obstacles.length; o++) {
        const obs = this.obstacles[o];
        const cx = Math.max(obs.position.x - obs.halfExtents.x, Math.min(b.x, obs.position.x + obs.halfExtents.x));
        const cy = Math.max(obs.position.y - obs.halfExtents.y, Math.min(b.y, obs.position.y + obs.halfExtents.y));
        const cz = Math.max(obs.position.z - obs.halfExtents.z, Math.min(b.z, obs.position.z + obs.halfExtents.z));
        const dx = b.x - cx;
        const dy = b.y - cy;
        const dz = b.z - cz;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < b.radius * b.radius) {
          const dist = Math.sqrt(distSq);
          let nx = 0, ny = 1, nz = 0;
          if (dist > 1e-6) {
            nx = dx / dist;
            ny = dy / dist;
            nz = dz / dist;
          }
          const pen = b.radius - dist;
          b.x += nx * pen;
          b.y += ny * pen;
          b.z += nz * pen;
          const vn = b.vx * nx + b.vy * ny + b.vz * nz;
          if (vn < 0) {
            b.vx -= (1 + this.restitution) * vn * nx;
            b.vy -= (1 + this.restitution) * vn * ny;
            b.vz -= (1 + this.restitution) * vn * nz;
          }
        }
      }
    }

    // 2. Deterministic spatial hash grid for sphere-sphere collisions
    const cellSize = 2.0;
    const grid = new Map<string, number[]>();
    for (let i = 0; i < n; i++) {
      const b = this.bodies[i];
      const gx = Math.floor(b.x / cellSize);
      const gy = Math.floor(b.y / cellSize);
      const gz = Math.floor(b.z / cellSize);
      const key = `${gx},${gy},${gz}`;
      let bucket = grid.get(key);
      if (!bucket) {
        bucket = [];
        grid.set(key, bucket);
      }
      bucket.push(i);
    }

    for (let i = 0; i < n; i++) {
      const a = this.bodies[i];
      const gx = Math.floor(a.x / cellSize);
      const gy = Math.floor(a.y / cellSize);
      const gz = Math.floor(a.z / cellSize);

      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          for (let oz = -1; oz <= 1; oz++) {
            const bucket = grid.get(`${gx + ox},${gy + oy},${gz + oz}`);
            if (!bucket) continue;
            for (let k = 0; k < bucket.length; k++) {
              const j = bucket[k];
              if (j <= i) continue;
              const b = this.bodies[j];
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const dz = b.z - a.z;
              const minDist = a.radius + b.radius;
              const distSq = dx * dx + dy * dy + dz * dz;
              if (distSq < minDist * minDist && distSq > 1e-8) {
                const dist = Math.sqrt(distSq);
                const nx = dx / dist;
                const ny = dy / dist;
                const nz = dz / dist;
                const overlap = (minDist - dist) * 0.5;
                a.x -= nx * overlap;
                a.y -= ny * overlap;
                a.z -= nz * overlap;
                b.x += nx * overlap;
                b.y += ny * overlap;
                b.z += nz * overlap;

                const rvx = b.vx - a.vx;
                const rvy = b.vy - a.vy;
                const rvz = b.vz - a.vz;
                const relNormal = rvx * nx + rvy * ny + rvz * nz;
                if (relNormal < 0) {
                  const jImp = (-(1 + this.restitution) * relNormal) / (a.invMass + b.invMass);
                  a.vx -= jImp * a.invMass * nx;
                  a.vy -= jImp * a.invMass * ny;
                  a.vz -= jImp * a.invMass * nz;
                  b.vx += jImp * b.invMass * nx;
                  b.vy += jImp * b.invMass * ny;
                  b.vz += jImp * b.invMass * nz;
                }
                collisions.push({ bodyA: a.id, bodyB: b.id });
              }
            }
          }
        }
      }
    }

    return collisions;
  }

  readTransforms(): PhysicsBodyTransform[] {
    return this.bodies.map((b) => ({
      id: b.id,
      position: { x: b.x, y: b.y, z: b.z },
      velocity: { x: b.vx, y: b.vy, z: b.vz },
      orientation: { x: 0, y: 0, z: 0, w: 1 },
    }));
  }

  dispose(): void {
    this.bodies = [];
    this.bodyIndexById.clear();
  }
}
