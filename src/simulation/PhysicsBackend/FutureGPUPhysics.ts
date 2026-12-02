import type {
  IPhysicsBackend,
  ObstacleDef,
  PhysicsBodyInit,
  PhysicsBodyTransform,
  PhysicsCollisionPair,
  UniverseDimensions,
  Vec3,
} from '../../contracts/scientificContracts';

/**
 * Placeholder interface contract for future WebGPU Compute Shader Physics (Phase 3).
 * Explicitly throws if invoked rather than silently falling back or pretending to run.
 */
export class FutureGPUPhysics implements IPhysicsBackend {
  readonly id = 'future-gpu' as const;
  readonly label = 'Future GPU Compute Physics (Phase 3 Contract)';
  readonly provenance = 'provisional-phase1' as const;
  readonly deterministicCrossPlatform = false;

  async init(_dimensions: UniverseDimensions, _obstacles: ObstacleDef[]): Promise<void> {
    throw new Error(
      'FutureGPUPhysics is a Phase 3 contract stub and is not yet implemented. Select Rapier 3D or ReferencePhysics.'
    );
  }

  syncBodies(_bodies: PhysicsBodyInit[]): void {}
  applyImpulse(_bodyId: number, _impulse: Vec3): void {}
  step(_dt: number): PhysicsCollisionPair[] {
    return [];
  }
  readTransforms(): PhysicsBodyTransform[] {
    return [];
  }
  dispose(): void {}
}
