import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Download,
  FileText,
  FlaskConical,
  GitBranch,
  GitFork,
  History,
  Network,
  Pin,
  PinOff,
  Play,
  RotateCcw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { NetworkMarketTab } from './NetworkMarketTab';
import { PopulationAtlasTab } from './PopulationAtlasTab';
import { StudioCanonicalTab } from './StudioCanonicalTab';
import type {
  CheckpointSummary,
  CounterfactualBranchReport,
  CounterfactualTreatmentKind,
  ExperimentProtocol,
  HardwareCapabilities,
  ISnapshotPayload,
  LineageSummary,
  ParameterSweepConfig,
  ParameterSweepReport,
  PhysicsBackendId,
  SweepParameterKind,
  TrajectoryFrameSample,
  UniverseConfig,
} from '../contracts/scientificContracts';
import { CounterfactualBranchRunner } from '../experiment/CounterfactualBranchRunner';
import { ParameterSweepRunner } from '../experiment/ParameterSweepRunner';
import {
  createProtocolFromCurrentConfig,
  getBuiltInProtocols,
  parseAndValidateProtocol,
  serializeProtocol,
} from '../experiment/ProtocolLibrary';

export type ResearchLabTabId =
  | 'protocols'
  | 'counterfactual'
  | 'sweeps'
  | 'checkpoints'
  | 'lineage'
  | 'atlas'
  | 'network'
  | 'studio';

interface ResearchLabModalProps {
  open: boolean;
  initialTab?: ResearchLabTabId;
  initialCompareAnimalId?: number | null;
  currentConfig: UniverseConfig;
  capabilities: HardwareCapabilities | null;
  checkpoints: CheckpointSummary[];
  lineageSummary: LineageSummary | null;
  currentTick: number;
  checkpointInterval: number;
  trajectoryRecording: boolean;
  trajectoryFrames: TrajectoryFrameSample[];
  onToggleTrajectoryRecording: () => void;
  onClearTrajectory: () => void;
  getTelemetryCsv: () => string;
  onClose: () => void;
  onLoadProtocol: (protocol: ExperimentProtocol) => void;
  onRequestLivePayload: () => Promise<ISnapshotPayload | null>;
  onRequestCheckpointPayload: (checkpointId: string) => Promise<ISnapshotPayload | null>;
  onRecordCheckpoint: (label?: string, pinned?: boolean) => void;
  onRestoreCheckpoint: (checkpointId: string) => void;
  onToggleCheckpointPin: (checkpointId: string) => void;
  onSetCheckpointInterval: (intervalTicks: number) => void;
  onInspectAnimal: (animalId: number) => void;
}

const sweepRunner = new ParameterSweepRunner();
const branchRunner = new CounterfactualBranchRunner();

const SWEEP_PRESETS: Record<
  SweepParameterKind,
  { label: string; hint: string; values: Array<number | PhysicsBackendId> }
> = {
  population: {
    label: 'Population Scaling (N)',
    hint: 'Measures predictive quality, surprise, communication density & wall time vs population size',
    values: [16, 40, 80, 140],
  },
  initialEnergy: {
    label: 'Initial Energy Budget (SEU)',
    hint: 'Tests survival dynamics, internal market activity & evolutionary splits vs starting SEU',
    values: [40, 80, 140, 220],
  },
  physicsBackend: {
    label: 'Physics Engine Comparison',
    hint: 'Cross-validates FastWorld SoA, Reference TS, and Rapier 3D WASM across matched seeds',
    values: ['fastworld', 'reference', 'rapier'],
  },
  mutationRate: {
    label: 'Evolution Mutation Rate',
    hint: 'Evaluates topology & prior diversity under conservative 50/50 SEU division',
    values: [0, 0.1, 0.25, 0.45],
  },
  semanticGroupSize: {
    label: 'Semantic Group Size (N bits)',
    hint: 'Inspects SharedPlatonicSpaces grouping granularity vs free-energy surprise',
    values: [2, 3, 4, 6],
  },
};

const TREATMENTS: Array<{ id: CounterfactualTreatmentKind; label: string }> = [
  { id: 'stream-regime-shift', label: 'Flip Bit-Stream Regime (1 - P)' },
  { id: 'optical-pulse', label: 'Invert Optical Signatures (+15% SLF)' },
  { id: 'zero-sum-energy-shift', label: 'Zero-Sum SEU Transfer (X<0 → X≥0)' },
  { id: 'switch-physics-reference', label: 'Switch Physics → ReferencePhysics (TS)' },
  { id: 'switch-physics-fastworld', label: 'Switch Physics → FastWorld (SoA)' },
  { id: 'none', label: 'Identity Control (No Treatment — Verify 0 Drift)' },
];

