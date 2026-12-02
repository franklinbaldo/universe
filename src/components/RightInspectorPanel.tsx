import { useState } from 'react';
import { ChevronLeft, ChevronRight, GitCompareArrows } from 'lucide-react';
import type {
  IBayesianAnimalState,
  ObservationMode,
} from '../contracts/scientificContracts';

interface RightInspectorPanelProps {
  animal: IBayesianAnimalState | null;
  totalPopulation: number;
  observationMode: ObservationMode;
  onSelectAnimal: (id: number) => void;
  onSetObservationMode: (mode: ObservationMode) => void;
  onCompareAnimal?: (id: number) => void;
}

type InspectorTab = 'machines' | 'anatomy' | 'sensory';

export function RightInspectorPanel({
  animal,
  totalPopulation,
  observationMode,
  onSelectAnimal,
  onSetObservationMode,
  onCompareAnimal,
}: RightInspectorPanelProps) {
  const [tab, setTab] = useState<InspectorTab>('machines');

  const activeTab: InspectorTab =
    observationMode === 'anatomy'
      ? 'anatomy'
      : observationMode === 'sensory'
        ? 'sensory'
        : tab;

  const handleStepAnimal = (delta: number) => {
    if (totalPopulation <= 0) return;
    const current = animal?.id ?? 1;
    let next = current + delta;
    if (next < 1) next = totalPopulation;
    if (next > totalPopulation) next = 1;
    onSelectAnimal(next);
  };

  const provenanceLabel =
    animal?.provenance === 'canonical-papers'
      ? 'Canonical papers model'
      : animal?.provenance === 'provisional-phase2'
        ? 'Provisional Phase 2 adapter · Not canonical papers'
        : 'Provisional Phase 1 adapter · Not canonical papers';

  return (
    <aside className="w-80 shrink-0 bg-[#111622] border-l border-[#1E293B] flex flex-col h-full overflow-hidden">
      {/* Header + Animal Switcher */}
      <div className="px-4 py-2.5 border-b border-[#1E293B] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold text-slate-200 tracking-wide truncate">
            {animal ? `Animal #${animal.id} · Gen ${animal.generation}` : 'Animal Inspector'}
          </h2>
          <div className="text-[10px] text-amber-400/90 mt-0.5 truncate">
            {provenanceLabel}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {animal && onCompareAnimal && (
            <button
              type="button"
              onClick={() => onCompareAnimal(animal.id)}
              title="Compare this animal's Beta posteriors & Platonic coordinates in Population Atlas"
              aria-label="Compare animal in Population Atlas"
              className="p-1 rounded bg-cyan-500/10 border border-cyan-500/35 text-cyan-300 hover:bg-cyan-500/20"
            >
              <GitCompareArrows className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => handleStepAnimal(-1)}
            title="Previous Animal"
            aria-label="Previous Animal"
            className="p-1 rounded bg-[#0B0E17] border border-[#1E293B] text-slate-300 hover:text-white hover:border-slate-600"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleStepAnimal(1)}
            title="Next Animal"
            aria-label="Next Animal"
            className="p-1 rounded bg-[#0B0E17] border border-[#1E293B] text-slate-300 hover:text-white hover:border-slate-600"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!animal ? (
        <div className="flex-1 flex items-center justify-center p-6 text-center">
          <div className="space-y-2">
            <p className="text-xs text-slate-300">No animal selected.</p>
            <p className="text-[11px] text-slate-500">
              Click any agent inside the 3D universe or use the selector arrows above.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Core Telemetry Summary */}
          <div className="p-4 border-b border-[#1E293B] space-y-3">
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 font-mono tabular-nums">
              <div>
                <div className="text-[10px] font-sans text-slate-400">Simulated Energy</div>
                <div className="text-sm font-semibold text-amber-300">
                  {animal.energy.toFixed(2)}{' '}
                  <span className="text-[10px] font-normal text-slate-400">SEU</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] font-sans text-slate-400">Age / Lineage</div>
                <div className="text-sm font-semibold text-slate-100">
                  {animal.ageTicks}{' '}
                  <span className="text-[10px] font-normal text-slate-400">
                    t · {animal.parentId ? `P#${animal.parentId}` : 'Root'}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[10px] font-sans text-slate-400">Predictive Quality</div>
                <div className="text-sm font-semibold text-cyan-300">
                  {(animal.predictiveQuality * 100).toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-[10px] font-sans text-slate-400">Free Energy Surprise</div>
                <div className="text-sm font-semibold text-slate-100">
                  {animal.freeEnergySurpriseBits.toFixed(3)}{' '}
                  <span className="text-[10px] font-normal text-slate-400">bits</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] font-sans text-slate-400">Beta KL / Entropy</div>
                <div className="text-xs text-slate-200">
                  {animal.klDivergenceBits.toFixed(4)} / {animal.entropy.toFixed(2)}b
                </div>
              </div>
              <div>
                <div className="text-[10px] font-sans text-slate-400">Market Clearing</div>
                <div className="text-xs text-emerald-300">
                  {animal.marketClearingPriceSEU.toFixed(4)} SEU/b
                </div>
              </div>
            </div>

            <div className="text-[11px] font-mono tabular-nums text-slate-400 pt-2 border-t border-[#1E293B] flex justify-between">
              <span>
                ({animal.position.x.toFixed(1)}, {animal.position.y.toFixed(1)},{' '}
                {animal.position.z.toFixed(1)})
              </span>
              <span>Clock {(animal.localClockPhase * 360).toFixed(0)}°</span>
            </div>

            <div className="grid grid-cols-3 gap-1 bg-[#0B0E17] p-0.5 rounded border border-[#1E293B]">
              {(
                [
                  { id: 'machines', label: 'Machines' },
                  { id: 'anatomy', label: 'Anatomy' },
                  { id: 'sensory', label: 'Sensory' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    if (t.id === 'anatomy') onSetObservationMode('anatomy');
                    else if (t.id === 'sensory') onSetObservationMode('sensory');
                    else if (observationMode === 'anatomy' || observationMode === 'sensory') {
                      onSetObservationMode('animal');
                    }
                  }}
                  className={`py-1 text-[11px] font-medium rounded transition-colors ${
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

          {/* Tab Content */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {activeTab === 'machines' && (
              <>
                {animal.machines.map((m) => (
                  <div
                    key={m.id}
                    className="bg-[#0B0E17] border border-[#1E293B] rounded p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200 font-mono">{m.id}</span>
                      <span className="text-[11px] text-slate-400">
                        {m.boundStreamId} · {m.tape.topology}
                      </span>
                    </div>

                    <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-400">
                      <span>P(1)={(m.lastPrediction * 100).toFixed(1)}%</span>
                      <span>KL={m.klDivergenceBits.toFixed(4)}b</span>
                      <span>
                        H={m.tape.headPosition}
                        {m.tape.topology === 'mobius' ? ` (p${m.tape.twistParity})` : ''}
                      </span>
                    </div>

                    {m.coupledFromMachineId && (
                      <div className="text-[10px] font-mono text-cyan-400/90">
                        Coupled input ← {m.coupledFromMachineId}
                      </div>
                    )}

                    {/* Probabilistic Tape Ribbon with Deterministic Head */}
                    <div>
                      <div className="text-[10px] text-slate-500 mb-1">
                        Probabilistic Tape ({m.tape.length} slots · {m.tape.topology})
                      </div>
                      <div
                        className="grid gap-0.5"
                        style={{ gridTemplateColumns: `repeat(${m.tape.length}, minmax(0, 1fr))` }}
                      >
                        {m.tape.probabilities.map((p, idx) => {
                          const isHead = idx === m.tape.headPosition;
                          return (
                            <div
                              key={idx}
                              title={`Slot ${idx}: P(1)=${p.toFixed(2)}${isHead ? ' [HEAD]' : ''}`}
                              className={`h-5 rounded-[2px] flex items-end overflow-hidden border ${
                                isHead ? 'border-cyan-400' : 'border-[#1E293B]'
                              } bg-[#111622]`}
                            >
                              <div
                                className={isHead ? 'w-full bg-cyan-400' : 'w-full bg-slate-500/70'}
                                style={{ height: `${Math.round(p * 100)}%` }}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Local Order-3 Bayesian Context Cells */}
                    <div className="pt-1 border-t border-[#1E293B]">
                      <div className="text-[10px] text-slate-500 mb-1">
                        Order-{m.contextOrder} Context-Tree Cells ({m.cells.length} Beta posteriors)
                      </div>
                      <div className="grid grid-cols-2 gap-1 text-[10px] font-mono tabular-nums">
                        {m.cells.map((c) => (
                          <div
                            key={c.id}
                            className="bg-[#111622] px-1.5 py-1 rounded border border-[#1E293B] flex justify-between"
                          >
                            <span className="text-slate-400">
                              {c.contextMask.toString(2).padStart(m.contextOrder, '0')}
                            </span>
                            <span className="text-slate-200">
                              μ={c.posteriorMean.toFixed(2)} ({c.updates})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </>
            )}

            {activeTab === 'anatomy' && (
              <div className="space-y-3">
                <div className="bg-[#0B0E17] border border-[#1E293B] rounded p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">Semantic Organ</span>
                    <span
                      className="w-4 h-4 rounded-sm border border-slate-600"
                      style={{
                        backgroundColor: `rgb(${Math.round(
                          animal.semanticOrgan.platonicCoords[0] * 255
                        )}, ${Math.round(
                          animal.semanticOrgan.platonicCoords[1] * 255
                        )}, ${Math.round(animal.semanticOrgan.platonicCoords[2] * 255)})`,
                      }}
                      title="Learned SharedPlatonicSpaces RGB projection"
                    />
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400">
                    Platonic ({animal.semanticOrgan.platonicCoords.map((v) => v.toFixed(2)).join(', ')}) ·
                    Word #{animal.semanticOrgan.lastWordIndex} · Coherence{' '}
                    {(animal.semanticOrgan.coherence * 100).toFixed(0)}%
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-300">
                    Anatomical Nodes ({animal.anatomyNodes.length})
                  </div>
                  {animal.anatomyNodes.map((n) => (
                    <div
                      key={n.id}
                      className="bg-[#0B0E17] border border-[#1E293B] rounded px-2.5 py-2 flex items-center justify-between text-[11px]"
                    >
                      <div>
                        <div className="text-slate-200 font-medium">{n.label}</div>
                        <div className="text-[10px] text-slate-500 capitalize">
                          {n.kind} · {n.energyCostPerTick.toFixed(3)} SEU/tick
                        </div>
                      </div>
                      <div className="font-mono tabular-nums text-cyan-300">
                        {(n.activity * 100).toFixed(0)}%
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-300">
                    Internal Information Market Trades
                  </div>
                  {animal.recentMarketTrades.length === 0 ? (
                    <p className="text-[11px] text-slate-500">No internal trades recorded yet.</p>
                  ) : (
                    <div className="space-y-1">
                      {animal.recentMarketTrades
                        .slice(-5)
                        .reverse()
                        .map((tr, i) => (
                          <div
                            key={`${tr.tick}-${i}`}
                            className="text-[10px] font-mono tabular-nums text-slate-400 flex justify-between bg-[#0B0E17] px-2 py-1 rounded border border-[#1E293B]"
                          >
                            <span>
                              T{tr.tick} {tr.sellerOrganId}→{tr.buyerOrganId}
                            </span>
                            <span className="text-amber-300">
                              +{tr.informationGainBits.toFixed(3)}b @ {tr.clearingPriceSEU.toFixed(3)}
                            </span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'sensory' && (
              <div className="space-y-3">
                <div className="text-[11px] text-slate-400 leading-relaxed">
                  Events computed strictly by <span className="text-slate-200">SpectralOpticsEngine</span>{' '}
                  (transmittance & directional receptive cone) — never from Babylon.js scene lights.
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-300">
                    Spectral Optical Arrivals ({animal.recentSensoryEvents.length})
                  </div>
                  {animal.recentSensoryEvents.map((ev) => (
                    <div
                      key={ev.sourceId}
                      className="bg-[#0B0E17] border border-[#1E293B] rounded p-2.5 text-[11px] font-mono tabular-nums space-y-1"
                    >
                      <div className="flex justify-between">
                        <span className="text-slate-200">{ev.sourceId}</span>
                        <span
                          className={
                            !ev.arrived
                              ? 'text-rose-400'
                              : ev.transmittance < 0.95
                                ? 'text-cyan-300'
                                : 'text-emerald-400'
                          }
                        >
                          {!ev.arrived
                            ? `✖ Occluded (${ev.occludedByObstacleId})`
                            : ev.transmittance < 0.95
                              ? `◐ Transm ${(ev.transmittance * 100).toFixed(0)}%`
                              : '● Direct Arrival'}
                        </span>
                      </div>
                      <div className="flex justify-between text-[10px] text-slate-400">
                        <span>d={ev.distance.toFixed(1)}u</span>
                        <span>cos={ev.incidenceCosine.toFixed(2)}</span>
                        <span>I={ev.perceivedIntensity.toFixed(3)} · b={ev.decodedBit}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5 pt-2 border-t border-[#1E293B]">
                  <div className="text-[11px] font-semibold text-slate-300">
                    Spatial & Contact Communications ({animal.recentCommunications.length})
                  </div>
                  {animal.recentCommunications.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      No spatial broadcast or contact bit-exchanges yet.
                    </p>
                  ) : (
                    animal.recentCommunications
                      .slice(-6)
                      .reverse()
                      .map((c, idx) => (
                        <div
                          key={`${c.tick}-${idx}`}
                          className="bg-[#0B0E17] border border-[#1E293B] rounded px-2.5 py-1.5 text-[10px] font-mono tabular-nums flex justify-between"
                        >
                          <span className="text-slate-300">
                            T{c.tick} #{c.fromAnimalId}↔#{c.toAnimalId} (
                            {c.channel === 'collision-contact' ? 'contact' : 'bcast'})
                          </span>
                          <span className="text-cyan-300">
                            {c.bitsExchanged}b · Δ={c.semanticDistance.toFixed(2)}
                          </span>
                        </div>
                      ))
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
