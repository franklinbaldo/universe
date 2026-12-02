import type { Vec3 } from '../contracts/scientificContracts';

export interface DistantAnimalCluster {
  center: Vec3;
  count: number;
  meanEnergyRatio: number;
  meanPredictiveQuality: number;
}

export interface SpatialAggregationResult {
  directIndices: number[];
  clusters: DistantAnimalCluster[];
  totalAccountedAlive: number;
}

/**
 * Pure, deterministic Step-4 Distant Visual Aggregation engine (Phase 3).
 *
 * Preserves scientific invariance: never deletes or modifies animals—only aggregates
 * visually distant agents into spatial density cluster proxies when HardwareAdapter
 * engages Step 4 (`distantAggregationActive`) or population exceeds `maxDirectDraw`.
 *
 * Invariant: `directIndices.length + sum(clusters[i].count) === totalAccountedAlive`.
 */
export function aggregateDistantAnimals(
  animalBuffer: Float32Array,
  animalCount: number,
  cameraPos: Vec3,
  options: {
    enabled: boolean;
    nearRadius: number;
    maxDirectDraw: number;
    clusterCellSize: number;
    selectedAnimalId: number | null;
  }
): SpatialAggregationResult {
  const directIndices: number[] = [];
  const clusterMap = new Map<
    string,
    { sx: number; sy: number; sz: number; eSum: number; qSum: number; count: number }
  >();

  const nearRadiusSq = options.nearRadius * options.nearRadius;
  const invCell = 1 / Math.max(1, options.clusterCellSize);
  let aliveCount = 0;

  for (let i = 0; i < animalCount; i++) {
    const b = i * 8;
    const alive = animalBuffer[b + 6] > 0.5;
    if (!alive) continue;
    aliveCount++;

    const id = Math.round(animalBuffer[b + 0]);
    const x = animalBuffer[b + 1];
    const y = animalBuffer[b + 2];
    const z = animalBuffer[b + 3];

    if (!options.enabled || id === options.selectedAnimalId) {
      directIndices.push(i);
      continue;
    }

    const dx = x - cameraPos.x;
    const dy = y - cameraPos.y;
    const dz = z - cameraPos.z;
    const distSq = dx * dx + dy * dy + dz * dz;

    if (distSq <= nearRadiusSq && directIndices.length < options.maxDirectDraw) {
      directIndices.push(i);
      continue;
    }

    const cx = Math.floor(x * invCell);
    const cy = Math.floor(y * invCell);
    const cz = Math.floor(z * invCell);
    const key = `${cx},${cy},${cz}`;
    let bucket = clusterMap.get(key);
    if (!bucket) {
      bucket = { sx: 0, sy: 0, sz: 0, eSum: 0, qSum: 0, count: 0 };
      clusterMap.set(key, bucket);
    }
    bucket.sx += x;
    bucket.sy += y;
    bucket.sz += z;
    bucket.eSum += animalBuffer[b + 4];
    bucket.qSum += animalBuffer[b + 5];
    bucket.count += 1;
  }

  const clusters: DistantAnimalCluster[] = [];
  for (const bucket of clusterMap.values()) {
    const inv = 1 / bucket.count;
    clusters.push({
      center: { x: bucket.sx * inv, y: bucket.sy * inv, z: bucket.sz * inv },
      count: bucket.count,
      meanEnergyRatio: bucket.eSum * inv,
      meanPredictiveQuality: bucket.qSum * inv,
    });
  }

  return {
    directIndices,
    clusters,
    totalAccountedAlive: aliveCount,
  };
}
