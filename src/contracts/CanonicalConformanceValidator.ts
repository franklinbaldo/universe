import type {
  CanonicalConformanceReport,
  ContractProvenance,
  ConformanceCheckItem,
  IPhysicsBackend,
  IScientificOpticsEngine,
  IUnifiedMachineAdapter,
  ObstacleDef,
  PhysicalLightSource,
  UniverseDimensions,
} from './scientificContracts';
import { betaKlDivergenceBits, UnifiedMachineEngine } from '../simulation/BayesianAnimals/UnifiedMachineEngine';
import { SpectralOpticsEngine } from '../simulation/Optics/SpectralOpticsEngine';
import { FastWorldPhysics } from '../simulation/PhysicsBackend/FastWorldPhysics';
import { EnergyLedger } from '../simulation/SimulationKernel/EnergyLedger';
import { RandomState } from '../simulation/SimulationKernel/RandomState';

export type ConformanceLedger = Pick<EnergyLedger, 'reset' | 'recordInjection' | 'recordMetabolic' | 'recordLearning' | 'recordMotor' | 'recordSensory' | 'recordMarketTransfer' | 'setActiveAnimalEnergySum' | 'snapshot'> & { readonly provenance: ContractProvenance };

export interface ConformanceCandidateAdapters {
  machineAdapter?: IUnifiedMachineAdapter;
  physicsFactory?: () => IPhysicsBackend;
  opticsEngine?: IScientificOpticsEngine;
  ledgerFactory?: () => ConformanceLedger;
  betaKl?: (a1: number, b1: number, a0: number, b0: number) => number;
}

/**
 * Canonical Contract Conformance Validator (Phase 12 — franklinbaldo/papers Drop-In Kit).
 *
 * Empirically certifies any drop-in implementation of `IUnifiedMachineAdapter`,
 * `IPhysicsBackend`, `IScientificOpticsEngine`, and `EnergyLedger` against strict
 * mathematical invariants without fabricating canonical `franklinbaldo/papers` internals.
 */
