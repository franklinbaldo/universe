import type {
  ExperimentPublicationBundle,
  ISnapshotPayload,
  RenderFramePacket,
  TrajectoryFrameSample,
} from '../contracts/scientificContracts';
import { createSnapshotEnvelope } from '../persistence/PersistenceService';
import { analyzeNetworkAndMarket } from './NetworkMarketAnalyzer';
import { analyzePopulation } from './PopulationAnalyzer';
import { createProtocolFromCurrentConfig } from './ProtocolLibrary';

/**
 * Bounded Trajectory Timeline Recorder & Scrubber (Phase 11).
 *
 * Captures compact Float32 position + metric frames during live simulation runs
 * without mutating kernel state, enabling continuous time-scrubbing playback in
 * Studio mode and reproducible experiment publication bundles.
 */
export class TrajectoryRecorder {
  private readonly maxFrames: number;
  private frames: TrajectoryFrameSample[] = [];
  private recording = false;
  private lastTick = -1;

  constructor(maxFrames = 300) {
    this.maxFrames = Math.max(20, maxFrames);
  }

  start(): void {
    this.recording = true;
  }

  stop(): void {
    this.recording = false;
  }

  isRecording(): boolean {
    return this.recording;
  }

  clear(): void {
    this.frames = [];
    this.lastTick = -1;
  }

  getFrameCount(): number {
    return this.frames.length;
  }

  getFrames(): TrajectoryFrameSample[] {
    return this.frames;
  }

  getFrameAt(index: number): TrajectoryFrameSample | null {
    if (this.frames.length === 0) return null;
    const clamped = Math.max(0, Math.min(this.frames.length - 1, Math.floor(index)));
    return this.frames[clamped];
  }

  capture(frame: RenderFramePacket): boolean {
    if (!this.recording) return false;
    if (frame.tick === this.lastTick) return false;
    this.lastTick = frame.tick;

    const count = frame.animalCount;
    const positions = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const src = i * 8;
      const dst = i * 6;
      positions[dst + 0] = frame.animalBuffer[src + 0]; // id
      positions[dst + 1] = frame.animalBuffer[src + 1]; // x
      positions[dst + 2] = frame.animalBuffer[src + 2]; // y
      positions[dst + 3] = frame.animalBuffer[src + 3]; // z
      positions[dst + 4] = frame.animalBuffer[src + 5]; // predictiveQuality
      positions[dst + 5] = frame.animalBuffer[src + 6]; // alive
    }

    const sample: TrajectoryFrameSample = {
      tick: frame.tick,
      capturedAtMs: Date.now(),
      animalCount: count,
      positions,
      meanPredictiveQuality: frame.metrics.meanPredictiveQuality,
      meanFreeEnergySurpriseBits: frame.metrics.meanFreeEnergySurpriseBits,
      meanEntropy: frame.metrics.meanEntropy,
      activePopulation: frame.metrics.activePopulation,
      simulatedEnergyActiveSEU: frame.metrics.simulatedEnergyActiveSEU,
      energyConservationResidual: frame.metrics.energyConservationResidual,
    };

    if (this.frames.length >= this.maxFrames) {
      this.frames.shift();
    }
    this.frames.push(sample);
    return true;
  }
}

/**
 * Packages a live or checkpoint ISnapshotPayload + recorded telemetry into a
 * self-contained, checksum-signed Reproducible Publication Bundle (Phase 11).
 */
export async function buildExperimentPublicationBundle(
  payload: ISnapshotPayload,
  telemetryCsv: string,
  trajectoryFrameCount: number,
  sourceLabel = `Live Tick ${payload.tick}`
): Promise<ExperimentPublicationBundle> {
  const snapshot = await createSnapshotEnvelope(payload);
  const protocol = createProtocolFromCurrentConfig(payload.config);
  const populationReport = analyzePopulation(payload, sourceLabel);
  const networkReport = analyzeNetworkAndMarket(payload, sourceLabel);

  return {
    format: 'bayesian-universe-publication-bundle',
    schemaVersion: 1,
    generatedAtIso: new Date().toISOString(),
    provenance: 'provisional-phase11',
    protocol,
    snapshot,
    populationReport,
    networkReport,
    telemetryCsv,
    trajectoryFrameCount,
    energyDisclaimer:
      'All energy values are Simulated Energy Units (SEU) tracked internally by EnergyLedger — not host electrical power (Watts/Joules).',
  };
}

/**
 * Generates a publication-ready Markdown laboratory paper summarizing the
 * reproducible experiment bundle (protocol, population atlas, network/market,
 * checksum verification, and provenance notice).
 */
