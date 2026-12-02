import type {
  CounterfactualBranchReport,
  CounterfactualTickPoint,
  CounterfactualTreatmentKind,
  ISnapshotPayload,
} from '../contracts/scientificContracts';
import { SimulationKernel } from '../simulation/SimulationKernel/SimulationKernel';

const TREATMENT_LABELS: Record<CounterfactualTreatmentKind, string> = {
  none: 'Identity Control (No Intervention)',
  'stream-regime-shift': 'Bit-Stream Regime Inversion (1 - P)',
  'optical-pulse': 'Optical Signature Inversion (+15% SLF)',
  'zero-sum-energy-shift': 'Zero-Sum SEU Transfer (X<0 → X≥0)',
  'switch-physics-reference': 'Hot-Swap Physics → ReferencePhysics (TS)',
  'switch-physics-fastworld': 'Hot-Swap Physics → FastWorld (SoA)',
};

/**
 * Counterfactual A/B Branch Comparator (Phase 5).
 *
 * Clones an exact frozen ISnapshotPayload (live state or historical replay checkpoint)
 * into two isolated deterministic SimulationKernels:
 *   - Branch A (Control): advances untouched for N ticks.
 *   - Branch B (Treatment): applies a controlled intervention or backend switch at T_branch,
 *     then advances N identical ticks.
 * Quantifies tick-by-tick causal divergence in predictive quality, Free-Energy Surprise,
 * entropy, internal market clearing price, 3D kinematics, and SharedPlatonicSpaces drift.
 */
