import type { SerializedRandomState } from '../../contracts/scientificContracts';

/**
 * Deterministic Xoshiro128** pseudo-random number generator with full state serialization.
 * Guarantees reproducible scientific simulation runs across devices when initialized
 * with the same seed or restored from a snapshot envelope.
 */
export class RandomState {
  private s0: number;
  private s1: number;
  private s2: number;
  private s3: number;
  private seedValue: number;
  private callCount = 0;

  constructor(seed: number) {
    this.seedValue = seed >>> 0;
    const init = RandomState.expandSeed(this.seedValue);
    this.s0 = init[0];
    this.s1 = init[1];
    this.s2 = init[2];
    this.s3 = init[3];
  }

  private static splitMix32(state: { value: number }): number {
    state.value = (state.value + 0x9e3779b9) >>> 0;
    let z = state.value;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
  }

  private static expandSeed(seed: number): [number, number, number, number] {
    const sm = { value: seed >>> 0 };
    const a = RandomState.splitMix32(sm) || 0x12345678;
    const b = RandomState.splitMix32(sm) || 0x9abcdef0;
    const c = RandomState.splitMix32(sm) || 0x0fedcba9;
    const d = RandomState.splitMix32(sm) || 0x87654321;
    return [a, b, c, d];
  }

  static fromSerialized(serialized: SerializedRandomState): RandomState {
    const rng = new RandomState(serialized.seed);
    rng.s0 = serialized.state[0] >>> 0;
    rng.s1 = serialized.state[1] >>> 0;
    rng.s2 = serialized.state[2] >>> 0;
    rng.s3 = serialized.state[3] >>> 0;
    rng.callCount = serialized.calls;
    return rng;
  }

  nextUint32(): number {
    this.callCount++;
    const result = Math.imul(this.rotl(Math.imul(this.s1, 5) >>> 0, 7), 9) >>> 0;
    const t = (this.s1 << 9) >>> 0;

    this.s2 ^= this.s0;
    this.s3 ^= this.s1;
    this.s1 ^= this.s2;
    this.s0 ^= this.s3;
    this.s2 ^= t;
    this.s3 = this.rotl(this.s3, 11);

    return result >>> 0;
  }

  /**
   * Returns a uniform float in [0, 1).
   */
  nextFloat(): number {
    return this.nextUint32() / 4294967296;
  }

  nextRange(min: number, max: number): number {
    return min + this.nextFloat() * (max - min);
  }

  nextInt(minInclusive: number, maxExclusive: number): number {
    if (maxExclusive <= minInclusive) return minInclusive;
    return minInclusive + (this.nextUint32() % (maxExclusive - minInclusive));
  }

  nextBit(probabilityOne = 0.5): 0 | 1 {
    return this.nextFloat() < probabilityOne ? 1 : 0;
  }

  serialize(): SerializedRandomState {
    return {
      algorithm: 'xoshiro128ss',
      seed: this.seedValue,
      state: [this.s0, this.s1, this.s2, this.s3],
      calls: this.callCount,
    };
  }

  private rotl(x: number, k: number): number {
    return ((x << k) | (x >>> (32 - k))) >>> 0;
  }
}
