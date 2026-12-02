import { useEffect, useRef, useState } from 'react';
import { Download, Trash2, Upload, X } from 'lucide-react';
import type {
  ExecutionMode,
  PhysicsBackendId,
  UniverseConfig,
} from '../contracts/scientificContracts';
import type { SavedUniverseMeta } from '../persistence/PersistenceService';
import { createDefaultUniverseConfig } from '../simulation/SimulationKernel/SimulationKernel';

interface UniverseModalProps {
  mode: 'create' | 'load' | null;
  currentConfig: UniverseConfig;
  savedList: SavedUniverseMeta[];
  statusMessage: string | null;
  onClose: () => void;
  onCreateUniverse: (config: UniverseConfig) => void;
  onRefreshList: () => void;
  onLoadLocal: (item: SavedUniverseMeta) => void;
  onDeleteLocal: (item: SavedUniverseMeta) => void;
  onExportCurrentFile: () => void;
  onImportFile: (rawJson: string) => void;
}

export function UniverseModal({
  mode,
  currentConfig,
  savedList,
  statusMessage,
  onClose,
  onCreateUniverse,
  onRefreshList,
  onLoadLocal,
  onDeleteLocal,
  onExportCurrentFile,
  onImportFile,
}: UniverseModalProps) {
  const [draft, setDraft] = useState<UniverseConfig>(() => ({
    ...createDefaultUniverseConfig(),
    seed: Math.floor(Math.random() * 999999),
  }));
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mode === 'create') {
      setDraft({
        ...currentConfig,
        id: `universe-${Date.now()}`,
        name: `Experiment ${new Date().toISOString().slice(11, 19)}`,
        seed: Math.floor(Math.random() * 999999) + 1,
      });
    } else if (mode === 'load') {
      onRefreshList();
    }
  }, [mode, currentConfig, onRefreshList]);

  if (!mode) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-[#111622] border border-[#1E293B] rounded overflow-hidden shadow-2xl">
        <div className="px-5 py-3.5 border-b border-[#1E293B] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-100">
            {mode === 'create' ? 'Create New Universe' : 'Saved Universes & Portable Snapshots'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-slate-400 hover:text-slate-100 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {mode === 'create' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onCreateUniverse(draft);
              onClose();
            }}
            className="p-5 space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <label className="block col-span-2">
                <span className="text-xs text-slate-400 block mb-1">Universe Name</span>
                <input
                  type="text"
                  required
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-3 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs text-slate-400 block mb-1">Deterministic Seed</span>
                <input
                  type="number"
                  value={draft.seed}
                  onChange={(e) => setDraft({ ...draft, seed: Number(e.target.value) >>> 0 })}
                  className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-3 py-1.5 text-xs font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs text-slate-400 block mb-1">Initial Population</span>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={draft.population}
                  onChange={(e) =>
                    setDraft({ ...draft, population: Math.max(1, Number(e.target.value) || 50) })
                  }
                  className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-3 py-1.5 text-xs font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs text-slate-400 block mb-1">Cubic Extent (X = Z)</span>
                <input
                  type="number"
                  min={16}
                  max={120}
                  value={draft.dimensions.width}
                  onChange={(e) => {
                    const v = Math.max(16, Number(e.target.value) || 36);
                    setDraft({
                      ...draft,
                      dimensions: { ...draft.dimensions, width: v, depth: v },
                    });
                  }}
                  className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-3 py-1.5 text-xs font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs text-slate-400 block mb-1">Initial Energy (SEU)</span>
                <input
                  type="number"
                  min={10}
                  max={2000}
                  value={draft.initialEnergy}
                  onChange={(e) =>
                    setDraft({ ...draft, initialEnergy: Math.max(10, Number(e.target.value) || 100) })
                  }
                  className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-3 py-1.5 text-xs font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs text-slate-400 block mb-1">Physics Backend</span>
                <select
                  value={draft.physicsBackend}
                  onChange={(e) =>
                    setDraft({ ...draft, physicsBackend: e.target.value as PhysicsBackendId })
                  }
                  className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-3 py-1.5 text-xs text-slate-100"
                >
                  <option value="rapier">Rapier 3D (WASM)</option>
                  <option value="fastworld">FastWorld (SoA Deterministic)</option>
                  <option value="reference">ReferencePhysics (Deterministic TS)</option>
                  <option value="webgpu-compute">WebGPU WGSL Compute (Auto-fallback)</option>
                </select>
              </label>

              <label className="block">
                <span className="text-xs text-slate-400 block mb-1">Execution Mode</span>
                <select
                  value={draft.executionMode}
                  onChange={(e) =>
                    setDraft({ ...draft, executionMode: e.target.value as ExecutionMode })
                  }
                  className="w-full bg-[#0B0E17] border border-[#1E293B] rounded px-3 py-1.5 text-xs text-slate-100"
                >
                  <option value="adaptive">Adaptive</option>
                  <option value="scientific">Scientific (Fixed & Reproducible)</option>
                  <option value="headless">Headless (Rendering Off)</option>
                </select>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#1E293B]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 text-xs text-slate-300 bg-[#182032] border border-[#283548] rounded hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-medium bg-cyan-500 text-slate-950 rounded hover:bg-cyan-400"
              >
                Initialize Universe
              </button>
            </div>
          </form>
        ) : (
          <div className="p-5 space-y-4">
            {/* Portable File Export / Import */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1E293B]">
              <div className="text-xs text-slate-400">
                Snapshots include schema v4 integrity checksum (auto-migrates v0/v1/v2/v3), PRNG state, wave/field state, lineage genealogy, energy ledger, streams, and animals.
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onExportCurrentFile}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#182032] border border-[#283548] rounded hover:border-cyan-500/50"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Export File</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-950 bg-cyan-500 rounded hover:bg-cyan-400"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import File</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const text = await file.text();
                    onImportFile(text);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>

            {statusMessage && (
              <div className="text-xs font-mono text-cyan-300 bg-[#0B0E17] border border-cyan-500/30 rounded px-3 py-2">
                {statusMessage}
              </div>
            )}

            {/* Local OPFS / IndexedDB List */}
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {savedList.length === 0 ? (
                <div className="text-xs text-slate-500 py-8 text-center">
                  No local snapshots saved yet. Click Save in the top bar to checkpoint the universe.
                </div>
              ) : (
                savedList.map((item) => (
                  <div
                    key={`${item.storageMedium}-${item.key}`}
                    className="bg-[#0B0E17] border border-[#1E293B] rounded px-3 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-100 truncate">{item.name}</div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                        Tick {item.tick} · Pop {item.population} · {item.physicsBackend} ·{' '}
                        {item.storageMedium.toUpperCase()} · {(item.bytes / 1024).toFixed(1)} KB
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onLoadLocal(item)}
                        className="px-2.5 py-1 text-xs font-medium bg-[#182032] text-cyan-300 border border-cyan-500/40 rounded hover:bg-cyan-500/15"
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLocal(item)}
                        title="Delete snapshot"
                        className="p-1.5 text-slate-400 hover:text-rose-400 bg-[#111622] border border-[#1E293B] rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
