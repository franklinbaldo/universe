import type {
  LiveMetricsSnapshot,
  TelemetrySample,
} from '../contracts/scientificContracts';

/**
 * Bounded Continuous Time-Series Telemetry Recorder (Phase 5).
 *
 * Captures live scientific metrics tick-by-tick without altering simulation cadence,
 * deduplicates repeated paused heartbeats by tick, and exports clean CSV/JSON datasets
 * for external analysis in Python, R, or Julia.
 */
export class TelemetryRecorder {
  readonly provenance = 'provisional-phase5' as const;
  private recording = false;
  private readonly maxSamples: number;
  private samples: TelemetrySample[] = [];
  private lastTick = -1;

  constructor(maxSamples = 5000) {
    this.maxSamples = Math.max(1, Math.floor(maxSamples));
  }

  isRecording(): boolean {
    return this.recording;
  }

  start(): void {
    this.recording = true;
  }

  stop(): void {
    this.recording = false;
  }

  clear(): void {
    this.samples = [];
    this.lastTick = -1;
  }

  getSampleCount(): number {
    return this.samples.length;
  }

  getSamples(): TelemetrySample[] {
    return this.samples.slice();
  }

  record(metrics: LiveMetricsSnapshot): boolean {
    if (!this.recording) return false;
    if (metrics.tick === this.lastTick) return false;

    this.lastTick = metrics.tick;
    this.samples.push({
      tick: metrics.tick,
      ticksPerSecond: metrics.ticksPerSecond,
      tickDurationMs: metrics.tickDurationMs,
      meanPredictiveQuality: metrics.meanPredictiveQuality,
      meanFreeEnergySurpriseBits: metrics.meanFreeEnergySurpriseBits,
      meanEntropy: metrics.meanEntropy,
      meanMarketClearingPriceSEU: metrics.meanMarketClearingPriceSEU,
      activePopulation: metrics.activePopulation,
      totalPopulation: metrics.totalPopulation,
      maxGeneration: metrics.maxGeneration,
      activeWaveCount: metrics.activeWaveCount,
      activeVortexCount: metrics.activeVortexCount,
      simulatedEnergyActiveSEU: metrics.simulatedEnergyActiveSEU,
      simulatedEnergyConsumedSEU: metrics.simulatedEnergyConsumedSEU,
      energyConservationResidual: metrics.energyConservationResidual,
    });

    if (this.samples.length > this.maxSamples) {
      this.samples.splice(0, this.samples.length - this.maxSamples);
    }
    return true;
  }

  exportCsv(): string {
    const header = [
      'tick',
      'ticks_per_sec',
      'tick_duration_ms',
      'mean_predictive_quality',
      'mean_free_energy_surprise_bits',
      'mean_entropy_bits',
      'mean_market_clearing_price_seu',
      'active_population',
      'total_population',
      'max_generation',
      'active_wave_count',
      'active_vortex_count',
      'simulated_energy_active_seu',
      'simulated_energy_consumed_seu',
      'energy_conservation_residual_seu',
    ].join(',');

    const rows = this.samples.map((s) =>
      [
        s.tick,
        s.ticksPerSecond.toFixed(3),
        s.tickDurationMs.toFixed(4),
        s.meanPredictiveQuality.toFixed(6),
        s.meanFreeEnergySurpriseBits.toFixed(6),
        s.meanEntropy.toFixed(6),
        s.meanMarketClearingPriceSEU.toFixed(6),
        s.activePopulation,
        s.totalPopulation,
        s.maxGeneration,
        s.activeWaveCount,
        s.activeVortexCount,
        s.simulatedEnergyActiveSEU.toFixed(4),
        s.simulatedEnergyConsumedSEU.toFixed(4),
        s.energyConservationResidual.toExponential(3),
      ].join(',')
    );

    return [header, ...rows].join('\n');
  }

  exportJson(): string {
    return JSON.stringify(
      {
        format: 'bayesian-universe-telemetry',
        exportedAtIso: new Date().toISOString(),
        energyDisclaimer:
          'Simulated Energy Units (SEU) represent internal conservation accounting and not physical electrical power (Watts / Joules).',
        sampleCount: this.samples.length,
        samples: this.samples,
      },
      null,
      2
    );
  }
}
