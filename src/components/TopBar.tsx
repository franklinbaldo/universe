import {
  Activity,
  FlaskConical,
  FolderOpen,
  Gauge,
  Microscope,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  Plus,
  Save,
  StepForward,
} from 'lucide-react';
import type {
  ExecutionMode,
  ObservationMode,
} from '../contracts/scientificContracts';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  universeName: string;
  running: boolean;
  tick: number;
  speedMultiplier: number;
  executionMode: ExecutionMode;
  observationMode: ObservationMode;
  onStart: () => void;
  onPause: () => void;
  onStepTick: () => void;
  onSetSpeed: (speed: number) => void;
  onSave: () => void;
  onOpenLoadModal: () => void;
  onOpenCreateModal: () => void;
  onOpenBenchmark: () => void;
  onOpenResearchLab: () => void;
  onSetObservationMode: (mode: ObservationMode) => void;
  onToggleLeftDrawer: () => void;
  onToggleRightDrawer: () => void;
  leftOpen: boolean;
  rightOpen: boolean;
}

const SPEEDS = [0.25, 0.5, 1, 2, 4, 8];

const OBSERVATION_MODES: Array<{ id: ObservationMode; label: string }> = [
  { id: 'universe', label: 'Universe' },
  { id: 'animal', label: 'Animal' },
  { id: 'anatomy', label: 'Anatomy' },
  { id: 'sensory', label: 'Sensory' },
];

export function TopBar({
  universeName,
  running,
  tick,
  speedMultiplier,
  executionMode,
  observationMode,
  onStart,
  onPause,
  onStepTick,
  onSetSpeed,
  onSave,
  onOpenLoadModal,
  onOpenCreateModal,
  onOpenBenchmark,
  onOpenResearchLab,
  onSetObservationMode,
  onToggleLeftDrawer,
  onToggleRightDrawer,
  leftOpen,
  rightOpen,
}: TopBarProps) {
  return (
    <header className="h-12 shrink-0 bg-[#0B0E17] border-b border-[#1E293B] px-3 flex items-center justify-between gap-3 overflow-x-auto">
      {/* Left: Panel Toggle + Wordmark + Live Universe Context */}
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onToggleLeftDrawer}
          title="Toggle Configuration Panel"
          aria-label="Toggle Configuration Panel"
          className={`p-1.5 rounded border transition-colors ${
            leftOpen
              ? 'bg-[#182032] border-cyan-500/50 text-cyan-400'
              : 'bg-[#111622] border-[#1E293B] text-slate-400 hover:text-slate-200'
          }`}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <span className="text-sm font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
          Bayesian Universe Lab
        </span>

        <span className="hidden xl:inline text-slate-600" aria-hidden="true">/</span>
        <span className="hidden xl:inline text-xs text-slate-400 truncate max-w-[150px]">
          {universeName}
        </span>
      </div>

      {/* Center: Transport + Speed + Observation Perspective */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="flex items-center bg-[#111622] border border-[#1E293B] rounded p-0.5 gap-0.5">
          {running ? (
            <button
              type="button"
              onClick={onPause}
              title="Pause simulation (Space)"
              className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>Pause</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStart}
              title="Start simulation (Space)"
              className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Start</span>
            </button>
          )}

          <button
            type="button"
            onClick={onStepTick}
            title="Execute one fixed-timestep tick (.)"
            className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-300 hover:text-white hover:bg-[#182032] rounded transition-colors whitespace-nowrap shrink-0"
          >
            <StepForward className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Step</span>
          </button>

          <label className="flex items-center pl-1.5 pr-1 text-xs text-slate-400 border-l border-[#1E293B] whitespace-nowrap shrink-0">
            <span className="sr-only">Simulation speed</span>
            <select
              value={speedMultiplier}
              onChange={(e) => onSetSpeed(Number(e.target.value))}
              className="bg-transparent text-xs font-mono tabular-nums text-slate-200 focus:outline-none cursor-pointer"
            >
              {SPEEDS.map((s) => (
                <option key={s} value={s} className="bg-[#111622] text-slate-200">
                  {s}x
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* 4 Observation Modes (never resets simulation) */}
        <div
          className="hidden md:flex items-center bg-[#111622] border border-[#1E293B] rounded p-0.5 gap-0.5"
          role="tablist"
          aria-label="Observation Modes"
        >
          {OBSERVATION_MODES.map((m, idx) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={observationMode === m.id}
              title={`Switch to ${m.label} mode (${idx + 1})`}
              onClick={() => onSetObservationMode(m.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                observationMode === m.id
                  ? 'bg-[#182032] text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="hidden lg:flex items-center gap-1.5 text-xs font-mono tabular-nums text-slate-400 px-1.5 whitespace-nowrap shrink-0">
          <span className="text-slate-500">Tick</span>
          <span className="text-slate-200">{tick.toLocaleString()}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span
            className={
              executionMode === 'scientific'
                ? 'text-emerald-400'
                : executionMode === 'headless'
                  ? 'text-amber-400'
                  : 'text-cyan-400'
            }
          >
            {executionMode === 'scientific'
              ? 'Scientific'
              : executionMode === 'headless'
                ? 'Headless'
                : 'Adaptive'}
          </span>
        </div>
      </div>

      {/* Right: Persistence + Create + Benchmark + Inspector Toggle */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onSave}
          title="Save Universe Snapshot"
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#111622] hover:bg-[#182032] border border-[#1E293B] rounded transition-colors whitespace-nowrap shrink-0"
        >
          <Save className="w-3.5 h-3.5 text-slate-400" />
          <span className="hidden sm:inline">Save</span>
        </button>

        <button
          type="button"
          onClick={onOpenLoadModal}
          title="Load Saved Universe or Import File"
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#111622] hover:bg-[#182032] border border-[#1E293B] rounded transition-colors whitespace-nowrap shrink-0"
        >
          <FolderOpen className="w-3.5 h-3.5 text-slate-400" />
          <span className="hidden sm:inline">Load</span>
        </button>

        <button
          type="button"
          onClick={onOpenCreateModal}
          title="Create New Universe"
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#111622] hover:bg-[#182032] border border-[#1E293B] rounded transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5 text-cyan-400" />
          <span className="hidden lg:inline">New</span>
        </button>

        <button
          type="button"
          onClick={onOpenResearchLab}
          title="Open Scientific Experimentation Workbench (Sweeps, Replay & Lineage)"
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-amber-200 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/35 rounded transition-colors whitespace-nowrap shrink-0"
        >
          <FlaskConical className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden sm:inline">Research Lab</span>
        </button>

        <button
          type="button"
          onClick={onOpenBenchmark}
          title="Open Benchmark Suite & Core Tests"
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/35 rounded transition-colors whitespace-nowrap shrink-0"
        >
          <Gauge className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Benchmark</span>
        </button>

        <PWAInstallButton />

        <button
          type="button"
          onClick={onToggleRightDrawer}
          title="Toggle Animal Inspector Panel"
          aria-label="Toggle Animal Inspector Panel"
          className={`p-1.5 rounded border transition-colors ${
            rightOpen
              ? 'bg-[#182032] border-cyan-500/50 text-cyan-400'
              : 'bg-[#111622] border-[#1E293B] text-slate-400 hover:text-slate-200'
          }`}
        >
          <PanelRight className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}

// Re-export icons used only for mobile observation switcher if needed
export { Activity, Microscope };
