import type {
  IAnatomyEdge,
  IBayesianAnimalState,
  IBitStreamState,
  IOrganNode,
  ISensoryOpticalEvent,
  IUnifiedMachineAdapter,
  TapeTopology,
  UniverseConfig,
  Vec3,
} from '../../contracts/scientificContracts';
import { InformationMarketEngine } from '../Market/InformationMarketEngine';
import { EnergyLedger } from '../SimulationKernel/EnergyLedger';
import { RandomState } from '../SimulationKernel/RandomState';
import { UniverseKnowledge } from '../UniverseKnowledge/UniverseKnowledge';
import { UnifiedMachineEngine } from './UnifiedMachineEngine';

// Re-export Phase 2 UnifiedMachineEngine for callers migrating from Phase 1
export { UnifiedMachineEngine as ProvisionalUnifiedMachineAdapter };

const TOPOLOGIES: TapeTopology[] = ['linear', 'circular', 'mobius'];

export function createProvisionalAnimal(
  id: number,
  config: UniverseConfig,
  streams: IBitStreamState[],
  rng: RandomState,
  machineAdapter: IUnifiedMachineAdapter,
  overrides?: {
    position?: Vec3;
    velocity?: Vec3;
    energy?: number;
    generation?: number;
    parentId?: number | null;
    topologies?: [TapeTopology, TapeTopology];
  }
): IBayesianAnimalState {
  const hx = config.dimensions.width * 0.42;
  const hy = config.dimensions.height * 0.42;
  const hz = config.dimensions.depth * 0.42;

  const position: Vec3 = overrides?.position ?? {
    x: rng.nextRange(-hx, hx),
    y: rng.nextRange(-hy, hy),
    z: rng.nextRange(-hz, hz),
  };

  const velocity: Vec3 = overrides?.velocity ?? {
    x: rng.nextRange(-1.8, 1.8),
    y: rng.nextRange(-1.8, 1.8),
    z: rng.nextRange(-1.8, 1.8),
  };

  const streamA = streams.length > 0 ? streams[id % streams.length].id : 'stream-1';
  const streamB = streams.length > 1 ? streams[(id + 1) % streams.length].id : streamA;
  const topoA = overrides?.topologies?.[0] ?? TOPOLOGIES[id % TOPOLOGIES.length];
  const topoB = overrides?.topologies?.[1] ?? TOPOLOGIES[(id + 1) % TOPOLOGIES.length];

  // Machine 2 is internally coupled to Machine 1's posterior prediction bit
  const m1 = machineAdapter.createMachine(`a${id}-m1`, streamA, topoA, () => rng.nextFloat(), null);
  const m2 = machineAdapter.createMachine(`a${id}-m2`, streamB, topoB, () => rng.nextFloat(), m1.id);

  const anatomyNodes: IOrganNode[] = [
    { id: 'sensory-opt', kind: 'sensory', label: 'Spectral Optical Array', activity: 0.5, energyCostPerTick: 0.008 },
    { id: m1.id, kind: 'machine', label: `Unified M1 (${topoA})`, activity: 0.6, energyCostPerTick: 0.012 },
    { id: m2.id, kind: 'machine', label: `Unified M2 (${topoB})`, activity: 0.6, energyCostPerTick: 0.012 },
    { id: 'info-market', kind: 'market', label: 'Internal Info Market', activity: 0.4, energyCostPerTick: 0.004 },
    { id: 'semantic-org', kind: 'semantic', label: 'Platonic Semantic Organ', activity: 0.5, energyCostPerTick: 0.007 },
    { id: 'motor-org', kind: 'motor', label: '3D Motor Organ', activity: 0.5, energyCostPerTick: 0.015 },
  ];

  const anatomyEdges: IAnatomyEdge[] = [
    { from: 'sensory-opt', to: m1.id, weight: 0.85, bandwidthBits: 4, channel: 'sensory-input' },
    { from: 'sensory-opt', to: m2.id, weight: 0.65, bandwidthBits: 4, channel: 'sensory-input' },
    { from: m1.id, to: m2.id, weight: 0.78, bandwidthBits: 2, channel: 'belief-update' },
    { from: m1.id, to: 'info-market', weight: 0.72, bandwidthBits: 3, channel: 'market-bid' },
    { from: m2.id, to: 'info-market', weight: 0.72, bandwidthBits: 3, channel: 'market-bid' },
    { from: m1.id, to: 'semantic-org', weight: 0.8, bandwidthBits: 4, channel: 'semantic-projection' },
    { from: m2.id, to: 'semantic-org', weight: 0.75, bandwidthBits: 4, channel: 'semantic-projection' },
    { from: 'info-market', to: 'motor-org', weight: 0.9, bandwidthBits: 3, channel: 'motor-drive' },
    { from: 'semantic-org', to: 'motor-org', weight: 0.6, bandwidthBits: 3, channel: 'belief-update' },
  ];

  return {
    id,
    provenance: machineAdapter.provenance,
    generation: overrides?.generation ?? 1,
    parentId: overrides?.parentId ?? null,
    position,
    velocity,
    orientation: { x: 0, y: 0, z: 0, w: 1 },
    radius: 0.48,
    energy: overrides?.energy ?? config.initialEnergy,
    ageTicks: 0,
    alive: true,
    collisionCount: 0,
    predictiveQuality: 0.75,
    entropy: 1.0,
    freeEnergySurpriseBits: 1.0,
    klDivergenceBits: 0,
    localClockPhase: m1.tape.headPosition / Math.max(1, m1.tape.length),
    learningCostTotal: 0,
    internalMarketBalance: 10.0,
    marketClearingPriceSEU: 0.025,
    machines: [m1, m2],
    semanticOrgan: {
      id: `a${id}-semantic`,
      platonicCoords: [rng.nextRange(0.2, 0.8), rng.nextRange(0.2, 0.8), rng.nextRange(0.2, 0.8)],
      lastWordIndex: 0,
      coherence: 0.5,
    },
    motorOrgan: {
      id: `a${id}-motor`,
      desiredImpulse: { x: 0, y: 0, z: 0 },
      energySpentLastTick: 0,
    },
    anatomyNodes,
    anatomyEdges,
    recentSensoryEvents: [],
    recentMarketTrades: [],
    recentCommunications: [],
  };
}

