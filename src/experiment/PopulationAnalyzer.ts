import type {
  AnimalBayesianDiff,
  AnimalContextDiffRow,
  DistributionSummary,
  GlobalContextProbEntry,
  HistogramBin,
  IBayesianAnimalState,
  ISnapshotPayload,
  PlatonicAtlasSummary,
  PopulationAnalyticsReport,
  TapeTopology,
  TopologyPerformanceStat,
} from '../contracts/scientificContracts';
import { betaKlDivergenceBits } from '../simulation/BayesianAnimals/UnifiedMachineEngine';

function percentileSorted(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = p * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

export function computeDistribution(values: number[], binCount = 10): DistributionSummary {
  const count = values.length;
  if (count === 0) {
    return {
      count: 0,
      min: 0,
      p25: 0,
      median: 0,
      p75: 0,
      max: 0,
      mean: 0,
      std: 0,
      bins: [],
    };
  }

  const sorted = values.slice().sort((a, b) => a - b);
  let sum = 0;
  for (let i = 0; i < count; i++) sum += sorted[i];
  const mean = sum / count;

  let varSum = 0;
  for (let i = 0; i < count; i++) {
    const d = sorted[i] - mean;
    varSum += d * d;
  }
  const std = Math.sqrt(varSum / count);

  const min = sorted[0];
  const max = sorted[count - 1];
  const safeBins = Math.max(1, Math.min(24, Math.floor(binCount)));
  const span = max - min;
  const bins: HistogramBin[] = [];

  if (span <= 1e-12) {
    bins.push({ start: min, end: max, count });
  } else {
    const step = span / safeBins;
    for (let b = 0; b < safeBins; b++) {
      bins.push({
        start: min + b * step,
        end: b === safeBins - 1 ? max : min + (b + 1) * step,
        count: 0,
      });
    }
    for (let i = 0; i < count; i++) {
      const idx = Math.min(safeBins - 1, Math.floor((sorted[i] - min) / step));
      bins[idx].count += 1;
    }
  }

  return {
    count,
    min,
    p25: percentileSorted(sorted, 0.25),
    median: percentileSorted(sorted, 0.5),
    p75: percentileSorted(sorted, 0.75),
    max,
    mean,
    std,
    bins,
  };
}

/**
 * Exact Gini inequality coefficient for non-negative Simulated Energy Units (SEU).
 * Returns 0 for perfectly uniform distribution and approaches (n-1)/n for maximal concentration.
 */
export function computeGiniCoefficient(values: number[]): number {
  const n = values.length;
  if (n <= 1) return 0;
  const sorted = values.map((v) => Math.max(0, v)).sort((a, b) => a - b);
  let total = 0;
  for (let i = 0; i < n; i++) total += sorted[i];
  if (total <= 1e-12) return 0;

  let weighted = 0;
  for (let i = 0; i < n; i++) {
    weighted += (2 * (i + 1) - n - 1) * sorted[i];
  }
  return Math.max(0, Math.min(1, weighted / (n * total)));
}

function binaryEntropyBits(p: number): number {
  const clamped = Math.max(1e-9, Math.min(1 - 1e-9, p));
  return -(clamped * Math.log2(clamped) + (1 - clamped) * Math.log2(1 - clamped));
}

function buildPlatonicAtlas(payload: ISnapshotPayload): PlatonicAtlasSummary {
  const knowledge = payload.knowledge;
  const order = Math.max(1, knowledge.contextOrder || 4);
  const globalContextProbs: GlobalContextProbEntry[] = knowledge.conditionalCounts.map(
    ([c0, c1], idx) => {
      const total = c0 + c1;
      const probOne = total > 0 ? c1 / total : 0.5;
      return {
        contextIndex: idx,
        contextBits: idx.toString(2).padStart(order, '0'),
        count0: c0,
        count1: c1,
        total,
        probOne,
        binaryEntropyBits: binaryEntropyBits(probOne),
      };
    }
  );

  const pts = knowledge.platonicSpace.map((p) => ({
    wordIndex: p.wordIndex,
    coords: [p.coords[0], p.coords[1], p.coords[2]] as [number, number, number],
    observations: p.observations,
  }));

  let cx = 0;
  let cy = 0;
  let cz = 0;
  if (pts.length > 0) {
    for (let i = 0; i < pts.length; i++) {
      cx += pts[i].coords[0];
      cy += pts[i].coords[1];
      cz += pts[i].coords[2];
    }
    cx /= pts.length;
    cy /= pts.length;
    cz /= pts.length;
  }

  let spreadSum = 0;
  for (let i = 0; i < pts.length; i++) {
    const dx = pts[i].coords[0] - cx;
    const dy = pts[i].coords[1] - cy;
    const dz = pts[i].coords[2] - cz;
    spreadSum += Math.hypot(dx, dy, dz);
  }
  const meanSpreadFromCentroid = pts.length > 0 ? spreadSum / pts.length : 0;

  let maxPairwiseDistance = 0;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(
        pts[i].coords[0] - pts[j].coords[0],
        pts[i].coords[1] - pts[j].coords[1],
        pts[i].coords[2] - pts[j].coords[2]
      );
      if (d > maxPairwiseDistance) maxPairwiseDistance = d;
    }
  }

  return {
    contextOrder: order,
    totalContributions: knowledge.totalContributions,
    centroid: [cx, cy, cz],
    meanSpreadFromCentroid,
    maxPairwiseDistance,
    points: pts,
    globalContextProbs,
  };
}

