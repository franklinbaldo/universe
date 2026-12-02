import type {
  ActiveCommSegment,
  IBayesianAnimalState,
  ICommunicationEvent,
  IInternalMarketTrade,
  IPhysicsBackend,
} from '../../contracts/scientificContracts';
import { EnergyLedger } from '../SimulationKernel/EnergyLedger';

/**
 * Phase 2 Internal & Spatial Information Market Engine (`provenance: 'provisional-phase2'`).
 *
 * 1. Internal Organ Market: Bayesian machines submit marginal information gain bids
 *    (exact KL divergence bits). The market clears at a marginal-utility price in SEU,
 *    dynamically adjusting anatomical edge weights between machines, market, and motor organ.
 * 2. Spatial Broadcast Market: Animals within spatial communication radius exchange
 *    context predictions & Platonic coordinates using FastWorld O(1) neighbor search
 *    (or proximity fallback on other backends), strictly debited in EnergyLedger.
 */
export class InformationMarketEngine {
  readonly provenance = 'provisional-phase2' as const;

  settleInternalMarket(
    tick: number,
    animal: IBayesianAnimalState,
    machineGainsBits: number[],
    ledger: EnergyLedger
  ): number {
    if (animal.machines.length === 0) return 0;

    let totalSupplyBits = 0;
    let bestMachineIdx = 0;
    let bestGain = -1;
    for (let i = 0; i < machineGainsBits.length; i++) {
      const g = Math.max(0, machineGainsBits[i]);
      totalSupplyBits += g;
      if (g > bestGain) {
        bestGain = g;
        bestMachineIdx = i;
      }
    }

    if (totalSupplyBits <= 1e-4) {
      animal.marketClearingPriceSEU = animal.marketClearingPriceSEU * 0.9;
      return animal.marketClearingPriceSEU;
    }

    // Marginal predictive urgency scales demand price: higher surprise => higher willingness to pay
    const demandFactor = 0.025 + Math.min(2.5, animal.freeEnergySurpriseBits) * 0.018;
    const clearingPrice = demandFactor / (1 + totalSupplyBits * 1.4);
    animal.marketClearingPriceSEU = clearingPrice;

    const sellerMachine = animal.machines[bestMachineIdx];
    const tradeValue = Number((bestGain * clearingPrice).toFixed(6));

    if (tradeValue > 0.0001) {
      const trade: IInternalMarketTrade = {
        tick,
        sellerOrganId: sellerMachine.id,
        buyerOrganId: 'motor-org',
        informationGainBits: bestGain,
        clearingPriceSEU: clearingPrice,
        priceSEU: tradeValue,
      };
      animal.internalMarketBalance += tradeValue * 0.35;
      animal.recentMarketTrades.push(trade);
      if (animal.recentMarketTrades.length > 12) {
        animal.recentMarketTrades.shift();
      }
      ledger.recordMarketTransfer(tradeValue);
    }

    // Dynamically re-weight anatomical edges connecting machines -> info-market based on utility
    for (let e = 0; e < animal.anatomyEdges.length; e++) {
      const edge = animal.anatomyEdges[e];
      if (edge.channel === 'market-bid') {
        const mIdx = animal.machines.findIndex((m) => m.id === edge.from);
        if (mIdx >= 0) {
          const share = totalSupplyBits > 0 ? machineGainsBits[mIdx] / totalSupplyBits : 0.5;
          edge.weight = Math.max(0.15, Math.min(0.98, edge.weight * 0.88 + (0.25 + share * 0.7) * 0.12));
        }
      }
    }

    return clearingPrice;
  }

