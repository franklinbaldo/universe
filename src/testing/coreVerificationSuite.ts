import { runCanonicalConformanceSuite } from '../contracts/CanonicalConformanceValidator';
import { CounterfactualBranchRunner } from '../experiment/CounterfactualBranchRunner';
import {
  analyzeNetworkAndMarket,
  exportCommunicationEdgesCsv,
  exportNetworkMarketMarkdown,
} from '../experiment/NetworkMarketAnalyzer';
import { ParameterSweepRunner } from '../experiment/ParameterSweepRunner';
import {
  analyzePopulation,
  compareAnimals,
  computeGiniCoefficient,
  exportPopulationCensusCsv,
  exportPopulationReportMarkdown,
} from '../experiment/PopulationAnalyzer';
import {
  getBuiltInProtocols,
  parseAndValidateProtocol,
  serializeProtocol,
} from '../experiment/ProtocolLibrary';
import { TelemetryRecorder } from '../experiment/TelemetryRecorder';
import {
  TrajectoryRecorder,
  buildExperimentPublicationBundle,
  exportBundleMarkdown,
} from '../experiment/TrajectoryStudio';
import {
  HardwareAdapter,
  detectWasmSimdSupport,
  runCalibrationMicroBench,
} from '../hardware/HardwareAdapter';
import {
  createSnapshotEnvelope,
  validateAndMigrateSnapshot,
} from '../persistence/PersistenceService';
import { aggregateDistantAnimals } from '../renderer/SpatialAggregator';
import { LineageTracker } from '../simulation/BayesianAnimals/LineageTracker';
import {
  UnifiedMachineEngine,
  betaKlDivergenceBits,
} from '../simulation/BayesianAnimals/UnifiedMachineEngine';
import {
  ParallelBayesianPartitioner,
  WEBGPU_BAYESIAN_BETA_WGSL,
} from '../simulation/Compute/ParallelBayesianCompute';
import { WasmBayesianKernel } from '../simulation/Compute/WasmBayesianKernel';
import { WaveFieldSolver } from '../simulation/Fields/WaveFieldSolver';
import { SpectralOpticsEngine } from '../simulation/Optics/SpectralOpticsEngine';
import { FastWorldPhysics } from '../simulation/PhysicsBackend/FastWorldPhysics';
import {
  WEBGPU_INTEGRATE_WGSL,
  WebGPUComputePhysics,
} from '../simulation/PhysicsBackend/WebGPUComputePhysics';
import { EnergyLedger } from '../simulation/SimulationKernel/EnergyLedger';
import { RandomState } from '../simulation/SimulationKernel/RandomState';
import { Scheduler } from '../simulation/SimulationKernel/Scheduler';
import {
  SimulationKernel,
  createDefaultUniverseConfig,
} from '../simulation/SimulationKernel/SimulationKernel';

export interface VerificationTestResult {
  id: string;
  suite:
    | 'Persistence'
    | 'Scheduler'
    | 'HardwareAdapter'
    | 'Determinism'
    | 'Phase2Scientific'
    | 'Phase3Scale'
    | 'Phase4Research'
    | 'Phase5Protocols'
    | 'Phase6Environment'
    | 'Phase7Analytics'
    | 'Phase8NetworkSpecimens'
    | 'Phase9Parallel'
    | 'Phase10Scenarios'
    | 'Phase11Studio'
    | 'Phase12Canonical';
  name: string;
  passed: boolean;
  durationMs: number;
  detail: string;
}

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

