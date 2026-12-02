import type {
  IBayesianCellState,
  IBayesianMachineState,
  ITapeState,
  IUnifiedMachineAdapter,
  TapeTopology,
} from '../../contracts/scientificContracts';

function binaryEntropy(p: number): number {
  const c = Math.max(1e-7, Math.min(1 - 1e-7, p));
  return -(c * Math.log2(c) + (1 - c) * Math.log2(1 - c));
}

/**
 * Lanczos approximation of ln(Gamma(z)) for exact Beta-distribution KL divergence.
 */
function logGamma(z: number): number {
  const g = 7;
  const p = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zm = z - 1;
  let x = p[0];
  for (let i = 1; i < g + 2; i++) {
    x += p[i] / (zm + i);
  }
  const t = zm + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm + 0.5) * Math.log(t) - t + Math.log(x);
}

/**
 * Digamma function ψ(x) approximation (asymptotic expansion with recurrence shift).
 */
function digamma(x: number): number {
  let result = 0;
  let v = Math.max(1e-4, x);
  while (v < 6) {
    result -= 1 / v;
    v += 1;
  }
  const inv = 1 / v;
  const inv2 = inv * inv;
  result +=
    Math.log(v) -
    0.5 * inv -
    inv2 * (1 / 12 - inv2 * (1 / 120 - inv2 * (1 / 252)));
  return result;
}

/**
 * Exact KL divergence D_KL(Beta(a1, b1) || Beta(a0, b0)) converted to bits.
 */
export function betaKlDivergenceBits(a1: number, b1: number, a0: number, b0: number): number {
  const lnB1 = logGamma(a1) + logGamma(b1) - logGamma(a1 + b1);
  const lnB0 = logGamma(a0) + logGamma(b0) - logGamma(a0 + b0);
  const nats =
    lnB0 -
    lnB1 +
    (a1 - a0) * digamma(a1) +
    (b1 - b0) * digamma(b1) +
    (a0 - a1 + b0 - b1) * digamma(a1 + b1);
  return Math.max(0, nats / Math.LN2);
}

/**
 * Phase 2 Scientific UnifiedMachine Adapter (`provenance: 'provisional-phase2'`).
 *
 * Implements:
 * - Order-3 Context-Tree local Bayesian cells (8 Beta posteriors per machine)
 * - 16-slot probabilistic tapes with exact Linear, Circular, and Möbius seam parity
 * - Machine-to-machine internal bit coupling
 * - Exact Free Energy Surprise (-log2 P(obs)) and exact Beta KL Divergence (bits)
 * - Information-theoretic simulated learning cost (SEU proportional to KL + surprise)
 *
 * Cleanly implements IUnifiedMachineAdapter for seamless Phase 2/canonical swap
 * with franklinbaldo/papers UnifiedMachine when available.
 */
export class UnifiedMachineEngine implements IUnifiedMachineAdapter {
  readonly provenance = 'provisional-phase2' as const;
  private readonly contextOrder = 3;

  createMachine(
    id: string,
    boundStreamId: string,
    topology: TapeTopology,
    rng: () => number,
    coupledFromMachineId: string | null = null
  ): IBayesianMachineState {
    const tapeLength = 16;
    const probabilities = Array.from({ length: tapeLength }, () => 0.42 + rng() * 0.16);

    const tape: ITapeState = {
      id: `${id}-tape`,
      topology,
      length: tapeLength,
      headPosition: Math.floor(rng() * tapeLength),
      headDirection: 1,
      twistParity: 0,
      probabilities,
    };

    const cellCount = 1 << this.contextOrder; // 8 local Bayesian cells
    const cells: IBayesianCellState[] = Array.from({ length: cellCount }, (_, ctx) => {
      const alpha = 1.0 + rng() * 0.4;
      const beta = 1.0 + rng() * 0.4;
      const mean = alpha / (alpha + beta);
      return {
        id: `${id}-cell-${ctx}`,
        alpha,
        beta,
        contextMask: ctx,
        posteriorMean: mean,
        entropyBits: binaryEntropy(mean),
        updates: 0,
      };
    });

    return {
      id,
      provenance: 'provisional-phase2',
      boundStreamId,
      coupledFromMachineId,
      contextOrder: this.contextOrder,
      tape,
      cells,
      lastPrediction: 0.5,
      lastObservedBit: 0,
      predictiveQuality: 0.75,
      entropy: 1.0,
      freeEnergySurpriseBits: 1.0,
      klDivergenceBits: 0,
      cumulativeLearningCost: 0,
    };
  }

