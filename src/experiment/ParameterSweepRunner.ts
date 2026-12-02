import type {
  HardwareCapabilities,
  ParameterSweepConfig,
  ParameterSweepReport,
  PhysicsBackendId,
  SweepPointAggregate,
  SweepTrialResult,
  UniverseConfig,
} from '../contracts/scientificContracts';
import {
  SimulationKernel,
  createDefaultUniverseConfig,
} from '../simulation/SimulationKernel/SimulationKernel';

function meanAndStd(values: number[]): { mean: number; std: number } {
  if (values.length === 0) return { mean: 0, std: 0 };
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (values.length === 1) return { mean, std: 0 };
  const variance =
    values.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / values.length;
  return { mean, std: Math.sqrt(variance) };
}

/**
 * Automated Multi-Seed Parameter Sweep & Reproducible Lab Report Engine (Phase 4).
 *
 * Executes isolated deterministic headless SimulationKernel trials across a sweep
 * axis and multiple fixed seeds, computing empirical mean ± standard deviation,
 * verifying SEU energy conservation across every trial, and exporting publication-ready
 * JSON, CSV, and Markdown lab reports completely locally in-browser.
 */
export class ParameterSweepRunner {
  async runSweep(
    sweepConfig: ParameterSweepConfig,
    hardware: HardwareCapabilities | null,
    onProgress?: (label: string, progress01: number) => void
  ): Promise<ParameterSweepReport> {
    const trials: SweepTrialResult[] = [];
    const aggregates: SweepPointAggregate[] = [];

    const totalRuns = Math.max(1, sweepConfig.values.length * sweepConfig.seedsPerValue);
    let completed = 0;

    for (const rawValue of sweepConfig.values) {
      const valueLabel = String(rawValue);
      const pointTrials: SweepTrialResult[] = [];

      for (let sIdx = 0; sIdx < sweepConfig.seedsPerValue; sIdx++) {
        const seed = (sweepConfig.baseSeed + sIdx * 7919) >>> 0;
        completed++;
        onProgress?.(
          `${sweepConfig.parameter}=${valueLabel} · seed ${seed} (${completed}/${totalRuns})`,
          completed / totalRuns
        );

        const cfg: UniverseConfig = {
          ...createDefaultUniverseConfig(),
          seed,
          population: sweepConfig.basePopulation,
          physicsBackend: 'fastworld',
          executionMode: 'scientific',
          evolution: {
            enabled: sweepConfig.enableEvolution,
            reproductionThresholdSEU: 130,
            mutationRate: 0.15,
            maxPopulationCap: Math.max(sweepConfig.basePopulation * 3, 240),
          },
        };

        if (sweepConfig.parameter === 'population') {
          cfg.population = Math.max(4, Number(rawValue));
        } else if (sweepConfig.parameter === 'initialEnergy') {
          cfg.initialEnergy = Math.max(10, Number(rawValue));
        } else if (sweepConfig.parameter === 'physicsBackend') {
          cfg.physicsBackend = rawValue as PhysicsBackendId;
        } else if (sweepConfig.parameter === 'mutationRate') {
          cfg.evolution.enabled = true;
          cfg.evolution.mutationRate = Math.max(0, Math.min(0.5, Number(rawValue)));
        } else if (sweepConfig.parameter === 'semanticGroupSize') {
          cfg.semanticGroupSize = Math.max(2, Math.min(8, Number(rawValue)));
        }

        const kernel = new SimulationKernel(cfg);
        const t0 = performance.now();
        await kernel.init(cfg);
        for (let t = 0; t < sweepConfig.ticksPerTrial; t++) {
          kernel.stepSingle();
        }
        const wallTimeMs = performance.now() - t0;
        const m = kernel.getMetrics();
        kernel.dispose();

        const trial: SweepTrialResult = {
          valueLabel,
          seed,
          meanPredictiveQuality: m.meanPredictiveQuality,
          meanFreeEnergySurpriseBits: m.meanFreeEnergySurpriseBits,
          meanEntropy: m.meanEntropy,
          survivalRate: m.totalPopulation > 0 ? m.activePopulation / m.totalPopulation : 0,
          energyConservationResidual: Math.abs(m.energyConservationResidual),
          communicationEvents: m.communicationEventsCount,
          birthsTotal: m.birthsTotal,
          wallTimeMs,
        };
        pointTrials.push(trial);
        trials.push(trial);

        // Yield briefly to keep UI responsive during browser sweeps
        await new Promise((r) => setTimeout(r, 0));
      }

      const pred = meanAndStd(pointTrials.map((t) => t.meanPredictiveQuality));
      const surp = meanAndStd(pointTrials.map((t) => t.meanFreeEnergySurpriseBits));
      const ent = meanAndStd(pointTrials.map((t) => t.meanEntropy));
      const surv = meanAndStd(pointTrials.map((t) => t.survivalRate));
      const comm = meanAndStd(pointTrials.map((t) => t.communicationEvents));
      const births = meanAndStd(pointTrials.map((t) => t.birthsTotal));
      const wall = meanAndStd(pointTrials.map((t) => t.wallTimeMs));
      const maxRes = pointTrials.reduce(
        (acc, t) => Math.max(acc, Math.abs(t.energyConservationResidual)),
        0
      );

      aggregates.push({
        valueLabel,
        trials: pointTrials.length,
        predictivityMean: pred.mean,
        predictivityStd: pred.std,
        surpriseMean: surp.mean,
        surpriseStd: surp.std,
        entropyMean: ent.mean,
        survivalRateMean: surv.mean,
        maxConservationResidual: maxRes,
        commEventsMean: comm.mean,
        birthsMean: births.mean,
        wallTimeMeanMs: wall.mean,
      });
    }

    return {
      generatedAtIso: new Date().toISOString(),
      config: structuredClone(sweepConfig),
      hardware,
      energyDisclaimer:
        'Simulated Energy Units (SEU) represent internal conservation accounting and not physical electrical power (Watts / Joules).',
      aggregates,
      trials,
    };
  }

