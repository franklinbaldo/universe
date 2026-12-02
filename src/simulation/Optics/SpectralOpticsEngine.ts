import type {
  IScientificOpticsEngine,
  ISensoryOpticalEvent,
  ObstacleDef,
  PhysicalLightSource,
  Vec3,
} from '../../contracts/scientificContracts';

/**
 * Phase 2 Multi-Band Spectral Scientific Optics Engine (`provenance: 'provisional-phase2'`).
 *
 * Strictly decoupled from Babylon.js scene lighting:
 * - Computes cumulative transmittance through partial-opacity and opaque obstacles.
 * - Computes directional incidence cosine against each animal's heading vector
 *   (hemispheric sensor receptive field).
 * - Decodes deterministic spectral emission bits strictly from physical arrival flux.
 */
export class SpectralOpticsEngine implements IScientificOpticsEngine {
  readonly provenance = 'provisional-phase2' as const;

  evaluateAnimalSensors(
    tick: number,
    animalPosition: Vec3,
    animalHeading: Vec3,
    lightSources: PhysicalLightSource[],
    obstacles: ObstacleDef[]
  ): ISensoryOpticalEvent[] {
    const events: ISensoryOpticalEvent[] = [];

    // Normalize animal heading (fallback to +X if stationary)
    const hNorm = Math.sqrt(
      animalHeading.x * animalHeading.x +
        animalHeading.y * animalHeading.y +
        animalHeading.z * animalHeading.z
    );
    const hx = hNorm > 1e-4 ? animalHeading.x / hNorm : 1;
    const hy = hNorm > 1e-4 ? animalHeading.y / hNorm : 0;
    const hz = hNorm > 1e-4 ? animalHeading.z / hNorm : 0;

    for (let i = 0; i < lightSources.length; i++) {
      const src = lightSources[i];
      const toSrcX = src.position.x - animalPosition.x;
      const toSrcY = src.position.y - animalPosition.y;
      const toSrcZ = src.position.z - animalPosition.z;
      const distSq = toSrcX * toSrcX + toSrcY * toSrcY + toSrcZ * toSrcZ;
      const distance = Math.sqrt(distSq);

      // Directional receptive field sensitivity: forward hemisphere gets 1.0, rear gets 0.35 omnidirectional floor
      let incidenceCosine = 1.0;
      if (distance > 1e-5) {
        const dot = (toSrcX * hx + toSrcY * hy + toSrcZ * hz) / distance;
        incidenceCosine = Math.max(0.35, 0.35 + 0.65 * Math.max(0, dot));
      }

      const { transmittance, primaryOccluderId } = this.traceRayTransmittance(
        src.position,
        animalPosition,
        obstacles
      );

      const arrived = transmittance > 0.02;
      const perceivedIntensity = arrived
        ? (src.intensity * transmittance * incidenceCosine) / (1 + distSq * 0.032)
        : 0;

      const pattern = src.emissionBitPattern;
      const patternBit = pattern.length > 0 ? (pattern[tick % pattern.length] ? 1 : 0) : 0;
      const decodedBit: 0 | 1 = arrived && perceivedIntensity > 0.035 ? (patternBit as 0 | 1) : 0;

      events.push({
        tick,
        sourceId: src.id,
        arrived,
        occludedByObstacleId: arrived ? null : primaryOccluderId,
        transmittance,
        incidenceCosine,
        distance,
        perceivedIntensity,
        wavelengthBand: src.wavelengthBand,
        decodedBit,
      });
    }

    return events;
  }

  private traceRayTransmittance(
    origin: Vec3,
    target: Vec3,
    obstacles: ObstacleDef[]
  ): { transmittance: number; primaryOccluderId: string | null } {
    const dirX = target.x - origin.x;
    const dirY = target.y - origin.y;
    const dirZ = target.z - origin.z;

    let transmittance = 1.0;
    let primaryOccluderId: string | null = null;

    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      if (obs.opticalOpacity <= 0.01) continue;

      if (this.intersectsAabb(origin, dirX, dirY, dirZ, obs)) {
        const nextTrans = transmittance * Math.max(0, 1 - obs.opticalOpacity);
        if (primaryOccluderId === null || obs.opticalOpacity >= 0.99) {
          primaryOccluderId = obs.id;
        }
        transmittance = nextTrans;
        if (transmittance <= 0.02) {
          return { transmittance: 0, primaryOccluderId };
        }
      }
    }

    return { transmittance, primaryOccluderId };
  }

  private intersectsAabb(
    origin: Vec3,
    dirX: number,
    dirY: number,
    dirZ: number,
    obs: ObstacleDef
  ): boolean {
    let tMin = 0.001;
    let tMax = 0.999;

    const axes: Array<[number, number, number, number]> = [
      [origin.x, dirX, obs.position.x - obs.halfExtents.x, obs.position.x + obs.halfExtents.x],
      [origin.y, dirY, obs.position.y - obs.halfExtents.y, obs.position.y + obs.halfExtents.y],
      [origin.z, dirZ, obs.position.z - obs.halfExtents.z, obs.position.z + obs.halfExtents.z],
    ];

    for (let a = 0; a < 3; a++) {
      const [o, d, minB, maxB] = axes[a];
      if (Math.abs(d) < 1e-8) {
        if (o < minB || o > maxB) return false;
      } else {
        const inv = 1 / d;
        let t0 = (minB - o) * inv;
        let t1 = (maxB - o) * inv;
        if (t0 > t1) {
          const tmp = t0;
          t0 = t1;
          t1 = tmp;
        }
        tMin = Math.max(tMin, t0);
        tMax = Math.min(tMax, t1);
        if (tMin > tMax) return false;
      }
    }

    return tMin <= tMax;
  }
}
