import { useEffect, useState } from 'react';
import { Box, ChevronDown, ChevronRight, Cpu, Pin, RefreshCw, Sun, Trash2, Zap } from 'lucide-react';
import type {
  AdaptationState,
  ChamberScenarioId,
  ComputeBackendId,
  CustomAnimalSpec,
  EvolutionConfig,
  ExecutionMode,
  FieldLayerDescriptor,
  FieldLayerKind,
  HardwareCapabilities,
  HardwareProfileId,
  InterventionKind,
  ObstacleDef,
  PhysicalLightSource,
  PhysicsBackendId,
  SliceConfig,
  SpecimenEnergyMode,
  StreamVisualizationMode,
  TapeTopology,
  UniverseConfig,
} from '../contracts/scientificContracts';
import { HARDWARE_PROFILES } from '../hardware/HardwareAdapter';
import { CHAMBER_SCENARIO_TEMPLATES } from '../simulation/Environment/ScenarioTemplates';

interface LeftConfigPanelProps {
  config: UniverseConfig;
  capabilities: HardwareCapabilities | null;
  adaptation: AdaptationState;
  streamMode: StreamVisualizationMode;
  sliceConfig: SliceConfig;
  showVoxels: boolean;
  autosaveSeconds: number;
  fieldLayers: FieldLayerDescriptor[];
  onApplyNewConfig: (next: UniverseConfig) => void;
  onSetExecutionMode: (mode: ExecutionMode) => void;
  onSwitchPhysics: (backend: PhysicsBackendId) => void;
  onSwitchCompute: (backend: ComputeBackendId) => void;
  onSetSimulationHz: (hz: number) => void;
  onSetHardwareProfile: (profile: HardwareProfileId) => void;
  onSetStreamMode: (mode: StreamVisualizationMode) => void;
  onSetSliceConfig: (slice: SliceConfig) => void;
  onToggleVoxels: (show: boolean) => void;
  onSetAutosaveSeconds: (sec: number) => void;
  onToggleFieldLayer: (kind: FieldLayerKind) => void;
  onUpdateEvolution: (evo: EvolutionConfig) => void;
  onApplyIntervention: (kind: InterventionKind) => void;
  onPinCheckpoint: () => void;
  obstacles: ObstacleDef[];
  lightSources: PhysicalLightSource[];
  onAddObstacle: (opacity: number) => void;
  onRemoveObstacle: (id: string) => void;
  onAddLightSource: () => void;
  onRemoveLightSource: (id: string) => void;
  onApplyScenarioTemplate: (templateId: ChamberScenarioId) => void;
  onSpawnCustomAnimal: (spec: CustomAnimalSpec) => void;
}

const STREAM_MODES: Array<{ id: StreamVisualizationMode; label: string; hint: string }> = [
  { id: 'probabilistic-geometry', label: 'Probabilistic Geometry', hint: 'Segment tilt from universe conditional P(b|ctx)' },
  { id: 'semantic-colors', label: 'Semantic Colors', hint: 'N-bit group RGB from SharedPlatonicSpaces' },
  { id: 'individual-bits', label: 'Individual Bits', hint: 'Discrete binary cells (0 slate / 1 cyan)' },
  { id: 'grouped-segments', label: 'Grouped Segments', hint: 'Aggregated N-bit word blocks' },
  { id: 'compact', label: 'Compact Ribbon', hint: 'High-density low-footprint stream view' },
];

