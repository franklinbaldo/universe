import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  FileText,
  Film,
  Pause,
  Play,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  CanonicalConformanceReport,
  ISnapshotPayload,
  ParallelBatchResult,
  TrajectoryFrameSample,
  UniverseDimensions,
} from '../contracts/scientificContracts';
import { runCanonicalConformanceSuite } from '../contracts/CanonicalConformanceValidator';
import {
  buildExperimentPublicationBundle,
  exportBundleMarkdown,
} from '../experiment/TrajectoryStudio';
import {
  ParallelBayesianPartitioner,
  WEBGPU_BAYESIAN_BETA_WGSL,
} from '../simulation/Compute/ParallelBayesianCompute';

interface StudioCanonicalTabProps {
  dimensions: UniverseDimensions;
  trajectoryRecording: boolean;
  trajectoryFrames: TrajectoryFrameSample[];
  onToggleTrajectoryRecording: () => void;
  onClearTrajectory: () => void;
  onRequestLivePayload: () => Promise<ISnapshotPayload | null>;
  getTelemetryCsv: () => string;
  onDownloadBlob: (content: string, filename: string, mime: string) => void;
}

const partitioner = new ParallelBayesianPartitioner();

export function StudioCanonicalTab({
  dimensions,
  trajectoryRecording,
  trajectoryFrames,
  onToggleTrajectoryRecording,
  onClearTrajectory,
  onRequestLivePayload,
  getTelemetryCsv,
  onDownloadBlob,
}: StudioCanonicalTabProps) {
  // Phase 9: Parallel / WebGPU Batch Compute
  const [batchSize, setBatchSize] = useState(20000);
  const [runningParallel, setRunningParallel] = useState(false);
  const [parallelResult, setParallelResult] = useState<ParallelBatchResult | null>(null);
  const [showWgsl, setShowWgsl] = useState(false);

  // Phase 11: Trajectory Time-Scrubber & Publication Bundle
  const [scrubIndex, setScrubIndex] = useState(0);
  const [exportingBundle, setExportingBundle] = useState(false);
  const [bundleMessage, setBundleMessage] = useState<string | null>(null);

  // Phase 12: Canonical Conformance Validator
  const [runningConformance, setRunningConformance] = useState(false);
  const [conformanceReport, setConformanceReport] = useState<CanonicalConformanceReport | null>(
    null
  );

  const clampedScrub =
    trajectoryFrames.length > 0
      ? Math.max(0, Math.min(trajectoryFrames.length - 1, scrubIndex))
      : 0;
  const activeFrame = trajectoryFrames.length > 0 ? trajectoryFrames[clampedScrub] : null;

  const scrubDots = useMemo(() => {
    if (!activeFrame) return [];
    const out: Array<{ id: number; cx: number; cy: number; q: number; alive: boolean }> = [];
    const halfW = Math.max(1, dimensions.width * 0.5);
    const halfD = Math.max(1, dimensions.depth * 0.5);
    const maxDraw = Math.min(activeFrame.animalCount, 300);
    for (let i = 0; i < maxDraw; i++) {
      const b = i * 6;
      const id = activeFrame.positions[b + 0];
      const x = activeFrame.positions[b + 1];
      const z = activeFrame.positions[b + 3];
      const q = activeFrame.positions[b + 4];
      const alive = activeFrame.positions[b + 5] > 0.5;
      out.push({
        id,
        cx: 18 + ((x + halfW) / (halfW * 2)) * 284,
        cy: 162 - ((z + halfD) / (halfD * 2)) * 144,
        q,
        alive,
      });
    }
    return out;
  }, [activeFrame, dimensions.depth, dimensions.width]);

  const handleRunParallelBenchmark = async () => {
    if (runningParallel) return;
    setRunningParallel(true);
    try {
      const res = await partitioner.runPartitionedBenchmark(batchSize, true);
      setParallelResult(res);
    } finally {
      setRunningParallel(false);
    }
  };

  const handleExportBundle = async (format: 'json' | 'markdown') => {
    if (exportingBundle) return;
    setExportingBundle(true);
    setBundleMessage(null);
    try {
      const payload = await onRequestLivePayload();
      if (!payload) {
        setBundleMessage('Unable to capture live snapshot from worker.');
        return;
      }
      const bundle = await buildExperimentPublicationBundle(
        payload,
        getTelemetryCsv(),
        trajectoryFrames.length,
        `Live Tick ${payload.tick}`
      );
      if (format === 'json') {
        onDownloadBlob(
          JSON.stringify(bundle, null, 2),
          `${payload.config.id}-T${payload.tick}-publication-bundle.json`,
          'application/json'
        );
        setBundleMessage(
          `Exported signed Publication Bundle JSON (T${payload.tick}, SHA/FNV ${bundle.snapshot.checksum.slice(0, 12)}...).`
        );
      } else {
        onDownloadBlob(
          exportBundleMarkdown(bundle),
          `${payload.config.id}-T${payload.tick}-lab-paper.md`,
          'text/markdown'
        );
        setBundleMessage(`Exported Publication-Ready Lab Paper Markdown for T${payload.tick}.`);
      }
    } finally {
      setExportingBundle(false);
    }
  };

  const handleRunConformance = async () => {
    if (runningConformance) return;
    setRunningConformance(true);
    try {
      const rep = await runCanonicalConformanceSuite();
      setConformanceReport(rep);
    } finally {
      setRunningConformance(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* PHASE 9: PARALLEL MULTI-WORKER & WEBGPU WGSL BAYESIAN COMPUTE */}
      <section className="bg-[#0B0E17] border border-[#1E293B] rounded p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-cyan-400" />
              <span>Parallel SoA Pool &amp; WebGPU WGSL Bayesian Compute (Phase 9)</span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Partitions Beta posterior updates across {partitioner.getPartitionCount()} WASM SoA
              slices (with SharedArrayBuffer + Atomics when crossOriginIsolated) and probes real
              WebGPU WGSL <span className="font-mono">@workgroup_size(64)</span> execution.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={batchSize}
              onChange={(e) => setBatchSize(Number(e.target.value))}
              className="bg-[#111622] border border-[#1E293B] rounded px-2 py-1 text-xs font-mono text-slate-100"
            >
              <option value={4096}>4,096 cells</option>
              <option value={20000}>20,000 cells</option>
              <option value={65536}>65,536 cells</option>
            </select>
            <button
              type="button"
              onClick={() => setShowWgsl((v) => !v)}
              className="px-2.5 py-1.5 text-xs text-slate-300 bg-[#182032] border border-[#283548] rounded hover:border-cyan-500/40"
            >
              {showWgsl ? 'Hide WGSL' : 'View WGSL'}
            </button>
            <button
              type="button"
              disabled={runningParallel}
              onClick={handleRunParallelBenchmark}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-cyan-500 text-slate-950 rounded hover:bg-cyan-400 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{runningParallel ? 'Benchmarking...' : 'Run Parallel Benchmark'}</span>
            </button>
          </div>
        </div>

        {showWgsl && (
          <pre className="text-[10px] font-mono text-cyan-200/90 bg-[#07090E] border border-[#1E293B] rounded p-3 overflow-x-auto max-h-48">
            {WEBGPU_BAYESIAN_BETA_WGSL.trim()}
          </pre>
        )}

        {parallelResult && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums">
              <div className="bg-[#111622] border border-[#1E293B] rounded p-2.5">
                <div className="text-[10px] font-sans text-slate-400">Active Compute Mode</div>
                <div className="text-xs font-semibold text-cyan-300 mt-0.5">
                  {parallelResult.mode}
                </div>
              </div>
              <div className="bg-[#111622] border border-[#1E293B] rounded p-2.5">
                <div className="text-[10px] font-sans text-slate-400">Measured Throughput</div>
                <div className="text-sm font-semibold text-emerald-400 mt-0.5">
                  {Math.round(parallelResult.updatesPerMs).toLocaleString()} upd/ms
                </div>
              </div>
              <div className="bg-[#111622] border border-[#1E293B] rounded p-2.5">
                <div className="text-[10px] font-sans text-slate-400">Float32 Parity Error</div>
                <div className="text-sm font-semibold text-slate-100 mt-0.5">
                  {parallelResult.maxAbsParityError.toExponential(2)}
                </div>
              </div>
              <div className="bg-[#111622] border border-[#1E293B] rounded p-2.5">
                <div className="text-[10px] font-sans text-slate-400">Wall Time / Partitions</div>
                <div className="text-sm font-semibold text-amber-300 mt-0.5">
                  {parallelResult.durationMs.toFixed(2)} ms · {parallelResult.partitionCount}x
                </div>
              </div>
            </div>
            <div className="text-[11px] font-mono text-slate-400">
              WebGPU Probe: <span className="text-slate-200">{parallelResult.webgpuStatus}</span> ·
              SAB+Atomics: {parallelResult.sharedArrayBufferUsed ? 'ACTIVE' : 'Fallback (not crossOriginIsolated)'}
            </div>
          </div>
        )}
      </section>

      {/* PHASE 11: TRAJECTORY TIME-SCRUBBER & REPRODUCIBLE PUBLICATION BUNDLE */}
      <section className="bg-[#0B0E17] border border-[#1E293B] rounded p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
              <Film className="w-3.5 h-3.5 text-amber-400" />
              <span>Trajectory Time-Scrubber &amp; Reproducible Publication Bundle (Phase 11)</span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Capture compact live trajectories for continuous tick-by-tick spatial scrubbing, and
              package signed v4 snapshots + protocols + analytics + telemetry into one bundle.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleTrajectoryRecording}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border ${
                trajectoryRecording
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                  : 'bg-[#182032] border-[#283548] text-slate-200 hover:border-cyan-500/40'
              }`}
            >
              {trajectoryRecording ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>
                {trajectoryRecording
                  ? `Pause Capture (${trajectoryFrames.length})`
                  : `Capture Trajectory (${trajectoryFrames.length})`}
              </span>
            </button>
            {trajectoryFrames.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClearTrajectory();
                  setScrubIndex(0);
                }}
                aria-label="Clear captured trajectory frames"
                className="p-1.5 text-slate-400 hover:text-rose-400 bg-[#182032] border border-[#283548] rounded"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              disabled={exportingBundle}
              onClick={() => handleExportBundle('json')}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-200 bg-[#182032] border border-[#283548] rounded hover:border-cyan-500/40 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>Publication Bundle JSON</span>
            </button>
            <button
              type="button"
              disabled={exportingBundle}
              onClick={() => handleExportBundle('markdown')}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-cyan-500 text-slate-950 rounded hover:bg-cyan-400 disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Lab Paper Markdown</span>
            </button>
          </div>
        </div>

        {bundleMessage && (
          <div className="text-xs font-mono text-cyan-300 bg-[#111622] border border-cyan-500/30 rounded px-3 py-2">
            {bundleMessage}
          </div>
        )}

        {activeFrame ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
            <svg
              viewBox="0 0 320 180"
              className="w-full h-44 bg-[#07090E] border border-[#1E293B] rounded md:col-span-2"
            >
              <rect x="18" y="18" width="284" height="144" fill="none" stroke="#1E293B" strokeWidth="1" />
              <line x1="160" y1="18" x2="160" y2="162" stroke="#1E293B" strokeDasharray="3 3" />
              <line x1="18" y1="90" x2="302" y2="90" stroke="#1E293B" strokeDasharray="3 3" />
              {scrubDots.map((d) => (
                <circle
                  key={d.id}
                  cx={d.cx}
                  cy={d.cy}
                  r={d.alive ? 2.6 : 1.8}
                  fill={d.alive ? (d.q > 0.65 ? '#22D3EE' : '#F59E0B') : '#475569'}
                  fillOpacity={d.alive ? 0.9 : 0.45}
                />
              ))}
              <text x="24" y="14" className="fill-slate-400 text-[9px] font-mono">
                X-Z Chamber Projection · T{activeFrame.tick} · {activeFrame.activePopulation}/{activeFrame.animalCount} alive
              </text>
            </svg>

            <div className="space-y-2.5 bg-[#111622] border border-[#1E293B] rounded p-3 font-mono tabular-nums text-xs">
              <div>
                <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                  <span>Frame Scrubber</span>
                  <span className="text-cyan-300">
                    {clampedScrub + 1} / {trajectoryFrames.length} (T{activeFrame.tick})
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, trajectoryFrames.length - 1)}
                  value={clampedScrub}
                  onChange={(e) => setScrubIndex(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400 font-sans">Predictivity</span>
                <span className="text-cyan-300">
                  {(activeFrame.meanPredictiveQuality * 100).toFixed(2)}%
                </span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400 font-sans">Free-Energy Surprise</span>
                <span className="text-amber-300">
                  {activeFrame.meanFreeEnergySurpriseBits.toFixed(4)} b
                </span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400 font-sans">Active Energy</span>
                <span className="text-slate-200">
                  {activeFrame.simulatedEnergyActiveSEU.toFixed(1)} SEU
                </span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400 font-sans">SEU Residual</span>
                <span className="text-emerald-400">
                  {activeFrame.energyConservationResidual.toExponential(1)}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-[#1E293B] rounded">
            Click <span className="text-slate-200 font-medium">Capture Trajectory</span> while the
            simulation runs to record compact X-Z spatial frames for interactive scrubbing. You can
            export a signed Publication Bundle at any time.
          </div>
        )}
      </section>

      {/* PHASE 12: CANONICAL INTEGRATION CONFORMANCE CERTIFIER (franklinbaldo/papers) */}
      <section className="bg-[#0B0E17] border border-[#1E293B] rounded p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                Canonical Integration Conformance Certifier (Phase 12 — franklinbaldo/papers Kit)
              </span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Validates active adapters against strict mathematical invariants (Beta conservation,
              Gibbs KL, Möbius parity, deterministic physics replay, Beer-Lambert optics, 0 SEU
              residual) and honestly reports provisional vs. canonical provenance.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {conformanceReport && (
              <button
                type="button"
                onClick={() =>
                  onDownloadBlob(
                    JSON.stringify(conformanceReport, null, 2),
                    `canonical-conformance-report.json`,
                    'application/json'
                  )
                }
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-200 bg-[#182032] border border-[#283548] rounded hover:border-cyan-500/40"
              >
                <Download className="w-3.5 h-3.5" />
                <span>JSON</span>
              </button>
            )}
            <button
              type="button"
              disabled={runningConformance}
              onClick={handleRunConformance}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-500 text-slate-950 rounded hover:bg-emerald-400 disabled:opacity-50"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                {runningConformance ? 'Verifying Invariants...' : 'Run Contract Conformance Suite'}
              </span>
            </button>
          </div>
        </div>

        {conformanceReport && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#111622] border border-[#1E293B] rounded px-3 py-2 text-xs font-mono">
              <span className={conformanceReport.allPassed ? 'text-emerald-400' : 'text-rose-400'}>
                Contracts Verified: {conformanceReport.passedChecks} / {conformanceReport.totalChecks}
              </span>
              <span className="text-amber-300">
                {conformanceReport.canonicalReady
                  ? 'ALL CANONICAL-PAPERS ADAPTERS CERTIFIED'
                  : `Provisional Adapters Active (${conformanceReport.provisionalAdaptersDetected.length}) — Ready for Drop-In Replacement`}
              </span>
            </div>

            <div className="overflow-x-auto border border-[#1E293B] rounded">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#111622] text-slate-400 border-b border-[#1E293B]">
                  <tr>
                    <th className="py-2 px-3 font-medium">Status</th>
                    <th className="py-2 px-3 font-medium">Subsystem</th>
                    <th className="py-2 px-3 font-medium">Contract Invariant</th>
                    <th className="py-2 px-3 font-medium">Provenance</th>
                    <th className="py-2 px-3 font-medium">Measured</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B] font-mono tabular-nums">
                  {conformanceReport.checks.map((c) => (
                    <tr key={c.id} className="hover:bg-[#111622]/70">
                      <td className="py-2 px-3">
                        {c.passed ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" /> PASS
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-400">
                            <XCircle className="w-3.5 h-3.5" /> FAIL
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-slate-200 font-sans font-medium">
                        {c.subsystem}
                      </td>
                      <td className="py-2 px-3 text-slate-300 font-sans text-[11px]">
                        {c.contractInvariant}
                      </td>
                      <td className="py-2 px-3 text-[11px] text-amber-300">{c.provenance}</td>
                      <td className="py-2 px-3 text-[11px] text-cyan-300">{c.measuredValue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
