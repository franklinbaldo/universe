import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Download, FileText, GitCompareArrows, RefreshCw } from 'lucide-react';
import type {
  CheckpointSummary,
  DistributionSummary,
  ISnapshotPayload,
  PopulationAnalyticsReport,
} from '../contracts/scientificContracts';
import {
  analyzePopulation,
  compareAnimals,
  exportPopulationCensusCsv,
  exportPopulationReportMarkdown,
} from '../experiment/PopulationAnalyzer';

interface PopulationAtlasTabProps {
  checkpoints: CheckpointSummary[];
  initialCompareAnimalId: number | null;
  onRequestLivePayload: () => Promise<ISnapshotPayload | null>;
  onRequestCheckpointPayload: (checkpointId: string) => Promise<ISnapshotPayload | null>;
  onInspectAnimal: (animalId: number) => void;
  onCloseModal: () => void;
  onDownloadBlob: (content: string, filename: string, mime: string) => void;
}

function HistogramCard({
  title,
  unit,
  dist,
  accentClass,
  barFill,
  scale = 1,
  decimals = 2,
}: {
  title: string;
  unit: string;
  dist: DistributionSummary;
  accentClass: string;
  barFill: string;
  scale?: number;
  decimals?: number;
}) {
  const maxCount = Math.max(1, ...dist.bins.map((b) => b.count));

  return (
    <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-200">{title}</span>
        <span className={`text-[11px] font-mono tabular-nums ${accentClass}`}>
          {(dist.mean * scale).toFixed(decimals)} ± {(dist.std * scale).toFixed(decimals)} {unit}
        </span>
      </div>

      {dist.bins.length === 0 ? (
        <div className="h-20 flex items-center justify-center text-[11px] text-slate-500">
          No living samples
        </div>
      ) : (
        <svg viewBox="0 0 220 76" className="w-full h-20 block">
          {dist.bins.map((bin, i) => {
            const bw = 212 / dist.bins.length;
            const h = (bin.count / maxCount) * 54;
            const x = 4 + i * bw;
            const y = 60 - h;
            return (
              <g key={i}>
                <rect
                  x={x + 1}
                  y={y}
                  width={Math.max(2, bw - 2)}
                  height={Math.max(1, h)}
                  fill={barFill}
                  opacity={bin.count > 0 ? 0.85 : 0.15}
                  rx={1}
                >
                  <title>
                    [{(bin.start * scale).toFixed(decimals)}, {(bin.end * scale).toFixed(decimals)}] {unit}: {bin.count} agents
                  </title>
                </rect>
              </g>
            );
          })}
          <line x1={4} y1={61} x2={216} y2={61} stroke="#1E293B" strokeWidth={1} />
          <text x={4} y={72} textAnchor="start" className="fill-slate-400 text-[8px] font-mono">
            {(dist.min * scale).toFixed(decimals)}
          </text>
          <text x={110} y={72} textAnchor="middle" className="fill-slate-500 text-[8px] font-mono">
            med {(dist.median * scale).toFixed(decimals)}
          </text>
          <text x={216} y={72} textAnchor="end" className="fill-slate-400 text-[8px] font-mono">
            {(dist.max * scale).toFixed(decimals)}
          </text>
        </svg>
      )}
    </div>
  );
}

