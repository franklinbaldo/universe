import RAPIER from '@dimforge/rapier3d-compat';
import type {
  IPhysicsBackend,
  ObstacleDef,
  PhysicsBodyInit,
  PhysicsBodyTransform,
  PhysicsCollisionPair,
  UniverseDimensions,
  Vec3,
} from '../../contracts/scientificContracts';

let rapierInitPromise: Promise<void> | null = null;

async function ensureRapierInitialized(): Promise<void> {
  if (!rapierInitPromise) {
    rapierInitPromise = RAPIER.init();
  }
  await rapierInitPromise;
}

/**
 * Real Rapier 3D WebAssembly Physics Backend (@dimforge/rapier3d-compat).
 * Implements IPhysicsBackend cleanly so researchers can switch between Rapier
 * and ReferencePhysics without coupling simulation logic to Rapier internals.
 */
export class RapierPhysics implements IPhysicsBackend {
  readonly id = 'rapier' as const;
  readonly label = 'Rapier 3D (WebAssembly)';
  readonly provenance = 'provisional-phase1' as const;
  readonly deterministicCrossPlatform = false;

  private world: RAPIER.World | null = null;
  private bodyById = new Map<number, RAPIER.RigidBody>();
  private colliderHandleToAnimalId = new Map<number, number>();
  private bodyIds: number[] = [];

  async init(dimensions: UniverseDimensions, obstacles: ObstacleDef[]): Promise<void> {
    await ensureRapierInitialized();
    if (this.world) {
      this.world.free();
      this.world = null;
    }

    // Zero-gravity 3D cubic chamber; animals propel via Bayesian motor organs
    this.world = new RAPIER.World({ x: 0.0, y: 0.0, z: 0.0 });
    this.bodyById.clear();
    this.colliderHandleToAnimalId.clear();
    this.bodyIds = [];

    const hx = dimensions.width * 0.5;
    const hy = dimensions.height * 0.5;
    const hz = dimensions.depth * 0.5;
    const wallT = 0.5;

    // 6 static boundary walls enclosing the cubic universe
    const walls: Array<{ pos: [number, number, number]; ext: [number, number, number] }> = [
      { pos: [hx + wallT, 0, 0], ext: [wallT, hy + wallT, hz + wallT] },
      { pos: [-hx - wallT, 0, 0], ext: [wallT, hy + wallT, hz + wallT] },
      { pos: [0, hy + wallT, 0], ext: [hx + wallT, wallT, hz + wallT] },
      { pos: [0, -hy - wallT, 0], ext: [hx + wallT, wallT, hz + wallT] },
      { pos: [0, 0, hz + wallT], ext: [hx + wallT, hy + wallT, wallT] },
      { pos: [0, 0, -hz - wallT], ext: [hx + wallT, hy + wallT, wallT] },
    ];

    for (const w of walls) {
      const desc = RAPIER.ColliderDesc.cuboid(w.ext[0], w.ext[1], w.ext[2])
        .setTranslation(w.pos[0], w.pos[1], w.pos[2])
        .setRestitution(0.78)
        .setFriction(0.05);
      this.world.createCollider(desc);
    }

    // Static obstacles
    for (const obs of obstacles) {
      const desc = RAPIER.ColliderDesc.cuboid(
        obs.halfExtents.x,
        obs.halfExtents.y,
        obs.halfExtents.z
      )
        .setTranslation(obs.position.x, obs.position.y, obs.position.z)
        .setRestitution(0.75)
        .setFriction(0.1);
      this.world.createCollider(desc);
    }
  }

  syncBodies(bodies: PhysicsBodyInit[]): void {
    if (!this.world) return;

    // Remove previous dynamic bodies if re-syncing
    for (const body of this.bodyById.values()) {
      this.world.removeRigidBody(body);
    }
    this.bodyById.clear();
    this.colliderHandleToAnimalId.clear();
    this.bodyIds = [];

    for (const b of bodies) {
      const rbDesc = RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(b.position.x, b.position.y, b.position.z)
        .setLinvel(b.velocity.x, b.velocity.y, b.velocity.z)
        .setLinearDamping(0.28)
        .setAngularDamping(0.6);

      const rb = this.world.createRigidBody(rbDesc);
      const colDesc = RAPIER.ColliderDesc.ball(b.radius)
        .setDensity(Math.max(0.1, b.mass))
        .setRestitution(0.78)
        .setFriction(0.05);

      const collider = this.world.createCollider(colDesc, rb);
      this.bodyById.set(b.id, rb);
      this.colliderHandleToAnimalId.set(collider.handle, b.id);
      this.bodyIds.push(b.id);
    }
  }

  applyImpulse(bodyId: number, impulse: Vec3): void {
    const rb = this.bodyById.get(bodyId);
    if (!rb) return;
    rb.applyImpulse(impulse, true);
  }

  step(dt: number): PhysicsCollisionPair[] {
    if (!this.world) return [];
    this.world.timestep = dt;
    this.world.step();

    const pairs: PhysicsCollisionPair[] = [];
    const seen = new Set<string>();

    // Extract active animal-animal contact pairs from Rapier narrow phase
    for (const [handleA, animalA] of this.colliderHandleToAnimalId.entries()) {
      const colA = this.world.getCollider(handleA);
      if (!colA) continue;
      this.world.contactPairsWith(colA, (colB) => {
        const animalB = this.colliderHandleToAnimalId.get(colB.handle);
        if (animalB === undefined || animalB === animalA) return;
        const lo = animalA < animalB ? animalA : animalB;
        const hi = animalA < animalB ? animalB : animalA;
        const key = `${lo}:${hi}`;
        if (!seen.has(key)) {
          seen.add(key);
          pairs.push({ bodyA: lo, bodyB: hi });
        }
      });
    }

    return pairs;
  }

  readTransforms(): PhysicsBodyTransform[] {
    const out: PhysicsBodyTransform[] = [];
    for (let i = 0; i < this.bodyIds.length; i++) {
      const id = this.bodyIds[i];
      const rb = this.bodyById.get(id);
      if (!rb) continue;
      const t = rb.translation();
      const v = rb.linvel();
      const r = rb.rotation();
      out.push({
        id,
        position: { x: t.x, y: t.y, z: t.z },
        velocity: { x: v.x, y: v.y, z: v.z },
        orientation: { x: r.x, y: r.y, z: r.z, w: r.w },
      });
    }
    return out;
  }

  dispose(): void {
    if (this.world) {
      this.world.free();
      this.world = null;
    }
    this.bodyById.clear();
    this.colliderHandleToAnimalId.clear();
    this.bodyIds = [];
  }
}