function downloadBlob(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function SweepResponseCurveSvg({ report }: { report: ParameterSweepReport }) {
  const pts = report.aggregates;
  if (pts.length === 0) return null;

  const width = 620;
  const height = 185;
  const padL = 46;
  const padR = 46;
  const padT = 18;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxSurprise = Math.max(1.5, ...pts.map((p) => p.surpriseMean + p.surpriseStd));

  const xAt = (idx: number) =>
    pts.length === 1 ? padL + innerW / 2 : padL + (idx / (pts.length - 1)) * innerW;
  const yPred = (val01: number) => padT + (1 - Math.max(0, Math.min(1, val01))) * innerH;
  const ySurp = (bits: number) => padT + (1 - Math.max(0, Math.min(1, bits / maxSurprise))) * innerH;

  const predPath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yPred(p.predictivityMean).toFixed(1)}`)
    .join(' ');
  const surpPath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${ySurp(p.surpriseMean).toFixed(1)}`)
    .join(' ');

  return (
    <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px]">
        <span className="font-medium text-slate-200">
          Empirical Response Curve ({report.config.parameter} · {report.config.seedsPerValue} seeds/point · ±1σ bars)
        </span>
        <div className="flex items-center gap-3 font-mono text-[10px]">
          <span className="text-cyan-300">— Predictivity (%)</span>
          <span className="text-amber-300">-- Free-Energy Surprise (bits)</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44 block">
        {[0, 0.25, 0.5, 0.75, 1].map((g) => {
          const y = padT + (1 - g) * innerH;
          return (
            <g key={g}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#1E293B" strokeWidth={1} />
              <text x={padL - 6} y={y + 3} textAnchor="end" className="fill-cyan-400/80 text-[9px] font-mono">
                {Math.round(g * 100)}%
              </text>
              <text x={width - padR + 6} y={y + 3} textAnchor="start" className="fill-amber-400/80 text-[9px] font-mono">
                {(g * maxSurprise).toFixed(1)}b
              </text>
            </g>
          );
        })}

        <path d={predPath} fill="none" stroke="#22D3EE" strokeWidth={2} />
        {pts.map((p, i) => {
          const cx = xAt(i);
          const cy = yPred(p.predictivityMean);
          const yHi = yPred(p.predictivityMean + p.predictivityStd);
          const yLo = yPred(p.predictivityMean - p.predictivityStd);
          return (
            <g key={`pred-${p.valueLabel}`}>
              <line x1={cx} y1={yHi} x2={cx} y2={yLo} stroke="#22D3EE" strokeOpacity={0.7} strokeWidth={1.5} />
              <line x1={cx - 4} y1={yHi} x2={cx + 4} y2={yHi} stroke="#22D3EE" strokeOpacity={0.7} strokeWidth={1.2} />
              <line x1={cx - 4} y1={yLo} x2={cx + 4} y2={yLo} stroke="#22D3EE" strokeOpacity={0.7} strokeWidth={1.2} />
              <circle cx={cx} cy={cy} r={3.5} fill="#0B0E17" stroke="#22D3EE" strokeWidth={2} />
            </g>
          );
        })}

        <path d={surpPath} fill="none" stroke="#F59E0B" strokeWidth={1.75} strokeDasharray="4 3" />
        {pts.map((p, i) => {
          const cx = xAt(i);
          const cy = ySurp(p.surpriseMean);
          const yHi = ySurp(p.surpriseMean + p.surpriseStd);
          const yLo = ySurp(p.surpriseMean - p.surpriseStd);
          return (
            <g key={`surp-${p.valueLabel}`}>
              <line x1={cx + 2} y1={yHi} x2={cx + 2} y2={yLo} stroke="#F59E0B" strokeOpacity={0.65} strokeWidth={1.2} />
              <rect x={cx - 2.5} y={cy - 2.5} width={5} height={5} fill="#0B0E17" stroke="#F59E0B" strokeWidth={1.6} />
              <text x={cx} y={height - 10} textAnchor="middle" className="fill-slate-300 text-[10px] font-mono">
                {p.valueLabel}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function CounterfactualTrajectorySvg({ report }: { report: CounterfactualBranchReport }) {
  const s = report.series;
  if (s.length === 0) return null;

  const width = 620;
  const height = 190;
  const padL = 46;
  const padR = 46;
  const padT = 18;
  const padB = 30;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxSurp = Math.max(
    1.5,
    ...s.map((p) => Math.max(p.surpriseA, p.surpriseB))
  );

  const xAt = (idx: number) =>
    s.length === 1 ? padL + innerW / 2 : padL + (idx / (s.length - 1)) * innerW;
  const yPred = (v: number) => padT + (1 - Math.max(0, Math.min(1, v))) * innerH;
  const ySurp = (b: number) => padT + (1 - Math.max(0, Math.min(1, b / maxSurp))) * innerH;

  const makePath = (getter: (p: CounterfactualBranchReport['series'][number]) => number, yFn: (v: number) => number) =>
    s.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yFn(getter(p)).toFixed(1)}`).join(' ');

  return (
    <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px]">
        <span className="font-medium text-slate-200">
          Paired Causal Trajectories from T{report.branchTick} → T{report.branchTick + report.ticksEvaluated}
        </span>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[10px]">
          <span className="text-slate-300">— Pred Control A</span>
          <span className="text-cyan-300">— Pred Treatment B</span>
          <span className="text-emerald-400">-- Surprise A</span>
          <span className="text-amber-400">-- Surprise B</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44 block">
        {[0, 0.25, 0.5, 0.75, 1].map((g) => {
          const y = padT + (1 - g) * innerH;
          return (
            <g key={g}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#1E293B" strokeWidth={1} />
              <text x={padL - 6} y={y + 3} textAnchor="end" className="fill-cyan-400/80 text-[9px] font-mono">
                {Math.round(g * 100)}%
              </text>
              <text x={width - padR + 6} y={y + 3} textAnchor="start" className="fill-amber-400/80 text-[9px] font-mono">
                {(g * maxSurp).toFixed(1)}b
              </text>
            </g>
          );
        })}

        <path d={makePath((p) => p.predictivityA, yPred)} fill="none" stroke="#94A3B8" strokeWidth={1.6} />
        <path d={makePath((p) => p.predictivityB, yPred)} fill="none" stroke="#22D3EE" strokeWidth={2.0} />
        <path d={makePath((p) => p.surpriseA, ySurp)} fill="none" stroke="#10B981" strokeWidth={1.4} strokeDasharray="4 3" />
        <path d={makePath((p) => p.surpriseB, ySurp)} fill="none" stroke="#F59E0B" strokeWidth={1.8} strokeDasharray="4 3" />

        <text x={padL} y={height - 8} textAnchor="start" className="fill-slate-400 text-[10px] font-mono">
          T{s[0].tick}
        </text>
        <text x={padL + innerW / 2} y={height - 8} textAnchor="middle" className="fill-slate-400 text-[10px] font-mono">
          T{s[Math.floor(s.length / 2)].tick}
        </text>
        <text x={width - padR} y={height - 8} textAnchor="end" className="fill-slate-400 text-[10px] font-mono">
          T{s[s.length - 1].tick}
        </text>
      </svg>
    </div>
  );
}

export function ResearchLabModal({
  open,
  initialTab = 'protocols',
  initialCompareAnimalId = null,
  currentConfig,
  capabilities,
  checkpoints,
  lineageSummary,
  currentTick,
  checkpointInterval,
  trajectoryRecording,
  trajectoryFrames,
  onToggleTrajectoryRecording,
  onClearTrajectory,
  getTelemetryCsv,
  onClose,
  onLoadProtocol,
  onRequestLivePayload,
  onRequestCheckpointPayload,
  onRecordCheckpoint,
  onRestoreCheckpoint,
  onToggleCheckpointPin,
  onSetCheckpointInterval,
  onInspectAnimal,
}: ResearchLabModalProps) {
  const [activeTab, setActiveTab] = useState<ResearchLabTabId>(initialTab);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [initialTab, open]);

  // Protocol state
  const builtInProtocols = useMemo(() => getBuiltInProtocols(), []);
  const [protocolStatus, setProtocolStatus] = useState<string | null>(null);
  const protocolFileRef = useRef<HTMLInputElement>(null);

  // Counterfactual A/B state
  const [anchorChoice, setAnchorChoice] = useState<string>('live');
  const [treatment, setTreatment] = useState<CounterfactualTreatmentKind>('stream-regime-shift');
  const [branchTicks, setBranchTicks] = useState(40);
  const [runningBranch, setRunningBranch] = useState(false);
  const [branchProgressLabel, setBranchProgressLabel] = useState('');
  const [branchProgressPct, setBranchProgressPct] = useState(0);
  const [branchReport, setBranchReport] = useState<CounterfactualBranchReport | null>(null);
  const [branchError, setBranchError] = useState<string | null>(null);

  // Sweep state
  const [sweepParam, setSweepParam] = useState<SweepParameterKind>('population');
  const [baseSeed, setBaseSeed] = useState(133742);
  const [seedsPerValue, setSeedsPerValue] = useState(2);
  const [ticksPerTrial, setTicksPerTrial] = useState(35);
  const [basePopulation, setBasePopulation] = useState(40);
  const [enableEvolution, setEnableEvolution] = useState(false);
  const [runningSweep, setRunningSweep] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [sweepReport, setSweepReport] = useState<ParameterSweepReport | null>(null);

  // Checkpoint pin draft label
  const [checkpointLabel, setCheckpointLabel] = useState('');

  const sortedCheckpoints = useMemo(
    () => checkpoints.slice().sort((a, b) => b.tick - a.tick),
    [checkpoints]
  );

  if (!open) return null;

  const preset = SWEEP_PRESETS[sweepParam];

  const handleRunSweep = async () => {
    if (runningSweep) return;
    setRunningSweep(true);
    setProgressPct(0);
    setProgressLabel('Initializing deterministic multi-seed sweep...');
    try {
      const config: ParameterSweepConfig = {
        parameter: sweepParam,
        values: preset.values,
        baseSeed,
        seedsPerValue,
        ticksPerTrial,
        basePopulation,
        enableEvolution: sweepParam === 'mutationRate' ? true : enableEvolution,
      };
      const report = await sweepRunner.runSweep(config, capabilities, (label, p01) => {
        setProgressLabel(label);
        setProgressPct(Math.round(p01 * 100));
      });
      setSweepReport(report);
    } finally {
      setRunningSweep(false);
      setProgressLabel('');
    }
  };

  const handleRunCounterfactual = async () => {
    if (runningBranch) return;
    setRunningBranch(true);
    setBranchError(null);
    setBranchProgressPct(0);
    setBranchProgressLabel('Fetching anchor snapshot from Simulation Worker...');
    try {
      let payload: ISnapshotPayload | null = null;
      let anchorLabel = `Live Universe @ T${currentTick}`;

      if (anchorChoice === 'live') {
        payload = await onRequestLivePayload();
      } else {
        payload = await onRequestCheckpointPayload(anchorChoice);
        const cp = checkpoints.find((c) => c.id === anchorChoice);
        anchorLabel = cp ? `Checkpoint '${cp.label}' @ T${cp.tick}` : `Checkpoint ${anchorChoice}`;
      }

      if (!payload) {
        setBranchError('Selected anchor snapshot is no longer available in the worker ring buffer.');
        return;
      }

      const report = await branchRunner.runBranch({
        anchorPayload: payload,
        anchorLabel,
        treatment,
        ticksToRun: branchTicks,
        onProgress: (label, p01) => {
          setBranchProgressLabel(label);
          setBranchProgressPct(Math.round(p01 * 100));
        },
      });
      setBranchReport(report);
    } catch (err) {
      setBranchError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunningBranch(false);
      setBranchProgressLabel('');
    }
  };

  const totalTopologyLiving = lineageSummary
    ? lineageSummary.topologyCounts.linear +
      lineageSummary.topologyCounts.circular +
      lineageSummary.topologyCounts.mobius
    : 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-5xl max-h-[88vh] bg-[#111622] border border-[#1E293B] rounded flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-slate-100">
                Scientific Experimentation Workbench
              </h2>
            </div>

            <div className="flex flex-wrap items-center bg-[#0B0E17] border border-[#1E293B] rounded p-0.5 gap-0.5">
              {(
                [
                  { id: 'protocols', label: 'Protocols', icon: BookOpen },
                  { id: 'counterfactual', label: 'Counterfactual A/B', icon: GitFork },
                  { id: 'sweeps', label: 'Sweeps', icon: FlaskConical },
                  { id: 'checkpoints', label: `Replay (${checkpoints.length})`, icon: History },
                  { id: 'lineage', label: 'Lineage', icon: GitBranch },
                  { id: 'atlas', label: 'Population Atlas', icon: BarChart3 },
                  { id: 'network', label: 'Network & Market', icon: Network },
                  { id: 'studio', label: 'Studio & Canonical', icon: ShieldCheck },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap ${
                      activeTab === tab.id
                        ? 'bg-[#182032] text-cyan-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close research lab modal"
            className="text-slate-400 hover:text-slate-100 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* TAB 1: REPRODUCIBLE SCIENTIFIC PROTOCOL PACKS */}
          {activeTab === 'protocols' && (
            <div className="space-y-4">
              <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-300 max-w-xl">
                  Launch curated scientific hypotheses with deterministic seeds and tick-scheduled perturbations, or export/import compact portable JSON protocols.
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const proto = createProtocolFromCurrentConfig(currentConfig);
                      downloadBlob(
                        serializeProtocol(proto),
                        `${currentConfig.id}-protocol.json`,
                        'application/json'
                      );
                      setProtocolStatus(`Exported current configuration as portable protocol '${proto.name}'.`);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-slate-200 bg-[#182032] border border-[#283548] rounded hover:border-cyan-500/40"
                  >
                    <Download className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Export Current Protocol</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => protocolFileRef.current?.click()}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-cyan-500 text-slate-950 rounded hover:bg-cyan-400"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import Protocol</span>
                  </button>
                  <input
                    ref={protocolFileRef}
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const txt = await f.text();
                      const res = parseAndValidateProtocol(txt);
                      if (!res.valid || !res.protocol) {
                        setProtocolStatus(res.error ?? 'Invalid protocol file.');
                      } else {
                        onLoadProtocol(res.protocol);
                        setProtocolStatus(null);
                        onClose();
                      }
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              {protocolStatus && (
                <div className="text-xs font-mono text-cyan-300 bg-[#0B0E17] border border-cyan-500/30 rounded px-3 py-2">
                  {protocolStatus}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {builtInProtocols.map((proto) => (
                  <div
                    key={proto.id}
                    className="bg-[#0B0E17] border border-[#1E293B] rounded p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold text-slate-100">{proto.name}</h3>
                        <span className="text-[10px] font-mono uppercase text-cyan-400">
                          {proto.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">{proto.hypothesis}</p>
                      <p className="text-[10px] text-slate-400 leading-relaxed">
                        <span className="text-slate-300 font-medium">Observables:</span>{' '}
                        {proto.expectedObservables}
                      </p>
                      <div className="text-[10px] font-mono tabular-nums text-slate-400 pt-1">
                        Seed {proto.config.seed} · Pop {proto.config.population} · Init{' '}
                        {proto.config.initialEnergy} SEU · {proto.config.physicsBackend} · Evo{' '}
                        {proto.config.evolution.enabled ? 'ON' : 'OFF'}
                      </div>
                      {proto.scheduledInterventions.length > 0 && (
                        <div className="text-[10px] font-mono text-amber-300">
                          Scheduled:{' '}
                          {proto.scheduledInterventions
                            .map((s) => `${s.kind} @ T${s.atTick}`)
                            .join(' · ')}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1E293B]">
                      <button
                        type="button"
                        onClick={() =>
                          downloadBlob(
                            serializeProtocol(proto),
                            `${proto.id}.json`,
                            'application/json'
                          )
                        }
                        className="text-[11px] font-mono text-slate-400 hover:text-slate-200"
                      >
                        Download JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onLoadProtocol(proto);
                          onClose();
                        }}
                        className="flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-[#182032] text-cyan-300 border border-cyan-500/40 rounded hover:bg-cyan-500/15"
                      >
                        <Play className="w-3 h-3" />
                        <span>Launch Protocol</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: COUNTERFACTUAL A/B BRANCH COMPARATOR */}
          {activeTab === 'counterfactual' && (
            <div className="space-y-4">
              <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-4 space-y-3">
                <p className="text-xs text-slate-300">
                  Clone a frozen universe anchor into two identical deterministic kernels: <span className="text-slate-100 font-medium">Control (Branch A)</span> advances untouched while <span className="text-cyan-300 font-medium">Treatment (Branch B)</span> applies a causal perturbation at T_branch.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
                  <label className="block">
                    <span className="text-[11px] text-slate-400 block mb-1">Branch Anchor State</span>
                    <select
                      value={anchorChoice}
                      onChange={(e) => setAnchorChoice(e.target.value)}
                      className="w-full bg-[#111622] border border-[#1E293B] rounded px-2.5 py-1.5 text-xs text-slate-100"
                    >
                      <option value="live">Live Universe State (T{currentTick})</option>
                      {sortedCheckpoints.map((cp) => (
                        <option key={cp.id} value={cp.id}>
                          T{cp.tick} — {cp.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block sm:col-span-2">
                    <span className="text-[11px] text-slate-400 block mb-1">Treatment Applied to Branch B</span>
                    <select
                      value={treatment}
                      onChange={(e) => setTreatment(e.target.value as CounterfactualTreatmentKind)}
                      className="w-full bg-[#111622] border border-[#1E293B] rounded px-2.5 py-1.5 text-xs text-slate-100"
                    >
                      {TREATMENTS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400 block mb-1">Horizon (Ticks)</span>
                    <input
                      type="number"
                      min={10}
                      max={150}
                      value={branchTicks}
                      onChange={(e) =>
                        setBranchTicks(Math.max(10, Math.min(150, Number(e.target.value) || 40)))
                      }
                      className="w-full bg-[#111622] border border-[#1E293B] rounded px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-100"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  {branchReport && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          downloadBlob(
                            JSON.stringify(branchReport, null, 2),
                            `counterfactual-T${branchReport.branchTick}-${branchReport.treatment}.json`,
                            'application/json'
                          )
                        }
                        className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-200 bg-[#182032] border border-[#283548] rounded hover:border-cyan-500/40"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>JSON</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadBlob(
                            branchRunner.exportCsv(branchReport),
                            `counterfactual-T${branchReport.branchTick}-${branchReport.treatment}.csv`,
                            'text/csv'
                          )
                        }
                        className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-200 bg-[#182032] border border-[#283548] rounded hover:border-cyan-500/40"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>CSV</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadBlob(
                            branchRunner.exportMarkdownReport(branchReport),
                            `counterfactual-report-T${branchReport.branchTick}.md`,
                            'text/markdown'
                          )
                        }
                        className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-cyan-200 bg-[#182032] border border-cyan-500/40 rounded hover:bg-cyan-500/15"
                      >
                        <FileText className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Markdown</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={runningBranch}
                    onClick={handleRunCounterfactual}
                    className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-cyan-500 text-slate-950 rounded hover:bg-cyan-400 disabled:opacity-50"
                  >
                    <GitFork className="w-3.5 h-3.5" />
                    <span>{runningBranch ? 'Simulating Branches...' : 'Run Counterfactual A/B'}</span>
                  </button>
                </div>
              </div>

              {branchError && (
                <div className="text-xs font-mono text-rose-300 bg-[#0B0E17] border border-rose-500/40 rounded px-3 py-2">
                  {branchError}
                </div>
              )}

              {runningBranch && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-mono text-cyan-300">
                    <span>{branchProgressLabel}</span>
                    <span>{branchProgressPct}%</span>
                  </div>
                  <div className="h-1.5 bg-[#0B0E17] rounded overflow-hidden border border-[#1E293B]">
                    <div
                      className="h-full bg-cyan-400 transition-all duration-150"
                      style={{ width: `${branchProgressPct}%` }}
                    />
                  </div>
                </div>
              )}

              {branchReport ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
                    <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
                      <div className="text-[10px] font-sans text-slate-400">Peak Surprise Δ (B − A)</div>
                      <div className="text-base font-semibold text-amber-300 mt-0.5">
                        {branchReport.peakSurpriseDeltaBits >= 0 ? '+' : ''}
                        {branchReport.peakSurpriseDeltaBits.toFixed(4)} b
                      </div>
                    </div>
                    <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
                      <div className="text-[10px] font-sans text-slate-400">Final Predictivity Δ</div>
                      <div className="text-base font-semibold text-cyan-300 mt-0.5">
                        {branchReport.finalPredictivityDelta >= 0 ? '+' : ''}
                        {(branchReport.finalPredictivityDelta * 100).toFixed(2)}%
                      </div>
                    </div>
                    <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
                      <div className="text-[10px] font-sans text-slate-400">Kinematic L2 / Platonic Drift</div>
                      <div className="text-sm font-semibold text-slate-100 mt-0.5">
                        {branchReport.finalPositionL2Delta.toFixed(4)} u · {branchReport.finalPlatonicDriftL2.toFixed(4)}
                      </div>
                    </div>
                    <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
                      <div className="text-[10px] font-sans text-slate-400">Max SEU Residual (A / B)</div>
                      <div className="text-sm font-semibold text-emerald-400 mt-0.5">
                        {branchReport.maxEnergyResidualA.toExponential(1)} / {branchReport.maxEnergyResidualB.toExponential(1)}
                      </div>
                    </div>
                  </div>

                  <CounterfactualTrajectorySvg report={branchReport} />
                  <p className="text-[11px] text-amber-300/90">{branchReport.energyDisclaimer}</p>
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-[#1E293B] rounded">
                  Select an anchor state and counterfactual treatment, then click Run Counterfactual A/B to measure causal divergence between parallel universes without mutating your live run.
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PARAMETER SWEEPS & REPORTS */}
          {activeTab === 'sweeps' && (
            <>
              <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
                  <label className="block sm:col-span-2">
                    <span className="text-[11px] text-slate-400 block mb-1">Sweep Axis</span>
                    <select
                      value={sweepParam}
                      onChange={(e) => setSweepParam(e.target.value as SweepParameterKind)}
                      className="w-full bg-[#111622] border border-[#1E293B] rounded px-2.5 py-1.5 text-xs text-slate-100"
                    >
                      {(Object.keys(SWEEP_PRESETS) as SweepParameterKind[]).map((key) => (
                        <option key={key} value={key}>
                          {SWEEP_PRESETS[key].label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400 block mb-1">Base Seed</span>
                    <input
                      type="number"
                      value={baseSeed}
                      onChange={(e) => setBaseSeed(Number(e.target.value) >>> 0)}
                      className="w-full bg-[#111622] border border-[#1E293B] rounded px-2 py-1.5 text-xs font-mono tabular-nums text-slate-100"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400 block mb-1">Seeds / Point</span>
                    <select
                      value={seedsPerValue}
                      onChange={(e) => setSeedsPerValue(Number(e.target.value))}
                      className="w-full bg-[#111622] border border-[#1E293B] rounded px-2 py-1.5 text-xs font-mono text-slate-100"
                    >
                      {[1, 2, 3, 4].map((n) => (
                        <option key={n} value={n}>
                          {n} {n === 1 ? 'seed' : 'seeds'}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400 block mb-1">Ticks / Trial</span>
                    <input
                      type="number"
                      min={10}
                      max={200}
                      value={ticksPerTrial}
                      onChange={(e) =>
                        setTicksPerTrial(Math.max(10, Math.min(200, Number(e.target.value) || 35)))
                      }
                      className="w-full bg-[#111622] border border-[#1E293B] rounded px-2 py-1.5 text-xs font-mono tabular-nums text-slate-100"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400 block mb-1">Base Pop</span>
                    <input
                      type="number"
                      min={8}
                      max={200}
                      disabled={sweepParam === 'population'}
                      value={basePopulation}
                      onChange={(e) =>
                        setBasePopulation(Math.max(8, Math.min(200, Number(e.target.value) || 40)))
                      }
                      className="w-full bg-[#111622] border border-[#1E293B] rounded px-2 py-1.5 text-xs font-mono tabular-nums text-slate-100 disabled:opacity-40"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="space-y-1">
                    <p className="text-[11px] text-slate-400">
                      {preset.hint} · Values:{' '}
                      <span className="font-mono text-cyan-300">[{preset.values.join(', ')}]</span>
                    </p>
                    <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sweepParam === 'mutationRate' ? true : enableEvolution}
                        disabled={sweepParam === 'mutationRate'}
                        onChange={(e) => setEnableEvolution(e.target.checked)}
                        className="accent-cyan-500"
                      />
                      <span>Enable conservative 50/50 SEU evolutionary division during sweep</span>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {sweepReport && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            downloadBlob(
                              JSON.stringify(sweepReport, null, 2),
                              `sweep-${sweepReport.config.parameter}-${sweepReport.config.baseSeed}.json`,
                              'application/json'
                            )
                          }
                          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-200 bg-[#182032] border border-[#283548] rounded hover:border-cyan-500/40"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>JSON</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadBlob(
                              sweepRunner.exportCsv(sweepReport),
                              `sweep-${sweepReport.config.parameter}-${sweepReport.config.baseSeed}.csv`,
                              'text/csv'
                            )
                          }
                          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-200 bg-[#182032] border border-[#283548] rounded hover:border-cyan-500/40"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>CSV</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadBlob(
                              sweepRunner.exportMarkdownReport(sweepReport),
                              `lab-report-${sweepReport.config.parameter}-${sweepReport.config.baseSeed}.md`,
                              'text/markdown'
                            )
                          }
                          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-cyan-200 bg-[#182032] border border-cyan-500/40 rounded hover:bg-cyan-500/15"
                        >
                          <FileText className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Markdown Report</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={runningSweep}
                      onClick={handleRunSweep}
                      className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium bg-cyan-500 text-slate-950 rounded hover:bg-cyan-400 disabled:opacity-50"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{runningSweep ? 'Running Sweep...' : 'Run Multi-Seed Sweep'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {runningSweep && (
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

              {sweepReport ? (
                <div className="space-y-3">
                  <SweepResponseCurveSvg report={sweepReport} />

                  <div className="overflow-x-auto border border-[#1E293B] rounded">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#0B0E17] text-slate-400 border-b border-[#1E293B]">
                        <tr>
                          <th className="py-2 px-3 font-medium">Value</th>
                          <th className="py-2 px-3 font-medium text-right">Trials</th>
                          <th className="py-2 px-3 font-medium text-right">Predictivity (Mean ± σ)</th>
                          <th className="py-2 px-3 font-medium text-right">Surprise (bits)</th>
                          <th className="py-2 px-3 font-medium text-right">Survival</th>
                          <th className="py-2 px-3 font-medium text-right">Comm Events</th>
                          <th className="py-2 px-3 font-medium text-right">Max SEU Residual</th>
                          <th className="py-2 px-3 font-medium text-right">Wall Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E293B] font-mono tabular-nums">
                        {sweepReport.aggregates.map((agg) => (
                          <tr key={agg.valueLabel} className="hover:bg-[#182032]/50">
                            <td className="py-2 px-3 text-slate-100 font-semibold">{agg.valueLabel}</td>
                            <td className="py-2 px-3 text-right text-slate-400">{agg.trials}</td>
                            <td className="py-2 px-3 text-right text-cyan-300">
                              {(agg.predictivityMean * 100).toFixed(2)}% ± {(agg.predictivityStd * 100).toFixed(2)}%
                            </td>
                            <td className="py-2 px-3 text-right text-amber-300">
                              {agg.surpriseMean.toFixed(3)} ± {agg.surpriseStd.toFixed(3)}
                            </td>
                            <td className="py-2 px-3 text-right text-emerald-400">
                              {(agg.survivalRateMean * 100).toFixed(1)}%
                            </td>
                            <td className="py-2 px-3 text-right text-slate-300">
                              {agg.commEventsMean.toFixed(1)}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-300">
                              {agg.maxConservationResidual.toExponential(2)}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-400">
                              {agg.wallTimeMeanMs.toFixed(1)} ms
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-[11px] text-amber-300/90">{sweepReport.energyDisclaimer}</p>
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-[#1E293B] rounded">
                  Configure a sweep axis and click Run Multi-Seed Sweep to execute isolated deterministic Scientific-Mode trials and generate reproducible JSON / CSV / Markdown lab reports.
                </div>
              )}
            </>
          )}

          {/* TAB 4: DETERMINISTIC REPLAY CHECKPOINTS */}
          {activeTab === 'checkpoints' && (
            <div className="space-y-4">
              <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-4 flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-wrap items-end gap-3">
                  <label className="block">
                    <span className="text-[11px] text-slate-400 block mb-1">
                      Pin Current Tick ({currentTick.toLocaleString()})
                    </span>
                    <input
                      type="text"
                      placeholder={`Checkpoint @ T${currentTick}`}
                      value={checkpointLabel}
                      onChange={(e) => setCheckpointLabel(e.target.value)}
                      className="w-56 bg-[#111622] border border-[#1E293B] rounded px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      onRecordCheckpoint(checkpointLabel.trim() || undefined, true);
                      setCheckpointLabel('');
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-cyan-500 text-slate-950 rounded hover:bg-cyan-400"
                  >
                    <Pin className="w-3.5 h-3.5" />
                    <span>Pin Checkpoint</span>
                  </button>
                </div>

                <label className="block">
                  <span className="text-[11px] text-slate-400 block mb-1">Auto-Capture Cadence</span>
                  <select
                    value={checkpointInterval}
                    onChange={(e) => onSetCheckpointInterval(Number(e.target.value))}
                    className="bg-[#111622] border border-[#1E293B] rounded px-2.5 py-1.5 text-xs font-mono text-slate-100"
                  >
                    <option value={0}>Manual Only</option>
                    <option value={15}>Every 15 ticks</option>
                    <option value={25}>Every 25 ticks</option>
                    <option value={50}>Every 50 ticks</option>
                    <option value={100}>Every 100 ticks</option>
                  </select>
                </label>
              </div>

              <p className="text-[11px] text-slate-400">
                Rewinding restores exact PRNG state, physics bodies, UnifiedMachine tapes, wave fields, and lineage history without discarding this timeline — enabling bit-exact counterfactual intervention tests from any historical tick.
              </p>

              {sortedCheckpoints.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-[#1E293B] rounded">
                  No checkpoints recorded yet. Pin the current tick or advance the universe to trigger automatic captures.
                </div>
              ) : (
                <div className="space-y-2">
                  {sortedCheckpoints.map((cp) => (
                    <div
                      key={cp.id}
                      className="bg-[#0B0E17] border border-[#1E293B] rounded px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-semibold text-cyan-300">
                            T{cp.tick}
                          </span>
                          <span className="text-xs font-medium text-slate-100 truncate">
                            {cp.label}
                          </span>
                          {cp.pinned && (
                            <span className="text-[10px] font-mono text-amber-300 uppercase">
                              [Pinned]
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                          Alive {cp.activePopulation}/{cp.totalPopulation} · Pred{' '}
                          {(cp.meanPredictiveQuality * 100).toFixed(1)}% · Surprise{' '}
                          {cp.meanFreeEnergySurpriseBits.toFixed(2)} b · Gen {cp.maxGeneration} · Active{' '}
                          {cp.simulatedEnergyActiveSEU.toFixed(0)} SEU
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleCheckpointPin(cp.id)}
                          title={cp.pinned ? 'Unpin checkpoint' : 'Pin checkpoint'}
                          className={`p-1.5 rounded border transition-colors ${
                            cp.pinned
                              ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                              : 'bg-[#111622] border-[#1E293B] text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {cp.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRestoreCheckpoint(cp.id)}
                          className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-[#182032] text-cyan-300 border border-cyan-500/40 rounded hover:bg-cyan-500/15"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Rewind</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: EVOLUTIONARY LINEAGE & GENEALOGY */}
          {activeTab === 'lineage' && (
            <div className="space-y-4">
              {lineageSummary ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
                    <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
                      <div className="text-[10px] font-sans text-slate-400">Recorded Individuals</div>
                      <div className="text-lg font-semibold text-slate-100 mt-0.5">
                        {lineageSummary.totalRecorded}
                      </div>
                    </div>
                    <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
                      <div className="text-[10px] font-sans text-slate-400">Currently Living</div>
                      <div className="text-lg font-semibold text-emerald-400 mt-0.5">
                        {lineageSummary.livingCount}
                      </div>
                    </div>
                    <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
                      <div className="text-[10px] font-sans text-slate-400">Deepest Generation</div>
                      <div className="text-lg font-semibold text-cyan-300 mt-0.5">
                        Gen {lineageSummary.maxGeneration}
                      </div>
                    </div>
                    <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
                      <div className="text-[10px] font-sans text-slate-400">Founder Clades</div>
                      <div className="text-lg font-semibold text-amber-300 mt-0.5">
                        {lineageSummary.founderCount}
                      </div>
                    </div>
                  </div>

                  <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-200">
                        Living Primary Tape Topology Distribution
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        Linear {lineageSummary.topologyCounts.linear} · Circular{' '}
                        {lineageSummary.topologyCounts.circular} · Möbius{' '}
                        {lineageSummary.topologyCounts.mobius}
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-[#111622] rounded overflow-hidden flex border border-[#1E293B]">
                      {totalTopologyLiving > 0 && (
                        <>
                          <div
                            className="bg-slate-400 h-full"
                            style={{
                              width: `${(lineageSummary.topologyCounts.linear / totalTopologyLiving) * 100}%`,
                            }}
                          />
                          <div
                            className="bg-cyan-400 h-full"
                            style={{
                              width: `${(lineageSummary.topologyCounts.circular / totalTopologyLiving) * 100}%`,
                            }}
                          />
                          <div
                            className="bg-amber-400 h-full"
                            style={{
                              width: `${(lineageSummary.topologyCounts.mobius / totalTopologyLiving) * 100}%`,
                            }}
                          />
                        </>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-slate-200">
                      Top Founder Lineages (Click Founder ID to Inspect in 3D)
                    </h3>
                    <div className="overflow-x-auto border border-[#1E293B] rounded">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-[#0B0E17] text-slate-400 border-b border-[#1E293B]">
                          <tr>
                            <th className="py-2 px-3 font-medium">Founder</th>
                            <th className="py-2 px-3 font-medium text-right">Living / Total</th>
                            <th className="py-2 px-3 font-medium text-right">Max Gen</th>
                            <th className="py-2 px-3 font-medium text-right">Mean Predictivity</th>
                            <th className="py-2 px-3 font-medium text-right">Dominant Tape</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1E293B] font-mono tabular-nums">
                          {lineageSummary.topFounders.map((clan) => (
                            <tr key={clan.founderId} className="hover:bg-[#182032]/50">
                              <td className="py-2 px-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onInspectAnimal(clan.founderId);
                                    onClose();
                                  }}
                                  className="text-cyan-300 hover:underline font-semibold"
                                >
                                  Animal #{clan.founderId}
                                </button>
                              </td>
                              <td className="py-2 px-3 text-right text-emerald-400">
                                {clan.livingMembers} / {clan.totalMembers}
                              </td>
                              <td className="py-2 px-3 text-right text-slate-200">
                                Gen {clan.maxGeneration}
                              </td>
                              <td className="py-2 px-3 text-right text-slate-200">
                                {(clan.meanPredictiveQuality * 100).toFixed(1)}%
                              </td>
                              <td className="py-2 px-3 text-right capitalize text-amber-300">
                                {clan.dominantTopology}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-slate-200">
                      Recent & Multi-Generation Lineage Nodes
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {lineageSummary.recentNodes.slice(0, 12).map((node) => (
                        <button
                          key={node.animalId}
                          type="button"
                          onClick={() => {
                            onInspectAnimal(node.animalId);
                            onClose();
                          }}
                          className="text-left bg-[#0B0E17] border border-[#1E293B] hover:border-cyan-500/50 rounded p-2.5 transition-colors"
                        >
                          <div className="flex items-center justify-between text-xs font-mono">
                            <span className="text-cyan-300 font-semibold">
                              #{node.animalId} · Gen {node.generation}
                            </span>
                            <span
                              className={
                                node.diedAtTick === null ? 'text-emerald-400' : 'text-slate-500'
                              }
                            >
                              {node.diedAtTick === null ? 'Alive' : `Died T${node.diedAtTick}`}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 mt-1">
                            Parent: {node.parentId !== null ? `#${node.parentId}` : 'Founder'} · Clade #
                            {node.founderId}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500 mt-0.5 capitalize">
                            {node.initialTopology} · Pred {(node.lastPredictiveQuality * 100).toFixed(1)}% ·
                            Offspring {node.offspringCount}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-[#1E293B] rounded">
                  Lineage genealogy telemetry will populate once the universe initializes. Enable Conservative Division in the left panel to observe multi-generation branching.
                </div>
              )}
            </div>
          )}

          {/* TAB 6: POPULATION ATLAS, PLATONIC SPACES & ANIMAL BAYESIAN DIFF */}
          {activeTab === 'atlas' && (
            <PopulationAtlasTab
              checkpoints={checkpoints}
              initialCompareAnimalId={initialCompareAnimalId}
              onRequestLivePayload={onRequestLivePayload}
              onRequestCheckpointPayload={onRequestCheckpointPayload}
              onInspectAnimal={onInspectAnimal}
              onCloseModal={onClose}
              onDownloadBlob={downloadBlob}
            />
          )}

          {/* TAB 7: COMMUNICATION NETWORK & INFORMATION MARKET */}
          {activeTab === 'network' && (
            <NetworkMarketTab
              checkpoints={checkpoints}
              onRequestLivePayload={onRequestLivePayload}
              onRequestCheckpointPayload={onRequestCheckpointPayload}
              onInspectAnimal={onInspectAnimal}
              onCloseModal={onClose}
              onDownloadBlob={downloadBlob}
            />
          )}

          {/* TAB 8: PARALLEL COMPUTE, TRAJECTORY STUDIO & CANONICAL CONFORMANCE */}
          {activeTab === 'studio' && (
            <StudioCanonicalTab
              dimensions={currentConfig.dimensions}
              trajectoryRecording={trajectoryRecording}
              trajectoryFrames={trajectoryFrames}
              onToggleTrajectoryRecording={onToggleTrajectoryRecording}
              onClearTrajectory={onClearTrajectory}
              onRequestLivePayload={onRequestLivePayload}
              getTelemetryCsv={getTelemetryCsv}
              onDownloadBlob={downloadBlob}
            />
          )}
        </div>
      </div>
    </div>
  );
}