/**
 * Conservative evolutionary division: splits parent SEU 50/50 into offspring
 * (zero net energy creation => EnergyLedger conservation residual remains 0.000000).
 * Inherits tape topologies with deterministic mutation rate.
 */
export function reproduceProvisionalAnimal(
  parent: IBayesianAnimalState,
  childId: number,
  config: UniverseConfig,
  streams: IBitStreamState[],
  rng: RandomState,
  machineAdapter: IUnifiedMachineAdapter
): IBayesianAnimalState {
  const halfEnergy = parent.energy * 0.5;
  parent.energy = halfEnergy;

  const parentTopoA = parent.machines[0]?.tape.topology ?? 'linear';
  const parentTopoB = parent.machines[1]?.tape.topology ?? 'circular';
  const rate = config.evolution.mutationRate;

  const childTopoA: TapeTopology =
    rng.nextFloat() < rate ? TOPOLOGIES[rng.nextInt(0, TOPOLOGIES.length)] : parentTopoA;
  const childTopoB: TapeTopology =
    rng.nextFloat() < rate ? TOPOLOGIES[rng.nextInt(0, TOPOLOGIES.length)] : parentTopoB;

  const offset = parent.radius * 2.1;
  const childPos: Vec3 = {
    x: Math.max(-config.dimensions.width * 0.45, Math.min(config.dimensions.width * 0.45, parent.position.x + rng.nextRange(-offset, offset))),
    y: Math.max(-config.dimensions.height * 0.45, Math.min(config.dimensions.height * 0.45, parent.position.y + rng.nextRange(-offset, offset))),
    z: Math.max(-config.dimensions.depth * 0.45, Math.min(config.dimensions.depth * 0.45, parent.position.z + rng.nextRange(-offset, offset))),
  };

  const child = createProvisionalAnimal(childId, config, streams, rng, machineAdapter, {
    position: childPos,
    velocity: {
      x: -parent.velocity.x * 0.5 + rng.nextRange(-0.8, 0.8),
      y: -parent.velocity.y * 0.5 + rng.nextRange(-0.8, 0.8),
      z: -parent.velocity.z * 0.5 + rng.nextRange(-0.8, 0.8),
    },
    energy: halfEnergy,
    generation: parent.generation + 1,
    parentId: parent.id,
    topologies: [childTopoA, childTopoB],
  });

  // Inherit parent's learned Platonic coordinates with small heritable drift
  for (let c = 0; c < 3; c++) {
    child.semanticOrgan.platonicCoords[c] = Math.max(
      0.08,
      Math.min(0.95, parent.semanticOrgan.platonicCoords[c] + rng.nextRange(-0.06, 0.06))
    );
  }

  return child;
}