/**
 * Computes comprehensive population distributions, SEU Gini inequality,
 * tape topology performance breakdown, and SharedPlatonicSpaces atlas from any snapshot.
 */
export function analyzePopulation(
  payload: ISnapshotPayload,
  sourceLabel = `Live Universe T${payload.tick}`
): PopulationAnalyticsReport {
  const living = payload.animals.filter((a) => a.alive);
  const livingCount = living.length;

  const predVals = living.map((a) => a.predictiveQuality);
  const surpVals = living.map((a) => a.freeEnergySurpriseBits);
  const energyVals = living.map((a) => a.energy);
  const klVals = living.map((a) => a.klDivergenceBits);
  const entropyVals = living.map((a) => a.entropy);

  const totalLivingEnergySEU = energyVals.reduce((acc, v) => acc + v, 0);

  const topologies: TapeTopology[] = ['linear', 'circular', 'mobius'];
  const topologyStats: TopologyPerformanceStat[] = topologies.map((topo) => {
    const group = living.filter((a) => (a.machines[0]?.tape.topology ?? 'linear') === topo);
    const n = group.length;
    if (n === 0) {
      return {
        topology: topo,
        count: 0,
        share: 0,
        meanPredictivity: 0,
        meanSurpriseBits: 0,
        meanEnergySEU: 0,
        meanKlBits: 0,
      };
    }
    return {
      topology: topo,
      count: n,
      share: livingCount > 0 ? n / livingCount : 0,
      meanPredictivity: group.reduce((s, a) => s + a.predictiveQuality, 0) / n,
      meanSurpriseBits: group.reduce((s, a) => s + a.freeEnergySurpriseBits, 0) / n,
      meanEnergySEU: group.reduce((s, a) => s + a.energy, 0) / n,
      meanKlBits: group.reduce((s, a) => s + a.klDivergenceBits, 0) / n,
    };
  });

  return {
    provenance: 'provisional-phase7',
    generatedAtIso: new Date().toISOString(),
    sourceLabel,
    universeId: payload.config.id,
    universeName: payload.config.name,
    tick: payload.tick,
    totalAnimals: payload.animals.length,
    livingAnimals: livingCount,
    deadAnimals: payload.animals.length - livingCount,
    energyGini: computeGiniCoefficient(energyVals),
    totalLivingEnergySEU,
    energyConservationResidual: payload.energyLedger.conservationResidual,
    predictivity: computeDistribution(predVals, 10),
    surpriseBits: computeDistribution(surpVals, 10),
    energySEU: computeDistribution(energyVals, 10),
    klDivergenceBits: computeDistribution(klVals, 10),
    entropyBits: computeDistribution(entropyVals, 10),
    topologyStats,
    platonicAtlas: buildPlatonicAtlas(payload),
  };
}

/**
 * Exact animal-to-animal mechanistic Bayesian comparison across order-3 context Beta posteriors,
 * probabilistic tape probabilities, SharedPlatonicSpaces coordinates, and SEU/Surprise telemetry.
 */
