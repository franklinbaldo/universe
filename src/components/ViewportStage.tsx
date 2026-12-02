import { useEffect, useRef, useState } from 'react';
import { Compass, Eye, Move3d, Orbit, RotateCcw, Square, Video } from 'lucide-react';
import type {
  ExecutionMode,
  IBayesianAnimalState,
  IPlatonicPoint,
  LiveMetricsSnapshot,
  ObservationMode,
  PhysicalLightSource,
} from '../contracts/scientificContracts';

interface ViewportStageProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  graphicsBackendLabel: string;
  contextLost: boolean;
  executionMode: ExecutionMode;
  observationMode: ObservationMode;
  cameraMode: 'orbit' | 'free';
  editMode: boolean;
  selectedAnimal: IBayesianAnimalState | null;
  lightSources: PhysicalLightSource[];
  platonicPoints: IPlatonicPoint[];
  semanticGroupSize: number;
  metrics: LiveMetricsSnapshot | null;
  onSetCameraMode: (mode: 'orbit' | 'free') => void;
  onResetCamera: () => void;
  onToggleEditMode: () => void;
  onSetObservationMode: (mode: ObservationMode) => void;
  onResumeVisualRendering: () => void;
  onNotify?: (message: string) => void;
}

const ANATOMY_POSITIONS: Record<string, { x: number; y: number }> = {
  'sensory-opt': { x: 110, y: 150 },
  'info-market': { x: 430, y: 95 },
  'semantic-org': { x: 430, y: 215 },
  'motor-org': { x: 610, y: 150 },
};