  stepMachine(
    machine: IBayesianMachineState,
    observedBit: 0 | 1,
    contextBits: number,
    coupledBit: 0 | 1 | null = null
  ): {
    predictedProb: number;
    learningCostSEU: number;
    bayesianUpdates: number;
    informationGainBits: number;
    freeEnergySurpriseBits: number;
    klDivergenceBits: number;
  } {
    const tape = machine.tape;
    const cellCount = machine.cells.length;
    const mask = Math.max(1, cellCount) - 1;

    // Incorporate inter-machine coupled bit into least significant context bit if wired
    const effectiveContext =
      coupledBit !== null ? ((contextBits << 1) | (coupledBit & 1)) & mask : contextBits & mask;
    const cell = machine.cells[effectiveContext] ?? machine.cells[0];

    // Exact Möbius parity inversion when twistParity === 1
    const effectiveBit: 0 | 1 =
      tape.topology === 'mobius' && tape.twistParity === 1
        ? ((1 - observedBit) as 0 | 1)
        : observedBit;

    const priorAlpha = cell.alpha;
    const priorBeta = cell.beta;
    const priorCellProb = priorAlpha / (priorAlpha + priorBeta);
    const priorTapeProb = tape.probabilities[tape.headPosition] ?? 0.5;

    // Precision-weighted Bayesian pooling between context-tree cell and local tape slot
    const cellWeight = Math.min(0.82, 0.55 + Math.min(20, cell.updates) * 0.013);
    const predictedProb = Math.max(
      1e-4,
      Math.min(1 - 1e-4, cellWeight * priorCellProb + (1 - cellWeight) * priorTapeProb)
    );

    // Exact Free Energy Surprise: -log2 P(effectiveBit | prior)
    const probOfObserved = effectiveBit === 1 ? predictedProb : 1 - predictedProb;
    const freeEnergySurpriseBits = -Math.log2(Math.max(1e-6, probOfObserved));

    // Local conjugate Beta posterior update
    let nextAlpha = priorAlpha + (effectiveBit === 1 ? 1 : 0);
    let nextBeta = priorBeta + (effectiveBit === 0 ? 1 : 0);

    // Exact KL divergence between post-observation and pre-observation Beta beliefs
    const klDivergenceBits = betaKlDivergenceBits(nextAlpha, nextBeta, priorAlpha, priorBeta);

    // Bounded evidence window so machine tracks non-stationary environments
    if (nextAlpha + nextBeta > 120) {
      nextAlpha *= 0.94;
      nextBeta *= 0.94;
    }

    cell.alpha = nextAlpha;
    cell.beta = nextBeta;
    cell.posteriorMean = nextAlpha / (nextAlpha + nextBeta);
    cell.entropyBits = binaryEntropy(cell.posteriorMean);
    cell.updates += 1;

    // Write posterior belief back onto current probabilistic tape slot
    tape.probabilities[tape.headPosition] =
      priorTapeProb * 0.72 + cell.posteriorMean * 0.28;

    // Deterministic head rule respecting Linear, Circular, and Möbius seam math
    this.advanceDeterministicHead(tape, effectiveBit);

    // Running Brier predictive quality score in [0, 1]
    const err = effectiveBit - predictedProb;
    const brierQuality = Math.max(0, 1 - err * err);
    machine.predictiveQuality = machine.predictiveQuality * 0.92 + brierQuality * 0.08;
    machine.lastPrediction = predictedProb;
    machine.lastObservedBit = effectiveBit;
    machine.freeEnergySurpriseBits = freeEnergySurpriseBits;
    machine.klDivergenceBits = klDivergenceBits;

    let hSum = 0;
    for (let i = 0; i < machine.cells.length; i++) {
      hSum += machine.cells[i].entropyBits;
    }
    machine.entropy = hSum / machine.cells.length;

    // Landauer-inspired simulated thermodynamic learning cost (SEU)
    const learningCostSEU = 0.0035 + klDivergenceBits * 0.018 + Math.min(4, freeEnergySurpriseBits) * 0.002;
    machine.cumulativeLearningCost += learningCostSEU;

    return {
      predictedProb,
      learningCostSEU,
      bayesianUpdates: 1,
      informationGainBits: klDivergenceBits,
      freeEnergySurpriseBits,
      klDivergenceBits,
    };
  }

  private advanceDeterministicHead(tape: ITapeState, bit: 0 | 1): void {
    const step = bit === 1 ? tape.headDirection : -tape.headDirection;
    const next = tape.headPosition + step;

    if (tape.topology === 'linear') {
      if (next >= tape.length) {
        tape.headPosition = tape.length - 1;
        tape.headDirection = -1;
      } else if (next < 0) {
        tape.headPosition = 0;
        tape.headDirection = 1;
      } else {
        tape.headPosition = next;
      }
      return;
    }

    if (tape.topology === 'circular') {
      tape.headPosition = ((next % tape.length) + tape.length) % tape.length;
      return;
    }

    // Möbius topology: crossing either boundary seam flips twistParity (0 <-> 1)
    if (next >= tape.length) {
      tape.headPosition = next - tape.length;
      tape.twistParity = tape.twistParity === 0 ? 1 : 0;
    } else if (next < 0) {
      tape.headPosition = next + tape.length;
      tape.twistParity = tape.twistParity === 0 ? 1 : 0;
    } else {
      tape.headPosition = next;
    }
  }
}