export function compareAnimals(
  animalA: IBayesianAnimalState,
  animalB: IBayesianAnimalState
): AnimalBayesianDiff {
  const mA = animalA.machines[0];
  const mB = animalB.machines[0];
  const topologyA: TapeTopology = mA?.tape.topology ?? 'linear';
  const topologyB: TapeTopology = mB?.tape.topology ?? 'linear';

  const contextRows: AnimalContextDiffRow[] = [];
  const cellCount = Math.min(mA?.cells.length ?? 0, mB?.cells.length ?? 0);
  const order = mA?.contextOrder ?? 3;
  let klSum = 0;
  let maxKl = 0;

  for (let i = 0; i < cellCount; i++) {
    const cA = mA.cells[i];
    const cB = mB.cells[i];
    const klAB = betaKlDivergenceBits(cA.alpha, cA.beta, cB.alpha, cB.beta);
    const klBA = betaKlDivergenceBits(cB.alpha, cB.beta, cA.alpha, cA.beta);
    const symKl = 0.5 * (klAB + klBA);
    klSum += symKl;
    if (symKl > maxKl) maxKl = symKl;

    contextRows.push({
      contextMask: cA.contextMask,
      contextBits: cA.contextMask.toString(2).padStart(order, '0'),
      alphaA: cA.alpha,
      betaA: cA.beta,
      meanA: cA.posteriorMean,
      updatesA: cA.updates,
      alphaB: cB.alpha,
      betaB: cB.beta,
      meanB: cB.posteriorMean,
      updatesB: cB.updates,
      symmetricKlBits: symKl,
    });
  }

  const tapeLen = Math.min(mA?.tape.probabilities.length ?? 0, mB?.tape.probabilities.length ?? 0);
  let tapeL1 = 0;
  if (tapeLen > 0) {
    for (let i = 0; i < tapeLen; i++) {
      tapeL1 += Math.abs(mA.tape.probabilities[i] - mB.tape.probabilities[i]);
    }
    tapeL1 /= tapeLen;
  }

  const pA = animalA.semanticOrgan.platonicCoords;
  const pB = animalB.semanticOrgan.platonicCoords;
  const semanticDistanceL2 = Math.hypot(pA[0] - pB[0], pA[1] - pB[1], pA[2] - pB[2]);

  const spatialDistance3D = Math.hypot(
    animalA.position.x - animalB.position.x,
    animalA.position.y - animalB.position.y,
    animalA.position.z - animalB.position.z
  );

  let kinship: AnimalBayesianDiff['kinship'] = 'cross-generation';
  if (animalA.id === animalB.id) {
    kinship = 'identical';
  } else if (animalA.parentId === animalB.id || animalB.parentId === animalA.id) {
    kinship = 'parent-child';
  } else if (animalA.generation === animalB.generation) {
    kinship = 'same-generation';
  }

  return {
    animalIdA: animalA.id,
    animalIdB: animalB.id,
    generationA: animalA.generation,
    generationB: animalB.generation,
    topologyA,
    topologyB,
    meanSymmetricKlBits: cellCount > 0 ? klSum / cellCount : 0,
    maxContextKlBits: maxKl,
    tapeProbabilityL1: tapeL1,
    semanticDistanceL2,
    spatialDistance3D,
    energyDeltaSEU: animalA.energy - animalB.energy,
    predictivityDelta: animalA.predictiveQuality - animalB.predictiveQuality,
    surpriseDeltaBits: animalA.freeEnergySurpriseBits - animalB.freeEnergySurpriseBits,
    marketClearingDeltaSEU: animalA.marketClearingPriceSEU - animalB.marketClearingPriceSEU,
    kinship,
    contextRows,
  };
}

export function exportPopulationCensusCsv(payload: ISnapshotPayload): string {
  const header = [
    'animal_id',
    'alive',
    'generation',
    'parent_id',
    'primary_topology',
    'energy_seu',
    'predictive_quality',
    'free_energy_surprise_bits',
    'kl_divergence_bits',
    'entropy_bits',
    'market_clearing_seu',
    'pos_x',
    'pos_y',
    'pos_z',
    'platonic_r',
    'platonic_g',
    'platonic_b',
  ].join(',');

  const rows = payload.animals.map((a) =>
    [
      a.id,
      a.alive ? 1 : 0,
      a.generation,
      a.parentId ?? '',
      a.machines[0]?.tape.topology ?? 'linear',
      a.energy.toFixed(6),
      a.predictiveQuality.toFixed(6),
      a.freeEnergySurpriseBits.toFixed(6),
      a.klDivergenceBits.toFixed(6),
      a.entropy.toFixed(6),
      a.marketClearingPriceSEU.toFixed(6),
      a.position.x.toFixed(4),
      a.position.y.toFixed(4),
      a.position.z.toFixed(4),
      a.semanticOrgan.platonicCoords[0].toFixed(4),
      a.semanticOrgan.platonicCoords[1].toFixed(4),
      a.semanticOrgan.platonicCoords[2].toFixed(4),
    ].join(',')
  );

  return [header, ...rows].join('\n');
}

