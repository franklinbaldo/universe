import { useEffect, useMemo, useState } from 'react';
import { Download, FileText, Network, RefreshCw } from 'lucide-react';
import type {
  CheckpointSummary,
  ISnapshotPayload,
  NetworkMarketReport,
} from '../contracts/scientificContracts';
import {
  analyzeNetworkAndMarket,
  exportCommunicationEdgesCsv,
  exportNetworkMarketMarkdown,
} from '../experiment/NetworkMarketAnalyzer';

interface NetworkMarketTabProps {
  checkpoints: CheckpointSummary[];
  onRequestLivePayload: () => Promise<ISnapshotPayload | null>;
  onRequestCheckpointPayload: (checkpointId: string) => Promise<ISnapshotPayload | null>;
  onInspectAnimal: (animalId: number) => void;
  onCloseModal: () => void;
  onDownloadBlob: (content: string, filename: string, mime: string) => void;
}

export function NetworkMarketTab({
  checkpoints,
  onRequestLivePayload,
  onRequestCheckpointPayload,
  onInspectAnimal,
  onCloseModal,
  onDownloadBlob,
}: NetworkMarketTabProps) {
  const [sourceChoice, setSourceChoice] = useState<string>('live');
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<NetworkMarketReport | null>(null);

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
      setReport(analyzeNetworkAndMarket(snap, label));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    captureAndAnalyze('live');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nodePosMap = useMemo(() => {
    if (!report) return new Map<number, { sx: number; sy: number }>();
    const map = new Map<number, { sx: number; sy: number }>();
    const halfW = Math.max(1, report.chamberWidth * 0.5);
    const halfD = Math.max(1, report.chamberDepth * 0.5);
    for (const node of report.spatialNodes) {
      const nx = Math.max(-1, Math.min(1, node.x / halfW));
      const nz = Math.max(-1, Math.min(1, node.z / halfD));
      map.set(node.animalId, {
        sx: 26 + ((nx + 1) * 0.5) * 328,
        sy: 18 + ((nz + 1) * 0.5) * 184,
      });
    }
    return map;
  }, [report]);

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3.5 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="text-[11px] text-slate-400 block mb-1">Network Snapshot Source</span>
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
            <span>{loading ? 'Analyzing...' : 'Refresh Graph'}</span>
          </button>
        </div>

        {report && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onDownloadBlob(
                  exportCommunicationEdgesCsv(report),
                  `comm-edges-${report.universeId}-T${report.tick}.csv`,
                  'text/csv'
                )
              }
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-200 bg-[#182032] border border-[#283548] rounded hover:border-cyan-500/40"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>Edges CSV</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onDownloadBlob(
                  JSON.stringify(report, null, 2),
                  `network-market-${report.universeId}-T${report.tick}.json`,
                  'application/json'
                )
              }
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-200 bg-[#182032] border border-[#283548] rounded hover:border-cyan-500/40"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              <span>Network JSON</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onDownloadBlob(
                  exportNetworkMarketMarkdown(report),
                  `network-market-${report.universeId}-T${report.tick}.md`,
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
          Capture a universe snapshot to analyze inter-animal communication topology and internal organ information market clearing.
        </div>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
              <div className="text-[11px] text-slate-400">Communication Edges</div>
              <div className="text-lg font-mono font-semibold text-cyan-300 mt-0.5 tabular-nums">
                {report.edgeCount}{' '}
                <span className="text-xs font-normal text-slate-500">
                  ({(report.graphDensity * 100).toFixed(1)}% dens)
                </span>
              </div>
              <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                {report.contactEdgeCount} contact · {report.broadcastEdgeCount} broadcast
              </div>
            </div>

            <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
              <div className="text-[11px] text-slate-400">Connected Clusters</div>
              <div className="text-lg font-mono font-semibold text-slate-100 mt-0.5 tabular-nums">
                {report.connectedComponentCount}{' '}
                <span className="text-xs font-normal text-slate-500">
                  (max {report.largestComponentSize})
                </span>
              </div>
              <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                Mean deg {report.meanDegree.toFixed(2)} · Clust {report.clusteringCoefficient.toFixed(3)}
              </div>
            </div>

            <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
              <div className="text-[11px] text-slate-400">Inter-Agent Information</div>
              <div className="text-lg font-mono font-semibold text-emerald-300 mt-0.5 tabular-nums">
                {report.totalBitsExchanged.toLocaleString()}{' '}
                <span className="text-xs font-normal text-slate-500">bits</span>
              </div>
              <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                {report.totalCommEvents} exchanges · Δsem {report.meanSemanticDistance.toFixed(3)}
              </div>
            </div>

            <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3">
              <div className="text-[11px] text-slate-400">Market VWAP Clearing</div>
              <div className="text-lg font-mono font-semibold text-amber-300 mt-0.5 tabular-nums">
                {report.vwapClearingPriceSEU.toFixed(4)}{' '}
                <span className="text-xs font-normal text-slate-500">SEU/b</span>
              </div>
              <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                {report.totalMarketTrades} trades · {report.totalMarketVolumeSEU.toFixed(3)} SEU
              </div>
            </div>
          </div>

          {/* Spatial Communication Graph + Organ Market Flows */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Network className="w-3.5 h-3.5 text-cyan-400" />
                  <h3 className="text-xs font-semibold text-slate-200">
                    Spatial Communication Graph (Top-Down X-Z)
                  </h3>
                </div>
                <div className="flex items-center gap-2.5 text-[10px] font-mono">
                  <span className="text-cyan-300">— Broadcast</span>
                  <span className="text-amber-300">— Contact</span>
                </div>
              </div>

              <svg
                viewBox="0 0 380 220"
                className="w-full h-52 block bg-[#07090E] rounded border border-[#1E293B]"
              >
                <rect x={22} y={14} width={336} height={192} fill="none" stroke="#1E293B" strokeWidth={1} />
                <line x1={190} y1={14} x2={190} y2={206} stroke="#1E293B" strokeWidth={0.6} strokeDasharray="3 3" />
                <line x1={22} y1={110} x2={358} y2={110} stroke="#1E293B" strokeWidth={0.6} strokeDasharray="3 3" />

                {report.edges.map((e, i) => {
                  const p1 = nodePosMap.get(e.fromAnimalId);
                  const p2 = nodePosMap.get(e.toAnimalId);
                  if (!p1 || !p2) return null;
                  const stroke = e.channel === 'collision-contact' ? '#F59E0B' : '#06B6D4';
                  return (
                    <line
                      key={i}
                      x1={p1.sx}
                      y1={p1.sy}
                      x2={p2.sx}
                      y2={p2.sy}
                      stroke={stroke}
                      strokeWidth={Math.min(2.6, 0.8 + Math.log2(1 + e.events) * 0.55)}
                      opacity={0.55}
                    >
                      <title>
                        #{e.fromAnimalId} ↔ #{e.toAnimalId} ({e.channel}): {e.totalBits}b in {e.events} events
                      </title>
                    </line>
                  );
                })}

                {report.spatialNodes.map((n) => {
                  const pos = nodePosMap.get(n.animalId);
                  if (!pos) return null;
                  const r = Math.min(7.5, 2.5 + Math.sqrt(n.degree) * 1.3);
                  const fill =
                    n.topology === 'mobius'
                      ? '#F59E0B'
                      : n.topology === 'circular'
                        ? '#06B6D4'
                        : '#94A3B8';
                  return (
                    <circle
                      key={n.animalId}
                      cx={pos.sx}
                      cy={pos.sy}
                      r={r}
                      fill={fill}
                      stroke="#07090E"
                      strokeWidth={0.8}
                      className="cursor-pointer"
                      onClick={() => {
                        onInspectAnimal(n.animalId);
                        onCloseModal();
                      }}
                    >
                      <title>
                        Animal #{n.animalId} ({n.topology}) · deg={n.degree} · {n.totalBits}b · pred={(n.predictiveQuality * 100).toFixed(1)}%
                      </title>
                    </circle>
                  );
                })}
              </svg>

              <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                <span>Click any node to inspect in 3D</span>
                <span>Nodes: Slate=Linear · Cyan=Circular · Amber=Möbius</span>
              </div>
            </div>

            {/* Organ-Pair Information Market Clearing Flows */}
            <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3.5 space-y-2.5 flex flex-col">
              <div>
                <h3 className="text-xs font-semibold text-slate-200">
                  Internal Organ Information Market Flows
                </h3>
                <p className="text-[10px] text-slate-400">
                  Aggregated marginal-utility information trades across all living animals (SEU/bit)
                </p>
              </div>

              {report.organFlows.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-xs text-slate-500 border border-dashed border-[#1E293B] rounded py-8">
                  No internal organ trades recorded in this snapshot yet. Advance a few ticks and refresh.
                </div>
              ) : (
                <div className="overflow-x-auto border border-[#1E293B] rounded">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#111622] text-slate-400 border-b border-[#1E293B]">
                      <tr>
                        <th className="py-1.5 px-2.5 font-medium">Seller → Buyer</th>
                        <th className="py-1.5 px-2.5 font-medium text-right">Trades</th>
                        <th className="py-1.5 px-2.5 font-medium text-right">Bits</th>
                        <th className="py-1.5 px-2.5 font-medium text-right">Total SEU</th>
                        <th className="py-1.5 px-2.5 font-medium text-right">Mean Price</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E293B] font-mono tabular-nums text-[11px]">
                      {report.organFlows.map((f) => (
                        <tr key={`${f.sellerOrganId}-${f.buyerOrganId}`} className="hover:bg-[#182032]/50">
                          <td className="py-1.5 px-2.5 text-slate-200">
                            {f.sellerOrganId} <span className="text-slate-500">→</span> {f.buyerOrganId}
                          </td>
                          <td className="py-1.5 px-2.5 text-right text-slate-300">{f.tradeCount}</td>
                          <td className="py-1.5 px-2.5 text-right text-cyan-300">{f.totalBits.toFixed(2)}</td>
                          <td className="py-1.5 px-2.5 text-right text-amber-300">{f.totalSEU.toFixed(4)}</td>
                          <td className="py-1.5 px-2.5 text-right text-emerald-300">
                            {f.meanClearingPriceSEU.toFixed(4)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 pt-1 text-[10px] font-mono tabular-nums">
                <div className="bg-[#111622] border border-[#1E293B] rounded px-2 py-1.5">
                  <span className="text-slate-500 block">Min Price</span>
                  <span className="text-slate-200">{report.minClearingPriceSEU.toFixed(4)} SEU/b</span>
                </div>
                <div className="bg-[#111622] border border-[#1E293B] rounded px-2 py-1.5">
                  <span className="text-slate-500 block">Median Price</span>
                  <span className="text-slate-200">{report.medianClearingPriceSEU.toFixed(4)} SEU/b</span>
                </div>
                <div className="bg-[#111622] border border-[#1E293B] rounded px-2 py-1.5">
                  <span className="text-slate-500 block">Max Price</span>
                  <span className="text-slate-200">{report.maxClearingPriceSEU.toFixed(4)} SEU/b</span>
                </div>
              </div>
            </div>
          </div>

          {/* Top Information Hubs Table */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-200">
              Top Inter-Animal Information Hubs (Click Agent ID to Inspect in 3D)
            </h3>
            <div className="overflow-x-auto border border-[#1E293B] rounded">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#0B0E17] text-slate-400 border-b border-[#1E293B]">
                  <tr>
                    <th className="py-2 px-3 font-medium">Agent</th>
                    <th className="py-2 px-3 font-medium">Topology</th>
                    <th className="py-2 px-3 font-medium text-right">Degree</th>
                    <th className="py-2 px-3 font-medium text-right">Events</th>
                    <th className="py-2 px-3 font-medium text-right">Bits Exchanged</th>
                    <th className="py-2 px-3 font-medium text-right">Predictivity</th>
                    <th className="py-2 px-3 font-medium text-right">Energy (SEU)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B] font-mono tabular-nums">
                  {report.topHubs.map((hub) => (
                    <tr key={hub.animalId} className="hover:bg-[#182032]/50">
                      <td className="py-1.5 px-3">
                        <button
                          type="button"
                          onClick={() => {
                            onInspectAnimal(hub.animalId);
                            onCloseModal();
                          }}
                          className="text-cyan-300 hover:underline font-semibold"
                        >
                          Animal #{hub.animalId}
                        </button>
                      </td>
                      <td className="py-1.5 px-3 capitalize text-slate-300">{hub.topology}</td>
                      <td className="py-1.5 px-3 text-right text-slate-200">{hub.degree}</td>
                      <td className="py-1.5 px-3 text-right text-slate-400">{hub.events}</td>
                      <td className="py-1.5 px-3 text-right text-emerald-300">{hub.totalBits} b</td>
                      <td className="py-1.5 px-3 text-right text-cyan-300">
                        {(hub.predictiveQuality * 100).toFixed(1)}%
                      </td>
                      <td className="py-1.5 px-3 text-right text-amber-300">{hub.energySEU.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
