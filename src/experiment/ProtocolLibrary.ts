import type {
  ExperimentProtocol,
  InterventionKind,
  ScheduledIntervention,
  UniverseConfig,
} from '../contracts/scientificContracts';
import { createDefaultUniverseConfig } from '../simulation/SimulationKernel/SimulationKernel';

const VALID_INTERVENTIONS = new Set<InterventionKind>([
  'stream-regime-shift',
  'optical-pulse',
  'zero-sum-energy-shift',
]);

/**
 * Curated Reproducible Scientific Protocol Packs (Phase 5).
 *
 * Each protocol bundles an explicit scientific hypothesis, deterministic UniverseConfig,
 * and optional tick-scheduled perturbations so researchers can launch, reproduce, and
 * exchange compact JSON experiment protocols across devices.
 */
export function getBuiltInProtocols(): ExperimentProtocol[] {
  const base = createDefaultUniverseConfig();

  return [
    {
      format: 'bayesian-universe-protocol',
      version: 1,
      id: 'proto-baseline-equilibrium',
      name: 'Baseline Information Equilibrium',
      category: 'equilibrium',
      hypothesis:
        'Under stationary Bernoulli bit-streams and fixed SEU budgets, order-3 UnifiedMachines converge toward high predictive quality while reducing mean Free-Energy Surprise.',
      expectedObservables:
        'Monotonic decline in surprise bits, stable SharedPlatonicSpaces clustering, and exact 0.00 SEU conservation residual.',
      config: {
        ...structuredClone(base),
        id: 'proto-baseline-equilibrium',
        name: 'Baseline Information Equilibrium',
        seed: 133742,
        population: 80,
        initialEnergy: 110,
        physicsBackend: 'fastworld',
        executionMode: 'scientific',
      },
      scheduledInterventions: [],
    },
    {
      format: 'bayesian-universe-protocol',
      version: 1,
      id: 'proto-regime-shift-shock',
      name: 'Regime Shift Adaptation Shock',
      category: 'perturbation',
      hypothesis:
        'Inverting generative stream probabilities (1 - P) at tick 40 and pulsing optical signatures at tick 80 induces transient Free-Energy Surprise spikes followed by local Bayesian re-calibration.',
      expectedObservables:
        'Sharp surprise peak at T40 and T80, spherical surprise wavefront bursts, and gradual predictivity recovery without global resets.',
      config: {
        ...structuredClone(base),
        id: 'proto-regime-shift-shock',
        name: 'Regime Shift Adaptation Shock',
        seed: 404040,
        population: 90,
        initialEnergy: 120,
        physicsBackend: 'fastworld',
        executionMode: 'scientific',
      },
      scheduledInterventions: [
        { id: 'sched-regime-t40', atTick: 40, kind: 'stream-regime-shift', executed: false },
        { id: 'sched-optics-t80', atTick: 80, kind: 'optical-pulse', executed: false },
      ],
    },
    {
      format: 'bayesian-universe-protocol',
      version: 1,
      id: 'proto-evolutionary-radiation',
      name: 'Conservative Evolutionary Radiation',
      category: 'evolution',
      hypothesis:
        'Enabling conservative 50/50 SEU division with tape-topology mutation creates multi-generation founder clades competing across linear, circular, and Möbius topologies.',
      expectedObservables:
        'Generation depth ≥ 3, founder clade divergence in Lineage Genealogy, and strictly zero SEU residual across every birth.',
      config: {
        ...structuredClone(base),
        id: 'proto-evolutionary-radiation',
        name: 'Conservative Evolutionary Radiation',
        seed: 777001,
        population: 48,
        initialEnergy: 165,
        physicsBackend: 'fastworld',
        executionMode: 'scientific',
        evolution: {
          enabled: true,
          reproductionThresholdSEU: 130,
          mutationRate: 0.28,
          maxPopulationCap: 260,
        },
      },
      scheduledInterventions: [],
    },
    {
      format: 'bayesian-universe-protocol',
      version: 1,
      id: 'proto-spectral-occlusion-maze',
      name: 'Optical Occlusion & Spectral Niche',
      category: 'optics',
      hypothesis:
        'Dense mixed opaque and translucent obstacles with 6 spectral light sources create spatial sensory gradients evaluated strictly by SpectralOpticsEngine.',
      expectedObservables:
        'High variance in arrived vs. occluded optical events, directional incidence-cosine selectivity, and spatially localized learning costs.',
      config: {
        ...structuredClone(base),
        id: 'proto-spectral-occlusion-maze',
        name: 'Optical Occlusion & Spectral Niche',
        seed: 888512,
        population: 72,
        initialEnergy: 115,
        obstacleCount: 12,
        lightSourceCount: 6,
        physicsBackend: 'fastworld',
        executionMode: 'scientific',
      },
      scheduledInterventions: [
        { id: 'sched-optics-t50', atTick: 50, kind: 'optical-pulse', executed: false },
      ],
    },
    {
      format: 'bayesian-universe-protocol',
      version: 1,
      id: 'proto-thermodynamic-gradient',
      name: 'Zero-Sum Thermodynamic Gradient',
      category: 'thermodynamics',
      hypothesis:
        'Redistributing 15% SEU from X<0 to X≥0 animals at tick 30 shifts internal information-market clearing prices across hemispheres while conserving total universe SEU.',
      expectedObservables:
        'Asymmetric survival/reproduction pressure across hemispheres, clearing-price response, and conservation residual < 1e-9 SEU.',
      config: {
        ...structuredClone(base),
        id: 'proto-thermodynamic-gradient',
        name: 'Zero-Sum Thermodynamic Gradient',
        seed: 314159,
        population: 84,
        initialEnergy: 110,
        physicsBackend: 'fastworld',
        executionMode: 'scientific',
        evolution: {
          enabled: true,
          reproductionThresholdSEU: 125,
          mutationRate: 0.15,
          maxPopulationCap: 220,
        },
      },
      scheduledInterventions: [
        { id: 'sched-seu-t30', atTick: 30, kind: 'zero-sum-energy-shift', executed: false },
      ],
    },
    {
      format: 'bayesian-universe-protocol',
      version: 1,
      id: 'proto-vortex-wave-regime',
      name: 'High-Density Vortex & Wave Regime',
      category: 'waves',
      hypothesis:
        'High agent density inside a compact chamber maximizes collision-contact information trades and excites coherent 3D velocity-curl vortices (∇ × v) and expanding wavefronts.',
      expectedObservables:
        'Elevated activeWaveCount, activeVortexCount, and high spatial communication throughput visible in the 3D wave/field overlays.',
      config: {
        ...structuredClone(base),
        id: 'proto-vortex-wave-regime',
        name: 'High-Density Vortex & Wave Regime',
        seed: 999007,
        dimensions: {
          width: 26,
          height: 22,
          depth: 26,
          voxelResolution: 6,
        },
        population: 160,
        initialEnergy: 105,
        streamCount: 6,
        obstacleCount: 4,
        lightSourceCount: 4,
        physicsBackend: 'fastworld',
        executionMode: 'adaptive',
      },
      scheduledInterventions: [],
    },
  ];
}

