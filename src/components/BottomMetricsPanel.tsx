import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Circle, Download, Square, Trash2 } from 'lucide-react';
import type {
  AuditLogEntry,
  LiveMetricsSnapshot,
} from '../contracts/scientificContracts';

interface BottomMetricsPanelProps {
  metrics: LiveMetricsSnapshot | null;
  measuredFps: number;
  ipcLatencyMs: number;
  memoryUsedMB: number | null;
  auditEntries: AuditLogEntry[];
  telemetryRecording: boolean;
  telemetrySampleCount: number;
  onToggleTelemetryRecording: () => void;
  onExportTelemetryCsv: () => void;
  onExportTelemetryJson: () => void;
  onClearTelemetry: () => void;
}

interface TelemetryPoint {
  tick: number;
  predictivity: number;
  surprise: number;
  tickMs: number;
  energySEU: number;
}

function MiniSparkline({
  label,
  values,
  color,
  latestText,
  minOverride,
  maxOverride,
}: {
  label: string;
  values: number[];
  color: string;
  latestText: string;
  minOverride?: number;
  maxOverride?: number;
}) {
  const w = 152;
  const h = 34;
  const minVal = minOverride ?? (values.length > 0 ? Math.min(...values) : 0);
  const maxVal = maxOverride ?? (values.length > 0 ? Math.max(...values) : 1);
  const span = Math.max(1e-4, maxVal - minVal);

  const pts =
    values.length > 1
      ? values
          .map((v, i) => {
            const x = (i / (values.length - 1)) * w;
            const y = h - 3 - ((Math.max(minVal, Math.min(maxVal, v)) - minVal) / span) * (h - 6);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ')
      : `0,${h / 2} ${w},${h / 2}`;

  return (
    <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-2">
      <div className="flex items-center justify-between text-[10px] mb-1">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono tabular-nums text-slate-200">{latestText}</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-8 overflow-visible">
        <line x1={0} y1={h - 2} x2={w} y2={h - 2} stroke="#1E293B" strokeWidth={1} />
        <polyline
          fill="none"
          stroke={color}
          strokeWidth={1.6}
          strokeLinejoin="round"
          strokeLinecap="round"
          points={pts}
        />
      </svg>
    </div>
  );
}

export function BottomMetricsPanel({
  metrics,
  measuredFps,
  ipcLatencyMs,
  memoryUsedMB,
  auditEntries,
  telemetryRecording,
  telemetrySampleCount,
  onToggleTelemetryRecording,
  onExportTelemetryCsv,
  onExportTelemetryJson,
  onClearTelemetry,
}: BottomMetricsPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [history, setHistory] = useState<TelemetryPoint[]>([]);
  const lastRecordedTickRef = useRef<number>(-1);

  useEffect(() => {
    if (!metrics) return;
    if (metrics.tick === lastRecordedTickRef.current) return;
    if (metrics.tick < lastRecordedTickRef.current) {
      // Universe reset or restored to earlier tick
      lastRecordedTickRef.current = metrics.tick;
      setHistory([
        {
          tick: metrics.tick,
          predictivity: metrics.meanPredictiveQuality,
          surprise: metrics.meanFreeEnergySurpriseBits,
          tickMs: metrics.tickDurationMs,
          energySEU: metrics.simulatedEnergyActiveSEU,
        },
      ]);
      return;
    }

    lastRecordedTickRef.current = metrics.tick;
    setHistory((prev) => {
      const next = prev.concat({
        tick: metrics.tick,
        predictivity: metrics.meanPredictiveQuality,
        surprise: metrics.meanFreeEnergySurpriseBits,
        tickMs: metrics.tickDurationMs,
        energySEU: metrics.simulatedEnergyActiveSEU,
      });
      return next.length > 64 ? next.slice(next.length - 64) : next;
    });
  }, [metrics]);

  const isHeadless = metrics?.executionMode === 'headless';

  const items: Array<{ label: string; value: string; unit?: string; accent?: string }> = [
    {
      label: 'Render FPS',
      value: isHeadless ? 'OFF' : measuredFps.toFixed(1),
      unit: isHeadless ? 'Headless' : 'fps',
      accent: isHeadless ? 'text-amber-300' : 'text-cyan-300',
    },
    {
      label: 'Sim Throughput',
      value: metrics ? metrics.ticksPerSecond.toFixed(1) : '0.0',
      unit: 'ticks/s',
    },
    {
      label: 'Bayesian Updates',
      value: metrics ? Math.round(metrics.bayesianUpdatesPerSecond).toLocaleString() : '0',
      unit: 'upd/s',
    },
    {
      label: 'Tick Time',
      value: metrics ? metrics.tickDurationMs.toFixed(2) : '0.00',
      unit: 'ms',
    },
    {
      label: 'Worker Latency',
      value: ipcLatencyMs.toFixed(2),
      unit: 'ms',
    },
    {
      label: 'Host Heap',
      value: memoryUsedMB !== null ? memoryUsedMB.toFixed(1) : 'N/A',
      unit: memoryUsedMB !== null ? 'MB' : '',
    },
    {
      label: 'Sim Energy Used',
      value: metrics ? metrics.simulatedEnergyConsumedSEU.toFixed(1) : '0.0',
      unit: 'SEU',
      accent: 'text-amber-300',
    },
    {
      label: 'Mean Predictivity',
      value: metrics ? `${(metrics.meanPredictiveQuality * 100).toFixed(1)}%` : '0.0%',
      accent: 'text-emerald-400',
    },
    {
      label: 'Active Pop',
      value: metrics ? `${metrics.activePopulation}/${metrics.totalPopulation}` : '0/0',
    },
    {
      label: 'Waves / Vortices',
      value: metrics ? `${metrics.activeWaveCount}/${metrics.activeVortexCount}` : '0/0',
      accent: 'text-cyan-300',
    },
    {
      label: 'Comm Events',
      value: metrics ? metrics.communicationEventsCount.toLocaleString() : '0',
    },
  ];

  return (
    <footer className="shrink-0 bg-[#0B0E17] border-t border-[#1E293B]">
      {/* Primary Measured Metrics Strip */}
      <div className="px-3 py-2 flex items-center justify-between gap-3 overflow-x-auto">
        <div className="flex items-center gap-5 shrink-0">
          {items.map((item) => (
            <div key={item.label} className="shrink-0">
              <div className="text-[10px] text-slate-400 leading-none mb-1">{item.label}</div>
              <div
                className={`text-xs font-mono font-semibold tabular-nums leading-none ${
                  item.accent ?? 'text-slate-100'
                }`}
              >
                {item.value}
                {item.unit && (
                  <span className="text-[10px] font-normal text-slate-500 ml-1">{item.unit}</span>
                )}
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1 px-2 py-1 text-[11px] text-slate-400 hover:text-slate-200 bg-[#111622] border border-[#1E293B] rounded whitespace-nowrap shrink-0"
        >
          <span>Oscilloscope & Audit</span>
          {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Expandable Subsystem Timing + Live Telemetry Sparklines + Scientific Audit Log */}
      {expanded && (
        <div className="border-t border-[#1E293B] bg-[#111622] px-4 py-3 grid grid-cols-1 lg:grid-cols-12 gap-4 max-h-56 overflow-y-auto">
          <div className="lg:col-span-3 space-y-1.5 text-[11px] font-mono tabular-nums">
            <div className="text-xs font-sans font-semibold text-slate-200">
              Last Tick Subsystem Timing
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Physics ({metrics?.physicsBackend})</span>
              <span className="text-slate-200">{(metrics?.physicsDurationMs ?? 0).toFixed(3)} ms</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Bayesian + WASM</span>
              <span className="text-slate-200">{(metrics?.bayesianDurationMs ?? 0).toFixed(3)} ms</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Spectral Optics</span>
              <span className="text-slate-200">{(metrics?.opticsDurationMs ?? 0).toFixed(3)} ms</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Wave & Field Solver</span>
              <span className="text-slate-200">{(metrics?.waveFieldDurationMs ?? 0).toFixed(3)} ms</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Compute Runtime</span>
              <span className="text-cyan-300 truncate max-w-[135px]">
                {metrics?.activeComputeRuntime ?? 'WASM Binary'}
              </span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>SEU Conservation Residual</span>
              <span className="text-emerald-400">
                {(metrics?.energyConservationResidual ?? 0).toExponential(2)} SEU
              </span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Lineage / Knowledge</span>
              <span className="text-slate-200">
                Gen {metrics?.maxGeneration ?? 1} ({metrics?.birthsTotal ?? 0}) ·{' '}
                {(metrics?.globalKnowledgeContributions ?? 0).toLocaleString()}
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-200">
                Live Telemetry Oscilloscope ({history.length} ticks)
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onToggleTelemetryRecording}
                  title={telemetryRecording ? 'Stop recording tick dataset' : 'Start recording live tick dataset'}
                  className={`flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono rounded border transition-colors ${
                    telemetryRecording
                      ? 'bg-rose-500/15 border-rose-500/45 text-rose-300'
                      : 'bg-[#0B0E17] border-[#1E293B] text-slate-300 hover:border-cyan-500/40'
                  }`}
                >
                  {telemetryRecording ? (
                    <Square className="w-2.5 h-2.5 fill-current" />
                  ) : (
                    <Circle className="w-2.5 h-2.5 text-rose-400 fill-current" />
                  )}
                  <span>
                    {telemetryRecording ? `REC (${telemetrySampleCount})` : `Rec (${telemetrySampleCount})`}
                  </span>
                </button>
                {telemetrySampleCount > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={onExportTelemetryCsv}
                      title="Export recorded dataset as CSV"
                      className="flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono text-cyan-300 bg-[#0B0E17] border border-[#1E293B] hover:border-cyan-500/40 rounded"
                    >
                      <Download className="w-2.5 h-2.5" />
                      <span>CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={onExportTelemetryJson}
                      title="Export recorded dataset as JSON"
                      className="flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono text-slate-300 bg-[#0B0E17] border border-[#1E293B] hover:border-cyan-500/40 rounded"
                    >
                      <Download className="w-2.5 h-2.5" />
                      <span>JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={onClearTelemetry}
                      title="Clear recorded telemetry buffer"
                      className="p-0.5 text-slate-500 hover:text-rose-400 bg-[#0B0E17] border border-[#1E293B] rounded"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <MiniSparkline
                label="Mean Predictivity"
                values={history.map((p) => p.predictivity)}
                color="#10B981"
                latestText={`${((metrics?.meanPredictiveQuality ?? 0) * 100).toFixed(1)}%`}
                minOverride={0}
                maxOverride={1}
              />
              <MiniSparkline
                label="Free Energy Surprise"
                values={history.map((p) => p.surprise)}
                color="#06B6D4"
                latestText={`${(metrics?.meanFreeEnergySurpriseBits ?? 0).toFixed(2)} b`}
                minOverride={0}
              />
              <MiniSparkline
                label="Tick Latency"
                values={history.map((p) => p.tickMs)}
                color="#F59E0B"
                latestText={`${(metrics?.tickDurationMs ?? 0).toFixed(2)} ms`}
                minOverride={0}
              />
              <MiniSparkline
                label="Active Energy (SEU)"
                values={history.map((p) => p.energySEU)}
                color="#A78BFA"
                latestText={`${(metrics?.simulatedEnergyActiveSEU ?? 0).toFixed(0)} SEU`}
              />
            </div>
          </div>

          <div className="lg:col-span-4 space-y-1.5">
            <div className="text-xs font-semibold text-slate-200">
              Scientific & Adaptation Audit Log ({auditEntries.length})
            </div>
            <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-2 max-h-36 overflow-y-auto space-y-1">
              {auditEntries.length === 0 ? (
                <div className="text-[11px] text-slate-500">No audit entries recorded yet.</div>
              ) : (
                auditEntries
                  .slice()
                  .reverse()
                  .map((e, idx) => (
                    <div
                      key={`${e.timestampMs}-${idx}`}
                      className="text-[11px] font-mono flex items-start gap-2 text-slate-300"
                    >
                      <span className="text-slate-500 shrink-0">T{e.tick}</span>
                      <span
                        className={`shrink-0 ${
                          e.affectsScientificDeterminism ? 'text-amber-400' : 'text-cyan-400'
                        }`}
                      >
                        [{e.category}]
                      </span>
                      <span className="font-sans text-slate-300">{e.message}</span>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}
    </footer>
  );
}