export class CounterfactualBranchRunner {
  async runBranch(params: {
    anchorPayload: ISnapshotPayload;
    anchorLabel: string;
    treatment: CounterfactualTreatmentKind;
    ticksToRun: number;
    onProgress?: (label: string, progress01: number) => void;
  }): Promise<CounterfactualBranchReport> {
    const { anchorPayload, anchorLabel, treatment, onProgress } = params;
    const ticks = Math.max(1, Math.min(200, Math.floor(params.ticksToRun)));
    const t0 = performance.now();

    onProgress?.('Cloning frozen anchor snapshot into Control (A) & Treatment (B)...', 0.05);

    const kA = new SimulationKernel(anchorPayload.config);
    const kB = new SimulationKernel(anchorPayload.config);

    await kA.restoreSnapshotPayload(structuredClone(anchorPayload), false);
    await kB.restoreSnapshotPayload(structuredClone(anchorPayload), false);

    // Apply treatment strictly to Branch B at T_branch
    if (
      treatment === 'stream-regime-shift' ||
      treatment === 'optical-pulse' ||
      treatment === 'zero-sum-energy-shift'
    ) {
      kB.applyIntervention(treatment);
    } else if (treatment === 'switch-physics-reference') {
      await kB.switchPhysicsBackend('reference');
    } else if (treatment === 'switch-physics-fastworld') {
      await kB.switchPhysicsBackend('fastworld');
    }

    const series: CounterfactualTickPoint[] = [];
    let peakSurpriseDeltaBits = 0;
    let maxEnergyResidualA = 0;
    let maxEnergyResidualB = 0;

    for (let step = 1; step <= ticks; step++) {
      kA.stepSingle();
      kB.stepSingle();

      const mA = kA.getMetrics();
      const mB = kB.getMetrics();
      const animA = kA.getAnimals();
      const animB = kB.getAnimals();
      const pairCount = Math.min(animA.length, animB.length);

      let l2Sum = 0;
      for (let i = 0; i < pairCount; i++) {
        const dx = animA[i].position.x - animB[i].position.x;
        const dy = animA[i].position.y - animB[i].position.y;
        const dz = animA[i].position.z - animB[i].position.z;
        l2Sum += Math.sqrt(dx * dx + dy * dy + dz * dz);
      }
      const positionL2Delta = pairCount > 0 ? l2Sum / pairCount : 0;

      const surpDelta = mB.meanFreeEnergySurpriseBits - mA.meanFreeEnergySurpriseBits;
      if (Math.abs(surpDelta) > Math.abs(peakSurpriseDeltaBits)) {
        peakSurpriseDeltaBits = surpDelta;
      }

      const resA = Math.abs(mA.energyConservationResidual);
      const resB = Math.abs(mB.energyConservationResidual);
      if (resA > maxEnergyResidualA) maxEnergyResidualA = resA;
      if (resB > maxEnergyResidualB) maxEnergyResidualB = resB;

      series.push({
        tick: mA.tick,
        predictivityA: mA.meanPredictiveQuality,
        predictivityB: mB.meanPredictiveQuality,
        surpriseA: mA.meanFreeEnergySurpriseBits,
        surpriseB: mB.meanFreeEnergySurpriseBits,
        entropyA: mA.meanEntropy,
        entropyB: mB.meanEntropy,
        marketPriceA: mA.meanMarketClearingPriceSEU,
        marketPriceB: mB.meanMarketClearingPriceSEU,
        positionL2Delta,
        energyResidualA: resA,
        energyResidualB: resB,
      });

      if (step % 5 === 0 || step === ticks) {
        onProgress?.(`Evaluating counterfactual tick +${step}/${ticks}...`, step / ticks);
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    const knA = kA.getKnowledgeState().platonicSpace;
    const knB = kB.getKnowledgeState().platonicSpace;
    const pCount = Math.min(knA.length, knB.length);
    let platSum = 0;
    for (let i = 0; i < pCount; i++) {
      const dx = knA[i].coords[0] - knB[i].coords[0];
      const dy = knA[i].coords[1] - knB[i].coords[1];
      const dz = knA[i].coords[2] - knB[i].coords[2];
      platSum += Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    const last = series[series.length - 1];
    kA.dispose();
    kB.dispose();

    return {
      generatedAtIso: new Date().toISOString(),
      anchorLabel,
      branchTick: anchorPayload.tick,
      ticksEvaluated: ticks,
      treatment,
      treatmentLabel: TREATMENT_LABELS[treatment],
      peakSurpriseDeltaBits,
      finalPredictivityDelta: last ? last.predictivityB - last.predictivityA : 0,
      finalPositionL2Delta: last ? last.positionL2Delta : 0,
      finalPlatonicDriftL2: pCount > 0 ? platSum / pCount : 0,
      maxEnergyResidualA,
      maxEnergyResidualB,
      wallTimeMs: performance.now() - t0,
      energyDisclaimer:
        'Simulated Energy Units (SEU) represent internal conservation accounting and not physical electrical power (Watts / Joules).',
      series,
    };
  }

  exportCsv(report: CounterfactualBranchReport): string {
    const header = [
      'tick',
      'predictivity_control_A',
      'predictivity_treatment_B',
      'surprise_bits_A',
      'surprise_bits_B',
      'entropy_bits_A',
      'entropy_bits_B',
      'market_price_seu_A',
      'market_price_seu_B',
      'position_l2_delta',
      'seu_residual_A',
      'seu_residual_B',
    ].join(',');

    const lines = report.series.map((p) =>
      [
        p.tick,
        p.predictivityA.toFixed(6),
        p.predictivityB.toFixed(6),
        p.surpriseA.toFixed(6),
        p.surpriseB.toFixed(6),
        p.entropyA.toFixed(6),
        p.entropyB.toFixed(6),
        p.marketPriceA.toFixed(6),
        p.marketPriceB.toFixed(6),
        p.positionL2Delta.toFixed(6),
        p.energyResidualA.toExponential(3),
        p.energyResidualB.toExponential(3),
      ].join(',')
    );

    return [header, ...lines].join('\n');
  }

  exportMarkdownReport(report: CounterfactualBranchReport): string {
    return [
      `# Bayesian Universe Web Lab — Counterfactual A/B Branch Report`,
      ``,
      `- **Generated**: ${report.generatedAtIso}`,
      `- **Branch Anchor**: ${report.anchorLabel} (Tick \`${report.branchTick}\`)`,
      `- **Counterfactual Treatment (Branch B)**: ${report.treatmentLabel}`,
      `- **Horizon Evaluated**: ${report.ticksEvaluated} deterministic ticks (${report.wallTimeMs.toFixed(1)} ms wall time)`,
      `- **Peak Free-Energy Surprise Δ (B − A)**: ${report.peakSurpriseDeltaBits >= 0 ? '+' : ''}${report.peakSurpriseDeltaBits.toFixed(4)} bits`,
      `- **Final Predictivity Δ (B − A)**: ${(report.finalPredictivityDelta * 100 >= 0 ? '+' : '')}${(report.finalPredictivityDelta * 100).toFixed(2)}%`,
      `- **Final Mean Position L2 Divergence**: ${report.finalPositionL2Delta.toFixed(5)} u`,
      `- **Final Platonic Manifold Drift L2**: ${report.finalPlatonicDriftL2.toFixed(5)}`,
      `- **Max SEU Conservation Residual (A / B)**: ${report.maxEnergyResidualA.toExponential(2)} / ${report.maxEnergyResidualB.toExponential(2)} SEU`,
      `- **Energy Accounting Note**: ${report.energyDisclaimer}`,
      ``,
    ].join('\n');
  }
}
