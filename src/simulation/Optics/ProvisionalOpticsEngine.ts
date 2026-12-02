import type {
  IScientificOpticsEngine,
  ISensoryOpticalEvent,
  ObstacleDef,
  PhysicalLightSource,
  Vec3,
} from '../../contracts/scientificContracts';

/**
 * Legacy Phase 1 Binary Ray-AABB Scientific Optics Engine.
 * Retained for side-by-side comparison against Phase 2 SpectralOpticsEngine.
 */
export class ProvisionalOpticsEngine implements IScientificOpticsEngine {
  readonly provenance = 'provisional-phase1' as const;

  evaluateAnimalSensors(
    tick: number,
    animalPosition: Vec3,
    _animalHeading: Vec3,
    lightSources: PhysicalLightSource[],
    obstacles: ObstacleDef[]
  ): ISensoryOpticalEvent[] {
    const events: ISensoryOpticalEvent[] = [];

    for (let i = 0; i < lightSources.length; i++) {
      const src = lightSources[i];
      const dx = animalPosition.x - src.position.x;
      const dy = animalPosition.y - src.position.y;
      const dz = animalPosition.z - src.position.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      const distance = Math.sqrt(distSq);

      const occluder = this.findOccludingObstacle(src.position, animalPosition, obstacles);
      const arrived = occluder === null;
      const perceivedIntensity = arrived ? src.intensity / (1 + distSq * 0.035) : 0;

      const pattern = src.emissionBitPattern;
      const patternBit = pattern.length > 0 ? (pattern[tick % pattern.length] ? 1 : 0) : 0;
      const decodedBit: 0 | 1 = arrived && perceivedIntensity > 0.04 ? (patternBit as 0 | 1) : 0;

      events.push({
        tick,
        sourceId: src.id,
        arrived,
        occludedByObstacleId: occluder,
        transmittance: arrived ? 1.0 : 0.0,
        incidenceCosine: 1.0,
        distance,
        perceivedIntensity,
        wavelengthBand: src.wavelengthBand,
        decodedBit,
      });
    }

    return events;
  }

  private findOccludingObstacle(origin: Vec3, target: Vec3, obstacles: ObstacleDef[]): string | null {
    const dirX = target.x - origin.x;
    const dirY = target.y - origin.y;
    const dirZ = target.z - origin.z;

    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      if (obs.opticalOpacity <= 0.05) continue;

      const minX = obs.position.x - obs.halfExtents.x;
      const maxX = obs.position.x + obs.halfExtents.x;
      const minY = obs.position.y - obs.halfExtents.y;
      const maxY = obs.position.y + obs.halfExtents.y;
      const minZ = obs.position.z - obs.halfExtents.z;
      const maxZ = obs.position.z + obs.halfExtents.z;

      let tMin = 0.001;
      let tMax = 0.999;

      if (!this.slabTest(origin.x, dirX, minX, maxX, tMin, tMax)) continue;
      const [nx0, nx1] = this.slabRange(origin.x, dirX, minX, maxX);
      tMin = Math.max(tMin, nx0);
      tMax = Math.min(tMax, nx1);
      if (tMin > tMax) continue;

      if (!this.slabTest(origin.y, dirY, minY, maxY, tMin, tMax)) continue;
      const [ny0, ny1] = this.slabRange(origin.y, dirY, minY, maxY);
      tMin = Math.max(tMin, ny0);
      tMax = Math.min(tMax, ny1);
      if (tMin > tMax) continue;

      if (!this.slabTest(origin.z, dirZ, minZ, maxZ, tMin, tMax)) continue;
      const [nz0, nz1] = this.slabRange(origin.z, dirZ, minZ, maxZ);
      tMin = Math.max(tMin, nz0);
      tMax = Math.min(tMax, nz1);
      if (tMin <= tMax) {
        return obs.id;
      }
    }
    return null;
  }

  private slabTest(o: number, d: number, minB: number, maxB: number, tMin: number, tMax: number): boolean {
    if (Math.abs(d) < 1e-8) return o >= minB && o <= maxB;
    const inv = 1 / d;
    let t0 = (minB - o) * inv;
    let t1 = (maxB - o) * inv;
    if (t0 > t1) { const tmp = t0; t0 = t1; t1 = tmp; }
    return Math.max(tMin, t0) <= Math.min(tMax, t1);
  }

  private slabRange(o: number, d: number, minB: number, maxB: number): [number, number] {
    if (Math.abs(d) < 1e-8) return [-Infinity, Infinity];
    const inv = 1 / d;
    const t0 = (minB - o) * inv;
    const t1 = (maxB - o) * inv;
    return t0 < t1 ? [t0, t1] : [t1, t0];
  }
}