  exportCsv(report: ParameterSweepReport): string {
    const header = [
      'parameter',
      'value',
      'seed',
      'mean_predictive_quality',
      'mean_free_energy_surprise_bits',
      'mean_entropy_bits',
      'survival_rate',
      'energy_conservation_residual_seu',
      'comm_events',
      'births',
      'wall_time_ms',
    ].join(',');
    const lines = report.trials.map((t) =>
      [
        report.config.parameter,
        `"${t.valueLabel}"`,
        t.seed,
        t.meanPredictiveQuality.toFixed(6),
        t.meanFreeEnergySurpriseBits.toFixed(6),
        t.meanEntropy.toFixed(6),
        t.survivalRate.toFixed(4),
        t.energyConservationResidual.toExponential(3),
        t.communicationEvents,
        t.birthsTotal,
        t.wallTimeMs.toFixed(3),
      ].join(',')
    );
    return [header, ...lines].join('\n');
  }

  exportMarkdownReport(report: ParameterSweepReport): string {
    const hwLine = report.hardware
      ? `${report.hardware.activeGraphicsBackend.toUpperCase()} · ${report.hardware.logicalCores} logical cores · WASM SIMD=${report.hardware.wasmSimdSupported}`
      : 'Headless / Node CLI Host';

    const rows = report.aggregates.map(
      (a) =>
        `| ${a.valueLabel} | ${a.trials} | ${(a.predictivityMean * 100).toFixed(2)}% ± ${(a.predictivityStd * 100).toFixed(2)}% | ${a.surpriseMean.toFixed(3)} ± ${a.surpriseStd.toFixed(3)} | ${(a.survivalRateMean * 100).toFixed(1)}% | ${a.commEventsMean.toFixed(1)} | ${a.maxConservationResidual.toExponential(2)} | ${a.wallTimeMeanMs.toFixed(1)} ms |`
    );

    return [
      `# Bayesian Universe Web Lab — Parameter Sweep Report`,
      ``,
      `- **Generated**: ${report.generatedAtIso}`,
      `- **Host Hardware**: ${hwLine}`,
      `- **Sweep Parameter**: \`${report.config.parameter}\``,
      `- **Ticks / Trial**: ${report.config.ticksPerTrial}`,
      `- **Base Seed**: ${report.config.baseSeed} (${report.config.seedsPerValue} deterministic seeds per condition)`,
      `- **Evolution Enabled**: ${report.config.enableEvolution}`,
      `- **Energy Accounting Note**: ${report.energyDisclaimer}`,
      ``,
      `| Value | Trials | Predictivity (Mean ± σ) | Free Energy Surprise (bits) | Survival | Comm Events | Max SEU Residual | Wall Time |`,
      `| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |`,
      ...rows,
      ``,
    ].join('\n');
  }
}
