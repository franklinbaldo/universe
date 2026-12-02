import type {
  CheckpointSummary,
  ISnapshotPayload,
  LiveMetricsSnapshot,
} from '../../contracts/scientificContracts';

interface StoredCheckpoint {
  summary: CheckpointSummary;
  payload: ISnapshotPayload;
}

/**
 * Deterministic Checkpoint Timeline & Replay Ring Buffer (Phase 4).
 *
 * Stores full serializable universe checkpoints inside the Simulation Worker so
 * researchers can rewind to any prior recorded tick and replay identically or
 * branch counterfactual experiments with pinned milestone protection.
 */
export class CheckpointTimeline {
  readonly provenance = 'provisional-phase4' as const;
  private readonly maxCapacity: number;
  private autoIntervalTicks = 25;
  private nextId = 1;
  private entries: StoredCheckpoint[] = [];

  constructor(maxCapacity = 24) {
    this.maxCapacity = Math.max(4, maxCapacity);
  }

  setAutoIntervalTicks(interval: number): void {
    this.autoIntervalTicks = Math.max(0, Math.floor(interval));
  }

  getAutoIntervalTicks(): number {
    return this.autoIntervalTicks;
  }

  shouldAutoCapture(tick: number): boolean {
    if (this.autoIntervalTicks <= 0) return false;
    return tick > 0 && tick % this.autoIntervalTicks === 0;
  }

  record(
    payload: ISnapshotPayload,
    metrics: LiveMetricsSnapshot,
    label?: string,
    pinned = false
  ): CheckpointSummary {
    const id = `cp-${this.nextId++}`;
    const summary: CheckpointSummary = {
      id,
      tick: payload.tick,
      recordedAtMs: Date.now(),
      label: label ?? (pinned ? `Pinned T${payload.tick}` : `Auto T${payload.tick}`),
      pinned,
      activePopulation: metrics.activePopulation,
      totalPopulation: metrics.totalPopulation,
      meanPredictiveQuality: metrics.meanPredictiveQuality,
      meanFreeEnergySurpriseBits: metrics.meanFreeEnergySurpriseBits,
      maxGeneration: metrics.maxGeneration,
      simulatedEnergyActiveSEU: metrics.simulatedEnergyActiveSEU,
    };

    this.entries.push({
      summary,
      payload: structuredClone(payload),
    });

    // Prune oldest unpinned checkpoint when capacity is exceeded
    while (this.entries.length > this.maxCapacity) {
      const evictIdx = this.entries.findIndex((e) => !e.summary.pinned);
      if (evictIdx >= 0) {
        this.entries.splice(evictIdx, 1);
      } else {
        this.entries.shift();
      }
    }

    return { ...summary };
  }

  getPayload(checkpointId: string): ISnapshotPayload | null {
    const found = this.entries.find((e) => e.summary.id === checkpointId);
    return found ? structuredClone(found.payload) : null;
  }

  togglePin(checkpointId: string): boolean {
    const found = this.entries.find((e) => e.summary.id === checkpointId);
    if (!found) return false;
    found.summary.pinned = !found.summary.pinned;
    return found.summary.pinned;
  }

  listSummaries(): CheckpointSummary[] {
    return this.entries.map((e) => ({ ...e.summary }));
  }

  clear(): void {
    this.entries = [];
  }
}
