import { useState } from 'react';
import { CheckCircle2, Download, GitCompare, Play, X, XCircle } from 'lucide-react';
import {
  BenchmarkRunner,
  type BenchmarkReport,
} from '../benchmark/BenchmarkRunner';
import type {
  HardwareCapabilities,
  PhysicsBackendId,
  UniverseComparisonResult,
} from '../contracts/scientificContracts';
import {
  runCoreVerificationSuite,
  type VerificationTestResult,
} from '../testing/coreVerificationSuite';

interface BenchmarkModalProps {
  open: boolean;
  capabilities: HardwareCapabilities | null;
  measureRenderFrame: () => number | null;
  measureWorkerPingMs: () => number;
  onClose: () => void;
}

const runner = new BenchmarkRunner();

export function BenchmarkModal({
  open,
  capabilities,
  measureRenderFrame,
  measureWorkerPingMs,
  onClose,
}: BenchmarkModalProps) {
  const [activeTab, setActiveTab] = useState<'benchmark' | 'comparator' | 'tests'>('benchmark');
  const [fixedSeed, setFixedSeed] = useState(133742);
  const [popPreset, setPopPreset] = useState<'light' | 'standard' | 'heavy' | 'scale'>('standard');
  const [runningBench, setRunningBench] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [report, setReport] = useState<BenchmarkReport | null>(null);

  // Scientific Comparator state
  const [backendA, setBackendA] = useState<PhysicsBackendId>('fastworld');
  const [backendB, setBackendB] = useState<PhysicsBackendId>('reference');
  const [seedA, setSeedA] = useState(133742);
  const [seedB, setSeedB] = useState(133742);
  const [compPop, setCompPop] = useState(60);
  const [compTicks, setCompTicks] = useState(40);
  const [runningComp, setRunningComp] = useState(false);
  const [compResult, setCompResult] = useState<UniverseComparisonResult | null>(null);

  // Core Verification Tests state
  const [runningTests, setRunningTests] = useState(false);
  const [testResults, setTestResults] = useState<VerificationTestResult[] | null>(null);

  if (!open) return null;

  const handleRunBenchmarks = async () => {
    if (!capabilities || runningBench) return;
    setRunningBench(true);
    setProgressPct(0);
    setProgressLabel('Initializing empirical harness...');
    try {
      const populations =
        popPreset === 'light'
          ? [25, 75]
          : popPreset === 'heavy'
            ? [100, 300, 600]
            : popPreset === 'scale'
              ? [200, 1000, 2500]
              : [50, 150, 300];
      const res = await runner.runSuite(capabilities, {
        fixedSeed,
        populations,
        measureRenderFrame,
        measureWorkerPingMs,
        onProgress: (label, p01) => {
          setProgressLabel(label);
          setProgressPct(Math.round(p01 * 100));
        },
      });
      setReport(res);
    } finally {
      setRunningBench(false);
      setProgressLabel('');
    }
  };

  const handleRunComparator = async () => {
    if (runningComp) return;
    setRunningComp(true);
    try {
      const res = await runner.compareUniverses({
        backendA,
        backendB,
        seedA,
        seedB,
        population: compPop,
        ticks: compTicks,
      });
      setCompResult(res);
    } finally {
      setRunningComp(false);
    }
  };

  const handleRunTests = async () => {
    if (runningTests) return;
    setRunningTests(true);
    try {
      const results = await runCoreVerificationSuite();
      setTestResults(results);
    } finally {
      setRunningTests(false);
    }
  };

  const downloadBlob = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-5xl max-h-[88vh] bg-[#111622] border border-[#1E293B] rounded flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <h2 className="text-sm font-semibold text-slate-100">
              Benchmarks, Scientific Comparator & Verification Suite
            </h2>
            <div className="flex items-center bg-[#0B0E17] border border-[#1E293B] rounded p-0.5 gap-0.5">
              {(
                [
                  { id: 'benchmark', label: 'Benchmark Runner' },
                  { id: 'comparator', label: 'Universe Comparator' },
                  { id: 'tests', label: 'Core Tests (35)' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3 py-1 text-xs font-medium rounded whitespace-nowrap ${
                    activeTab === t.id
                      ? 'bg-[#182032] text-cyan-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close benchmark modal"
            className="text-slate-400 hover:text-slate-100 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {activeTab === 'benchmark' && (
            <>
              <div className="flex flex-wrap items-end justify-between gap-3 bg-[#0B0E17] border border-[#1E293B] rounded p-3.5">
                <div className="flex flex-wrap items-end gap-3">
                  <label className="block">
                    <span className="text-[11px] text-slate-400 block mb-1">Fixed Seed</span>
                    <input
                      type="number"
                      value={fixedSeed}
                      onChange={(e) => setFixedSeed(Number(e.target.value) >>> 0)}
                      className="w-28 bg-[#111622] border border-[#1E293B] rounded px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-slate-400 block mb-1">Scaling Tiers</span>
                    <select
                      value={popPreset}
                      onChange={(e) => setPopPreset(e.target.value as typeof popPreset)}
                      className="bg-[#111622] border border-[#1E293B] rounded px-2.5 py-1.5 text-xs text-slate-100"
                    >
                      <option value="light">Light (N = 25, 75)</option>
                      <option value="standard">Standard (N = 50, 150, 300)</option>
                      <option value="heavy">Heavy (N = 100, 300, 600)</option>
                      <option value="scale">Phase 3 Scale (N = 200, 1000, 2500)</option>
                    </select>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  {report && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          downloadBlob(
                            JSON.stringify(report, null, 2),
                            `bayesian-benchmark-${report.fixedSeed}.json`,
                            'application/json'
                          )
                        }
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-200 bg-[#182032] border border-[#283548] rounded hover:border-cyan-500/40"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>JSON</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadBlob(
                            runner.exportReportCsv(report),
                            `bayesian-benchmark-${report.fixedSeed}.csv`,
                            'text/csv'
                          )
                        }
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-200 bg-[#182032] border border-[#283548] rounded hover:border-cyan-500/40"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>CSV</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={runningBench || !capabilities}
                    onClick={handleRunBenchmarks}
                    className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-cyan-500 text-slate-950 rounded hover:bg-cyan-400 disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{runningBench ? 'Measuring...' : 'Run Empirical Suite'}</span>
                  </button>
                </div>
              </div>

              {runningBench && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-mono text-cyan-300">
                    <span>{progressLabel}</span>
                    <span>{progressPct}%</span>
                  </div>
                  <div className="h-1.5 bg-[#0B0E17] rounded overflow-hidden border border-[#1E293B]">
                    <div
                      className="h-full bg-cyan-400 transition-all duration-150"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              )}

              {capabilities && (
                <div className="text-[11px] font-mono text-slate-400 flex flex-wrap gap-x-4 gap-y-1">
                  <span>Graphics: {capabilities.activeGraphicsBackend.toUpperCase()}</span>
                  <span>Cores: {capabilities.logicalCores}</span>
                  <span>WASM SIMD: {capabilities.wasmSimdSupported ? 'Yes' : 'No'}</span>
                  <span>
                    SAB/Threads:{' '}
                    {capabilities.sharedArrayBufferSupported && capabilities.crossOriginIsolated
                      ? 'Yes'
                      : 'No'}
                  </span>
                  <span>WebGPU: {capabilities.webgpuAvailable ? capabilities.webgpuAdapterInfo : 'Unavailable'}</span>
                </div>
              )}

              {report ? (
                <div className="space-y-3">
                  <div className="overflow-x-auto border border-[#1E293B] rounded">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#0B0E17] text-slate-400 border-b border-[#1E293B]">
                        <tr>
                          <th className="py-2 px-3 font-medium">Subsystem</th>
                          <th className="py-2 px-3 font-medium">Runtime</th>
                          <th className="py-2 px-3 font-medium text-right">Pop</th>
                          <th className="py-2 px-3 font-medium text-right">Median (ms)</th>
                          <th className="py-2 px-3 font-medium text-right">p95 (ms)</th>
                          <th className="py-2 px-3 font-medium text-right">p99 (ms)</th>
                          <th className="py-2 px-3 font-medium text-right">Ops/s</th>
                          <th className="py-2 px-3 font-medium text-right">Heap (MB)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E293B] font-mono tabular-nums">
                        {report.rows.map((row, idx) => (
                          <tr key={`${row.subsystem}-${row.population}-${idx}`} className="hover:bg-[#182032]/50">
                            <td className="py-2 px-3 font-sans text-slate-100">{row.subsystem}</td>
                            <td className="py-2 px-3 font-sans text-slate-400">{row.runtimeLabel}</td>
                            <td className="py-2 px-3 text-right text-slate-300">{row.population}</td>
                            <td className="py-2 px-3 text-right text-cyan-300">{row.medianMs.toFixed(3)}</td>
                            <td className="py-2 px-3 text-right text-slate-200">{row.p95Ms.toFixed(3)}</td>
                            <td className="py-2 px-3 text-right text-slate-300">{row.p99Ms.toFixed(3)}</td>
                            <td className="py-2 px-3 text-right text-emerald-400">
                              {row.throughputPerSec.toFixed(1)}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-400">
                              {row.memoryUsedMB !== null ? row.memoryUsedMB.toFixed(1) : 'N/A'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-[11px] text-amber-300/90">{report.energyDisclaimer}</p>
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-[#1E293B] rounded">
                  Run isolated timing harnesses comparing FastWorld (SoA), Rapier 3D (WASM), ReferencePhysics, UnifiedMachine, compiled WASM Binary Kernel, WebGPU WGSL Compute, serialization v4, Worker IPC, and Babylon.js rendering.
                </div>
              )}
            </>
          )}

          {activeTab === 'comparator' && (
            <div className="space-y-4">
              <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-4 space-y-3">
                <p className="text-xs text-slate-300">
                  Run two isolated Scientific-Mode universes side-by-side to quantify deterministic divergence between physics backends (e.g. FastWorld vs ReferencePhysics vs Rapier 3D) or between seeds.
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
                  <label className="block">
                    <span className="text-[11px] text-slate-400 block mb-1">Backend A</span>
                    <select
                      value={backendA}
                      onChange={(e) => setBackendA(e.target.value as PhysicsBackendId)}
                      className="w-full bg-[#111622] border border-[#1E293B] rounded px-2 py-1.5 text-xs text-slate-100"
                    >
                      <option value="fastworld">FastWorld SoA</option>
                      <option value="reference">Reference TS</option>
                      <option value="rapier">Rapier 3D WASM</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400 block mb-1">Seed A</span>
                    <input
                      type="number"
                      value={seedA}
                      onChange={(e) => setSeedA(Number(e.target.value) >>> 0)}
                      className="w-full bg-[#111622] border border-[#1E293B] rounded px-2 py-1.5 text-xs font-mono tabular-nums text-slate-100"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400 block mb-1">Backend B</span>
                    <select
                      value={backendB}
                      onChange={(e) => setBackendB(e.target.value as PhysicsBackendId)}
                      className="w-full bg-[#111622] border border-[#1E293B] rounded px-2 py-1.5 text-xs text-slate-100"
                    >
                      <option value="reference">Reference TS</option>
                      <option value="fastworld">FastWorld SoA</option>
                      <option value="rapier">Rapier 3D WASM</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400 block mb-1">Seed B</span>
                    <input
                      type="number"
                      value={seedB}
                      onChange={(e) => setSeedB(Number(e.target.value) >>> 0)}
                      className="w-full bg-[#111622] border border-[#1E293B] rounded px-2 py-1.5 text-xs font-mono tabular-nums text-slate-100"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400 block mb-1">Pop / Ticks</span>
                    <div className="flex gap-1">
                      <input
                        type="number"
                        min={10}
                        max={400}
                        value={compPop}
                        onChange={(e) => setCompPop(Math.max(10, Number(e.target.value) || 60))}
                        className="w-1/2 bg-[#111622] border border-[#1E293B] rounded px-1.5 py-1.5 text-xs font-mono tabular-nums text-slate-100"
                      />
                      <input
                        type="number"
                        min={5}
                        max={200}
                        value={compTicks}
                        onChange={(e) => setCompTicks(Math.max(5, Number(e.target.value) || 40))}
                        className="w-1/2 bg-[#111622] border border-[#1E293B] rounded px-1.5 py-1.5 text-xs font-mono tabular-nums text-slate-100"
                      />
                    </div>
                  </label>

                  <button
                    type="button"
                    disabled={runningComp}
                    onClick={handleRunComparator}
                    className="flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-cyan-500 text-slate-950 rounded hover:bg-cyan-400 disabled:opacity-50"
                  >
                    <GitCompare className="w-3.5 h-3.5" />
                    <span>{runningComp ? 'Running...' : 'Compare'}</span>
                  </button>
                </div>
              </div>

              {compResult ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono tabular-nums">
                  <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
                    <div className="text-[10px] font-sans text-slate-400">Mean Position L2 Delta</div>
                    <div className="text-lg font-semibold text-cyan-300 mt-1">
                      {compResult.meanPositionL2Delta.toFixed(5)} u
                    </div>
                    <div className="text-[10px] font-sans text-slate-500 mt-1">
                      After {compResult.ticksRun} deterministic ticks
                    </div>
                  </div>

                  <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
                    <div className="text-[10px] font-sans text-slate-400">Platonic Manifold Drift L2</div>
                    <div className="text-lg font-semibold text-emerald-400 mt-1">
                      {compResult.platonicDriftL2.toFixed(5)}
                    </div>
                    <div className="text-[10px] font-sans text-slate-500 mt-1">
                      Collective semantic convergence delta
                    </div>
                  </div>

                  <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
                    <div className="text-[10px] font-sans text-slate-400">Mean Predictivity (A vs B)</div>
                    <div className="text-sm font-semibold text-slate-100 mt-1">
                      {(compResult.meanPredictivityA * 100).toFixed(2)}% vs{' '}
                      {(compResult.meanPredictivityB * 100).toFixed(2)}%
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Surprise: {compResult.meanSurpriseA.toFixed(3)} vs {compResult.meanSurpriseB.toFixed(3)} b
                    </div>
                  </div>

                  <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
                    <div className="text-[10px] font-sans text-slate-400">Wall Time & SEU Residual</div>
                    <div className="text-sm font-semibold text-amber-300 mt-1">
                      {compResult.wallTimeMsA.toFixed(1)} ms vs {compResult.wallTimeMsB.toFixed(1)} ms
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Res: {compResult.energyResidualA.toExponential(1)} / {compResult.energyResidualB.toExponential(1)}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-[#1E293B] rounded">
                  Select two backends or seeds and click Compare to run an empirical side-by-side scientific comparison.
                </div>
              )}
            </div>
          )}

          {activeTab === 'tests' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-[#0B0E17] border border-[#1E293B] rounded p-3.5">
                <div className="text-xs text-slate-300">
                  Verifies Phase 1–5 invariants: Scheduler fixed-dt, RandomState, EnergyLedger, Persistence v4 checksum & chained v1→v4 migration, HardwareAdapter 6-step ladder, UnifiedMachine KL & Möbius parity, FastWorld neighbors, SpectralOptics, conservative evolution, binary WASM kernel, WaveFieldSolver, WebGPU WGSL contract, SpatialAggregator, CheckpointTimeline rewind, LineageTracker, ParameterSweepRunner, audited interventions, ProtocolLibrary, Counterfactual A/B branching, scheduled protocol triggers, and TelemetryRecorder.
                </div>
                <button
                  type="button"
                  disabled={runningTests}
                  onClick={handleRunTests}
                  className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-cyan-500 text-slate-950 rounded hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap shrink-0 ml-3"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{runningTests ? 'Running...' : 'Run Core Tests'}</span>
                </button>
              </div>

              {testResults ? (
                <div className="space-y-2">
                  {testResults.map((t) => (
                    <div
                      key={t.id}
                      className="bg-[#0B0E17] border border-[#1E293B] rounded px-3.5 py-2.5 flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5">
                        {t.passed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div className="text-xs font-medium text-slate-100">
                            <span className="text-slate-400 font-mono mr-2">[{t.suite}]</span>
                            {t.name}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 mt-0.5">{t.detail}</div>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                        {t.durationMs.toFixed(2)} ms
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-[#1E293B] rounded">
                  Run the live 22-test in-browser verification suite (identical to CLI <code className="font-mono text-cyan-300">npm test</code>).
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