async function runTest(
  id: string,
  suite: VerificationTestResult['suite'],
  name: string,
  fn: () => Promise<string> | string
): Promise<VerificationTestResult> {
  const t0 = performance.now();
  try {
    const detail = await fn();
    return {
      id,
      suite,
      name,
      passed: true,
      durationMs: performance.now() - t0,
      detail,
    };
  } catch (err) {
    return {
      id,
      suite,
      name,
      passed: false,
      durationMs: performance.now() - t0,
      detail: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Executable verification test suite covering Phase 1 core infrastructure
 * AND Phase 2 scientific adapters (UnifiedMachine, FastWorld, SpectralOptics,
 * v1->v2 persistence migration, and conservative evolution).
 */
export async function runCoreVerificationSuite(): Promise<VerificationTestResult[]> {
  const results: VerificationTestResult[] = [];

  // 1. Scheduler
  results.push(
    await runTest('sched-fixed-dt', 'Scheduler', 'Fixed timestep & single-tick advance', () => {
      const sched = new Scheduler(40);
      assert(Math.abs(sched.getFixedDt() - 0.025) < 1e-9, 'Expected dt = 1/40s');
      let seenTick = 0;
      let seenDt = 0;
      sched.stepSingle((tick, dt) => {
        seenTick = tick;
        seenDt = dt;
      });
      assert(seenTick === 1, 'Expected tick 1 after stepSingle');
      assert(Math.abs(seenDt - 0.025) < 1e-9, 'dt altered during stepSingle');

      sched.setTimeDilationFactor(0.5);
      sched.start();
      let dtDuringDilatedRun = 0;
      const ticks = sched.advanceWallClock(100, false, (_t, dt) => {
        dtDuringDilatedRun = dt;
      });
      assert(ticks === 2, `Expected 2 ticks in 100ms at 40Hz*0.5, got ${ticks}`);
      assert(Math.abs(dtDuringDilatedRun - 0.025) < 1e-9, 'Time dilation mutated fixed dt');
      return `Executed ${ticks} ticks at 0.5x dilation with invariant dt=0.025s`;
    })
  );

  // 2. RandomState
  results.push(
    await runTest('rng-restore', 'Determinism', 'RandomState seed & mid-stream restore', () => {
      const a = new RandomState(987654321);
      const b = new RandomState(987654321);
      for (let i = 0; i < 20; i++) {
        assert(a.nextUint32() === b.nextUint32(), `Divergence at call ${i}`);
      }
      const saved = a.serialize();
      const restored = RandomState.fromSerialized(saved);
      for (let i = 0; i < 50; i++) {
        assert(a.nextUint32() === restored.nextUint32(), `Post-restore divergence at ${i}`);
      }
      return 'Verified 70 bit-identical Xoshiro128** outputs across serialize/restore';
    })
  );

  // 3. EnergyLedger
  results.push(
    await runTest('energy-ledger', 'Determinism', 'EnergyLedger conservation accounting', () => {
      const ledger = new EnergyLedger();
      ledger.reset(500);
      ledger.recordInjection(25);
      ledger.recordMetabolic(10);
      ledger.recordLearning(5.5);
      ledger.recordMotor(4.5);
      ledger.recordSensory(2);
      ledger.setActiveAnimalEnergySum(503);
      const snap = ledger.snapshot();
      assert(
        Math.abs(snap.conservationResidual) < 1e-9,
        `Conservation residual non-zero: ${snap.conservationResidual}`
      );
      return `Injected=${snap.totalInjected} SEU, Consumed=${ledger.getTotalConsumed()} SEU, Residual=${snap.conservationResidual.toFixed(6)}`;
    })
  );

  // 4. Persistence v4 integrity + tamper rejection + v0/v1/v2/v3->v4 migration
  results.push(
    await runTest(
      'persist-integrity',
      'Persistence',
      'Snapshot v4 checksum, tamper rejection & v1->v2->v3->v4 migration',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 10;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);
        kernel.stepSingle();
        kernel.stepSingle();

        const payload = kernel.exportSnapshotPayload();
        const envelope = await createSnapshotEnvelope(payload);
        assert(envelope.schemaVersion === 4, 'Expected schemaVersion 4');
        const raw = JSON.stringify(envelope);

        const ok = await validateAndMigrateSnapshot(raw);
        assert(ok.valid && !!ok.envelope, `Expected valid v4 snapshot: ${ok.error}`);
        assert(ok.envelope.payload.tick === 2, 'Expected tick=2 in restored snapshot');

        // Tamper detection
        const tampered = JSON.parse(raw);
        tampered.payload.tick = 999;
        const bad = await validateAndMigrateSnapshot(JSON.stringify(tampered));
        assert(!bad.valid, 'Expected tampered snapshot to fail checksum validation');

        // Legacy v1 -> v2 -> v3 -> v4 chained migration
        const legacyV1 = JSON.parse(raw);
        legacyV1.schemaVersion = 1;
        delete legacyV1.payload.config.evolution;
        delete legacyV1.payload.animals[0].generation;
        delete legacyV1.payload.fieldState;
        delete legacyV1.payload.lineageRecords;
        delete legacyV1.payload.streamRegimeInverted;
        delete legacyV1.checksum;
        const migrated = await validateAndMigrateSnapshot(JSON.stringify(legacyV1));
        assert(migrated.valid && migrated.migrated, `Expected v1->v4 migration: ${migrated.error}`);
        assert(migrated.envelope?.schemaVersion === 4, 'Expected schemaVersion 4 post-migration');
        assert(migrated.envelope?.payload.animals[0].generation === 1, 'Expected generation=1 backfill');
        assert(!!migrated.envelope?.payload.fieldState, 'Expected fieldState backfill in v3');
        assert(
          Array.isArray(migrated.envelope?.payload.lineageRecords) &&
            migrated.envelope.payload.lineageRecords.length === cfg.population,
          'Expected lineageRecords backfill in v4'
        );

        kernel.dispose();
        return `Verified ${envelope.integrityAlgorithm} checksum, tamper rejection, and v1->v2->v3->v4 migration`;
      }
    )
  );

  // 5. Full kernel restore determinism on FastWorld
  results.push(
    await runTest(
      'kernel-restore-determinism',
      'Persistence',
      'Full kernel snapshot restore reproduces identical FastWorld trajectory',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 12;
        cfg.seed = 424242;
        cfg.physicsBackend = 'fastworld';

        const k1 = new SimulationKernel(cfg);
        await k1.init(cfg);
        for (let i = 0; i < 5; i++) k1.stepSingle();

        const midPayload = k1.exportSnapshotPayload();
        for (let i = 0; i < 5; i++) k1.stepSingle();

        const k2 = new SimulationKernel(cfg);
        await k2.restoreSnapshotPayload(midPayload);
        for (let i = 0; i < 5; i++) k2.stepSingle();

        const a1 = k1.getAnimals()[0];
        const a2 = k2.getAnimals()[0];
        assert(k1.scheduler.getTick() === k2.scheduler.getTick(), 'Tick mismatch after restore');
        assert(
          Math.abs(a1.position.x - a2.position.x) < 1e-6 &&
            Math.abs(a1.energy - a2.energy) < 1e-9 &&
            Math.abs(a1.predictiveQuality - a2.predictiveQuality) < 1e-9,
          'Restored FastWorld trajectory diverged from original run'
        );

        k1.dispose();
        k2.dispose();
        return `Tick 10 matched identically (x=${a1.position.x.toFixed(4)}, SEU=${a1.energy.toFixed(4)})`;
      }
    )
  );

  // 6. HardwareAdapter
  results.push(
    await runTest(
      'hw-adaptation-order',
      'HardwareAdapter',
      'Strict 6-step degradation hierarchy & Scientific mode guard',
      () => {
        const adapter = new HardwareAdapter('advanced');
        assert(adapter.getState().level === 0, 'Initial level must be 0');

        const levels: number[] = [];
        for (let i = 0; i < 6; i++) {
          const res = adapter.evaluateTelemetry(10, 55, 'adaptive');
          levels.push(res.state.level);
        }
        assert(levels.join(',') === '1,2,3,4,5,6', `Unexpected escalation: ${levels.join(',')}`);
        assert(adapter.getState().timeDilationFactor === 0.5, 'Step 6 must apply time dilation');

        const sciAdapter = new HardwareAdapter('advanced');
        for (let i = 0; i < 8; i++) {
          sciAdapter.evaluateTelemetry(10, 55, 'scientific');
        }
        assert(
          sciAdapter.getState().level === 4 && sciAdapter.getState().timeDilationFactor === 1.0,
          'Scientific mode failed to block silent time dilation'
        );

        const simd = detectWasmSimdSupport();
        const ops = runCalibrationMicroBench();
        assert(ops > 0, 'Micro-calibration returned non-positive throughput');
        return `Verified ladder 1..6, Scientific cap=4, SIMD=${simd}, cal=${ops.toFixed(0)} ops/ms`;
      }
    )
  );

  // 7. Phase 2: UnifiedMachine exact Beta KL divergence + Möbius parity seam wrap
  results.push(
    await runTest(
      'p2-unified-machine',
      'Phase2Scientific',
      'UnifiedMachine exact Beta KL divergence & Möbius parity inversion',
      () => {
        const engine = new UnifiedMachineEngine();
        const rng = new RandomState(77);
        const m = engine.createMachine('m-test', 'stream-1', 'mobius', () => rng.nextFloat());
        m.tape.headPosition = m.tape.length - 1;
        m.tape.headDirection = 1;
        m.tape.twistParity = 0;

        // Observing bit=1 moves head past seam (length-1 -> 0) and must flip twistParity to 1
        const r1 = engine.stepMachine(m, 1, 3, 1);
        assert(m.tape.headPosition === 0, `Expected wrap to 0, got ${m.tape.headPosition}`);
        assert(Number(m.tape.twistParity) === 1, 'Möbius seam wrap failed to flip twistParity');
        assert(r1.klDivergenceBits > 0, 'Expected strictly positive Beta KL divergence');
        assert(r1.freeEnergySurpriseBits > 0, 'Expected positive free energy surprise');
        assert(betaKlDivergenceBits(2, 2, 2, 2) < 1e-6, 'Identical Beta KL must equal 0');
        return `Wrapped Möbius parity 0->1, KL=${r1.klDivergenceBits.toFixed(4)} bits, Surprise=${r1.freeEnergySurpriseBits.toFixed(3)} bits`;
      }
    )
  );

  // 8. Phase 2: FastWorld SoA neighbor query accuracy
  results.push(
    await runTest(
      'p2-fastworld-neighbors',
      'Phase2Scientific',
      'FastWorld SoA spatial grid & radius neighbor search',
      async () => {
        const fw = new FastWorldPhysics();
        await fw.init({ width: 30, height: 30, depth: 30, voxelResolution: 6 }, []);
        fw.syncBodies([
          { id: 1, position: { x: 0, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: 0 }, radius: 0.5, mass: 1 },
          { id: 2, position: { x: 2.0, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: 0 }, radius: 0.5, mass: 1 },
          { id: 3, position: { x: 10.0, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: 0 }, radius: 0.5, mass: 1 },
        ]);
        const near = fw.queryNeighbors(1, 3.0);
        assert(near.length === 1 && near[0].id === 2, `Expected neighbor #2 only, got ${JSON.stringify(near)}`);
        const stats = fw.getFastWorldStats();
        fw.dispose();
        return `Found exact neighbor #2 at d=${near[0].distance.toFixed(2)}u (${stats.soaBufferBytes} SoA bytes)`;
      }
    )
  );

  // 9. Phase 2: SpectralOpticsEngine translucent attenuation & incidence cosine
  results.push(
    await runTest(
      'p2-spectral-optics',
      'Phase2Scientific',
      'SpectralOptics partial opacity transmittance & directional cone',
      () => {
        const optics = new SpectralOpticsEngine();
        const light = [
          {
            id: 'L1',
            position: { x: 10, y: 0, z: 0 },
            intensity: 4.0,
            wavelengthBand: 1,
            emissionBitPattern: [1, 1],
          },
        ];
        const translucent = [
          {
            id: 'glass-1',
            position: { x: 5, y: 0, z: 0 },
            halfExtents: { x: 1, y: 2, z: 2 },
            opticalOpacity: 0.55,
          },
        ];
        const facing = optics.evaluateAnimalSensors(0, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, light, translucent)[0];
        const away = optics.evaluateAnimalSensors(0, { x: 0, y: 0, z: 0 }, { x: -1, y: 0, z: 0 }, light, translucent)[0];
        assert(facing.arrived, 'Translucent obstacle (0.55 opacity) must permit arrival');
        assert(Math.abs(facing.transmittance - 0.45) < 1e-6, `Expected 0.45 transmittance, got ${facing.transmittance}`);
        assert(facing.perceivedIntensity > away.perceivedIntensity, 'Forward heading must yield higher optical flux than rear heading');
        return `Transmittance=${facing.transmittance.toFixed(2)}, Forward I=${facing.perceivedIntensity.toFixed(3)} > Rear I=${away.perceivedIntensity.toFixed(3)}`;
      }
    )
  );

  // 10. Phase 2: Conservative Evolutionary Division preserves EnergyLedger conservation = 0
  results.push(
    await runTest(
      'p2-conservative-evolution',
      'Phase2Scientific',
      'Conservative evolutionary division preserves zero SEU residual',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 8;
        cfg.initialEnergy = 160;
        cfg.physicsBackend = 'fastworld';
        cfg.evolution = {
          enabled: true,
          reproductionThresholdSEU: 140,
          mutationRate: 0.2,
          maxPopulationCap: 40,
        };
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);
        for (let i = 0; i < 6; i++) kernel.stepSingle();
        const m = kernel.getMetrics();
        assert(m.birthsTotal > 0, 'Expected at least 1 evolutionary division above threshold');
        assert(
          Math.abs(m.energyConservationResidual) < 1e-6,
          `Energy conservation violated after births: residual=${m.energyConservationResidual}`
        );
        kernel.dispose();
        return `Births=${m.birthsTotal}, MaxGen=${m.maxGeneration}, Pop=${m.totalPopulation}, Residual=${m.energyConservationResidual.toFixed(8)} SEU`;
      }
    )
  );

  // 11. Phase 3: Real Binary WebAssembly Compute Kernel (Beta + Kinematics)
  results.push(
    await runTest(
      'p3-wasm-binary-kernel',
      'Phase3Scale',
      'Compiled binary WasmBayesianKernel exact Beta update & chamber reflection',
      () => {
        const wasm = new WasmBayesianKernel(256);
        assert(
          wasm.getRuntimeMode() === 'wasm-binary',
          `Expected compiled wasm-binary runtime, got ${wasm.getRuntimeMode()}`
        );

        // Beta update: alpha=3, beta=1, observed bit=1 => pred=0.75, qual=1-(0.25)^2=0.9375, alpha'=4, beta'=1
        wasm.alphaView[0] = 3;
        wasm.betaView[0] = 1;
        wasm.bitView[0] = 1;
        // Second entry: alpha=2, beta=2, bit=0 => pred=0.5, qual=0.75, alpha'=2, beta'=3
        wasm.alphaView[1] = 2;
        wasm.betaView[1] = 2;
        wasm.bitView[1] = 0;

        wasm.stepBetaBatch(2);
        assert(Math.abs(wasm.predView[0] - 0.75) < 1e-5, `Unexpected pred[0]=${wasm.predView[0]}`);
        assert(Math.abs(wasm.qualView[0] - 0.9375) < 1e-5, `Unexpected qual[0]=${wasm.qualView[0]}`);
        assert(Math.abs(wasm.alphaView[0] - 4.0) < 1e-5, `Unexpected alpha'[0]=${wasm.alphaView[0]}`);
        assert(Math.abs(wasm.betaView[1] - 3.0) < 1e-5, `Unexpected beta'[1]=${wasm.betaView[1]}`);

        // Chamber wall bounce test
        wasm.pxView[0] = 9.9;
        wasm.pyView[0] = 0;
        wasm.pzView[0] = 0;
        wasm.vxView[0] = 5.0;
        wasm.vyView[0] = 0;
        wasm.vzView[0] = 0;
        wasm.stepKinematicsBatch(1, 0.1, 10.0, 10.0, 10.0);
        assert(wasm.pxView[0] <= 10.0001 && wasm.vxView[0] < 0, 'WASM kinematics failed elastic wall bounce');

        return `Runtime=${wasm.getRuntimeMode()}, pred=${wasm.predView[0].toFixed(3)}, qual=${wasm.qualView[0].toFixed(4)}, bounced vx=${wasm.vxView[0].toFixed(2)}`;
      }
    )
  );

  // 12. Phase 3: WaveFieldSolver spherical waves, circular waves, 3D curl vortices & horizons
  results.push(
    await runTest(
      'p3-wave-field-solver',
      'Phase3Scale',
      'WaveFieldSolver causal expansion, 3D curl vortex detection & snapshot restore',
      async () => {
        const solver = new WaveFieldSolver();
        const cfg = createDefaultUniverseConfig();
        cfg.population = 24;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);

        // Induce coherent rotational swirl around Y-axis so discrete curl ∇ × v detects vortices
        const animals = kernel.getAnimals();
        for (let i = 0; i < animals.length; i++) {
          const ang = (i / animals.length) * Math.PI * 2;
          const r = 6.5;
          animals[i].position = { x: Math.cos(ang) * r, y: 0, z: Math.sin(ang) * r };
          animals[i].velocity = { x: -Math.sin(ang) * 9.0, y: 0, z: Math.cos(ang) * 9.0 };
          animals[i].freeEnergySurpriseBits = 2.1;
        }

        const comm = [
          {
            fromPos: { x: 0, y: 0, z: 0 },
            toPos: { x: 1, y: 0, z: 0 },
            channel: 'collision-contact' as const,
          },
        ];

        const s0 = solver.step(
          0,
          1 / 30,
          cfg.dimensions,
          animals,
          kernel.exportSnapshotPayload().streams,
          kernel.getLightSources(),
          comm
        );
        const initialRadius = s0.sphericalWaves[0]?.radius ?? 0;
        assert(s0.sphericalWaves.length >= 1, 'Expected spherical wavefront emission');
        assert(s0.circularWaves.length >= 1, 'Expected circular stream wave emission');
        assert(s0.vortices.length >= 1, 'Expected coherent 3D curl vortex detection');
        assert(s0.concentricBubbles.length === cfg.lightSourceCount, 'Expected light-source horizon bubbles');

        const s1 = solver.step(
          1,
          1 / 30,
          cfg.dimensions,
          animals,
          kernel.exportSnapshotPayload().streams,
          kernel.getLightSources(),
          []
        );
        assert(
          (s1.sphericalWaves[0]?.radius ?? 0) > initialRadius,
          'Spherical wavefront must expand causally'
        );

        const copy = new WaveFieldSolver();
        copy.restore(s1);
        assert(
          copy.snapshot().sphericalWaves.length === s1.sphericalWaves.length,
          'WaveFieldSolver restore count mismatch'
        );
        kernel.dispose();
        return `Spherical=${s1.sphericalWaves.length}, Circular=${s1.circularWaves.length}, Vortices=${s1.vortices.length}, Horizons=${s1.concentricBubbles.length}`;
      }
    )
  );

  // 13. Phase 3: WebGPU WGSL Compute shader contract & honest host fallback
  results.push(
    await runTest(
      'p3-webgpu-compute-contract',
      'Phase3Scale',
      'WebGPU WGSL shader module syntax & honest non-GPU fallback',
      async () => {
        assert(
          WEBGPU_INTEGRATE_WGSL.includes('@compute @workgroup_size(64)') &&
            WEBGPU_INTEGRATE_WGSL.includes('fn main'),
          'WGSL compute entry point missing'
        );
        const gpuPhysics = new WebGPUComputePhysics();
        const hasNavGpu =
          typeof navigator !== 'undefined' &&
          Boolean((navigator as unknown as { gpu?: unknown }).gpu);
        if (!hasNavGpu) {
          let threw = false;
          try {
            await gpuPhysics.init({ width: 30, height: 30, depth: 30, voxelResolution: 6 }, []);
          } catch {
            threw = true;
          }
          assert(threw, 'WebGPUComputePhysics must throw honestly when navigator.gpu is absent');
          return 'WGSL shader verified; honest fallback thrown on non-WebGPU host';
        }
        return 'WGSL shader verified on WebGPU-capable host';
      }
    )
  );

  // 14. Phase 3: Step-4 Spatial Cluster Aggregation conserves exact animal count
  results.push(
    await runTest(
      'p3-spatial-aggregator',
      'Phase3Scale',
      'Step-4 distant visual cluster aggregation conserves exact alive population',
      () => {
        const count = 600;
        const buf = new Float32Array(count * 8);
        for (let i = 0; i < count; i++) {
          const b = i * 8;
          buf[b + 0] = i + 1;
          buf[b + 1] = ((i % 25) - 12) * 3.5;
          buf[b + 2] = (((i / 25) | 0) % 12 - 6) * 2.5;
          buf[b + 3] = (((i / 300) | 0) - 0.5) * 40;
          buf[b + 4] = 0.8;
          buf[b + 5] = 0.72;
          buf[b + 6] = 1; // alive
          buf[b + 7] = 0.25;
        }

        const res = aggregateDistantAnimals(buf, count, { x: 0, y: 0, z: -55 }, {
          enabled: true,
          nearRadius: 30,
          maxDirectDraw: 120,
          clusterCellSize: 8,
          selectedAnimalId: 599,
        });

        const clusteredCount = res.clusters.reduce((acc, c) => acc + c.count, 0);
        assert(
          res.directIndices.length + clusteredCount === count,
          `Aggregation count mismatch: direct=${res.directIndices.length} + clustered=${clusteredCount} !== ${count}`
        );
        assert(res.clusters.length > 0, 'Expected distant animals to form spatial clusters');
        assert(
          res.directIndices.includes(598),
          'Selected distant animal #599 must remain directly rendered'
        );
        return `Direct=${res.directIndices.length}, Clusters=${res.clusters.length} (${clusteredCount} agents), Total=${res.totalAccountedAlive}`;
      }
    )
  );

  // 15. Phase 4: CheckpointTimeline deterministic rewind & bit-exact counterfactual replay
  results.push(
    await runTest(
      'p4-checkpoint-rewind',
      'Phase4Research',
      'CheckpointTimeline rewind reproduces bit-exact counterfactual trajectory',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 12;
        cfg.seed = 202604;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);

        for (let i = 0; i < 4; i++) kernel.stepSingle();
        const cp = kernel.recordCheckpoint('Branch Anchor', true);
        for (let i = 0; i < 6; i++) kernel.stepSingle();
        const refX = kernel.getAnimals()[0].position.x;
        const refEnergy = kernel.getAnimals()[0].energy;
        const refPred = kernel.getAnimals()[0].predictiveQuality;

        const restored = await kernel.restoreCheckpoint(cp.id);
        assert(restored, 'Expected restoreCheckpoint to succeed');
        assert(kernel.scheduler.getTick() === 4, `Expected tick 4 after rewind, got ${kernel.scheduler.getTick()}`);
        assert(
          kernel.listCheckpoints().some((c) => c.id === cp.id),
          'Checkpoint timeline must be preserved across rewind'
        );

        for (let i = 0; i < 6; i++) kernel.stepSingle();
        const replayA = kernel.getAnimals()[0];
        assert(
          Math.abs(replayA.position.x - refX) < 1e-6 &&
            Math.abs(replayA.energy - refEnergy) < 1e-9 &&
            Math.abs(replayA.predictiveQuality - refPred) < 1e-9,
          'Replayed trajectory after checkpoint rewind diverged from reference'
        );

        kernel.dispose();
        return `Rewound T10->T4->T10 with 0.000000 drift (x=${replayA.position.x.toFixed(4)}, SEU=${replayA.energy.toFixed(4)})`;
      }
    )
  );

  // 16. Phase 4: LineageTracker genealogy, multi-generation births, deaths & serialize/restore
  results.push(
    await runTest(
      'p4-lineage-tracker',
      'Phase4Research',
      'LineageTracker founder clades, offspring generation depth & serialization',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 8;
        cfg.initialEnergy = 170;
        cfg.physicsBackend = 'fastworld';
        cfg.evolution = {
          enabled: true,
          reproductionThresholdSEU: 135,
          mutationRate: 0.25,
          maxPopulationCap: 32,
        };
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);
        for (let i = 0; i < 8; i++) kernel.stepSingle();

        const summary = kernel.getLineageSummary();
        assert(summary.founderCount === 8, `Expected 8 founder clades, got ${summary.founderCount}`);
        assert(summary.maxGeneration >= 2, `Expected maxGeneration >= 2, got ${summary.maxGeneration}`);
        assert(summary.totalRecorded > 8, 'Expected offspring lineage nodes to be recorded');

        const serialized = kernel.exportSnapshotPayload().lineageRecords ?? [];
        const clonedTracker = new LineageTracker();
        clonedTracker.restore(serialized, kernel.getAnimals(), kernel.scheduler.getTick());
        const restoredSummary = clonedTracker.getSummary();
        assert(
          restoredSummary.totalRecorded === summary.totalRecorded &&
            restoredSummary.maxGeneration === summary.maxGeneration,
          'LineageTracker restore did not match original genealogy summary'
        );

        kernel.dispose();
        return `Founders=${summary.founderCount}, Recorded=${summary.totalRecorded}, MaxGen=${summary.maxGeneration}, Living=${summary.livingCount}`;
      }
    )
  );

  // 17. Phase 4: ParameterSweepRunner multi-seed sweep, mean±std & CSV/Markdown export
  results.push(
    await runTest(
      'p4-parameter-sweep',
      'Phase4Research',
      'ParameterSweepRunner multi-seed sweep, zero SEU residual & CSV/Markdown reports',
      async () => {
        const runner = new ParameterSweepRunner();
        const report = await runner.runSweep(
          {
            parameter: 'population',
            values: [8, 16],
            baseSeed: 9001,
            seedsPerValue: 2,
            ticksPerTrial: 8,
            basePopulation: 12,
            enableEvolution: false,
          },
          null
        );
        assert(report.aggregates.length === 2, 'Expected 2 sweep aggregate points');
        assert(report.trials.length === 4, 'Expected 4 total trials (2 values x 2 seeds)');
        for (const agg of report.aggregates) {
          assert(
            agg.maxConservationResidual < 1e-6,
            `Sweep trial violated SEU conservation: ${agg.maxConservationResidual}`
          );
        }
        const csv = runner.exportCsv(report);
        const md = runner.exportMarkdownReport(report);
        assert(csv.split('\n').length === 5, 'CSV export must contain header + 4 trial rows');
        assert(md.includes('Parameter Sweep Report') && md.includes('SEU'), 'Markdown report missing required sections');
        return `Ran ${report.trials.length} trials across ${report.aggregates.length} points; max SEU residual=${Math.max(...report.aggregates.map((a) => a.maxConservationResidual)).toExponential(2)}`;
      }
    )
  );

  // 18. Phase 4: Controlled Audited Interventions preserve SEU conservation = 0
  results.push(
    await runTest(
      'p4-audited-interventions',
      'Phase4Research',
      'Audited interventions (stream-regime, optical-pulse, zero-sum SEU) keep residual=0',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 16;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);
        kernel.stepSingle();

        kernel.applyIntervention('stream-regime-shift');
        kernel.applyIntervention('optical-pulse');
        kernel.applyIntervention('zero-sum-energy-shift');
        kernel.stepSingle();

        const m = kernel.getMetrics();
        const audit = kernel.eventBus.getAuditLog();
        const interventionLogs = audit.filter((e) => e.category === 'intervention');
        assert(interventionLogs.length === 3, `Expected 3 audited interventions, got ${interventionLogs.length}`);
        assert(
          Math.abs(m.energyConservationResidual) < 1e-6,
          `Energy conservation residual non-zero after zero-sum shift: ${m.energyConservationResidual}`
        );
        assert(
          kernel.exportSnapshotPayload().streamRegimeInverted === true,
          'Expected streamRegimeInverted=true after stream-regime-shift'
        );

        kernel.dispose();
        return `Logged ${interventionLogs.length} interventions; SEU residual=${m.energyConservationResidual.toFixed(8)}`;
      }
    )
  );

  // 19. Phase 5: ProtocolLibrary curated presets & portable JSON round-trip validation
  results.push(
    await runTest(
      'p5-protocol-library',
      'Phase5Protocols',
      'ProtocolLibrary curated presets & JSON protocol export/import validation',
      () => {
        const protocols = getBuiltInProtocols();
        assert(protocols.length >= 6, `Expected at least 6 built-in protocols, got ${protocols.length}`);
        const shock = protocols.find((p) => p.id === 'proto-regime-shift-shock');
        assert(!!shock && shock.scheduledInterventions.length === 2, 'Expected Regime Shift Shock protocol with 2 scheduled interventions');

        const serialized = serializeProtocol(shock);
        const parsed = parseAndValidateProtocol(serialized);
        assert(parsed.valid && !!parsed.protocol, `Protocol round-trip failed: ${parsed.error}`);
        assert(parsed.protocol.config.seed === shock.config.seed, 'Protocol seed mismatch after round-trip');
        assert(parsed.protocol.scheduledInterventions.length === 2, 'Scheduled interventions lost on round-trip');

        const rejected = parseAndValidateProtocol('{"format":"wrong","version":99}');
        assert(!rejected.valid, 'Expected invalid protocol format to be rejected');
        return `Verified ${protocols.length} built-in protocols, JSON round-trip, and invalid-format rejection`;
      }
    )
  );

  // 20. Phase 5: CounterfactualBranchRunner identity control (0 drift) & causal regime divergence
  results.push(
    await runTest(
      'p5-counterfactual-ab',
      'Phase5Protocols',
      'CounterfactualBranchRunner zero-drift identity control & causal perturbation divergence',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 12;
        cfg.seed = 505050;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);
        for (let i = 0; i < 4; i++) kernel.stepSingle();
        const anchor = kernel.exportSnapshotPayload();
        kernel.dispose();

        const runner = new CounterfactualBranchRunner();
        const controlOnly = await runner.runBranch({
          anchorPayload: anchor,
          anchorLabel: 'Anchor T4',
          treatment: 'none',
          ticksToRun: 8,
        });
        assert(
          controlOnly.finalPositionL2Delta < 1e-9 &&
            Math.abs(controlOnly.peakSurpriseDeltaBits) < 1e-9 &&
            Math.abs(controlOnly.finalPredictivityDelta) < 1e-9,
          `Identity counterfactual diverged: L2=${controlOnly.finalPositionL2Delta}, ΔSurp=${controlOnly.peakSurpriseDeltaBits}`
        );

        const perturbed = await runner.runBranch({
          anchorPayload: anchor,
          anchorLabel: 'Anchor T4',
          treatment: 'stream-regime-shift',
          ticksToRun: 10,
        });
        assert(perturbed.series.length === 10, 'Expected 10 counterfactual tick points');
        assert(
          Math.abs(perturbed.peakSurpriseDeltaBits) > 1e-4,
          'Expected non-zero causal surprise delta under stream-regime-shift'
        );
        assert(
          perturbed.maxEnergyResidualA < 1e-6 && perturbed.maxEnergyResidualB < 1e-6,
          'SEU conservation violated in counterfactual branch'
        );
        const csv = runner.exportCsv(perturbed);
        const md = runner.exportMarkdownReport(perturbed);
        assert(csv.split('\n').length === 11, 'Expected CSV header + 10 rows');
        assert(md.includes('Counterfactual A/B Branch Report'), 'Markdown report header missing');
        return `Identity drift=0.000000; Regime-shift peak ΔSurprise=${perturbed.peakSurpriseDeltaBits.toFixed(4)} b, maxRes=${perturbed.maxEnergyResidualB.toExponential(1)}`;
      }
    )
  );

  // 21. Phase 5: Deterministic scheduled protocol interventions fire at exact tick & persist
  results.push(
    await runTest(
      'p5-scheduled-interventions',
      'Phase5Protocols',
      'SimulationKernel fires scheduled protocol interventions at exact tick & persists state',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 10;
        cfg.seed = 616161;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);
        kernel.setScheduledInterventions([
          { id: 's1', atTick: 3, kind: 'stream-regime-shift', executed: false },
          { id: 's2', atTick: 6, kind: 'zero-sum-energy-shift', executed: false },
        ]);

        kernel.stepSingle(); // T1
        kernel.stepSingle(); // T2
        assert(kernel.exportSnapshotPayload().streamRegimeInverted === false, 'Regime must not flip before T3');
        kernel.stepSingle(); // T3 -> fires s1
        assert(kernel.exportSnapshotPayload().streamRegimeInverted === true, 'Regime must flip exactly at T3');

        // Persist mid-schedule and restore into fresh kernel to verify T6 still fires
        const midSnap = kernel.exportSnapshotPayload();
        kernel.dispose();

        const restored = new SimulationKernel(cfg);
        await restored.restoreSnapshotPayload(midSnap);
        restored.stepSingle(); // T4
        restored.stepSingle(); // T5
        restored.stepSingle(); // T6 -> fires s2

        const logs = restored.eventBus.getAuditLog().filter((e) => e.category === 'intervention');
        assert(logs.length === 2, `Expected 2 fired scheduled interventions, got ${logs.length}`);
        assert(logs[0].tick === 3 && logs[1].tick === 6, `Expected intervention ticks 3 & 6, got ${logs.map((l) => l.tick).join(',')}`);
        assert(Math.abs(restored.getMetrics().energyConservationResidual) < 1e-6, 'SEU residual non-zero after scheduled T6 shift');
        restored.dispose();
        return `Scheduled perturbations fired deterministically at T3 & T6 across snapshot restore`;
      }
    )
  );

  // 22. Phase 5: TelemetryRecorder bounded capture, tick deduplication & CSV/JSON export
  results.push(
    await runTest(
      'p5-telemetry-recorder',
      'Phase5Protocols',
      'TelemetryRecorder live tick deduplication, bounded ring buffer & CSV/JSON export',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 8;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);

        const recorder = new TelemetryRecorder(3);
        assert(!recorder.record(kernel.getMetrics()), 'Recorder must ignore frames when stopped');
        recorder.start();
        for (let i = 0; i < 5; i++) {
          kernel.stepSingle();
          const m = kernel.getMetrics();
          recorder.record(m);
          recorder.record(m); // duplicate tick must be ignored
        }
        assert(recorder.getSampleCount() === 3, `Expected ring cap of 3 samples, got ${recorder.getSampleCount()}`);
        const samples = recorder.getSamples();
        assert(samples[0].tick === 3 && samples[2].tick === 5, 'Expected rolling window ticks 3..5');

        const csv = recorder.exportCsv();
        const json = JSON.parse(recorder.exportJson()) as { sampleCount: number; samples: unknown[] };
        assert(csv.split('\n').length === 4, 'Expected CSV header + 3 rows');
        assert(json.sampleCount === 3 && json.samples.length === 3, 'JSON export sample count mismatch');

        kernel.dispose();
        return `Captured rolling window T3..T5 with deduplication; verified CSV (${csv.split('\n').length} lines) & JSON exports`;
      }
    )
  );

  // 23. Phase 6: Dynamic addObstacle / removeObstacle updates optics & physics with 0 SEU residual
  results.push(
    await runTest(
      'p6-live-obstacles',
      'Phase6Environment',
      'Live addObstacle / removeObstacle updates SpectralOptics occlusion & physics with 0 SEU residual',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 10;
        cfg.obstacleCount = 2;
        cfg.lightSourceCount = 2;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);
        kernel.stepSingle();

        const added = await kernel.addObstacle({
          id: 'live-filter-1',
          position: { x: 0, y: 0, z: 0 },
          halfExtents: { x: 3, y: 3, z: 3 },
          opticalOpacity: 0.55,
        });
        assert(kernel.getObstacles().length === 3, `Expected 3 obstacles after add, got ${kernel.getObstacles().length}`);
        assert(kernel.getConfig().obstacleCount === 3, 'Config obstacleCount not synced after addObstacle');
        kernel.stepSingle();

        const removed = await kernel.removeObstacle(added.id);
        assert(removed, 'Expected removeObstacle to return true');
        assert(kernel.getObstacles().length === 2, 'Expected obstacle count to return to 2');
        kernel.stepSingle();

        const m = kernel.getMetrics();
        assert(Math.abs(m.energyConservationResidual) < 1e-6, `SEU residual non-zero after obstacle edits: ${m.energyConservationResidual}`);
        kernel.dispose();
        return `Added translucent obstacle '${added.id}' & removed cleanly; SEU residual=${m.energyConservationResidual.toFixed(8)}`;
      }
    )
  );

  // 24. Phase 6: Dynamic addLightSource / removeLightSource updates optical arrivals & horizons
  results.push(
    await runTest(
      'p6-live-lights',
      'Phase6Environment',
      'Live addLightSource / removeLightSource updates optical sensory arrivals & horizons cleanly',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 10;
        cfg.obstacleCount = 0;
        cfg.lightSourceCount = 1;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);

        const initialId = kernel.getLightSources()[0].id;
        assert(kernel.removeLightSource(initialId), 'Expected initial light removal to succeed');
        assert(kernel.getLightSources().length === 0, 'Expected 0 lights in dark chamber');
        kernel.stepSingle();
        const darkArrivals = kernel.getAnimals().reduce((sum, a) => sum + a.recentSensoryEvents.length, 0);
        assert(darkArrivals === 0, `Dark chamber must yield 0 optical arrivals, got ${darkArrivals}`);

        const added = kernel.addLightSource({
          id: 'live-emitter-b2',
          position: { x: 0, y: 4, z: 0 },
          intensity: 4.5,
          wavelengthBand: 2,
          emissionBitPattern: [1, 0, 1, 1, 0, 1, 0, 1],
        });
        assert(kernel.getLightSources().length === 1 && kernel.getConfig().lightSourceCount === 1, 'Light source count mismatch');
        kernel.stepSingle();
        const litArrivals = kernel.getAnimals().reduce((sum, a) => sum + a.recentSensoryEvents.length, 0);
        assert(litArrivals > 0, 'Expected optical sensory arrivals after adding physical light source');

        const m = kernel.getMetrics();
        assert(Math.abs(m.energyConservationResidual) < 1e-6, 'SEU conservation violated after light edit');
        kernel.dispose();
        return `Dark chamber arrivals=0; after adding '${added.id}', arrivals=${litArrivals}, SEU residual=${m.energyConservationResidual.toFixed(8)}`;
      }
    )
  );

  // 25. Phase 6: Live environment edits persist cleanly across schema v4 snapshot export/restore
  results.push(
    await runTest(
      'p6-environment-persistence',
      'Phase6Environment',
      'Live environment edits (obstacles & lights) persist verbatim through v4 snapshot export/restore',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 8;
        cfg.obstacleCount = 1;
        cfg.lightSourceCount = 1;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);

        await kernel.addObstacle({
          id: 'persisted-obs',
          position: { x: 4, y: -2, z: 3 },
          halfExtents: { x: 2, y: 2, z: 2 },
          opticalOpacity: 0.45,
        });
        kernel.addLightSource({
          id: 'persisted-light',
          position: { x: -5, y: 6, z: -2 },
          intensity: 3.8,
          wavelengthBand: 3,
          emissionBitPattern: [1, 1, 0, 0, 1, 0, 1, 0],
        });
        kernel.stepSingle();

        const payload = kernel.exportSnapshotPayload();
        const env = await createSnapshotEnvelope(payload);
        const validated = await validateAndMigrateSnapshot(JSON.stringify(env));
        assert(validated.valid && !!validated.envelope, `Snapshot validation failed: ${validated.error}`);

        const restored = new SimulationKernel(cfg);
        await restored.restoreSnapshotPayload(validated.envelope.payload);
        assert(
          restored.getObstacles().some((o) => o.id === 'persisted-obs' && Math.abs(o.opticalOpacity - 0.45) < 1e-6),
          'Edited obstacle did not survive v4 snapshot round-trip'
        );
        assert(
          restored.getLightSources().some((l) => l.id === 'persisted-light' && l.wavelengthBand === 3),
          'Edited light source did not survive v4 snapshot round-trip'
        );

        kernel.dispose();
        restored.dispose();
        return `Verified persisted obstacle (opacity=0.45) & physical light (band=3) across signed v4 snapshot`;
      }
    )
  );

  // 26. Phase 7: PopulationAnalyzer SEU Gini inequality, quantiles & topology performance breakdown
  results.push(
    await runTest(
      'p7-population-gini-topology',
      'Phase7Analytics',
      'PopulationAnalyzer exact SEU Gini coefficient, quantiles & topology performance breakdown',
      async () => {
        const equalGini = computeGiniCoefficient([100, 100, 100, 100]);
        const skewedGini = computeGiniCoefficient([0, 0, 0, 100]);
        assert(Math.abs(equalGini) < 1e-12, `Equal distribution must have Gini=0, got ${equalGini}`);
        assert(Math.abs(skewedGini - 0.75) < 1e-12, `Expected Gini=0.75 for [0,0,0,100], got ${skewedGini}`);

        const cfg = createDefaultUniverseConfig();
        cfg.population = 18;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);
        for (let i = 0; i < 6; i++) kernel.stepSingle();

        const snap = kernel.exportSnapshotPayload();
        const report = analyzePopulation(snap, 'Test Census');
        const topoSum = report.topologyStats.reduce((s, t) => s + t.count, 0);
        assert(topoSum === report.livingAnimals, `Topology counts (${topoSum}) must sum to livingAnimals (${report.livingAnimals})`);
        assert(report.predictivity.min <= report.predictivity.median && report.predictivity.median <= report.predictivity.max, 'Predictivity quantiles out of order');
        assert(report.energyGini >= 0 && report.energyGini <= 1, `SEU Gini out of [0,1]: ${report.energyGini}`);

        kernel.dispose();
        return `Gini(equal)=0.000, Gini(skew)=0.750; Census living=${report.livingAnimals}, SEU Gini=${report.energyGini.toFixed(4)}`;
      }
    )
  );

  // 27. Phase 7: SharedPlatonicSpaces atlas, GlobalProbabilities table & CSV/Markdown exports
  results.push(
    await runTest(
      'p7-platonic-atlas-exports',
      'Phase7Analytics',
      'SharedPlatonicSpaces atlas, Order-4 GlobalProbabilities table & census CSV/Markdown export',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 12;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);
        for (let i = 0; i < 8; i++) kernel.stepSingle();

        const snap = kernel.exportSnapshotPayload();
        const report = analyzePopulation(snap);
        assert(
          report.platonicAtlas.globalContextProbs.length === 1 << report.platonicAtlas.contextOrder,
          'GlobalProbabilities table length mismatch for contextOrder'
        );
        assert(report.platonicAtlas.points.length > 0, 'Expected non-empty SharedPlatonicSpaces manifold points');
        assert(report.platonicAtlas.totalContributions > 0, 'Expected collective UniverseKnowledge contributions > 0');

        const csv = exportPopulationCensusCsv(snap);
        const md = exportPopulationReportMarkdown(report);
        assert(csv.split('\n').length === snap.animals.length + 1, 'Census CSV row count mismatch');
        assert(
          md.includes('Population Analytics & SharedPlatonicSpaces Report') && md.includes('Tape Topology Performance'),
          'Markdown report missing required sections'
        );

        kernel.dispose();
        return `Verified ${report.platonicAtlas.globalContextProbs.length} global contexts, ${report.platonicAtlas.points.length} Platonic words, CSV (${csv.split('\n').length} lines) & Markdown`;
      }
    )
  );

  // 28. Phase 7: Animal-to-Animal Bayesian Diff yields 0 self-KL & positive inter-animal divergence
  results.push(
    await runTest(
      'p7-animal-bayesian-diff',
      'Phase7Analytics',
      'Animal-to-Animal Bayesian Diff yields 0 self-divergence & positive distinct-animal Beta KL',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 10;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);
        for (let i = 0; i < 12; i++) kernel.stepSingle();

        const living = kernel.getAnimals().filter((a) => a.alive);
        assert(living.length >= 2, 'Expected at least 2 living animals');
        const selfDiff = compareAnimals(living[0], living[0]);
        assert(
          selfDiff.kinship === 'identical' &&
            Math.abs(selfDiff.meanSymmetricKlBits) < 1e-12 &&
            Math.abs(selfDiff.tapeProbabilityL1) < 1e-12 &&
            Math.abs(selfDiff.semanticDistanceL2) < 1e-12,
          `Self-comparison must have 0 divergence, got KL=${selfDiff.meanSymmetricKlBits}`
        );

        const pairDiff = compareAnimals(living[0], living[1]);
        assert(pairDiff.contextRows.length === 8, `Expected 8 order-3 context diff rows, got ${pairDiff.contextRows.length}`);
        assert(
          pairDiff.meanSymmetricKlBits > 0 || pairDiff.tapeProbabilityL1 > 0 || pairDiff.spatialDistance3D > 0,
          'Expected non-zero divergence between distinct agents'
        );

        kernel.dispose();
        return `Self-diff=0.000000; #${pairDiff.animalIdA} vs #${pairDiff.animalIdB}: symKL=${pairDiff.meanSymmetricKlBits.toFixed(4)}b, tapeL1=${pairDiff.tapeProbabilityL1.toFixed(4)}, semL2=${pairDiff.semanticDistanceL2.toFixed(4)}`;
      }
    )
  );

  // 29. Phase 8: NetworkMarketAnalyzer communication graph invariants, Organ Market VWAP & CSV/Markdown exports
  results.push(
    await runTest(
      'p8-network-market-analyzer',
      'Phase8NetworkSpecimens',
      'NetworkMarketAnalyzer communication graph topology, Organ Market VWAP & CSV/Markdown export',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.dimensions = { width: 16, height: 14, depth: 16, voxelResolution: 4 };
        cfg.population = 20;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);
        for (let i = 0; i < 12; i++) kernel.stepSingle();

        const snap = kernel.exportSnapshotPayload();
        const report = analyzeNetworkAndMarket(snap, 'Compact Chamber T12');
        assert(report.livingAnimals === 20, `Expected 20 living agents, got ${report.livingAnimals}`);
        assert(report.connectedComponentCount >= 1 && report.largestComponentSize >= 1, 'Invalid connected component metrics');
        assert(report.graphDensity >= 0 && report.graphDensity <= 1, `Density out of [0,1]: ${report.graphDensity}`);
        assert(report.totalMarketTrades > 0 && report.organFlows.length > 0, 'Expected internal organ market trades > 0');
        assert(report.vwapClearingPriceSEU > 0, 'Expected positive market VWAP clearing price');

        const csv = exportCommunicationEdgesCsv(report);
        const md = exportNetworkMarketMarkdown(report);
        assert(csv.startsWith('from_animal_id,to_animal_id,channel'), 'Edges CSV header mismatch');
        assert(md.includes('Communication Network & Information Market Report'), 'Markdown report header missing');

        kernel.dispose();
        return `Edges=${report.edgeCount} (clusters=${report.connectedComponentCount}), MarketTrades=${report.totalMarketTrades}, VWAP=${report.vwapClearingPriceSEU.toFixed(4)} SEU/b`;
      }
    )
  );

  // 30. Phase 8: Custom Bayesian Specimen Synthesizer (zero-sum SEU mode, 3-machine Möbius, custom Beta prior)
  results.push(
    await runTest(
      'p8-spawn-zero-sum-specimen',
      'Phase8NetworkSpecimens',
      'spawnCustomAnimal (zero-sum SEU, 3M Möbius, biased prior) conserves total SEU & registers clade',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 10;
        cfg.initialEnergy = 100;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);
        kernel.stepSingle();

        const injectedBefore = kernel.ledger.snapshot().totalInjected;
        const probe = kernel.spawnCustomAnimal({
          primaryTopology: 'mobius',
          secondaryTopology: 'mobius',
          machineCount: 3,
          priorBias: 0.8,
          priorStrength: 10,
          energySEU: 80,
          energyMode: 'zero-sum',
        });

        assert(probe.machines.length === 3, `Expected 3 coupled machines, got ${probe.machines.length}`);
        assert(probe.machines[0].tape.topology === 'mobius', 'Expected primary Möbius topology');
        assert(Math.abs(probe.machines[0].cells[0].posteriorMean - 0.8) < 1e-6, 'Custom Beta prior mean mismatch');
        assert(kernel.getAnimals().length === 11, 'Expected population to increase to 11');
        assert(Math.abs(kernel.ledger.snapshot().totalInjected - injectedBefore) < 1e-9, 'Zero-sum spawn must not change totalInjected SEU');
        assert(Math.abs(kernel.ledger.snapshot().conservationResidual) < 1e-6, 'SEU conservation residual must remain 0');

        kernel.stepSingle();
        assert(Math.abs(kernel.getMetrics().energyConservationResidual) < 1e-6, 'SEU residual drifted after stepping custom 3M probe');
        assert(kernel.getLineageSummary().founderCount === 11, 'Custom specimen must register as new founder clade');

        kernel.dispose();
        return `Spawned #${probe.id} (3M Möbius, prior=0.80, zero-sum SEU=${probe.energy.toFixed(2)}); residual=0.000000`;
      }
    )
  );

  // 31. Phase 8: Audited external SEU injection specimen persists verbatim across schema v4 snapshot restore
  results.push(
    await runTest(
      'p8-spawn-injection-persistence',
      'Phase8NetworkSpecimens',
      'spawnCustomAnimal (audited-injection) tracks injected SEU with 0 residual & survives v4 restore',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 8;
        cfg.initialEnergy = 100;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);
        kernel.stepSingle();

        const injectedBefore = kernel.ledger.snapshot().totalInjected;
        const probe = kernel.spawnCustomAnimal({
          primaryTopology: 'circular',
          machineCount: 1,
          priorBias: 0.25,
          priorStrength: 8,
          energySEU: 150,
          energyMode: 'audited-injection',
        });

        assert(probe.machines.length === 1, 'Expected 1-machine specimen');
        assert(
          Math.abs(kernel.ledger.snapshot().totalInjected - (injectedBefore + 150)) < 1e-6,
          'Audited injection did not record +150 SEU in EnergyLedger'
        );
        assert(Math.abs(kernel.ledger.snapshot().conservationResidual) < 1e-6, 'Conservation residual non-zero after injection');

        const env = await createSnapshotEnvelope(kernel.exportSnapshotPayload());
        const validated = await validateAndMigrateSnapshot(JSON.stringify(env));
        assert(validated.valid && !!validated.envelope, `Snapshot validation failed: ${validated.error}`);

        const restored = new SimulationKernel(cfg);
        await restored.restoreSnapshotPayload(validated.envelope.payload);
        const restoredProbe = restored.getAnimals().find((a) => a.id === probe.id);
        assert(!!restoredProbe && restoredProbe.machines.length === 1, 'Custom 1M specimen lost on snapshot restore');
        assert(Math.abs(restored.getMetrics().energyConservationResidual) < 1e-6, 'Restored SEU conservation residual non-zero');

        kernel.dispose();
        restored.dispose();
        return `Audited +150 SEU 1M circular probe #${probe.id} persisted cleanly across signed v4 snapshot`;
      }
    )
  );

  // 32. Phase 9: ParallelBayesianPartitioner float32 parity + WEBGPU_BAYESIAN_BETA_WGSL contract
  results.push(
    await runTest(
      'p9-parallel-wgsl-bayesian',
      'Phase9Parallel',
      'ParallelBayesianPartitioner achieves exact float32 parity with WasmBayesianKernel & valid WGSL shader',
      async () => {
        assert(
          WEBGPU_BAYESIAN_BETA_WGSL.includes('@compute @workgroup_size(64)') &&
            WEBGPU_BAYESIAN_BETA_WGSL.includes('alphaBuf') &&
            WEBGPU_BAYESIAN_BETA_WGSL.includes('qualBuf'),
          'WEBGPU_BAYESIAN_BETA_WGSL missing required compute shader bindings'
        );
        const partitioner = new ParallelBayesianPartitioner(4);
        const res = await partitioner.runPartitionedBenchmark(4096, true);
        assert(res.cellCount === 4096, `Expected 4096 cells, got ${res.cellCount}`);
        assert(
          res.maxAbsParityError < 1e-6,
          `Float32 parity error too large: ${res.maxAbsParityError}`
        );
        assert(res.updatesPerMs > 0 && Number.isFinite(res.updatesPerMs), 'Invalid throughput');
        return `Mode=${res.mode}, ${res.partitionCount}x partitions, parityErr=${res.maxAbsParityError.toExponential(1)}, ${Math.round(res.updatesPerMs)} upd/ms`;
      }
    )
  );

  // 33. Phase 10: Chamber Scenario Templates + Live 3D Gizmo moveObstacle / moveLightSource
  results.push(
    await runTest(
      'p10-scenarios-gizmo-move',
      'Phase10Scenarios',
      'applyScenarioTemplate(double-slit) and live moveObstacle/moveLightSource preserve 0 SEU residual',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 12;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);
        kernel.stepSingle();

        const applied = await kernel.applyScenarioTemplate('double-slit');
        assert(applied.obstacles === 4 && applied.lights === 2, 'Double-slit template counts mismatch');
        const firstObs = kernel.getObstacles()[0];
        const firstLight = kernel.getLightSources()[0];

        const movedObs = await kernel.moveObstacle(firstObs.id, { x: 3.5, y: 1.25, z: -2.0 });
        const movedLight = kernel.moveLightSource(firstLight.id, { x: -4.0, y: 5.0, z: -6.0 });
        assert(movedObs && movedLight, 'Gizmo moveObstacle / moveLightSource returned false');
        assert(
          Math.abs(kernel.getObstacles()[0].position.x - 3.5) < 1e-6 &&
            Math.abs(kernel.getLightSources()[0].position.x - -4.0) < 1e-6,
          'Repositioned coordinates did not persist in kernel'
        );

        kernel.stepSingle();
        const m = kernel.getMetrics();
        assert(
          Math.abs(m.energyConservationResidual) < 1e-6,
          `SEU conservation residual drifted: ${m.energyConservationResidual}`
        );
        kernel.dispose();
        return `Applied '${applied.templateName}' (${applied.obstacles} obs, ${applied.lights} lights), moved obstacle & light cleanly, SEU residual=0`;
      }
    )
  );

  // 34. Phase 11: TrajectoryRecorder scrubbing & Reproducible Publication Bundle export
  results.push(
    await runTest(
      'p11-trajectory-publication-bundle',
      'Phase11Studio',
      'TrajectoryRecorder captures scrubbable frames & buildExperimentPublicationBundle produces signed artifact',
      async () => {
        const cfg = createDefaultUniverseConfig();
        cfg.population = 10;
        cfg.physicsBackend = 'fastworld';
        const kernel = new SimulationKernel(cfg);
        await kernel.init(cfg);

        const traj = new TrajectoryRecorder(50);
        const telem = new TelemetryRecorder(50);
        traj.start();
        telem.start();

        for (let i = 0; i < 6; i++) {
          kernel.stepSingle();
          const pkt = kernel.buildRenderFramePacket(1);
          traj.capture(pkt);
          telem.record(pkt.metrics);
        }

        assert(traj.getFrameCount() === 6, `Expected 6 trajectory frames, got ${traj.getFrameCount()}`);
        const mid = traj.getFrameAt(3);
        assert(!!mid && mid.tick === 4 && mid.positions.length === 10 * 6, 'Scrubbed frame payload mismatch');

        const bundle = await buildExperimentPublicationBundle(
          kernel.exportSnapshotPayload(),
          telem.exportCsv(),
          traj.getFrameCount(),
          'Test Bundle'
        );
        const md = exportBundleMarkdown(bundle);
        assert(
          bundle.format === 'bayesian-universe-publication-bundle' &&
            bundle.snapshot.schemaVersion === 4 &&
            bundle.trajectoryFrameCount === 6 &&
            md.includes('Reproducible Experiment Paper') &&
            md.includes('Tape Topology Breakdown'),
          'Publication bundle or markdown missing required scientific sections'
        );

        kernel.dispose();
        return `Recorded ${traj.getFrameCount()} trajectory frames; verified signed v4 bundle & Markdown paper (${md.length} chars)`;
      }
    )
  );

  // 35. Phase 12: Canonical Integration Conformance Validator certifies active scientific contracts
  results.push(
    await runTest(
      'p12-canonical-conformance',
      'Phase12Canonical',
      'runCanonicalConformanceSuite verifies all 6 mathematical invariants & honest provisional provenance',
      async () => {
        const report = await runCanonicalConformanceSuite();
        assert(report.totalChecks === 6, `Expected 6 conformance checks, got ${report.totalChecks}`);
        assert(
          report.allPassed && report.passedChecks === 6,
          `Expected 6/6 conformance checks to pass, got ${report.passedChecks}/${report.totalChecks}`
        );
        assert(
          !report.canonicalReady && report.provisionalAdaptersDetected.length >= 3,
          'Conformance validator must honestly report provisional adapters until canonical-papers code is supplied'
        );
        return `Certified ${report.passedChecks}/${report.totalChecks} contract invariants; honestly flagged ${report.provisionalAdaptersDetected.length} provisional adapters`;
      }
    )
  );

  results.push(await runTest(
    'p12-reject-faulty-candidates', 'Phase12Canonical',
    'Injected KL and ledger faults are detected rather than testing defaults',
    async () => {
      class BrokenLedger extends EnergyLedger {
        readonly provenance = 'canonical-papers' as const;
        override snapshot() {
          return { ...super.snapshot(), totalMarketVolume: 0 };
        }
      }
      const report = await runCanonicalConformanceSuite({
        betaKl: () => 0,
        ledgerFactory: () => new BrokenLedger(),
      });
      assert(report.checks.find(c => c.id === 'um-kl-gibbs')?.passed === false, 'Broken KL accepted');
      assert(report.checks.find(c => c.id === 'ledger-seu-conservation')?.passed === false, 'Broken ledger accepted');
      assert(!report.allPassed && !report.canonicalReady, 'Faulty candidates accepted');
      return 'Both injected faults rejected';
    }
  ));

  return results;
}