export function createProtocolFromCurrentConfig(
  config: UniverseConfig,
  scheduledInterventions: ScheduledIntervention[] = [],
  hypothesis = 'Custom user-configured Bayesian Universe experiment protocol.'
): ExperimentProtocol {
  return {
    format: 'bayesian-universe-protocol',
    version: 1,
    id: `proto-custom-${Date.now()}`,
    name: `${config.name} Protocol`,
    category: 'equilibrium',
    hypothesis,
    expectedObservables:
      'Reproducible seeded trajectory preserving EnergyLedger conservation and audited interventions.',
    config: structuredClone(config),
    scheduledInterventions: scheduledInterventions.map((s) => ({
      id: s.id,
      atTick: Math.max(1, Math.floor(s.atTick)),
      kind: s.kind,
      executed: false,
    })),
  };
}

export function serializeProtocol(protocol: ExperimentProtocol): string {
  return JSON.stringify(protocol, null, 2);
}

export function parseAndValidateProtocol(rawJson: string): {
  valid: boolean;
  protocol?: ExperimentProtocol;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawJson) as Partial<ExperimentProtocol>;
    if (!parsed || parsed.format !== 'bayesian-universe-protocol') {
      return { valid: false, error: 'Invalid protocol format identifier.' };
    }
    if (parsed.version !== 1) {
      return { valid: false, error: `Unsupported protocol version: ${String(parsed.version)}.` };
    }
    if (!parsed.config || typeof parsed.config.seed !== 'number' || typeof parsed.config.population !== 'number') {
      return { valid: false, error: 'Protocol missing valid UniverseConfig (seed/population).' };
    }

    const base = createDefaultUniverseConfig();
    const mergedConfig: UniverseConfig = {
      ...base,
      ...parsed.config,
      dimensions: { ...base.dimensions, ...(parsed.config.dimensions ?? {}) },
      evolution: { ...base.evolution, ...(parsed.config.evolution ?? {}) },
    };

    const rawSched = Array.isArray(parsed.scheduledInterventions)
      ? parsed.scheduledInterventions
      : [];
    const scheduledInterventions: ScheduledIntervention[] = [];
    for (let i = 0; i < rawSched.length; i++) {
      const item = rawSched[i];
      if (!item || typeof item.atTick !== 'number' || !VALID_INTERVENTIONS.has(item.kind)) {
        return { valid: false, error: `Invalid scheduled intervention at index ${i}.` };
      }
      scheduledInterventions.push({
        id: item.id || `sched-${i + 1}`,
        atTick: Math.max(1, Math.floor(item.atTick)),
        kind: item.kind,
        executed: false,
      });
    }

    return {
      valid: true,
      protocol: {
        format: 'bayesian-universe-protocol',
        version: 1,
        id: parsed.id || `proto-imported-${Date.now()}`,
        name: parsed.name || mergedConfig.name,
        category: parsed.category ?? 'equilibrium',
        hypothesis: parsed.hypothesis || 'Imported scientific experiment protocol.',
        expectedObservables: parsed.expectedObservables || 'Reproducible trajectory & SEU conservation.',
        config: mergedConfig,
        scheduledInterventions,
      },
    };
  } catch (err) {
    return {
      valid: false,
      error: `Failed to parse protocol JSON: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