export function exportPopulationReportMarkdown(
  report: PopulationAnalyticsReport,
  diff?: AnimalBayesianDiff | null
): string {
  const lines: string[] = [
    `# Population Analytics & SharedPlatonicSpaces Report`,
    ``,
    `- **Universe**: ${report.universeName} (\`${report.universeId}\`)`,
    `- **Source**: ${report.sourceLabel} (Tick \`${report.tick}\`)`,
    `- **Provenance**: \`${report.provenance}\``,
    `- **Population**: ${report.livingAnimals} living / ${report.totalAnimals} total (${report.deadAnimals} inactive)`,
    `- **Energy Inequality (SEU Gini)**: ${report.energyGini.toFixed(4)} (Total living SEU: ${report.totalLivingEnergySEU.toFixed(2)}, Conservation residual: ${report.energyConservationResidual.toExponential(2)})`,
    ``,
    `## Population Distributions`,
    ``,
    `| Metric | Min | Median | Mean ± σ | Max |`,
    `| --- | ---: | ---: | ---: | ---: |`,
    `| Predictive Quality (%) | ${(report.predictivity.min * 100).toFixed(2)} | ${(report.predictivity.median * 100).toFixed(2)} | ${(report.predictivity.mean * 100).toFixed(2)} ± ${(report.predictivity.std * 100).toFixed(2)} | ${(report.predictivity.max * 100).toFixed(2)} |`,
    `| Free-Energy Surprise (bits) | ${report.surpriseBits.min.toFixed(4)} | ${report.surpriseBits.median.toFixed(4)} | ${report.surpriseBits.mean.toFixed(4)} ± ${report.surpriseBits.std.toFixed(4)} | ${report.surpriseBits.max.toFixed(4)} |`,
    `| Simulated Energy (SEU) | ${report.energySEU.min.toFixed(2)} | ${report.energySEU.median.toFixed(2)} | ${report.energySEU.mean.toFixed(2)} ± ${report.energySEU.std.toFixed(2)} | ${report.energySEU.max.toFixed(2)} |`,
    `| Beta KL Divergence (bits) | ${report.klDivergenceBits.min.toFixed(4)} | ${report.klDivergenceBits.median.toFixed(4)} | ${report.klDivergenceBits.mean.toFixed(4)} ± ${report.klDivergenceBits.std.toFixed(4)} | ${report.klDivergenceBits.max.toFixed(4)} |`,
    ``,
    `## Tape Topology Performance`,
    ``,
    `| Topology | Count | Share | Mean Predictivity | Mean Surprise (bits) | Mean SEU | Mean KL (bits) |`,
    `| --- | ---: | ---: | ---: | ---: | ---: | ---: |`,
    ...report.topologyStats.map(
      (t) =>
        `| ${t.topology} | ${t.count} | ${(t.share * 100).toFixed(1)}% | ${(t.meanPredictivity * 100).toFixed(2)}% | ${t.meanSurpriseBits.toFixed(4)} | ${t.meanEnergySEU.toFixed(2)} | ${t.meanKlBits.toFixed(4)} |`
    ),
    ``,
    `## SharedPlatonicSpaces Atlas`,
    ``,
    `- **Order-${report.platonicAtlas.contextOrder} Contributions**: ${report.platonicAtlas.totalContributions.toLocaleString()}`,
    `- **Centroid**: (${report.platonicAtlas.centroid.map((v) => v.toFixed(3)).join(', ')})`,
    `- **Mean Spread**: ${report.platonicAtlas.meanSpreadFromCentroid.toFixed(4)} · **Max Pairwise Distance**: ${report.platonicAtlas.maxPairwiseDistance.toFixed(4)}`,
  ];

  if (diff) {
    lines.push(
      ``,
      `## Animal-to-Animal Bayesian Diff (#${diff.animalIdA} vs #${diff.animalIdB})`,
      ``,
      `- **Topologies**: ${diff.topologyA} vs ${diff.topologyB} · **Kinship**: ${diff.kinship}`,
      `- **Mean Symmetric Beta KL**: ${diff.meanSymmetricKlBits.toFixed(4)} bits (max cell: ${diff.maxContextKlBits.toFixed(4)} bits)`,
      `- **Tape L1 Distance**: ${diff.tapeProbabilityL1.toFixed(4)} · **Platonic Semantic Distance**: ${diff.semanticDistanceL2.toFixed(4)}`,
      `- **Δ Energy**: ${diff.energyDeltaSEU >= 0 ? '+' : ''}${diff.energyDeltaSEU.toFixed(2)} SEU · **Δ Predictivity**: ${(diff.predictivityDelta * 100).toFixed(2)}%`
    );
  }

  return lines.join('\n');
}