  /**
   * Processes both hard-collision contact exchanges and spatial radius broadcasts.
   * Returns new communication events and active 3D visual segments for the frame packet.
   */
  processSpatialCommunications(
    tick: number,
    animals: IBayesianAnimalState[],
    collisionPairs: Array<{ bodyA: number; bodyB: number }>,
    physics: IPhysicsBackend,
    ledger: EnergyLedger
  ): { events: ICommunicationEvent[]; segments: ActiveCommSegment[] } {
    const events: ICommunicationEvent[] = [];
    const segments: ActiveCommSegment[] = [];

    const byId = new Map<number, IBayesianAnimalState>();
    for (let i = 0; i < animals.length; i++) {
      byId.set(animals[i].id, animals[i]);
    }

    const handledPair = new Set<string>();

    const exchange = (
      a: IBayesianAnimalState,
      b: IBayesianAnimalState,
      channel: 'collision-contact' | 'spatial-broadcast'
    ) => {
      const lo = a.id < b.id ? a.id : b.id;
      const hi = a.id < b.id ? b.id : a.id;
      const key = `${lo}:${hi}`;
      if (handledPair.has(key)) return;
      handledPair.add(key);

      if (!a.alive || !b.alive) return;

      const ca = a.semanticOrgan.platonicCoords;
      const cb = b.semanticOrgan.platonicCoords;
      const dx = ca[0] - cb[0];
      const dy = ca[1] - cb[1];
      const dz = ca[2] - cb[2];
      const semanticDistance = Math.sqrt(dx * dx + dy * dy + dz * dz);

      // Higher-predictivity animal transfers stronger semantic alignment weight
      const wA = a.predictiveQuality / Math.max(0.05, a.predictiveQuality + b.predictiveQuality);
      const blendRate = channel === 'collision-contact' ? 0.2 : 0.08;
      for (let c = 0; c < 3; c++) {
        const weightedTarget = ca[c] * wA + cb[c] * (1 - wA);
        ca[c] = ca[c] * (1 - blendRate) + weightedTarget * blendRate;
        cb[c] = cb[c] * (1 - blendRate) + weightedTarget * blendRate;
      }

      const commCost = channel === 'collision-contact' ? 0.005 : 0.003;
      const spentA = Math.min(a.energy, commCost);
      const spentB = Math.min(b.energy, commCost);
      a.energy -= spentA;
      b.energy -= spentB;
      ledger.recordLearning(spentA + spentB);

      const ev: ICommunicationEvent = {
        tick,
        fromAnimalId: a.id,
        toAnimalId: b.id,
        streamId: a.machines[0]?.boundStreamId ?? 'stream-1',
        channel,
        bitsExchanged: channel === 'collision-contact' ? 6 : 3,
        semanticDistance,
        energyCostSEU: spentA + spentB,
      };

      a.recentCommunications.push(ev);
      if (a.recentCommunications.length > 10) a.recentCommunications.shift();
      b.recentCommunications.push(ev);
      if (b.recentCommunications.length > 10) b.recentCommunications.shift();
      events.push(ev);

      if (segments.length < 48) {
        segments.push({
          fromPos: { ...a.position },
          toPos: { ...b.position },
          channel,
        });
      }
    };

    // 1. Collision-contact high-bandwidth exchanges
    for (let i = 0; i < collisionPairs.length; i++) {
      const a = byId.get(collisionPairs[i].bodyA);
      const b = byId.get(collisionPairs[i].bodyB);
      if (a && b) {
        a.collisionCount += 1;
        b.collisionCount += 1;
        exchange(a, b, 'collision-contact');
      }
    }

    // 2. Spatial broadcast market (sampled deterministically every 2nd tick to stay fast at high N)
    if (tick % 2 === 0 && animals.length > 1) {
      const broadcastRadius = 4.6;
      const maxBroadcasters = Math.min(animals.length, 40);
      const stride = Math.max(1, Math.floor(animals.length / maxBroadcasters));

      for (let i = (tick / 2) % stride; i < animals.length; i += stride) {
        const a = animals[i];
        if (!a.alive || a.predictiveQuality < 0.55) continue;

        if (physics.queryNeighbors) {
          const neighbors = physics.queryNeighbors(a.id, broadcastRadius);
          if (neighbors.length > 0) {
            const b = byId.get(neighbors[0].id);
            if (b) exchange(a, b, 'spatial-broadcast');
          }
        } else {
          // Bounded local scan fallback when active physics backend doesn't expose queryNeighbors
          const checkCap = Math.min(animals.length, i + 24);
          const rSq = broadcastRadius * broadcastRadius;
          for (let j = i + 1; j < checkCap; j++) {
            const b = animals[j];
            if (!b.alive) continue;
            const dx = b.position.x - a.position.x;
            const dy = b.position.y - a.position.y;
            const dz = b.position.z - a.position.z;
            if (dx * dx + dy * dy + dz * dz <= rSq) {
              exchange(a, b, 'spatial-broadcast');
              break;
            }
          }
        }
      }
    }

    return { events, segments };
  }
}
