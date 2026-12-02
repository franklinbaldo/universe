import type {
  IBitStreamState,
  UniverseDimensions,
} from '../../contracts/scientificContracts';
import { RandomState } from '../SimulationKernel/RandomState';
import { UniverseKnowledge } from '../UniverseKnowledge/UniverseKnowledge';

/**
 * Physical 3D Bit Streams with:
 * - GeometricEncoding: per-segment inclination derived from GlobalProbabilities conditional on preceding bits.
 * - SemanticEncoding: per-N-bit-group color derived from collectively learned SharedPlatonicSpaces.
 */
export class BitStreamManager {
  private streams: IBitStreamState[] = [];
  private regimeInverted = false;

  isRegimeInverted(): boolean {
    return this.regimeInverted;
  }

  setRegimeInverted(inverted: boolean): void {
    this.regimeInverted = inverted;
  }

  toggleRegimeInvert(): boolean {
    this.regimeInverted = !this.regimeInverted;
    return this.regimeInverted;
  }

  createStreams(
    count: number,
    length: number,
    semanticGroupSize: number,
    dimensions: UniverseDimensions,
    rng: RandomState,
    knowledge: UniverseKnowledge
  ): IBitStreamState[] {
    this.streams = [];
    this.regimeInverted = false;
    const safeLen = Math.max(8, Math.min(128, length));
    const safeN = Math.max(2, Math.min(8, semanticGroupSize));
    knowledge.ensurePlatonicCapacity(safeN);

    for (let s = 0; s < count; s++) {
      const yFrac = count > 1 ? (s / (count - 1)) - 0.5 : 0;
      const zFrac = ((s % 3) - 1) * 0.28;
      const origin = {
        x: -dimensions.width * 0.38,
        y: yFrac * dimensions.height * 0.55,
        z: zFrac * dimensions.depth * 0.65,
      };
      const direction = { x: 1, y: 0, z: 0 };

      // Structured Markov-correlated initial bit stream so animals can genuinely learn patterns
      const bits: number[] = [];
      let prev = rng.nextBit(0.5);
      const persistProb = 0.62 + (s % 3) * 0.1;
      for (let i = 0; i < safeLen; i++) {
        const nextBit = rng.nextFloat() < persistProb ? prev : (1 - prev);
        bits.push(nextBit);
        prev = nextBit as 0 | 1;
      }

      const stream: IBitStreamState = {
        id: `stream-${s + 1}`,
        origin,
        direction,
        length: safeLen,
        semanticGroupSize: safeN,
        bits,
        segmentConditionalProbs: new Array(safeLen).fill(0.5),
        semanticGroupColors: [],
      };
      this.recomputeEncodings(stream, knowledge);
      this.streams.push(stream);
    }

    return this.streams;
  }

  /**
   * Shifts streams by one bit deterministically and refreshes both geometric
   * (conditional probability) and semantic (Platonic space) encodings.
   */
  stepStreams(tick: number, rng: RandomState, knowledge: UniverseKnowledge): void {
    for (let s = 0; s < this.streams.length; s++) {
      const stream = this.streams[s];
      const len = stream.bits.length;
      if (len === 0) continue;

      // Deterministic regime-dependent bit emission with periodic regularity + noise
      const lastBit = stream.bits[len - 1];
      const secondLast = len > 1 ? stream.bits[len - 2] : lastBit;
      const periodicBias = ((tick + s * 7) % 12) < 6 ? 0.72 : 0.28;
      const markovBias = lastBit === secondLast ? 0.68 : 0.36;
      const basePOne = 0.5 * periodicBias + 0.5 * markovBias;
      const pOne = this.regimeInverted ? 1 - basePOne : basePOne;
      const nextBit = rng.nextBit(pOne);

      stream.bits.shift();
      stream.bits.push(nextBit);

      this.recomputeEncodings(stream, knowledge);
    }
  }

  /**
   * Updates:
   * - GeometricEncoding: conditional probability P(bit_i = 1 | preceding context)
   * - SemanticEncoding: RGB color of each N-bit word from SharedPlatonicSpaces
   */
  recomputeEncodings(stream: IBitStreamState, knowledge: UniverseKnowledge): void {
    const order = knowledge.getContextOrder();
    const mask = (1 << order) - 1;
    let ctx = 0;

    for (let i = 0; i < stream.bits.length; i++) {
      stream.segmentConditionalProbs[i] = knowledge.queryConditionalProbability(ctx);
      ctx = ((ctx << 1) | (stream.bits[i] & 1)) & mask;
    }

    const N = Math.max(1, stream.semanticGroupSize);
    const groupCount = Math.ceil(stream.bits.length / N);
    const colors: [number, number, number][] = [];
    for (let g = 0; g < groupCount; g++) {
      let word = 0;
      for (let k = 0; k < N; k++) {
        const idx = g * N + k;
        const b = idx < stream.bits.length ? (stream.bits[idx] & 1) : 0;
        word = (word << 1) | b;
      }
      colors.push(knowledge.querySemanticColor(word));
    }
    stream.semanticGroupColors = colors;
  }

  getStreams(): IBitStreamState[] {
    return this.streams;
  }

  restore(streams: IBitStreamState[]): void {
    this.streams = streams.map((s) => ({
      ...s,
      origin: { ...s.origin },
      direction: { ...s.direction },
      bits: s.bits.slice(),
      segmentConditionalProbs: s.segmentConditionalProbs.slice(),
      semanticGroupColors: s.semanticGroupColors.map((c) => [c[0], c[1], c[2]] as [number, number, number]),
    }));
  }
}