export function exportBundleMarkdown(bundle: ExperimentPublicationBundle): string {
  const { protocol, snapshot, populationReport, networkReport } = bundle;
  const cfg = protocol.config;

  const lines: string[] = [
    `# Bayesian Universe Web Lab — Reproducible Experiment Paper`,
    ``,
    `- **Generated**: ${bundle.generatedAtIso}`,
    `- **Universe**: ${cfg.name} (\`${cfg.id}\`)`,
    `- **Seed**: \`${cfg.seed}\` · **Tick**: \`${snapshot.payload.tick}\``,
    `- **Backends**: Physics \`${cfg.physicsBackend}\` · Compute \`${cfg.computeBackend}\` · Mode \`${cfg.executionMode}\``,
    `- **Snapshot Envelope**: Schema v${snapshot.schemaVersion} · \`${snapshot.integrityAlgorithm}\` \`${snapshot.checksum.slice(0, 16)}...\``,
    `- **Provenance**: \`${snapshot.backends.animalAdapter}\` (adapters isolated for drop-in \`franklinbaldo/papers\` replacement)`,
    ``,
    `> **Energy Accounting Notice**: ${bundle.energyDisclaimer}`,
    ``,
    `## 1. Experimental Configuration`,
    `- **Chamber Dimensions**: ${cfg.dimensions.width} × ${cfg.dimensions.height} × ${cfg.dimensions.depth} (voxel res ${cfg.dimensions.voxelResolution})`,
    `- **Obstacles / Physical Lights**: ${snapshot.payload.obstacles.length} obstacles · ${snapshot.payload.lightSources.length} spectral light emitters`,
    `- **Bit Streams**: ${cfg.streamCount} streams × ${cfg.streamLength} bits (semantic word size N=${cfg.semanticGroupSize})`,
    `- **Evolutionary Division**: ${cfg.evolution.enabled ? `Enabled (threshold ${cfg.evolution.reproductionThresholdSEU} SEU, mutation ${(cfg.evolution.mutationRate * 100).toFixed(0)}%)` : 'Disabled'}`,
    `- **Trajectory Frames Captured**: ${bundle.trajectoryFrameCount}`,
    ``,
    `## 2. Population & Belief Analytics`,
    `| Metric | Mean | Median | P25 – P75 | Range |`,
    `|---|---:|---:|---:|---:|`,
    `| Predictive Quality | ${(populationReport.predictivity.mean * 100).toFixed(2)}% | ${(populationReport.predictivity.median * 100).toFixed(2)}% | ${(populationReport.predictivity.p25 * 100).toFixed(1)}% – ${(populationReport.predictivity.p75 * 100).toFixed(1)}% | ${(populationReport.predictivity.min * 100).toFixed(1)}% – ${(populationReport.predictivity.max * 100).toFixed(1)}% |`,
    `| Free-Energy Surprise (bits) | ${populationReport.surpriseBits.mean.toFixed(4)} | ${populationReport.surpriseBits.median.toFixed(4)} | ${populationReport.surpriseBits.p25.toFixed(3)} – ${populationReport.surpriseBits.p75.toFixed(3)} | ${populationReport.surpriseBits.min.toFixed(3)} – ${populationReport.surpriseBits.max.toFixed(3)} |`,
    `| Energy Reserve (SEU) | ${populationReport.energySEU.mean.toFixed(2)} | ${populationReport.energySEU.median.toFixed(2)} | ${populationReport.energySEU.p25.toFixed(1)} – ${populationReport.energySEU.p75.toFixed(1)} | ${populationReport.energySEU.min.toFixed(1)} – ${populationReport.energySEU.max.toFixed(1)} |`,
    ``,
    `- **Living / Total Animals**: ${populationReport.livingAnimals} / ${populationReport.totalAnimals}`,
    `- **SEU Gini Inequality**: ${populationReport.energyGini.toFixed(4)}`,
    `- **SEU Conservation Residual**: \`${populationReport.energyConservationResidual.toExponential(2)}\``,
    `- **SharedPlatonicSpaces Contributions**: ${populationReport.platonicAtlas.totalContributions.toLocaleString()} (spread ${populationReport.platonicAtlas.meanSpreadFromCentroid.toFixed(4)})`,
    ``,
    `## 3. Inter-Animal Network & Information Market`,
    `- **Active Communicators**: ${networkReport.activeCommunicators} · **Graph Edges**: ${networkReport.edgeCount} (density ${networkReport.graphDensity.toFixed(4)})`,
    `- **Clustering Coefficient**: ${networkReport.clusteringCoefficient.toFixed(4)} · **Connected Components**: ${networkReport.connectedComponentCount}`,
    `- **Total Bits Exchanged**: ${networkReport.totalBitsExchanged.toLocaleString()} across ${networkReport.totalCommEvents} events`,
    `- **Internal Market Clearing VWAP**: ${networkReport.vwapClearingPriceSEU.toFixed(4)} SEU/bit (${networkReport.totalMarketTrades} trades · ${networkReport.totalMarketVolumeSEU.toFixed(3)} SEU volume)`,
    ``,
    `## 4. Tape Topology Breakdown`,
    `| Topology | Count | Share | Mean Predictivity | Mean Surprise (bits) | Mean SEU |`,
    `|---|---:|---:|---:|---:|---:|`,
    ...populationReport.topologyStats.map(
      (row) =>
        `| ${row.topology} | ${row.count} | ${(row.share * 100).toFixed(1)}% | ${(row.meanPredictivity * 100).toFixed(2)}% | ${row.meanSurpriseBits.toFixed(4)} | ${row.meanEnergySEU.toFixed(2)} |`
    ),
    ``,
    `---`,
    `*Reproducible artifact generated offline by Bayesian Universe Web Lab.*`,
  ];

  return lines.join('\n');
}
