import type {
  IPlatonicPoint,
  IUniverseKnowledgeState,
} from '../../contracts/scientificContracts';

/**
 * UniverseKnowledge manages:
 * 1. GlobalProbabilities: universe-level conditional bit probabilities P(bit_i = 1 | k preceding bits)
 *    updated collectively by animal learning contributions.
 * 2. SharedPlatonicSpaces: collective 3D semantic manifold mapping N-bit words into shared
 *    coordinates that determine semantic stream coloration (never decorative).
 */
export class UniverseKnowledge {
  private contextOrder: number;
  private conditionalCounts: [number, number][];
  private platonicMap = new Map<number, IPlatonicPoint>();
  private totalContributions = 0;

  constructor(contextOrder = 4, semanticGroupSize = 4) {
    this.contextOrder = Math.max(1, Math.min(6, contextOrder));
    const tableSize = 1 << this.contextOrder;
    this.conditionalCounts = Array.from({ length: tableSize }, () => [1, 1] as [number, number]);
    this.ensurePlatonicCapacity(semanticGroupSize);
  }

  ensurePlatonicCapacity(semanticGroupSize: number): void {
    const wordCount = 1 << Math.max(1, Math.min(8, semanticGroupSize));
    for (let w = 0; w < wordCount; w++) {
      if (!this.platonicMap.has(w)) {
        // Deterministic initial neutral prior near manifold center [0.5, 0.5, 0.5]
        // with minimal bit-parity seed offset before collective learning moves points
        const c0 = 0.45 + ((w & 1) * 0.1);
        const c1 = 0.45 + (((w >> 1) & 1) * 0.1);
        const c2 = 0.45 + (((w >> 2) & 1) * 0.1);
        this.platonicMap.set(w, {
          wordIndex: w,
          coords: [c0, c1, c2],
          observations: 1,
        });
      }
    }
  }

  /**
   * Contributes an animal's observed (context -> bit) evidence to global probabilities.
   */
  contributeConditionalObservation(contextIndex: number, bit: 0 | 1, weight = 1): void {
    const mask = (1 << this.contextOrder) - 1;
    const idx = contextIndex & mask;
    this.conditionalCounts[idx][bit] += weight;
    this.totalContributions += 1;
  }

  /**
   * Queries universe-learned P(bit = 1 | preceding context bits).
   */
  queryConditionalProbability(contextIndex: number): number {
    const mask = (1 << this.contextOrder) - 1;
    const idx = contextIndex & mask;
    const [c0, c1] = this.conditionalCounts[idx];
    return c1 / (c0 + c1);
  }

  /**
   * Updates SharedPlatonicSpaces with an animal semantic organ's learned word coordinate.
   */
  contributePlatonicProjection(
    wordIndex: number,
    animalCoords: [number, number, number],
    weight = 0.08
  ): void {
    let pt = this.platonicMap.get(wordIndex);
    if (!pt) {
      pt = { wordIndex, coords: [0.5, 0.5, 0.5], observations: 1 };
      this.platonicMap.set(wordIndex, pt);
    }
    const alpha = Math.min(0.25, weight / Math.sqrt(1 + pt.observations * 0.02));
    pt.coords[0] = Math.max(0.05, Math.min(0.98, pt.coords[0] * (1 - alpha) + animalCoords[0] * alpha));
    pt.coords[1] = Math.max(0.05, Math.min(0.98, pt.coords[1] * (1 - alpha) + animalCoords[1] * alpha));
    pt.coords[2] = Math.max(0.05, Math.min(0.98, pt.coords[2] * (1 - alpha) + animalCoords[2] * alpha));
    pt.observations += 1;
  }

  /**
   * Maps an N-bit word to its collectively learned RGB triple in [0..1]^3 from SharedPlatonicSpaces.
   */
  querySemanticColor(wordIndex: number): [number, number, number] {
    const pt = this.platonicMap.get(wordIndex);
    if (!pt) return [0.42, 0.55, 0.65];
    return [pt.coords[0], pt.coords[1], pt.coords[2]];
  }

  getContextOrder(): number {
    return this.contextOrder;
  }

  getTotalContributions(): number {
    return this.totalContributions;
  }

  serialize(): IUniverseKnowledgeState {
    return {
      provenance: 'provisional-phase1',
      contextOrder: this.contextOrder,
      conditionalCounts: this.conditionalCounts.map(([a, b]) => [a, b]),
      platonicSpace: Array.from(this.platonicMap.values()).map((p) => ({
        wordIndex: p.wordIndex,
        coords: [p.coords[0], p.coords[1], p.coords[2]],
        observations: p.observations,
      })),
      totalContributions: this.totalContributions,
    };
  }

  restore(state: IUniverseKnowledgeState): void {
    this.contextOrder = state.contextOrder;
    this.conditionalCounts = state.conditionalCounts.map(([a, b]) => [a, b]);
    this.platonicMap.clear();
    for (const p of state.platonicSpace) {
      this.platonicMap.set(p.wordIndex, {
        wordIndex: p.wordIndex,
        coords: [p.coords[0], p.coords[1], p.coords[2]],
        observations: p.observations,
      });
    }
    this.totalContributions = state.totalContributions;
  }
}