export interface AnimalStepOutcome {
  bayesianUpdates: number;
  motorImpulse: Vec3;
  energyConsumedSEU: number;
}

export function stepProvisionalAnimal(
  animal: IBayesianAnimalState,
  tick: number,
  streams: IBitStreamState[],
  sensoryEvents: ISensoryOpticalEvent[],
  knowledge: UniverseKnowledge,
  ledger: EnergyLedger,
  machineAdapter: IUnifiedMachineAdapter,
  marketEngine: InformationMarketEngine,
  rng: RandomState
): AnimalStepOutcome {
  if (!animal.alive) {
    return { bayesianUpdates: 0, motorImpulse: { x: 0, y: 0, z: 0 }, energyConsumedSEU: 0 };
  }

  animal.ageTicks += 1;
  animal.recentSensoryEvents = sensoryEvents;

  const metabolicCost = 0.014;
  const sensoryCost = 0.0045 * Math.max(1, sensoryEvents.length);

  // Strongest arrived scientific optical signal (considering transmittance + incidence cosine)
  let bestArrived: ISensoryOpticalEvent | null = null;
  for (let i = 0; i < sensoryEvents.length; i++) {
    const ev = sensoryEvents[i];
    if (ev.arrived && (!bestArrived || ev.perceivedIntensity > bestArrived.perceivedIntensity)) {
      bestArrived = ev;
    }
  }
  const opticalBit: 0 | 1 = bestArrived ? bestArrived.decodedBit : 0;

  let totalUpdates = 0;
  let totalLearningCost = 0;
  let qSum = 0;
  let hSum = 0;
  let surpriseSum = 0;
  let klSum = 0;
  const machineGains: number[] = [];

  // Map machine outputs for intra-animal machine-to-machine bit coupling
  const machineOutputBit = new Map<string, 0 | 1>();

  for (let mIdx = 0; mIdx < animal.machines.length; mIdx++) {
    const machine = animal.machines[mIdx];
    const stream = streams.find((s) => s.id === machine.boundStreamId) ?? streams[0];

    let observedBit: 0 | 1 = opticalBit;
    let contextBits = 0;
    if (stream && stream.bits.length >= 4) {
      const len = stream.bits.length;
      const samplePos = (tick + animal.id + mIdx * 3) % len;
      const streamBit = (stream.bits[samplePos] & 1) as 0 | 1;
      observedBit = mIdx === 0 ? streamBit : ((streamBit ^ opticalBit) as 0 | 1);
      for (let k = 1; k <= 4; k++) {
        const prevIdx = (samplePos - k + len) % len;
        contextBits = (contextBits << 1) | (stream.bits[prevIdx] & 1);
      }
    }

    const coupledBit =
      machine.coupledFromMachineId && machineOutputBit.has(machine.coupledFromMachineId)
        ? (machineOutputBit.get(machine.coupledFromMachineId) ?? null)
        : null;

    const res = machineAdapter.stepMachine(machine, observedBit, contextBits, coupledBit);
    machineOutputBit.set(machine.id, res.predictedProb >= 0.5 ? 1 : 0);

    totalUpdates += res.bayesianUpdates;
    totalLearningCost += res.learningCostSEU;
    qSum += machine.predictiveQuality;
    hSum += machine.entropy;
    surpriseSum += res.freeEnergySurpriseBits;
    klSum += res.klDivergenceBits;
    machineGains.push(res.informationGainBits);

    knowledge.contributeConditionalObservation(contextBits, observedBit, 0.25);
  }

  const mCount = Math.max(1, animal.machines.length);
  animal.predictiveQuality = qSum / mCount;
  animal.entropy = hSum / mCount;
  animal.freeEnergySurpriseBits = surpriseSum / mCount;
  animal.klDivergenceBits = klSum / mCount;
  animal.learningCostTotal += totalLearningCost;

  // Deterministic Local Information Clock phase derived from primary UnifiedMachine tape cycle
  const primaryTape = animal.machines[0]?.tape;
  if (primaryTape && primaryTape.length > 0) {
    animal.localClockPhase =
      (primaryTape.headPosition + (primaryTape.twistParity * 0.5)) / primaryTape.length;
  }

  // Semantic organ maps N-bit window into SharedPlatonicSpaces
  const primaryStream = streams.find((s) => s.id === animal.machines[0]?.boundStreamId) ?? streams[0];
  if (primaryStream && primaryStream.bits.length > 0) {
    const N = primaryStream.semanticGroupSize;
    let word = 0;
    const start = (tick + animal.id) % Math.max(1, primaryStream.bits.length - N + 1);
    for (let k = 0; k < N; k++) {
      word = (word << 1) | (primaryStream.bits[(start + k) % primaryStream.bits.length] & 1);
    }
    animal.semanticOrgan.lastWordIndex = word;
    const targetCoords: [number, number, number] = [
      Math.max(0.08, Math.min(0.95, animal.predictiveQuality)),
      Math.max(0.08, Math.min(0.95, 1 - Math.min(1, animal.freeEnergySurpriseBits * 0.45))),
      Math.max(0.08, Math.min(0.95, ((word % 7) / 6) * 0.6 + (bestArrived ? bestArrived.transmittance * 0.3 : 0.05))),
    ];
    for (let c = 0; c < 3; c++) {
      animal.semanticOrgan.platonicCoords[c] =
        animal.semanticOrgan.platonicCoords[c] * 0.84 + targetCoords[c] * 0.16;
    }
    animal.semanticOrgan.coherence = Math.max(
      0,
      Math.min(1, 1 - Math.abs(animal.predictiveQuality - (1 - animal.entropy * 0.5)))
    );
    knowledge.contributePlatonicProjection(word, animal.semanticOrgan.platonicCoords, 0.14);
  }

  // Phase 2 Internal Information Market clearing + dynamic edge weighting
  marketEngine.settleInternalMarket(tick, animal, machineGains, ledger);

  // Motor impulse driven by Free Energy Surprise minimization & optical intensity
  const exploreMag = 0.07 + Math.min(2.0, animal.freeEnergySurpriseBits) * 0.09;
  const motorImpulse: Vec3 = {
    x:
      rng.nextRange(-exploreMag, exploreMag) +
      (bestArrived ? (animal.machines[0].lastPrediction - 0.5) * 0.14 * bestArrived.incidenceCosine : 0),
    y: rng.nextRange(-exploreMag, exploreMag),
    z: rng.nextRange(-exploreMag, exploreMag),
  };

  const impulseNorm = Math.sqrt(
    motorImpulse.x * motorImpulse.x +
      motorImpulse.y * motorImpulse.y +
      motorImpulse.z * motorImpulse.z
  );
  const motorCost = impulseNorm * 0.038;
  animal.motorOrgan.desiredImpulse = motorImpulse;
  animal.motorOrgan.energySpentLastTick = motorCost;

  // Update live organ activities
  if (animal.anatomyNodes.length >= 6) {
    animal.anatomyNodes[0].activity = bestArrived ? Math.min(1, bestArrived.perceivedIntensity) : 0.08;
    animal.anatomyNodes[1].activity = animal.machines[0]?.predictiveQuality ?? 0.5;
    animal.anatomyNodes[2].activity = animal.machines[1]?.predictiveQuality ?? 0.5;
    animal.anatomyNodes[3].activity = Math.min(1, klSum * 6);
    animal.anatomyNodes[4].activity = Math.max(0.1, animal.semanticOrgan.coherence);
    animal.anatomyNodes[5].activity = Math.min(1, impulseNorm * 4);
  }

  // Predictive optical SEU harvest (recorded strictly as EnergyLedger injection => residual = 0)
  if (bestArrived && animal.predictiveQuality > 0.56) {
    const harvestedSEU =
      0.042 *
      animal.predictiveQuality *
      Math.min(1.6, bestArrived.perceivedIntensity + 0.35);
    animal.energy += harvestedSEU;
    ledger.recordInjection(harvestedSEU);
  }

  const totalSpent = metabolicCost + sensoryCost + totalLearningCost + motorCost;
  const actualSpent = Math.min(animal.energy, totalSpent);
  animal.energy = Math.max(0, animal.energy - actualSpent);

  const ratio = totalSpent > 0 ? actualSpent / totalSpent : 0;
  ledger.recordMetabolic(metabolicCost * ratio);
  ledger.recordSensory(sensoryCost * ratio);
  ledger.recordLearning(totalLearningCost * ratio);
  ledger.recordMotor(motorCost * ratio);

  if (animal.energy <= 0.0001) {
    animal.alive = false;
  }

  return {
    bayesianUpdates: totalUpdates,
    motorImpulse,
    energyConsumedSEU: actualSpent,
  };
}
