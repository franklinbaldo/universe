import type {
  FounderClanStat,
  IBayesianAnimalState,
  LineageRecord,
  LineageSummary,
  TapeTopology,
} from '../../contracts/scientificContracts';

/**
 * Evolutionary Lineage & Genealogy Tree Tracker (Phase 4).
 *
 * Tracks founder clans, parent-to-child conservative division chains, death ticks,
 * per-clan predictive performance, and living tape topology distributions.
 */
export class LineageTracker {
  readonly provenance = 'provisional-phase4' as const;
  private records = new Map<number, LineageRecord>();

  resetFromFounders(animals: IBayesianAnimalState[], tick = 0): void {
    this.records.clear();
    for (let i = 0; i < animals.length; i++) {
      const a = animals[i];
      const topo: TapeTopology = a.machines[0]?.tape.topology ?? 'linear';
      this.records.set(a.id, {
        animalId: a.id,
        parentId: a.parentId,
        founderId: a.id,
        generation: a.generation,
        bornAtTick: tick,
        diedAtTick: a.alive ? null : tick,
        initialTopology: topo,
        lastPredictiveQuality: a.predictiveQuality,
        lastFreeEnergySurprise: a.freeEnergySurpriseBits,
        offspringCount: 0,
      });
    }
  }

  recordBirth(parent: IBayesianAnimalState, child: IBayesianAnimalState, tick: number): void {
    const parentRec = this.records.get(parent.id);
    const founderId = parentRec ? parentRec.founderId : parent.id;
    if (parentRec) {
      parentRec.offspringCount += 1;
    }
    const topo: TapeTopology = child.machines[0]?.tape.topology ?? 'linear';
    this.records.set(child.id, {
      animalId: child.id,
      parentId: parent.id,
      founderId,
      generation: child.generation,
      bornAtTick: tick,
      diedAtTick: null,
      initialTopology: topo,
      lastPredictiveQuality: child.predictiveQuality,
      lastFreeEnergySurprise: child.freeEnergySurpriseBits,
      offspringCount: 0,
    });
  }

  syncLivingStats(animals: IBayesianAnimalState[], tick: number): void {
    for (let i = 0; i < animals.length; i++) {
      const a = animals[i];
      let rec = this.records.get(a.id);
      if (!rec) {
        rec = {
          animalId: a.id,
          parentId: a.parentId,
          founderId: a.parentId ?? a.id,
          generation: a.generation,
          bornAtTick: Math.max(0, tick - a.ageTicks),
          diedAtTick: a.alive ? null : tick,
          initialTopology: a.machines[0]?.tape.topology ?? 'linear',
          lastPredictiveQuality: a.predictiveQuality,
          lastFreeEnergySurprise: a.freeEnergySurpriseBits,
          offspringCount: 0,
        };
        this.records.set(a.id, rec);
      }
      rec.lastPredictiveQuality = a.predictiveQuality;
      rec.lastFreeEnergySurprise = a.freeEnergySurpriseBits;
      if (!a.alive && rec.diedAtTick === null) {
        rec.diedAtTick = tick;
      }
    }
  }

  getSummary(): LineageSummary {
    const topologyCounts: Record<TapeTopology, number> = {
      linear: 0,
      circular: 0,
      mobius: 0,
    };

    const clans = new Map<
      number,
      {
        founderId: number;
        totalMembers: number;
        livingMembers: number;
        maxGeneration: number;
        qSum: number;
        topoCounts: Record<TapeTopology, number>;
      }
    >();

    let livingCount = 0;
    let maxGeneration = 1;
    const allRecords: LineageRecord[] = [];

    for (const rec of this.records.values()) {
      allRecords.push(rec);
      if (rec.generation > maxGeneration) maxGeneration = rec.generation;
      const isLiving = rec.diedAtTick === null;
      if (isLiving) {
        livingCount++;
        topologyCounts[rec.initialTopology] += 1;
      }

      let clan = clans.get(rec.founderId);
      if (!clan) {
        clan = {
          founderId: rec.founderId,
          totalMembers: 0,
          livingMembers: 0,
          maxGeneration: 1,
          qSum: 0,
          topoCounts: { linear: 0, circular: 0, mobius: 0 },
        };
        clans.set(rec.founderId, clan);
      }
      clan.totalMembers += 1;
      if (isLiving) {
        clan.livingMembers += 1;
        clan.qSum += rec.lastPredictiveQuality;
      }
      if (rec.generation > clan.maxGeneration) clan.maxGeneration = rec.generation;
      clan.topoCounts[rec.initialTopology] += 1;
    }

    const topFounders: FounderClanStat[] = Array.from(clans.values())
      .sort(
        (a, b) =>
          b.totalMembers - a.totalMembers ||
          b.livingMembers - a.livingMembers ||
          b.maxGeneration - a.maxGeneration
      )
      .slice(0, 12)
      .map((c) => {
        const dominantTopology: TapeTopology =
          c.topoCounts.mobius >= c.topoCounts.circular && c.topoCounts.mobius >= c.topoCounts.linear
            ? 'mobius'
            : c.topoCounts.circular >= c.topoCounts.linear
              ? 'circular'
              : 'linear';
        return {
          founderId: c.founderId,
          totalMembers: c.totalMembers,
          livingMembers: c.livingMembers,
          maxGeneration: c.maxGeneration,
          meanPredictiveQuality: c.livingMembers > 0 ? c.qSum / c.livingMembers : 0,
          dominantTopology,
        };
      });

    // Prioritize higher-generation and recently born nodes for visual genealogy inspection
    const recentNodes = allRecords
      .sort((a, b) => b.generation - a.generation || b.bornAtTick - a.bornAtTick || b.animalId - a.animalId)
      .slice(0, 48)
      .map((r) => ({ ...r }));

    return {
      totalRecorded: this.records.size,
      livingCount,
      maxGeneration,
      founderCount: clans.size,
      topologyCounts,
      topFounders,
      recentNodes,
    };
  }

  serialize(): LineageRecord[] {
    return Array.from(this.records.values()).map((r) => ({ ...r }));
  }

  restore(records: LineageRecord[] | undefined, fallbackAnimals: IBayesianAnimalState[], tick: number): void {
    if (!records || records.length === 0) {
      this.resetFromFounders(fallbackAnimals, tick);
      return;
    }
    this.records.clear();
    for (let i = 0; i < records.length; i++) {
      this.records.set(records[i].animalId, { ...records[i] });
    }
  }
}