export async function runCanonicalConformanceSuite(
  candidates?: ConformanceCandidateAdapters
): Promise<CanonicalConformanceReport> {
  const machineAdapter = candidates?.machineAdapter ?? new UnifiedMachineEngine();
  const physicsFactory = candidates?.physicsFactory ?? (() => new FastWorldPhysics());
  const opticsEngine = candidates?.opticsEngine ?? new SpectralOpticsEngine();

  const checks: ConformanceCheckItem[] = [];

  // 1. UnifiedMachine: Beta posterior conservation & Brier bounds
  {
    const t0 = performance.now();
    const rng = new RandomState(9001);
    const m = machineAdapter.createMachine('conf-m1', 'stream-1', 'linear', () => rng.nextFloat());
    const alphaBefore = m.cells[0].alpha;
    const betaBefore = m.cells[0].beta;
    const out1 = machineAdapter.stepMachine(m, 1, 0);
    const out0 = machineAdapter.stepMachine(m, 0, 0);
    const alphaDelta = m.cells[0].alpha - alphaBefore;
    const betaDelta = m.cells[0].beta - betaBefore;
    const passed =
      Math.abs(alphaDelta - 1) < 1e-9 &&
      Math.abs(betaDelta - 1) < 1e-9 &&
      out1.predictedProb > 0 &&
      out1.predictedProb < 1 &&
      out0.freeEnergySurpriseBits >= 0 &&
      m.predictiveQuality >= 0 &&
      m.predictiveQuality <= 1;

    checks.push({
      id: 'um-beta-posterior',
      subsystem: 'UnifiedMachine',
      contractInvariant: 'Conjugate Beta posterior mass conservation (Δα=1, Δβ=1) & bounded Brier quality',
      provenance: machineAdapter.provenance,
      passed,
      measuredValue: `Δα=${alphaDelta.toFixed(3)}, Δβ=${betaDelta.toFixed(3)}, Q=${m.predictiveQuality.toFixed(4)}`,
      threshold: 'Δα=1, Δβ=1, Q∈[0,1]',
      durationMs: performance.now() - t0,
    });
  }

  // 2. UnifiedMachine: Exact Beta KL divergence Gibbs inequality & identity
  {
    const t0 = performance.now();
    const kl = candidates?.betaKl ?? betaKlDivergenceBits;
    const klSelf = kl(3.5, 2.25, 3.5, 2.25);
    const klShift = kl(4.5, 2.25, 3.5, 2.25);
    const passed = Math.abs(klSelf) < 1e-9 && klShift > 0 && Number.isFinite(klShift);
    checks.push({
      id: 'um-kl-gibbs',
      subsystem: 'UnifiedMachine',
      contractInvariant: 'Exact Beta KL divergence satisfies KL(P||P)=0 and KL(P||Q)>0 (Gibbs inequality)',
      provenance: candidates?.betaKl ? machineAdapter.provenance : 'provisional-phase2',
      passed,
      measuredValue: `KL(self)=${klSelf.toExponential(1)}, KL(shift)=${klShift.toFixed(5)} bits`,
      threshold: 'KL(self)<1e-9, KL(shift)>0',
      durationMs: performance.now() - t0,
    });
  }

  // 3. UnifiedMachine: Möbius tape non-orientable parity flip on wrap
  {
    const t0 = performance.now();
    const rng = new RandomState(9002);
    const m = machineAdapter.createMachine('conf-mobius', 'stream-1', 'mobius', () => rng.nextFloat());
    m.tape.headPosition = m.tape.length - 1;
    m.tape.headDirection = 1;
    const parityBefore = m.tape.twistParity;
    machineAdapter.stepMachine(m, 1, 0);
    const parityAfter = m.tape.twistParity;
    const passed = parityBefore !== parityAfter;
    checks.push({
      id: 'um-mobius-parity',
      subsystem: 'UnifiedMachine',
      contractInvariant: 'Möbius tape topology flips twistParity on boundary wrap traversal',
      provenance: machineAdapter.provenance,
      passed,
      measuredValue: `parity ${parityBefore} → ${parityAfter} (head=${m.tape.headPosition})`,
      threshold: 'parityAfter !== parityBefore',
      durationMs: performance.now() - t0,
    });
  }

  // 4. PhysicsBackend: Bit-identical deterministic replay across identical runs
  {
    const t0 = performance.now();
    const dims: UniverseDimensions = { width: 24, height: 20, depth: 24, voxelResolution: 4 };
    const obstacles: ObstacleDef[] = [
      {
        id: 'conf-obs',
        position: { x: 0, y: 0, z: 0 },
        halfExtents: { x: 1.5, y: 2.0, z: 1.5 },
        opticalOpacity: 1.0,
      },
    ];
    const initBodies = [
      { id: 1, position: { x: -4, y: 1, z: 0 }, velocity: { x: 2.2, y: -0.4, z: 0.7 }, radius: 0.5, mass: 1 },
      { id: 2, position: { x: 4, y: -1, z: 0.2 }, velocity: { x: -1.9, y: 0.6, z: -0.5 }, radius: 0.5, mass: 1 },
    ];

    const runOnce = async () => {
      const p = physicsFactory();
      await p.init(dims, obstacles);
      p.syncBodies(initBodies.map((b) => ({ ...b, position: { ...b.position }, velocity: { ...b.velocity } })));
      for (let step = 0; step < 15; step++) {
        p.applyImpulse(1, { x: 0.05, y: 0.01, z: -0.02 });
        p.step(1 / 30);
      }
      const tr = p.readTransforms();
      const prov = p.provenance;
      p.dispose();
      return { tr, prov };
    };

    const runA = await runOnce();
    const runB = await runOnce();
    let maxPosDiff = 0;
    for (let i = 0; i < runA.tr.length; i++) {
      const a = runA.tr[i].position;
      const b = runB.tr[i].position;
      maxPosDiff = Math.max(
        maxPosDiff,
        Math.abs(a.x - b.x),
        Math.abs(a.y - b.y),
        Math.abs(a.z - b.z)
      );
    }
    const passed = runA.tr.length === 2 && maxPosDiff < 1e-12;
    checks.push({
      id: 'phys-determinism',
      subsystem: 'PhysicsBackend',
      contractInvariant: 'Identical initial bodies + impulses produce deterministic replay (L∞ < 1e-12)',
      provenance: runA.prov,
      passed,
      measuredValue: `L∞=${maxPosDiff.toExponential(2)} (${runA.tr.length} bodies)`,
      threshold: 'L∞ < 1e-12',
      durationMs: performance.now() - t0,
    });
  }

  // 5. ScientificOpticsEngine: Opaque occlusion = 0 transmittance & translucent Beer-Lambert bounds
  {
    const t0 = performance.now();
    const emitter: PhysicalLightSource = {
      id: 'conf-light',
      position: { x: 10, y: 0, z: 0 },
      intensity: 4.0,
      wavelengthBand: 0,
      emissionBitPattern: [1, 0, 1, 1],
    };
    const opaqueWall: ObstacleDef = {
      id: 'conf-opaque',
      position: { x: 5, y: 0, z: 0 },
      halfExtents: { x: 1, y: 4, z: 4 },
      opticalOpacity: 1.0,
    };
    const filterWall: ObstacleDef = {
      id: 'conf-filter',
      position: { x: 5, y: 0, z: 0 },
      halfExtents: { x: 1, y: 4, z: 4 },
      opticalOpacity: 0.5,
    };

    const clearEv = opticsEngine.evaluateAnimalSensors(1, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, [emitter], [])[0];
    const filtEv = opticsEngine.evaluateAnimalSensors(1, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, [emitter], [filterWall])[0];
    const occEv = opticsEngine.evaluateAnimalSensors(1, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, [emitter], [opaqueWall])[0];

    const passed =
      clearEv.arrived &&
      Math.abs(clearEv.transmittance - 1.0) < 1e-6 &&
      filtEv.arrived &&
      filtEv.transmittance > 0 &&
      filtEv.transmittance < 1.0 &&
      !occEv.arrived &&
      occEv.transmittance === 0;

    checks.push({
      id: 'optics-transmittance',
      subsystem: 'ScientificOptics',
      contractInvariant: 'Clear T=1.0, translucent Beer-Lambert 0<T<1, opaque occlusion T=0 (decoupled from GPU)',
      provenance: opticsEngine.provenance,
      passed,
      measuredValue: `clear=${clearEv.transmittance.toFixed(2)}, filter=${filtEv.transmittance.toFixed(2)}, opaque=${occEv.transmittance.toFixed(2)}`,
      threshold: 'clear=1, 0<filter<1, opaque=0',
      durationMs: performance.now() - t0,
    });
  }

  // 6. EnergyLedger: Zero conservation residual across multi-category SEU accounting
  {
    const t0 = performance.now();
    const ledger = candidates?.ledgerFactory?.() ?? Object.assign(new EnergyLedger(), { provenance: 'provisional-phase1' as const });
    ledger.reset(500);
    ledger.recordInjection(100);
    ledger.recordMetabolic(12.5);
    ledger.recordLearning(7.25);
    ledger.recordMotor(5.25);
    ledger.recordSensory(3.0);
    ledger.recordMarketTransfer(18.0);
    ledger.setActiveAnimalEnergySum(600 - 28.0);
    const snap = ledger.snapshot();
    const expected = snap.totalInjected - snap.totalActiveInAnimals - snap.totalMetabolicConsumed - snap.totalLearningConsumed - snap.totalMotorConsumed - snap.totalSensoryConsumed;
    const passed = Math.abs(expected) < 1e-10 && Math.abs(snap.conservationResidual - expected) < 1e-10 && snap.unit === 'SEU' && snap.totalInjected === 600 && snap.totalActiveInAnimals === 572 && snap.totalMetabolicConsumed === 12.5 && snap.totalLearningConsumed === 7.25 && snap.totalMotorConsumed === 5.25 && snap.totalSensoryConsumed === 3 && snap.totalMarketVolume === 18;
    checks.push({
      id: 'ledger-seu-conservation',
      subsystem: 'EnergyLedger',
      contractInvariant: 'Strict SEU accounting conservation (injected - active - consumed = 0)',
      provenance: ledger.provenance,
      passed,
      measuredValue: `residual=${snap.conservationResidual.toExponential(2)} SEU`,
      threshold: '|residual| < 1e-10',
      durationMs: performance.now() - t0,
    });
  }

  const passedChecks = checks.filter((c) => c.passed).length;
  const provisionalAdaptersDetected = Array.from(
    new Set(
      checks
        .filter((c) => c.provenance !== 'canonical-papers')
        .map((c) => `${c.subsystem} (${c.provenance})`)
    )
  );

  return {
    generatedAtIso: new Date().toISOString(),
    totalChecks: checks.length,
    passedChecks,
    allPassed: passedChecks === checks.length,
    // Smoke checks alone cannot establish equivalence to a pinned papers revision.
    canonicalReady: false,
    provisionalAdaptersDetected,
    checks,
  };
}