export function LeftConfigPanel({
  config,
  capabilities,
  adaptation,
  streamMode,
  sliceConfig,
  showVoxels,
  autosaveSeconds,
  fieldLayers,
  onApplyNewConfig,
  onSetExecutionMode,
  onSwitchPhysics,
  onSwitchCompute,
  onSetSimulationHz,
  onSetHardwareProfile,
  onSetStreamMode,
  onSetSliceConfig,
  onToggleVoxels,
  onSetAutosaveSeconds,
  onToggleFieldLayer,
  onUpdateEvolution,
  onApplyIntervention,
  onPinCheckpoint,
  obstacles,
  lightSources,
  onAddObstacle,
  onRemoveObstacle,
  onAddLightSource,
  onRemoveLightSource,
  onApplyScenarioTemplate,
  onSpawnCustomAnimal,
}: LeftConfigPanelProps) {
  const [draft, setDraft] = useState<UniverseConfig>(config);
  const [probeTopology, setProbeTopology] = useState<TapeTopology>('mobius');
  const [probeMachines, setProbeMachines] = useState<1 | 2 | 3>(3);
  const [probePriorBias, setProbePriorBias] = useState<number>(0.75);
  const [probeEnergyMode, setProbeEnergyMode] = useState<SpecimenEnergyMode>('zero-sum');
  const [openSections, setOpenSections] = useState({
    execution: true,
    universe: true,
    backends: true,
    environment: false,
    evolution: false,
    interventions: true,
    streams: true,
    spatial: false,
    fields: true,
  });

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const toggle = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const hasStructuralDraftChanges =
    draft.population !== config.population ||
    draft.initialEnergy !== config.initialEnergy ||
    draft.seed !== config.seed ||
    draft.streamCount !== config.streamCount ||
    draft.streamLength !== config.streamLength ||
    draft.semanticGroupSize !== config.semanticGroupSize ||
    draft.dimensions.width !== config.dimensions.width ||
    draft.dimensions.height !== config.dimensions.height ||
    draft.dimensions.depth !== config.dimensions.depth ||
    draft.dimensions.voxelResolution !== config.dimensions.voxelResolution;

  const profileSpec = HARDWARE_PROFILES[config.hardwareProfile];
  const physicsLabel =
    config.physicsBackend === 'rapier'
      ? 'Rapier WASM'
      : config.physicsBackend === 'fastworld'
        ? 'FastWorld SoA'
        : config.physicsBackend === 'webgpu-compute' || config.physicsBackend === 'future-gpu'
          ? 'WebGPU WGSL'
          : 'Ref TS';

  return (
    <aside className="w-76 shrink-0 bg-[#111622] border-r border-[#1E293B] flex flex-col h-full overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[#1E293B] flex items-center justify-between">
        <h2 className="text-xs font-semibold text-slate-200 tracking-wide">
          Experiment Configuration
        </h2>
        <span className="text-[11px] font-mono text-slate-400">
          {physicsLabel}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-[#1E293B]">
        {/* Section 1: Execution Mode */}
        <section className="p-4">
          <button
            type="button"
            onClick={() => toggle('execution')}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-200 mb-2.5"
          >
            <span>Execution Mode</span>
            {openSections.execution ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {openSections.execution && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-1 bg-[#0B0E17] p-1 rounded border border-[#1E293B]">
                {(['scientific', 'adaptive', 'headless'] as ExecutionMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onSetExecutionMode(m)}
                    className={`py-1.5 text-[11px] font-medium rounded transition-colors capitalize whitespace-nowrap ${
                      config.executionMode === m
                        ? 'bg-[#182032] text-cyan-300 border border-cyan-500/40'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">
                {config.executionMode === 'scientific'
                  ? 'Fixed scientific parameters, reproducible seed, logged changes, no silent time dilation.'
                  : config.executionMode === 'headless'
                    ? '3D rendering disabled. Worker advances at accelerated burst throughput for training & benchmarks.'
                    : 'Dynamic visual/cadence scaling via HardwareAdapter while keeping scientific laws invariant.'}
              </p>
            </div>
          )}
        </section>

        {/* Section 2: Universe Parameters */}
        <section className="p-4">
          <button
            type="button"
            onClick={() => toggle('universe')}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-200 mb-2.5"
          >
            <span>Universe & Population</span>
            {openSections.universe ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {openSections.universe && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="text-[11px] text-slate-400 block mb-1">Width (X)</span>
                  <input
                    type="number"
                    min={12}
                    max={160}
                    value={draft.dimensions.width}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        dimensions: { ...draft.dimensions, width: Number(e.target.value) || 36 },
                      })
                    }
                    className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-2 py-1 text-xs font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-400 block mb-1">Height (Y)</span>
                  <input
                    type="number"
                    min={12}
                    max={160}
                    value={draft.dimensions.height}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        dimensions: { ...draft.dimensions, height: Number(e.target.value) || 28 },
                      })
                    }
                    className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-2 py-1 text-xs font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-400 block mb-1">Depth (Z)</span>
                  <input
                    type="number"
                    min={12}
                    max={160}
                    value={draft.dimensions.depth}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        dimensions: { ...draft.dimensions, depth: Number(e.target.value) || 36 },
                      })
                    }
                    className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-2 py-1 text-xs font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] text-slate-400 block mb-1">Population</span>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={draft.population}
                    onChange={(e) =>
                      setDraft({ ...draft, population: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-2 py-1 text-xs font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-400 block mb-1">Init Energy (SEU)</span>
                  <input
                    type="number"
                    min={5}
                    max={5000}
                    value={draft.initialEnergy}
                    onChange={(e) =>
                      setDraft({ ...draft, initialEnergy: Math.max(5, Number(e.target.value) || 100) })
                    }
                    className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-2 py-1 text-xs font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] text-slate-400 block mb-1">Random Seed</span>
                  <input
                    type="number"
                    value={draft.seed}
                    onChange={(e) => setDraft({ ...draft, seed: Number(e.target.value) >>> 0 })}
                    className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-2 py-1 text-xs font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-400 block mb-1">Sim Rate (Hz)</span>
                  <select
                    value={config.simulationHz}
                    onChange={(e) => onSetSimulationHz(Number(e.target.value))}
                    className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-2 py-1 text-xs font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                  >
                    {[15, 20, 30, 60, 120].map((hz) => (
                      <option key={hz} value={hz}>
                        {hz} Hz
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="text-[11px] text-slate-400 block mb-1">Streams</span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={draft.streamCount}
                    onChange={(e) =>
                      setDraft({ ...draft, streamCount: Math.max(1, Math.min(12, Number(e.target.value) || 4)) })
                    }
                    className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-2 py-1 text-xs font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-400 block mb-1">Length L</span>
                  <input
                    type="number"
                    min={8}
                    max={96}
                    value={draft.streamLength}
                    onChange={(e) =>
                      setDraft({ ...draft, streamLength: Math.max(8, Math.min(96, Number(e.target.value) || 32)) })
                    }
                    className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-2 py-1 text-xs font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-400 block mb-1">Group N</span>
                  <input
                    type="number"
                    min={2}
                    max={8}
                    value={draft.semanticGroupSize}
                    onChange={(e) =>
                      setDraft({ ...draft, semanticGroupSize: Math.max(2, Math.min(8, Number(e.target.value) || 4)) })
                    }
                    className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-2 py-1 text-xs font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() => onApplyNewConfig(draft)}
                className={`w-full flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-medium rounded border transition-colors ${
                  hasStructuralDraftChanges
                    ? 'bg-cyan-500 text-slate-950 border-cyan-400 hover:bg-cyan-400'
                    : 'bg-[#182032] text-slate-200 border-[#283548] hover:border-cyan-500/50'
                }`}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{hasStructuralDraftChanges ? 'Apply & Rebuild Universe' : 'Reset Seeded Run'}</span>
              </button>
            </div>
          )}
        </section>

        {/* Section 3: Backends & Hardware Adaptation */}
        <section className="p-4">
          <button
            type="button"
            onClick={() => toggle('backends')}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-200 mb-2.5"
          >
            <span>Backends & Hardware</span>
            {openSections.backends ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {openSections.backends && (
            <div className="space-y-3">
              <label className="block">
                <span className="text-[11px] text-slate-400 block mb-1">Physics Backend (Hot-Swappable)</span>
                <select
                  value={config.physicsBackend}
                  onChange={(e) => onSwitchPhysics(e.target.value as PhysicsBackendId)}
                  className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-2 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                >
                  <option value="rapier">Rapier 3D (WebAssembly)</option>
                  <option value="fastworld">FastWorld (SoA Deterministic)</option>
                  <option value="reference">ReferencePhysics (Deterministic TS)</option>
                  <option value="webgpu-compute" disabled={!capabilities?.webgpuAvailable}>
                    WebGPU WGSL Compute {capabilities?.webgpuAvailable ? '(Ready)' : '(No WebGPU)'}
                  </option>
                </select>
              </label>

              <label className="block">
                <span className="text-[11px] text-slate-400 block mb-1">Compute Backend (Hot-Swappable)</span>
                <select
                  value={config.computeBackend}
                  onChange={(e) => {
                    const next = e.target.value as ComputeBackendId;
                    setDraft({ ...draft, computeBackend: next });
                    onSwitchCompute(next);
                  }}
                  className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-2 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                >
                  <option value="wasm-standard">WASM Binary Kernel + Worker</option>
                  <option value="wasm-simd" disabled={!capabilities?.wasmSimdSupported}>
                    WASM Binary (SIMD Host) {capabilities?.wasmSimdSupported ? '(Detected)' : '(Unsupported)'}
                  </option>
                  <option
                    value="wasm-threads"
                    disabled={!(capabilities?.sharedArrayBufferSupported && capabilities?.crossOriginIsolated)}
                  >
                    WASM Threads / SAB{' '}
                    {capabilities?.sharedArrayBufferSupported && capabilities?.crossOriginIsolated
                      ? '(Ready)'
                      : '(Needs COOP/COEP)'}
                  </option>
                  <option value="webgpu-compute" disabled={!capabilities?.webgpuAvailable}>
                    WebGPU WGSL Compute {capabilities?.webgpuAvailable ? '(Ready)' : '(Unavailable)'}
                  </option>
                  <option value="js-reference">Deterministic JS Reference</option>
                </select>
              </label>

              <label className="block">
                <span className="text-[11px] text-slate-400 block mb-1">Hardware Profile</span>
                <select
                  value={config.hardwareProfile}
                  onChange={(e) => onSetHardwareProfile(e.target.value as HardwareProfileId)}
                  className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-2 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                >
                  {Object.values(HARDWARE_PROFILES).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} — Target {p.experimentalPopulationTarget.toLocaleString()} ·{' '}
                      {p.targetFps ? `${p.targetFps} FPS` : 'Custom FPS'}
                    </option>
                  ))}
                </select>
              </label>

              <p className="text-[11px] text-slate-400 leading-snug">
                Experimental target: {profileSpec.experimentalPopulationTarget.toLocaleString()} agents (research target, not guaranteed host capacity).
              </p>

              {/* Measured Host Probe Summary */}
              {capabilities && (
                <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-2.5 space-y-1.5 text-[11px] font-mono tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Graphics</span>
                    <span className="text-slate-200 uppercase">{capabilities.activeGraphicsBackend}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">CPU Cores</span>
                    <span className="text-slate-200">{capabilities.logicalCores} logical</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">WASM SIMD</span>
                    <span className={capabilities.wasmSimdSupported ? 'text-emerald-400' : 'text-amber-400'}>
                      {capabilities.wasmSimdSupported ? 'Supported' : 'Not detected'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Threads / SAB</span>
                    <span className="text-slate-300">
                      {capabilities.sharedArrayBufferSupported && capabilities.crossOriginIsolated
                        ? 'Enabled'
                        : 'Isolated Off'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Calibration</span>
                    <span className="text-cyan-300">{capabilities.calibrationOpsPerMs.toFixed(0)} ops/ms</span>
                  </div>
                  <div className="pt-1 border-t border-[#1E293B] text-[10px] text-slate-400 font-sans">
                    Adaptation: <span className="text-slate-200">{adaptation.activeStepLabel}</span>
                  </div>
                </div>
              )}

              <label className="block">
                <span className="text-[11px] text-slate-400 block mb-1">Local Autosave (OPFS / IDB)</span>
                <select
                  value={autosaveSeconds}
                  onChange={(e) => onSetAutosaveSeconds(Number(e.target.value))}
                  className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-2 py-1 text-xs font-mono text-slate-100 focus:border-cyan-500 focus:outline-none"
                >
                  <option value={0}>Disabled</option>
                  <option value={30}>Every 30 s</option>
                  <option value={60}>Every 60 s</option>
                  <option value={180}>Every 3 min</option>
                </select>
              </label>
            </div>
          )}
        </section>

        {/* Section 3a: Live 3D Environment Authoring (Phase 6) */}
        <section className="p-4">
          <button
            type="button"
            onClick={() => toggle('environment')}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-200 mb-2.5"
          >
            <span>
              Environment Authoring ({obstacles.length} obs · {lightSources.length} lights)
            </span>
            {openSections.environment ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {openSections.environment && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => onAddObstacle(1.0)}
                  className="flex items-center justify-center gap-1 py-1.5 px-1.5 text-[11px] font-medium rounded bg-[#0B0E17] border border-[#1E293B] hover:border-cyan-500/50 text-slate-200 transition-colors"
                  title="Add opaque rigid obstacle (blocks physics & scientific optics)"
                >
                  <Box className="w-3 h-3 text-slate-400 shrink-0" />
                  <span>+Opaque</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAddObstacle(0.55)}
                  className="flex items-center justify-center gap-1 py-1.5 px-1.5 text-[11px] font-medium rounded bg-[#0B0E17] border border-[#1E293B] hover:border-cyan-500/50 text-cyan-200 transition-colors"
                  title="Add translucent optical filter (0.55 opacity Beer-Lambert attenuation)"
                >
                  <Box className="w-3 h-3 text-cyan-400 shrink-0" />
                  <span>+Filter</span>
                </button>
                <button
                  type="button"
                  onClick={onAddLightSource}
                  className="flex items-center justify-center gap-1 py-1.5 px-1.5 text-[11px] font-medium rounded bg-[#0B0E17] border border-[#1E293B] hover:border-amber-500/50 text-amber-200 transition-colors"
                  title="Add physical spectral light emitter (scientific optics only)"
                >
                  <Sun className="w-3 h-3 text-amber-400 shrink-0" />
                  <span>+Light</span>
                </button>
              </div>

              {/* Chamber Scenario Templates (Phase 10) */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                  Chamber Scenario Templates
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {CHAMBER_SCENARIO_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => onApplyScenarioTemplate(tpl.id)}
                      title={tpl.description}
                      className="text-left px-2 py-1.5 rounded bg-[#0B0E17] border border-[#1E293B] hover:border-cyan-500/50 text-[11px] text-slate-200 transition-colors truncate"
                    >
                      {tpl.shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                  Obstacles ({obstacles.length})
                </div>
                {obstacles.length === 0 ? (
                  <div className="text-[11px] text-slate-500 italic">No obstacles in chamber.</div>
                ) : (
                  <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                    {obstacles.map((obs) => (
                      <div
                        key={obs.id}
                        className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[#0B0E17] border border-[#1E293B] text-[11px] font-mono tabular-nums"
                      >
                        <span className="truncate text-slate-300" title={obs.id}>
                          {obs.opticalOpacity < 0.99 ? 'Filter' : 'Opaque'} ({obs.position.x.toFixed(0)},{' '}
                          {obs.position.y.toFixed(0)}, {obs.position.z.toFixed(0)})
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveObstacle(obs.id)}
                          aria-label={`Remove ${obs.id}`}
                          className="text-slate-500 hover:text-rose-400 p-0.5 shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                  Physical Light Sources ({lightSources.length})
                </div>
                {lightSources.length === 0 ? (
                  <div className="text-[11px] text-slate-500 italic">Dark chamber (0 emitters).</div>
                ) : (
                  <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                    {lightSources.map((src) => (
                      <div
                        key={src.id}
                        className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[#0B0E17] border border-[#1E293B] text-[11px] font-mono tabular-nums"
                      >
                        <span className="truncate text-amber-200/90" title={src.id}>
                          B{src.wavelengthBand} · {src.intensity.toFixed(1)} SLF ({src.position.x.toFixed(0)},{' '}
                          {src.position.y.toFixed(0)}, {src.position.z.toFixed(0)})
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveLightSource(src.id)}
                          aria-label={`Remove ${src.id}`}
                          className="text-slate-500 hover:text-rose-400 p-0.5 shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <p className="text-[10px] text-slate-500 leading-snug">
                Live edits re-sync physics colliders and SpectralOpticsEngine occlusion immediately with 0 SEU residual.
              </p>

              {/* Custom Bayesian Specimen Synthesizer (Phase 8) */}
              <div className="pt-2.5 border-t border-[#1E293B] space-y-2">
                <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-400">
                  Custom Specimen Synthesizer
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="block">
                    <span className="text-[10px] text-slate-400 block mb-0.5">Tape Topology</span>
                    <select
                      value={probeTopology}
                      onChange={(e) => setProbeTopology(e.target.value as TapeTopology)}
                      className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-1.5 py-1 text-[11px] text-slate-100"
                    >
                      <option value="mobius">Möbius</option>
                      <option value="circular">Circular</option>
                      <option value="linear">Linear</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-slate-400 block mb-0.5">Machines</span>
                    <select
                      value={probeMachines}
                      onChange={(e) => setProbeMachines(Number(e.target.value) as 1 | 2 | 3)}
                      className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-1.5 py-1 text-[11px] font-mono text-slate-100"
                    >
                      <option value={1}>1 Machine</option>
                      <option value={2}>2 Coupled</option>
                      <option value={3}>3 Coupled</option>
                    </select>
                  </label>
                </div>

                <label className="block">
                  <div className="flex justify-between text-[10px] font-mono text-slate-400 mb-0.5">
                    <span>Beta Prior P(1)</span>
                    <span className="text-cyan-300">{(probePriorBias * 100).toFixed(0)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.15}
                    max={0.85}
                    step={0.05}
                    value={probePriorBias}
                    onChange={(e) => setProbePriorBias(Number(e.target.value))}
                    className="w-full"
                  />
                </label>

                <label className="block">
                  <span className="text-[10px] text-slate-400 block mb-0.5">SEU Accounting Mode</span>
                  <select
                    value={probeEnergyMode}
                    onChange={(e) => setProbeEnergyMode(e.target.value as SpecimenEnergyMode)}
                    className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-1.5 py-1 text-[11px] text-slate-100"
                  >
                    <option value="zero-sum">Zero-Sum Transfer (Closed SEU)</option>
                    <option value="audited-injection">Audited External Injection (+SEU)</option>
                  </select>
                </label>

                <button
                  type="button"
                  onClick={() =>
                    onSpawnCustomAnimal({
                      primaryTopology: probeTopology,
                      secondaryTopology: probeTopology,
                      machineCount: probeMachines,
                      priorBias: probePriorBias,
                      priorStrength: 6,
                      energySEU: config.initialEnergy,
                      energyMode: probeEnergyMode,
                    })
                  }
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-xs font-medium rounded bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-200 transition-colors"
                >
                  <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Spawn Custom Probe Animal</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Section 3b: Conservative Evolutionary Division */}
        <section className="p-4">
          <button
            type="button"
            onClick={() => toggle('evolution')}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-200 mb-2.5"
          >
            <span>Evolution & Lineage</span>
            {openSections.evolution ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {openSections.evolution && (
            <div className="space-y-3">
              <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                <span>Conservative Division (50/50 SEU)</span>
                <input
                  type="checkbox"
                  checked={config.evolution.enabled}
                  onChange={(e) =>
                    onUpdateEvolution({ ...config.evolution, enabled: e.target.checked })
                  }
                  className="accent-cyan-500"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] text-slate-400 block mb-1">Split Threshold (SEU)</span>
                  <input
                    type="number"
                    min={20}
                    max={5000}
                    step={5}
                    value={config.evolution.reproductionThresholdSEU}
                    onChange={(e) =>
                      onUpdateEvolution({
                        ...config.evolution,
                        reproductionThresholdSEU: Math.max(20, Number(e.target.value) || 120),
                      })
                    }
                    className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-2 py-1 text-xs font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-400 block mb-1">Max Population Cap</span>
                  <input
                    type="number"
                    min={10}
                    max={10000}
                    step={10}
                    value={config.evolution.maxPopulationCap}
                    onChange={(e) =>
                      onUpdateEvolution({
                        ...config.evolution,
                        maxPopulationCap: Math.max(10, Number(e.target.value) || 240),
                      })
                    }
                    className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-2 py-1 text-xs font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </label>
              </div>

              <label className="block">
                <div className="flex justify-between text-[11px] text-slate-400 font-mono tabular-nums mb-1">
                  <span>Topology / Prior Mutation Rate</span>
                  <span>{(config.evolution.mutationRate * 100).toFixed(0)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.5}
                  step={0.02}
                  value={config.evolution.mutationRate}
                  onChange={(e) =>
                    onUpdateEvolution({
                      ...config.evolution,
                      mutationRate: Number(e.target.value),
                    })
                  }
                  className="w-full"
                />
              </label>

              <p className="text-[10px] text-slate-500 leading-snug">
                Parent splits energy 50/50 with offspring so EnergyLedger conservation residual remains 0.
              </p>
            </div>
          )}
        </section>

        {/* Section 3c: Controlled Audited Interventions (Phase 4) */}
        <section className="p-4">
          <button
            type="button"
            onClick={() => toggle('interventions')}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-200 mb-2.5"
          >
            <span>Controlled Interventions</span>
            {openSections.interventions ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {openSections.interventions && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => onApplyIntervention('stream-regime-shift')}
                className="w-full text-left px-2.5 py-1.5 rounded bg-[#0B0E17] border border-[#1E293B] hover:border-amber-500/50 transition-colors"
              >
                <div className="flex items-center gap-1.5 text-xs font-medium text-amber-200">
                  <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Flip Bit-Stream Regime (1 - P)</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  Inverts generative Bernoulli bias across streams to test adaptation
                </div>
              </button>

              <button
                type="button"
                onClick={() => onApplyIntervention('optical-pulse')}
                className="w-full text-left px-2.5 py-1.5 rounded bg-[#0B0E17] border border-[#1E293B] hover:border-cyan-500/50 transition-colors"
              >
                <div className="flex items-center gap-1.5 text-xs font-medium text-cyan-200">
                  <Zap className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span>Invert Optical Signatures (+15% SLF)</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  Modulates physical light source bit patterns & flux (optics only)
                </div>
              </button>

              <button
                type="button"
                onClick={() => onApplyIntervention('zero-sum-energy-shift')}
                className="w-full text-left px-2.5 py-1.5 rounded bg-[#0B0E17] border border-[#1E293B] hover:border-emerald-500/50 transition-colors"
              >
                <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-200">
                  <Zap className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Zero-Sum SEU Transfer (X&lt;0 → X≥0)</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  Redistributes 20% SEU across hemispheres with exact 0 residual
                </div>
              </button>

              <button
                type="button"
                onClick={onPinCheckpoint}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-xs font-medium rounded bg-[#182032] border border-[#283548] hover:border-cyan-500/50 text-slate-200 transition-colors"
              >
                <Pin className="w-3.5 h-3.5 text-cyan-400" />
                <span>Pin Replay Checkpoint</span>
              </button>

              <p className="text-[10px] text-slate-500 leading-snug">
                Every perturbation is timestamped in EventBus audit logs and paired with replay checkpoints for counterfactual rewinding.
              </p>
            </div>
          )}
        </section>

        {/* Section 4: 3D Bit Stream Encoding */}
        <section className="p-4">
          <button
            type="button"
            onClick={() => toggle('streams')}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-200 mb-2.5"
          >
            <span>3D Bit Streams</span>
            {openSections.streams ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {openSections.streams && (
            <div className="space-y-1.5">
              {STREAM_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSetStreamMode(m.id)}
                  className={`w-full text-left px-2.5 py-1.5 rounded border transition-colors ${
                    streamMode === m.id
                      ? 'bg-[#182032] border-cyan-500/50 text-cyan-200'
                      : 'bg-[#0B0E17] border-[#1E293B] text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-medium">{m.label}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{m.hint}</div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Section 5: Cross-Section Slice & Voxels */}
        <section className="p-4">
          <button
            type="button"
            onClick={() => toggle('spatial')}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-200 mb-2.5"
          >
            <span>Cross-Section & Voxels</span>
            {openSections.spatial ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {openSections.spatial && (
            <div className="space-y-3">
              <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                <span>Enable Cross-Section Slice</span>
                <input
                  type="checkbox"
                  checked={sliceConfig.enabled}
                  onChange={(e) => onSetSliceConfig({ ...sliceConfig, enabled: e.target.checked })}
                  className="accent-cyan-500"
                />
              </label>

              {sliceConfig.enabled && (
                <div className="space-y-2 pl-2 border-l border-[#1E293B]">
                  <div className="grid grid-cols-3 gap-1">
                    {(['x', 'y', 'z'] as const).map((axis) => (
                      <button
                        key={axis}
                        type="button"
                        onClick={() => onSetSliceConfig({ ...sliceConfig, axis })}
                        className={`py-1 text-xs font-mono uppercase rounded border ${
                          sliceConfig.axis === axis
                            ? 'bg-[#182032] border-cyan-500/50 text-cyan-300'
                            : 'bg-[#0B0E17] border-[#1E293B] text-slate-400'
                        }`}
                      >
                        {axis}
                      </button>
                    ))}
                  </div>
                  <label className="block">
                    <div className="flex justify-between text-[11px] text-slate-400 font-mono tabular-nums mb-1">
                      <span>Plane Offset</span>
                      <span>{(sliceConfig.position * 100).toFixed(0)}%</span>
                    </div>
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={sliceConfig.position}
                      onChange={(e) =>
                        onSetSliceConfig({ ...sliceConfig, position: Number(e.target.value) })
                      }
                      className="w-full"
                    />
                  </label>
                </div>
              )}

              <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer pt-1">
                <span>Voxel Lattice Overlay ({config.dimensions.voxelResolution}³)</span>
                <input
                  type="checkbox"
                  checked={showVoxels}
                  onChange={(e) => onToggleVoxels(e.target.checked)}
                  className="accent-cyan-500"
                />
              </label>
            </div>
          )}
        </section>

        {/* Section 6: Waves & Fields Extensibility */}
        <section className="p-4">
          <button
            type="button"
            onClick={() => toggle('fields')}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-200 mb-2.5"
          >
            <span>Waves & Spatial Fields</span>
            {openSections.fields ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {openSections.fields && (
            <div className="space-y-2">
              {fieldLayers.map((layer) => (
                <div
                  key={layer.kind}
                  className="flex items-start justify-between gap-2 text-[11px] py-1"
                >
                  <div>
                    <div className="text-slate-200 font-medium">{layer.label}</div>
                    <div className="text-slate-500 leading-tight mt-0.5">
                      {layer.computationallySimulated
                        ? `Simulated (${layer.provenance})`
                        : 'Unsimulated contract'}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!layer.computationallySimulated}
                    checked={layer.visualOverlayEnabled}
                    onChange={() => onToggleFieldLayer(layer.kind)}
                    className="mt-0.5 accent-cyan-500 disabled:opacity-30"
                  />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
}