export function ViewportStage({
  canvasRef,
  graphicsBackendLabel,
  contextLost,
  executionMode,
  observationMode,
  cameraMode,
  editMode,
  selectedAnimal,
  lightSources,
  platonicPoints,
  semanticGroupSize,
  metrics,
  onSetCameraMode,
  onResetCamera,
  onToggleEditMode,
  onSetObservationMode,
  onResumeVisualRendering,
  onNotify,
}: ViewportStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [showPlatonicPanel, setShowPlatonicPanel] = useState(false);
  const [hoveredWord, setHoveredWord] = useState<IPlatonicPoint | null>(null);
  const [videoRecording, setVideoRecording] = useState(false);
  const [videoSeconds, setVideoSeconds] = useState(0);

  useEffect(() => {
    setHoveredNodeId(null);
  }, [selectedAnimal?.id, observationMode]);

  useEffect(() => {
    if (!videoRecording) return;
    const id = setInterval(() => setVideoSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [videoRecording]);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const handleToggleWebmRecording = () => {
    if (videoRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setVideoRecording(false);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      onNotify?.('WebM canvas capture is not supported in this browser.');
      return;
    }

    try {
      const stream = canvas.captureStream(30);
      const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
      const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recordedChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const chunks = recordedChunksRef.current;
        if (chunks.length > 0) {
          const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `bayesian-universe-T${metrics?.tick ?? 0}.webm`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          onNotify?.(`Saved 3D viewport capture (${(blob.size / 1024).toFixed(0)} KB WebM).`);
        }
        stream.getTracks().forEach((t) => t.stop());
      };

      mediaRecorderRef.current = recorder;
      setVideoSeconds(0);
      setVideoRecording(true);
      recorder.start(250);
      onNotify?.('Recording 3D viewport to WebM (30 fps)...');
    } catch (err) {
      setVideoRecording(false);
      onNotify?.(`WebM recording failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const isHeadless = executionMode === 'headless';

  const nodeCoords = new Map<string, { x: number; y: number }>();
  if (selectedAnimal) {
    let machineIdx = 0;
    for (const node of selectedAnimal.anatomyNodes) {
      if (ANATOMY_POSITIONS[node.id]) {
        nodeCoords.set(node.id, ANATOMY_POSITIONS[node.id]);
      } else {
        nodeCoords.set(node.id, {
          x: 270,
          y: machineIdx === 0 ? 95 : 215,
        });
        machineIdx++;
      }
    }
  }

  return (
    <main
      ref={containerRef}
      className="relative flex-1 min-w-0 h-full bg-[#07090E] overflow-hidden select-none"
    >
      <canvas
        ref={canvasRef}
        className={`w-full h-full block outline-none cursor-crosshair ${
          isHeadless ? 'opacity-10 pointer-events-none' : 'opacity-100'
        }`}
      />

      {/* Top-left Discreet Laboratory HUD */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2 pointer-events-auto">
        <div className="bg-[#0B0E17]/85 backdrop-blur-sm border border-[#1E293B] rounded px-2.5 py-1 text-[11px] font-mono text-slate-300 flex items-center gap-2">
          <span>{graphicsBackendLabel}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="capitalize text-cyan-300">{observationMode} view</span>
        </div>

        {!isHeadless && (
          <div className="bg-[#0B0E17]/85 backdrop-blur-sm border border-[#1E293B] rounded p-0.5 flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => onSetCameraMode('orbit')}
              className={`px-2 py-1 text-[11px] rounded transition-colors ${
                cameraMode === 'orbit'
                  ? 'bg-[#182032] text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Orbit
            </button>
            <button
              type="button"
              onClick={() => onSetCameraMode('free')}
              title="Free camera (WASD + drag)"
              className={`px-2 py-1 text-[11px] rounded transition-colors flex items-center gap-1 ${
                cameraMode === 'free'
                  ? 'bg-[#182032] text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Compass className="w-3 h-3" />
              <span>Free</span>
            </button>
            <button
              type="button"
              onClick={onResetCamera}
              title="Reset Camera"
              className="p-1 text-slate-400 hover:text-slate-200 rounded"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {!isHeadless && (
          <button
            type="button"
            onClick={() => setShowPlatonicPanel((v) => !v)}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] rounded border backdrop-blur-sm transition-colors ${
              showPlatonicPanel
                ? 'bg-[#182032] border-cyan-500/50 text-cyan-300'
                : 'bg-[#0B0E17]/85 border-[#1E293B] text-slate-300 hover:text-white'
            }`}
          >
            <Orbit className="w-3.5 h-3.5" />
            <span>Platonic Space ({platonicPoints.length})</span>
          </button>
        )}

        {!isHeadless && (
          <button
            type="button"
            onClick={onToggleEditMode}
            title="Toggle 3D Position Gizmos for dragging obstacles & scientific light emitters"
            className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] rounded border backdrop-blur-sm transition-colors ${
              editMode
                ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                : 'bg-[#0B0E17]/85 border-[#1E293B] text-slate-300 hover:text-white'
            }`}
          >
            <Move3d className="w-3.5 h-3.5" />
            <span>{editMode ? '3D Edit Active' : '3D Edit'}</span>
          </button>
        )}

        {!isHeadless && (
          <button
            type="button"
            onClick={handleToggleWebmRecording}
            title="Capture live 3D viewport directly to WebM video"
            className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono tabular-nums rounded border backdrop-blur-sm transition-colors ${
              videoRecording
                ? 'bg-rose-500/20 border-rose-500/60 text-rose-200'
                : 'bg-[#0B0E17]/85 border-[#1E293B] text-slate-300 hover:text-white'
            }`}
          >
            {videoRecording ? (
              <>
                <Square className="w-3 h-3 fill-current" />
                <span>Stop {videoSeconds}s</span>
              </>
            ) : (
              <>
                <Video className="w-3.5 h-3.5" />
                <span className="font-sans">Rec WebM</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Live Shared Platonic Space Collective Manifold Projection */}
      {!isHeadless && showPlatonicPanel && (
        <div className="absolute top-14 left-3 z-20 w-72 bg-[#0B0E17]/94 backdrop-blur-md border border-[#1E293B] rounded p-3 space-y-2 shadow-xl">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">
              Shared Platonic Space ({semanticGroupSize}-bit words)
            </span>
            <span className="text-[10px] font-mono text-slate-400">RG → XY · B → Size</span>
          </div>
          <svg
            viewBox="0 0 240 160"
            className="w-full h-40 bg-[#07090E] border border-[#1E293B] rounded"
          >
            <line x1="120" y1="8" x2="120" y2="152" stroke="#1E293B" strokeWidth="1" />
            <line x1="8" y1="80" x2="232" y2="80" stroke="#1E293B" strokeWidth="1" />
            {platonicPoints.map((pt) => {
              const cx = 16 + pt.coords[0] * 208;
              const cy = 144 - pt.coords[1] * 128;
              const r = 3.2 + pt.coords[2] * 3.8;
              const rgb = `rgb(${Math.round(pt.coords[0] * 255)}, ${Math.round(
                pt.coords[1] * 255
              )}, ${Math.round(pt.coords[2] * 255)})`;
              return (
                <circle
                  key={pt.wordIndex}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={rgb}
                  stroke={hoveredWord?.wordIndex === pt.wordIndex ? '#FFFFFF' : '#0B0E17'}
                  strokeWidth={hoveredWord?.wordIndex === pt.wordIndex ? 1.5 : 0.8}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredWord(pt)}
                  onMouseLeave={() => setHoveredWord(null)}
                />
              );
            })}
          </svg>
          <div className="text-[10px] font-mono tabular-nums text-slate-400 min-h-[16px]">
            {hoveredWord
              ? `Word ${hoveredWord.wordIndex.toString(2).padStart(semanticGroupSize, '0')} · RGB(${hoveredWord.coords
                  .map((v) => v.toFixed(2))
                  .join(',')}) · n=${hoveredWord.observations}`
              : 'Hover points to inspect collectively learned N-bit semantic coordinates.'}
          </div>
        </div>
      )}

      {/* Mobile Observation Switcher */}
      <div className="md:hidden absolute top-14 right-3 z-10 bg-[#0B0E17]/90 border border-[#1E293B] rounded p-0.5 flex items-center gap-0.5">
        {(['universe', 'animal', 'anatomy', 'sensory'] as ObservationMode[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onSetObservationMode(m)}
            className={`px-2 py-1 text-[11px] capitalize rounded ${
              observationMode === m ? 'bg-[#182032] text-cyan-300' : 'text-slate-400'
            }`}
          >
            {m}
          </button>
        ))}
      </div>

      {!isHeadless && (
        <div className="absolute bottom-3 left-3 z-10 bg-[#0B0E17]/80 backdrop-blur-sm border border-[#1E293B] rounded px-2.5 py-1 text-[10px] text-slate-400 pointer-events-none">
          {editMode
            ? '3D Edit Mode: Click any obstacle block or amber light emitter to attach X/Y/Z PositionGizmo and drag live'
            : 'Click animal to inspect · Translucent cyan blocks attenuate optical transmittance · Amber orbs: Scientific light emitters'}
        </div>
      )}

      {/* Observation Mode 3: Anatomy Interactive Graph Stage */}
      {!isHeadless && observationMode === 'anatomy' && selectedAnimal && (
        <div className="absolute inset-x-4 bottom-12 top-16 z-20 flex items-center justify-center pointer-events-none">
          <div className="w-full max-w-3xl bg-[#0B0E17]/92 backdrop-blur-md border border-[#1E293B] rounded p-5 pointer-events-auto shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Anatomical Graph — Animal #{selectedAnimal.id} (Gen {selectedAnimal.generation})
                </h3>
                <p className="text-[11px] text-slate-400">
                  Live organ topology, inter-machine coupling, and market-cleared edge weights (simulation continues live).
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSetObservationMode('universe')}
                className="px-2.5 py-1 text-xs text-slate-300 bg-[#182032] border border-[#283548] rounded hover:text-white"
              >
                Return to 3D Universe
              </button>
            </div>

            <svg
              viewBox="0 0 720 300"
              className="w-full h-64 bg-[#07090E] border border-[#1E293B] rounded"
            >
              <defs>
                <marker
                  id="arrow-cyan"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#06B6D4" />
                </marker>
              </defs>

              {selectedAnimal.anatomyEdges.map((edge, idx) => {
                const from = nodeCoords.get(edge.from);
                const to = nodeCoords.get(edge.to);
                if (!from || !to) return null;
                const highlight = hoveredNodeId === edge.from || hoveredNodeId === edge.to;
                const sameCol = Math.abs(from.x - to.x) < 20;
                const x1 = sameCol ? from.x : from.x + 55;
                const y1 = sameCol ? from.y + 28 : from.y;
                const x2 = sameCol ? to.x : to.x - 58;
                const y2 = sameCol ? to.y - 30 : to.y;

                return (
                  <g key={`${edge.from}-${edge.to}-${idx}`}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={
                        highlight
                          ? '#06B6D4'
                          : edge.channel === 'market-bid'
                            ? '#10B981'
                            : '#334155'
                      }
                      strokeWidth={highlight ? 2.4 : 1.1 + edge.weight * 1.4}
                      markerEnd="url(#arrow-cyan)"
                    />
                    <text
                      x={(x1 + x2) * 0.5 + (sameCol ? 28 : 0)}
                      y={(y1 + y2) * 0.5 - 5}
                      textAnchor="middle"
                      className="fill-slate-500 text-[9px] font-mono"
                    >
                      {edge.bandwidthBits}b · w={edge.weight.toFixed(2)}
                    </text>
                  </g>
                );
              })}

              {selectedAnimal.anatomyNodes.map((node) => {
                const pos = nodeCoords.get(node.id) ?? { x: 360, y: 150 };
                const isHovered = hoveredNodeId === node.id;
                const accent =
                  node.kind === 'sensory'
                    ? '#F59E0B'
                    : node.kind === 'machine'
                      ? '#06B6D4'
                      : node.kind === 'market'
                        ? '#10B981'
                        : '#94A3B8';

                return (
                  <g
                    key={node.id}
                    transform={`translate(${pos.x - 56}, ${pos.y - 28})`}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      width="112"
                      height="56"
                      rx="4"
                      fill="#111622"
                      stroke={isHovered ? '#06B6D4' : accent}
                      strokeWidth={isHovered ? 2 : 1.2}
                    />
                    <text
                      x="56"
                      y="21"
                      textAnchor="middle"
                      className="fill-slate-100 text-[10px] font-semibold"
                    >
                      {node.label.slice(0, 18)}
                    </text>
                    <text
                      x="56"
                      y="37"
                      textAnchor="middle"
                      className="fill-slate-400 text-[9px] font-mono"
                    >
                      Act {(node.activity * 100).toFixed(0)}% · {node.energyCostPerTick.toFixed(3)} SEU
                    </text>
                    <rect x="8" y="45" width="96" height="4" rx="2" fill="#1E293B" />
                    <rect
                      x="8"
                      y="45"
                      width={Math.max(4, Math.min(96, node.activity * 96))}
                      height="4"
                      rx="2"
                      fill={accent}
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}

      {/* Observation Mode 4: Sensory Arrival HUD Card */}
      {!isHeadless && observationMode === 'sensory' && selectedAnimal && (
        <div className="absolute bottom-12 right-4 z-20 w-80 bg-[#0B0E17]/90 backdrop-blur-md border border-[#1E293B] rounded p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-300">
              Spectral Optics Perspective (#{selectedAnimal.id})
            </span>
            <span className="text-[10px] font-mono text-slate-400">
              {lightSources.length} emitters
            </span>
          </div>
          <p className="text-[11px] text-slate-400 leading-snug">
            Amber rays: direct optical arrival. Cyan rays: attenuated through translucent obstacles. Crimson paths: fully occluded.
          </p>
        </div>
      )}

      {/* Headless Execution Mode Overlay */}
      {isHeadless && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#07090E]/92 p-6">
          <div className="max-w-lg w-full bg-[#111622] border border-[#1E293B] rounded p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-amber-300">
                Headless Simulation Active
              </h3>
              <span className="text-xs font-mono text-slate-400">Babylon.js Loop Stopped</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              3D rendering is fully disabled. The SimulationKernel continues running inside its isolated Web Worker at accelerated burst throughput with zero GPU overhead.
            </p>
            <div className="grid grid-cols-3 gap-3 bg-[#0B0E17] border border-[#1E293B] rounded p-3 font-mono tabular-nums">
              <div>
                <div className="text-[10px] font-sans text-slate-400">Current Tick</div>
                <div className="text-lg font-semibold text-slate-100">
                  {(metrics?.tick ?? 0).toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-sans text-slate-400">Throughput</div>
                <div className="text-lg font-semibold text-cyan-300">
                  {(metrics?.ticksPerSecond ?? 0).toFixed(1)}
                  <span className="text-[10px] text-slate-400 ml-1">t/s</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] font-sans text-slate-400">Bayesian Upd.</div>
                <div className="text-lg font-semibold text-emerald-400">
                  {Math.round(metrics?.bayesianUpdatesPerSecond ?? 0).toLocaleString()}
                  <span className="text-[10px] text-slate-400 ml-1">/s</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onResumeVisualRendering}
              className="flex items-center justify-center gap-2 w-full py-2 px-4 text-xs font-medium bg-cyan-500 text-slate-950 rounded hover:bg-cyan-400 transition-colors"
            >
              <Eye className="w-4 h-4" />
              <span>Switch Back to Adaptive 3D Rendering</span>
            </button>
          </div>
        </div>
      )}

      {contextLost && !isHeadless && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#07090E]/90 p-6">
          <div className="max-w-md bg-[#111622] border border-amber-500/40 rounded p-5 space-y-2 text-center">
            <h3 className="text-sm font-semibold text-amber-300">Graphics Context Lost</h3>
            <p className="text-xs text-slate-300">
              Your simulation worker is still running safely without data loss. Waiting for browser GPU context restoration.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