export function PopulationAtlasTab({
  checkpoints,
  initialCompareAnimalId,
  onRequestLivePayload,
  onRequestCheckpointPayload,
  onInspectAnimal,
  onCloseModal,
  onDownloadBlob,
}: PopulationAtlasTabProps) {
  const [sourceChoice, setSourceChoice] = useState<string>('live');
  const [loading, setLoading] = useState(false);
  const [payload, setPayload] = useState<ISnapshotPayload | null>(null);
  const [report, setReport] = useState<PopulationAnalyticsReport | null>(null);
  const [projection, setProjection] = useState<'xy' | 'xz' | 'yz'>('xy');
  const [animalIdA, setAnimalIdA] = useState<number>(initialCompareAnimalId ?? 1);
  const [animalIdB, setAnimalIdB] = useState<number>(initialCompareAnimalId === 2 ? 1 : 2);

  const sortedCheckpoints = useMemo(
    () => checkpoints.slice().sort((a, b) => b.tick - a.tick),
    [checkpoints]
  );

  const captureAndAnalyze = async (choice = sourceChoice) => {
    setLoading(true);
    try {
      let snap: ISnapshotPayload | null = null;
      let label = 'Live Universe';
      if (choice === 'live') {
        snap = await onRequestLivePayload();
        if (snap) label = `Live Universe T${snap.tick}`;
      } else {
        snap = await onRequestCheckpointPayload(choice);
        const cp = checkpoints.find((c) => c.id === choice);
        if (snap) label = `Checkpoint T${snap.tick} (${cp?.label ?? choice})`;
      }
      if (!snap) return;

      setPayload(snap);
      const nextReport = analyzePopulation(snap, label);
      setReport(nextReport);

      const living = snap.animals.filter((a) => a.alive);
      if (living.length > 0) {
        const preferredA =
          initialCompareAnimalId && living.some((a) => a.id === initialCompareAnimalId)
            ? initialCompareAnimalId
            : living.some((a) => a.id === animalIdA)
              ? animalIdA
              : living[0].id;
        setAnimalIdA(preferredA);
        const preferredB =
          living.some((a) => a.id === animalIdB && a.id !== preferredA)
            ? animalIdB
            : living.find((a) => a.id !== preferredA)?.id ?? preferredA;
        setAnimalIdB(preferredB);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    captureAndAnalyze('live');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCompareAnimalId]);

  const livingAnimals = useMemo(
    () => (payload ? payload.animals.filter((a) => a.alive) : []),
    [payload]
  );

  const animalDiff = useMemo(() => {
    if (!payload || livingAnimals.length === 0) return null;
    const a = livingAnimals.find((x) => x.id === animalIdA) ?? livingAnimals[0];
    const b = livingAnimals.find((x) => x.id === animalIdB) ?? livingAnimals[Math.min(1, livingAnimals.length - 1)];
    if (!a || !b) return null;
    return compareAnimals(a, b);
  }, [animalIdA, animalIdB, livingAnimals, payload]);

  const axisIndices: [number, number, string, string] =
    projection === 'xy'
      ? [0, 1, 'R (Dim 0)', 'G (Dim 1)']
      : projection === 'xz'
        ? [0, 2, 'R (Dim 0)', 'B (Dim 2)']
        : [1, 2, 'G (Dim 1)', 'B (Dim 2)'];

  return (
    <div className="space-y-4">
      {/* Controls & Exports */}
      <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3.5 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="text-[11px] text-slate-400 block mb-1">Census Source</span>
            <select
              value={sourceChoice}
              onChange={(e) => {
                setSourceChoice(e.target.value);
                captureAndAnalyze(e.target.value);
              }}
              className="bg-[#111622] border border-[#1E293B] rounded px-2.5 py-1.5 text-xs text-slate-100"
            >
              <option value="live">Current Live Universe</option>
              {sortedCheckpoints.map((cp) => (
                <option key={cp.id} value={cp.id}>
                  T{cp.tick} — {cp.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            disabled={loading}
            onClick={() => captureAndAnalyze(sourceChoice)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-cyan-500 text-slate-950 rounded hover:bg-cyan-400 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Analyzing...' : 'Refresh Census'}</span>
          </button>
        </div>

        {report && payload && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onDownloadBlob(
                  exportPopulationCensusCsv(payload),
                  `population-census-${report.universeId}-T${report.tick}.csv`,
                  'text/csv'
                )
              }
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-200 bg-[#182032] border border-[#283548] rounded hover:border-cyan-500/40"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>Census CSV</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onDownloadBlob(
                  JSON.stringify({ report, animalDiff }, null, 2),
                  `population-atlas-${report.universeId}-T${report.tick}.json`,
                  'application/json'
                )
              }
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-200 bg-[#182032] border border-[#283548] rounded hover:border-cyan-500/40"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>Atlas JSON</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onDownloadBlob(
                  exportPopulationReportMarkdown(report, animalDiff),
                  `population-report-${report.universeId}-T${report.tick}.md`,
                  'text/markdown'
                )
              }
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-200 bg-[#182032] border border-[#283548] rounded hover:border-amber-500/40"
            >
              <FileText className="w-3.5 h-3.5 text-amber-400" />
              <span>Markdown</span>
            </button>
          </div>
        )}
      </div>

      {!report ? (
        <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-[#1E293B] rounded">
          Capture a census snapshot to inspect population distributions, SEU Gini inequality, SharedPlatonicSpaces, and animal-to-animal Bayesian divergence.
        </div>
      ) : (
        <>
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
              <div className="text-[11px] text-slate-400">Census Population</div>
              <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5 tabular-nums">
                {report.livingAnimals}{' '}
                <span className="text-xs font-normal text-slate-500">/ {report.totalAnimals} alive</span>
              </div>
              <div className="text-[10px] font-mono text-slate-500 mt-0.5">{report.sourceLabel}</div>
            </div>

            <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
              <div className="text-[11px] text-slate-400">SEU Energy Gini</div>
              <div className="text-lg font-mono font-semibold text-amber-300 mt-0.5 tabular-nums">
                {report.energyGini.toFixed(4)}
              </div>
              <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                Residual {report.energyConservationResidual.toExponential(1)} SEU
              </div>
            </div>

            <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
              <div className="text-[11px] text-slate-400">Mean Predictivity</div>
              <div className="text-lg font-mono font-semibold text-cyan-300 mt-0.5 tabular-nums">
                {(report.predictivity.mean * 100).toFixed(1)}%
              </div>
              <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                IQR {(report.predictivity.p25 * 100).toFixed(1)}% – {(report.predictivity.p75 * 100).toFixed(1)}%
              </div>
            </div>

            <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
              <div className="text-[11px] text-slate-400">Platonic Manifold Spread</div>
              <div className="text-lg font-mono font-semibold text-emerald-300 mt-0.5 tabular-nums">
                {report.platonicAtlas.meanSpreadFromCentroid.toFixed(3)}
              </div>
              <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                {report.platonicAtlas.totalContributions.toLocaleString()} collective updates
              </div>
            </div>
          </div>

          {/* 3 Population Distribution Histograms */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <HistogramCard
              title="Predictive Quality Distribution"
              unit="%"
              dist={report.predictivity}
              accentClass="text-cyan-300"
              barFill="#06B6D4"
              scale={100}
              decimals={1}
            />
            <HistogramCard
              title="Free-Energy Surprise Distribution"
              unit="bits"
              dist={report.surpriseBits}
              accentClass="text-amber-300"
              barFill="#F59E0B"
              decimals={3}
            />
            <HistogramCard
              title="Simulated Energy Distribution"
              unit="SEU"
              dist={report.energySEU}
              accentClass="text-emerald-300"
              barFill="#10B981"
              decimals={1}
            />
          </div>

          {/* Tape Topology Performance Breakdown */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <BarChart3 className="w-3.5 h-3.5 text-cyan-400" />
              <span>Tape Topology Performance Comparison (Linear vs Circular vs Möbius)</span>
            </div>
            <div className="overflow-x-auto border border-[#1E293B] rounded">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#0B0E17] text-slate-400 border-b border-[#1E293B]">
                  <tr>
                    <th className="py-2 px-3 font-medium">Topology</th>
                    <th className="py-2 px-3 font-medium text-right">Living Agents</th>
                    <th className="py-2 px-3 font-medium text-right">Share</th>
                    <th className="py-2 px-3 font-medium text-right">Mean Predictivity</th>
                    <th className="py-2 px-3 font-medium text-right">Mean Surprise</th>
                    <th className="py-2 px-3 font-medium text-right">Mean SEU</th>
                    <th className="py-2 px-3 font-medium text-right">Mean Beta KL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B] font-mono tabular-nums">
                  {report.topologyStats.map((row) => (
                    <tr key={row.topology} className="hover:bg-[#182032]/50">
                      <td className="py-2 px-3 capitalize text-slate-200 font-semibold">{row.topology}</td>
                      <td className="py-2 px-3 text-right text-slate-300">{row.count}</td>
                      <td className="py-2 px-3 text-right text-slate-400">{(row.share * 100).toFixed(1)}%</td>
                      <td className="py-2 px-3 text-right text-cyan-300">
                        {(row.meanPredictivity * 100).toFixed(2)}%
                      </td>
                      <td className="py-2 px-3 text-right text-amber-300">
                        {row.meanSurpriseBits.toFixed(4)} b
                      </td>
                      <td className="py-2 px-3 text-right text-emerald-300">
                        {row.meanEnergySEU.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-300">
                        {row.meanKlBits.toFixed(4)} b
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* SharedPlatonicSpaces 2D Projection + Global Order-4 Context Matrix */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-slate-200">
                    SharedPlatonicSpaces Manifold Projection
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Learned word coordinates colored by actual RGB manifold position (size ∝ observations)
                  </p>
                </div>
                <div className="flex items-center bg-[#111622] border border-[#1E293B] rounded p-0.5 gap-0.5">
                  {(['xy', 'xz', 'yz'] as const).map((plane) => (
                    <button
                      key={plane}
                      type="button"
                      onClick={() => setProjection(plane)}
                      className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded ${
                        projection === plane
                          ? 'bg-[#182032] text-cyan-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {plane}
                    </button>
                  ))}
                </div>
              </div>

              <svg viewBox="0 0 320 200" className="w-full h-48 block bg-[#07090E] rounded border border-[#1E293B]">
                {[0.25, 0.5, 0.75].map((g) => (
                  <g key={g}>
                    <line x1={28 + g * 276} y1={14} x2={28 + g * 276} y2={176} stroke="#1E293B" strokeWidth={0.75} />
                    <line x1={28} y1={176 - g * 162} x2={304} y2={176 - g * 162} stroke="#1E293B" strokeWidth={0.75} />
                  </g>
                ))}
                {/* Centroid crosshair */}
                <circle
                  cx={28 + report.platonicAtlas.centroid[axisIndices[0]] * 276}
                  cy={176 - report.platonicAtlas.centroid[axisIndices[1]] * 162}
                  r={4}
                  fill="none"
                  stroke="#94A3B8"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
                {report.platonicAtlas.points.map((pt) => {
                  const x = 28 + pt.coords[axisIndices[0]] * 276;
                  const y = 176 - pt.coords[axisIndices[1]] * 162;
                  const r = Math.min(11, 3.2 + Math.log2(1 + pt.observations) * 1.15);
                  const fill = `rgb(${Math.round(pt.coords[0] * 255)}, ${Math.round(
                    pt.coords[1] * 255
                  )}, ${Math.round(pt.coords[2] * 255)})`;
                  return (
                    <g key={pt.wordIndex}>
                      <circle cx={x} cy={y} r={r} fill={fill} stroke="#E2E8F0" strokeWidth={0.8} opacity={0.9}>
                        <title>
                          Word #{pt.wordIndex}: ({pt.coords.map((c) => c.toFixed(2)).join(', ')}) · {pt.observations} obs
                        </title>
                      </circle>
                      <text
                        x={x}
                        y={y - r - 2}
                        textAnchor="middle"
                        className="fill-slate-400 text-[8px] font-mono"
                      >
                        w{pt.wordIndex}
                      </text>
                    </g>
                  );
                })}
                <text x={166} y={194} textAnchor="middle" className="fill-slate-400 text-[9px] font-mono">
                  {axisIndices[2]} [0..1]
                </text>
                <text
                  x={10}
                  y={96}
                  textAnchor="middle"
                  transform="rotate(-90 10 96)"
                  className="fill-slate-400 text-[9px] font-mono"
                >
                  {axisIndices[3]}
                </text>
              </svg>
            </div>

            {/* Global Order-4 Conditional Probability Matrix */}
            <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3.5 space-y-2.5">
              <div>
                <h3 className="text-xs font-semibold text-slate-200">
                  GlobalProbabilities — Order-{report.platonicAtlas.contextOrder} P(1 | context)
                </h3>
                <p className="text-[10px] text-slate-400">
                  Collective conditional posteriors aggregated across all Bayesian animals
                </p>
              </div>
              <div className="grid grid-cols-4 gap-1.5 font-mono tabular-nums">
                {report.platonicAtlas.globalContextProbs.map((ctx) => {
                  const pct = Math.round(ctx.probOne * 100);
                  const tint =
                    ctx.probOne >= 0.55
                      ? 'border-cyan-500/45 bg-cyan-500/10 text-cyan-200'
                      : ctx.probOne <= 0.45
                        ? 'border-amber-500/45 bg-amber-500/10 text-amber-200'
                        : 'border-[#1E293B] bg-[#111622] text-slate-300';
                  return (
                    <div
                      key={ctx.contextIndex}
                      title={`Context ${ctx.contextBits}: c0=${ctx.count0.toFixed(1)}, c1=${ctx.count1.toFixed(1)}, H=${ctx.binaryEntropyBits.toFixed(3)} bits`}
                      className={`rounded border px-2 py-1.5 ${tint}`}
                    >
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-slate-400">{ctx.contextBits}</span>
                        <span className="font-semibold">{pct}%</span>
                      </div>
                      <div className="text-[9px] text-slate-500 mt-0.5">
                        H={ctx.binaryEntropyBits.toFixed(2)}b · n={Math.round(ctx.total)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Animal-to-Animal Bayesian Comparator */}
          <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <GitCompareArrows className="w-4 h-4 text-cyan-400" />
                <div>
                  <h3 className="text-xs font-semibold text-slate-200">
                    Animal-to-Animal Bayesian Diff
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Exact symmetric Beta KL divergence across order-3 context posteriors, tape L1, and Platonic coordinates
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={animalIdA}
                  onChange={(e) => setAnimalIdA(Number(e.target.value))}
                  aria-label="Select Animal A"
                  className="bg-[#111622] border border-cyan-500/40 rounded px-2 py-1 text-xs font-mono text-cyan-200"
                >
                  {livingAnimals.slice(0, 200).map((a) => (
                    <option key={a.id} value={a.id}>
                      A: #{a.id} ({a.machines[0]?.tape.topology ?? 'linear'}, Gen {a.generation})
                    </option>
                  ))}
                </select>
                <span className="text-slate-500 font-mono">vs</span>
                <select
                  value={animalIdB}
                  onChange={(e) => setAnimalIdB(Number(e.target.value))}
                  aria-label="Select Animal B"
                  className="bg-[#111622] border border-amber-500/40 rounded px-2 py-1 text-xs font-mono text-amber-200"
                >
                  {livingAnimals.slice(0, 200).map((a) => (
                    <option key={a.id} value={a.id}>
                      B: #{a.id} ({a.machines[0]?.tape.topology ?? 'linear'}, Gen {a.generation})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {animalDiff && (
              <>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs font-mono tabular-nums">
                  <div className="bg-[#111622] border border-[#1E293B] rounded p-2">
                    <div className="text-[10px] font-sans text-slate-400">Mean Sym Beta KL</div>
                    <div className="text-sm font-semibold text-cyan-300 mt-0.5">
                      {animalDiff.meanSymmetricKlBits.toFixed(4)} b
                    </div>
                  </div>
                  <div className="bg-[#111622] border border-[#1E293B] rounded p-2">
                    <div className="text-[10px] font-sans text-slate-400">Tape Prob L1</div>
                    <div className="text-sm font-semibold text-slate-100 mt-0.5">
                      {animalDiff.tapeProbabilityL1.toFixed(4)}
                    </div>
                  </div>
                  <div className="bg-[#111622] border border-[#1E293B] rounded p-2">
                    <div className="text-[10px] font-sans text-slate-400">Platonic Dist L2</div>
                    <div className="text-sm font-semibold text-emerald-300 mt-0.5">
                      {animalDiff.semanticDistanceL2.toFixed(4)}
                    </div>
                  </div>
                  <div className="bg-[#111622] border border-[#1E293B] rounded p-2">
                    <div className="text-[10px] font-sans text-slate-400">Δ SEU (A - B)</div>
                    <div className="text-sm font-semibold text-amber-300 mt-0.5">
                      {animalDiff.energyDeltaSEU >= 0 ? '+' : ''}
                      {animalDiff.energyDeltaSEU.toFixed(2)}
                    </div>
                  </div>
                  <div className="bg-[#111622] border border-[#1E293B] rounded p-2">
                    <div className="text-[10px] font-sans text-slate-400">Kinship</div>
                    <div className="text-xs font-semibold text-slate-200 mt-1 capitalize">
                      {animalDiff.kinship.replace('-', ' ')}
                    </div>
                  </div>
                </div>

                {/* Per-Context Order-3 Beta Posterior Comparison */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
                  {animalDiff.contextRows.map((row) => (
                    <div
                      key={row.contextMask}
                      className="bg-[#111622] border border-[#1E293B] rounded p-2 space-y-1 text-[10px]"
                    >
                      <div className="flex justify-between">
                        <span className="text-slate-300 font-semibold">ctx {row.contextBits}</span>
                        <span className="text-slate-400">KL={row.symmetricKlBits.toFixed(3)}b</span>
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-cyan-400 w-4">A</span>
                          <div className="flex-1 h-1.5 bg-[#07090E] rounded overflow-hidden">
                            <div
                              className="h-full bg-cyan-400"
                              style={{ width: `${Math.round(row.meanA * 100)}%` }}
                            />
                          </div>
                          <span className="text-slate-300 w-7 text-right">{row.meanA.toFixed(2)}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-amber-400 w-4">B</span>
                          <div className="flex-1 h-1.5 bg-[#07090E] rounded overflow-hidden">
                            <div
                              className="h-full bg-amber-400"
                              style={{ width: `${Math.round(row.meanB * 100)}%` }}
                            />
                          </div>
                          <span className="text-slate-300 w-7 text-right">{row.meanB.toFixed(2)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onInspectAnimal(animalDiff.animalIdA);
                      onCloseModal();
                    }}
                    className="px-2.5 py-1 text-[11px] font-mono text-cyan-300 bg-cyan-500/10 border border-cyan-500/35 rounded hover:bg-cyan-500/20"
                  >
                    Inspect Animal #{animalDiff.animalIdA}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onInspectAnimal(animalDiff.animalIdB);
                      onCloseModal();
                    }}
                    className="px-2.5 py-1 text-[11px] font-mono text-amber-300 bg-amber-500/10 border border-amber-500/35 rounded hover:bg-amber-500/20"
                  >
                    Inspect Animal #{animalDiff.animalIdB}
                  </button>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
