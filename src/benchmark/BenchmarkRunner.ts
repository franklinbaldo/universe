import type {
  HardwareCapabilities,
  PhysicsBackendId,
  UniverseComparisonResult,
  UniverseConfig,
} from '../contracts/scientificContracts';
import { readBrowserMemoryMB } from '../hardware/HardwareAdapter';
import { createProvisionalAnimal } from '../simulation/BayesianAnimals/ProvisionalBayesianAnimals';
import { UnifiedMachineEngine } from '../simulation/BayesianAnimals/UnifiedMachineEngine';
import { WasmBayesianKernel } from '../simulation/Compute/WasmBayesianKernel';
import { FastWorldPhysics } from '../simulation/PhysicsBackend/FastWorldPhysics';
import { RapierPhysics } from '../simulation/PhysicsBackend/RapierPhysics';
import { ReferencePhysics } from '../simulation/PhysicsBackend/ReferencePhysics';
import { benchmarkWebGPUCompute } from '../simulation/PhysicsBackend/WebGPUComputePhysics';
import { RandomState } from '../simulation/SimulationKernel/RandomState';
import {
  SimulationKernel,
  createDefaultUniverseConfig,
} from '../simulation/SimulationKernel/SimulationKernel';

export interface BenchmarkMetricRow {
  subsystem: string;
  runtimeLabel: string;
  population: number;
  iterations: number;
  medianMs: number;
  p95Ms: number;
  p99Ms: number;
  meanMs: number;
  throughputPerSec: number;
  memoryUsedMB: number | null;
  notes: string;
}

export interface BenchmarkReport {
  generatedAtIso: string;
  fixedSeed: number;
  hardware: HardwareCapabilities;
  energyDisclaimer: string;
  rows: BenchmarkMetricRow[];
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

function summarizeSamples(
  subsystem: string,
  runtimeLabel: string,
  population: number,
  samples: number[],
  opsPerIteration: number,
  notes: string
): BenchmarkMetricRow {
  const sorted = samples.slice().sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const meanMs = sorted.length > 0 ? sum / sorted.length : 0;
  const medianMs = percentile(sorted, 50);
  const p95Ms = percentile(sorted, 95);
  const p99Ms = percentile(sorted, 99);
  const throughputPerSec = meanMs > 0 ? (opsPerIteration * 1000) / meanMs : 0;
  const mem = readBrowserMemoryMB();

  return {
    subsystem,
    runtimeLabel,
    population,
    iterations: sorted.length,
    medianMs,
    p95Ms,
    p99Ms,
    meanMs,
    throughputPerSec,
    memoryUsedMB: mem.usedMB,
    notes,
  };
}

/**
 * Empirical BenchmarkRunner + Scientific Universe Comparator (Phase 2).
 * Strictly measures real execution timings on the host — never fabricates results
 * and never presents Simulated Energy Units (SEU) as physical electrical power.
 */
export class BenchmarkRunner {
  async runSuite(
    hardware: HardwareCapabilities,
    options: {
      fixedSeed: number;
      populations: number[];
      measureRenderFrame?: () => number | null;
      measureWorkerPingMs?: () => number;
      onProgress?: (label: string, progress01: number) => void;
    }
  ): Promise<BenchmarkReport> {
    const rows: BenchmarkMetricRow[] = [];
    const { fixedSeed, populations, measureRenderFrame, measureWorkerPingMs, onProgress } = options;
    const totalSteps = populations.length * 6 + 4;
    let step = 0;

    const advance = (label: string) => {
      step++;
      onProgress?.(label, Math.min(1, step / totalSteps));
    };

    const baseConfig = createDefaultUniverseConfig();
    baseConfig.seed = fixedSeed;

    for (const pop of populations) {
      // 1. ReferencePhysics isolated benchmark
      advance(`Measuring ReferencePhysics (N=${pop})...`);
      {
        const ref = new ReferencePhysics();
        await ref.init(baseConfig.dimensions, []);
        const rng = new RandomState(fixedSeed);
        ref.syncBodies(
          Array.from({ length: pop }, (_, i) => ({
            id: i + 1,
            position: { x: rng.nextRange(-12, 12), y: rng.nextRange(-10, 10), z: rng.nextRange(-12, 12) },
            velocity: { x: rng.nextRange(-2, 2), y: rng.nextRange(-2, 2), z: rng.nextRange(-2, 2) },
            radius: 0.45,
            mass: 1,
          }))
        );
        const samples: number[] = [];
        for (let k = 0; k < 25; k++) {
          const t0 = performance.now();
          ref.step(1 / 30);
          ref.readTransforms();
          samples.push(performance.now() - t0);
        }
        ref.dispose();
        rows.push(
          summarizeSamples(
            'ReferencePhysics',
            'Deterministic JS/TS',
            pop,
            samples,
            1,
            'Baseline spatial-hash rigid sphere physics'
          )
        );
      }

      // 2. FastWorld (SoA Deterministic) isolated benchmark
      advance(`Measuring FastWorld SoA (N=${pop})...`);
      {
        const fw = new FastWorldPhysics();
        await fw.init(baseConfig.dimensions, []);
        const rng = new RandomState(fixedSeed);
        fw.syncBodies(
          Array.from({ length: pop }, (_, i) => ({
            id: i + 1,
            position: { x: rng.nextRange(-12, 12), y: rng.nextRange(-10, 10), z: rng.nextRange(-12, 12) },
            velocity: { x: rng.nextRange(-2, 2), y: rng.nextRange(-2, 2), z: rng.nextRange(-2, 2) },
            radius: 0.45,
            mass: 1,
          }))
        );
        const samples: number[] = [];
        for (let k = 0; k < 25; k++) {
          const t0 = performance.now();
          fw.step(1 / 30);
          fw.readTransforms();
          samples.push(performance.now() - t0);
        }
        const stats = fw.getFastWorldStats();
        fw.dispose();
        rows.push(
          summarizeSamples(
            'FastWorld Physics',
            'Zero-Alloc SoA TypedArrays',
            pop,
            samples,
            1,
            `SoA flat cell-linked-list (${(stats.soaBufferBytes / 1024).toFixed(1)} KB)`
          )
        );
      }

      // 3. Rapier 3D WASM isolated benchmark
      advance(`Measuring Rapier 3D WASM (N=${pop})...`);
      {
        const rapier = new RapierPhysics();
        await rapier.init(baseConfig.dimensions, []);
        const rng = new RandomState(fixedSeed);
        rapier.syncBodies(
          Array.from({ length: pop }, (_, i) => ({
            id: i + 1,
            position: { x: rng.nextRange(-12, 12), y: rng.nextRange(-10, 10), z: rng.nextRange(-12, 12) },
            velocity: { x: rng.nextRange(-2, 2), y: rng.nextRange(-2, 2), z: rng.nextRange(-2, 2) },
            radius: 0.45,
            mass: 1,
          }))
        );
        const samples: number[] = [];
        for (let k = 0; k < 25; k++) {
          const t0 = performance.now();
          rapier.step(1 / 30);
          rapier.readTransforms();
          samples.push(performance.now() - t0);
        }
        rapier.dispose();
        rows.push(
          summarizeSamples(
            'Rapier 3D Physics',
            hardware.wasmSimdSupported ? 'WASM (SIMD host capable)' : 'WASM Standard',
            pop,
            samples,
            1,
            '@dimforge/rapier3d-compat rigid-body solver + contact query'
          )
        );
      }

      // 4. UnifiedMachine Bayesian Computation isolated benchmark
      advance(`Measuring UnifiedMachine Inference (N=${pop})...`);
      {
        const rng = new RandomState(fixedSeed);
        const adapter = new UnifiedMachineEngine();
        const cfg = { ...baseConfig, population: pop };
        const animals = Array.from({ length: pop }, (_, i) =>
          createProvisionalAnimal(i + 1, cfg, [], rng, adapter)
        );
        const samples: number[] = [];
        for (let k = 0; k < 25; k++) {
          const t0 = performance.now();
          for (let i = 0; i < animals.length; i++) {
            const a = animals[i];
            const r0 = adapter.stepMachine(a.machines[0], ((k + i) & 1) as 0 | 1, (k + i) & 7);
            adapter.stepMachine(
              a.machines[1],
              ((k ^ i) & 1) as 0 | 1,
              (i >> 1) & 7,
              r0.predictedProb >= 0.5 ? 1 : 0
            );
          }
          samples.push(performance.now() - t0);
        }
        rows.push(
          summarizeSamples(
            'UnifiedMachine Compute',
            'Order-3 Beta + Exact KL',
            pop,
            samples,
            pop * 2,
            'Throughput reported in UnifiedMachine updates / sec'
          )
        );
      }

      // 4b. Real WASM Binary Batch Kernel benchmark (Beta + SoA Kinematics in linear WASM memory)
      advance(`Measuring WASM Binary Kernel (N=${pop})...`);
      {
        const wasm = new WasmBayesianKernel(pop);
        for (let i = 0; i < pop; i++) {
          wasm.alphaView[i] = 1.5;
          wasm.betaView[i] = 1.5;
          wasm.bitView[i] = (i & 1) as 0 | 1;
          wasm.pxView[i] = (i % 20) - 10;
          wasm.pyView[i] = ((i * 3) % 16) - 8;
          wasm.pzView[i] = ((i * 7) % 20) - 10;
          wasm.vxView[i] = 1.2;
          wasm.vyView[i] = -0.8;
          wasm.vzView[i] = 0.6;
        }
        const samples: number[] = [];
        for (let k = 0; k < 30; k++) {
          const t0 = performance.now();
          wasm.stepBetaBatch(pop);
          wasm.stepKinematicsBatch(pop, 1 / 30, 18, 14, 18);
          samples.push(performance.now() - t0);
        }
        rows.push(
          summarizeSamples(
            'WASM Binary Kernel',
            wasm.getRuntimeMode() === 'wasm-binary' ? 'Compiled WASM Linear Memory' : 'JS Fallback',
            pop,
            samples,
            pop,
            'SoA Beta update + kinematic reflection inside compiled WebAssembly memory (ops/s)'
          )
        );
      }

      // 5. Integrated Headless Kernel (FastWorld + SpectralOptics + UnifiedMachine + WaveFieldSolver)
      advance(`Measuring Integrated Headless Tick (N=${pop})...`);
      {
        const kernelCfg: UniverseConfig = {
          ...baseConfig,
          population: pop,
          physicsBackend: 'fastworld',
          executionMode: 'headless',
        };
        const kernel = new SimulationKernel(kernelCfg);
        await kernel.init(kernelCfg);
        const samples: number[] = [];
        for (let k = 0; k < 18; k++) {
          const t0 = performance.now();
          kernel.stepSingle();
          samples.push(performance.now() - t0);
        }
        kernel.dispose();
        rows.push(
          summarizeSamples(
            'Integrated Headless',
            'Headless FastWorld + Waves',
            pop,
            samples,
            1,
            'Full tick: FastWorld + SpectralOptics + UnifiedMachine + InfoMarket + WaveFieldSolver'
          )
        );
      }
    }

    // 5b. WebGPU WGSL Compute Shader Dispatch Benchmark (honest host probe)
    const maxPop = populations[populations.length - 1] ?? 500;
    advance(`Probing WebGPU WGSL Compute (N=${maxPop})...`);
    {
      const gpuRes = await benchmarkWebGPUCompute(maxPop, 15);
      if (gpuRes.available && gpuRes.samplesMs.length > 0) {
        rows.push(
          summarizeSamples(
            'WebGPU WGSL Compute',
            gpuRes.adapterLabel,
            maxPop,
            gpuRes.samplesMs,
            maxPop,
            gpuRes.notes
          )
        );
      } else {
        rows.push({
          subsystem: 'WebGPU WGSL Compute',
          runtimeLabel: gpuRes.adapterLabel,
          population: maxPop,
          iterations: 0,
          medianMs: 0,
          p95Ms: 0,
          p99Ms: 0,
          meanMs: 0,
          throughputPerSec: 0,
          memoryUsedMB: readBrowserMemoryMB().usedMB,
          notes: gpuRes.notes,
        });
      }
    }

    // 6. Snapshot Serialization & Buffer Packing
    advance('Measuring Snapshot Serialization (v4)...');
    {
      const cfg: UniverseConfig = {
        ...baseConfig,
        population: populations[populations.length - 1] ?? 100,
        physicsBackend: 'fastworld',
      };
      const kernel = new SimulationKernel(cfg);
      await kernel.init(cfg);
      const samples: number[] = [];
      for (let k = 0; k < 15; k++) {
        const t0 = performance.now();
        const payload = kernel.exportSnapshotPayload();
        const json = JSON.stringify(payload);
        JSON.parse(json);
        samples.push(performance.now() - t0);
      }
      kernel.dispose();
      rows.push(
        summarizeSamples(
          'Serialization Round-Trip',
          'JSON Portable Snapshot v4',
          cfg.population,
          samples,
          1,
          'Full universe + wave field + lineage export + JSON.stringify + JSON.parse'
        )
      );
    }

    // 7. Worker IPC & Transferable Latency
    advance('Measuring Worker IPC Latency...');
    {
      const ipcSamples: number[] = [];
      const buf = new Float32Array(2000 * 8);
      for (let k = 0; k < 20; k++) {
        const t0 = performance.now();
        const cloned = new Float32Array(buf);
        const measuredPing = measureWorkerPingMs ? measureWorkerPingMs() : 0;
        ipcSamples.push(Math.max(performance.now() - t0, measuredPing));
        if (cloned.length < 0) console.debug(cloned);
      }
      rows.push(
        summarizeSamples(
          'Worker IPC & Buffer Pack',
          hardware.sharedArrayBufferSupported && hardware.crossOriginIsolated
            ? 'SAB / Threads Capable'
            : 'Transferable postMessage',
          2000,
          ipcSamples,
          1,
          'Float32Array stride-8 transfer + measured Worker ping latency'
        )
      );
    }

    // 8. Babylon.js Render & CPU->GPU Upload
    advance('Measuring Babylon.js Render & GPU Upload...');
    if (measureRenderFrame) {
      const renderSamples: number[] = [];
      for (let k = 0; k < 20; k++) {
        const ms = measureRenderFrame();
        if (ms !== null && Number.isFinite(ms)) {
          renderSamples.push(ms);
        }
      }
      if (renderSamples.length > 0) {
        rows.push(
          summarizeSamples(
            'Babylon.js Render + CPU/GPU',
            hardware.activeGraphicsBackend.toUpperCase(),
            populations[populations.length - 1] ?? 100,
            renderSamples,
            1,
            'Measured scene.render() including Thin Instance matrix upload'
          )
        );
      }
    }

    return {
      generatedAtIso: new Date().toISOString(),
      fixedSeed,
      hardware,
      energyDisclaimer:
        'Simulated Energy Units (SEU) tracked by EnergyLedger are internal algorithmic quantities and do not represent measured host electrical energy (Watts / Joules).',
      rows,
    };
  }

  /**
   * Deterministic Scientific Comparator: runs two independent SimulationKernels
   * side-by-side (e.g. FastWorld vs ReferencePhysics, Rapier vs FastWorld, or Seed A vs Seed B)
   * and measures exact kinematic L2 drift, predictive quality, surprise, Platonic divergence,
   * and EnergyLedger conservation residuals.
   */
  async compareUniverses(params: {
    backendA: PhysicsBackendId;
    backendB: PhysicsBackendId;
    seedA: number;
    seedB: number;
    population: number;
    ticks: number;
  }): Promise<UniverseComparisonResult> {
    const base = createDefaultUniverseConfig();
    const cfgA: UniverseConfig = {
      ...base,
      seed: params.seedA,
      population: params.population,
      physicsBackend: params.backendA,
      executionMode: 'scientific',
    };
    const cfgB: UniverseConfig = {
      ...base,
      seed: params.seedB,
      population: params.population,
      physicsBackend: params.backendB,
      executionMode: 'scientific',
    };

    const kA = new SimulationKernel(cfgA);
    const kB = new SimulationKernel(cfgB);
    await kA.init(cfgA);
    await kB.init(cfgB);

    const tA0 = performance.now();
    for (let i = 0; i < params.ticks; i++) kA.stepSingle();
    const wallTimeMsA = performance.now() - tA0;

    const tB0 = performance.now();
    for (let i = 0; i < params.ticks; i++) kB.stepSingle();
    const wallTimeMsB = performance.now() - tB0;

    const animA = kA.getAnimals();
    const animB = kB.getAnimals();
    const n = Math.min(animA.length, animB.length);
    let posDeltaSum = 0;
    for (let i = 0; i < n; i++) {
      const dx = animA[i].position.x - animB[i].position.x;
      const dy = animA[i].position.y - animB[i].position.y;
      const dz = animA[i].position.z - animB[i].position.z;
      posDeltaSum += Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    const knA = kA.getKnowledgeState().platonicSpace;
    const knB = kB.getKnowledgeState().platonicSpace;
    const pCount = Math.min(knA.length, knB.length);
    let platSum = 0;
    for (let i = 0; i < pCount; i++) {
      const dx = knA[i].coords[0] - knB[i].coords[0];
      const dy = knA[i].coords[1] - knB[i].coords[1];
      const dz = knA[i].coords[2] - knB[i].coords[2];
      platSum += Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    const mA = kA.getMetrics();
    const mB = kB.getMetrics();

    kA.dispose();
    kB.dispose();

    return {
      ticksRun: params.ticks,
      labelA: `${params.backendA} (seed ${params.seedA})`,
      labelB: `${params.backendB} (seed ${params.seedB})`,
      meanPositionL2Delta: n > 0 ? posDeltaSum / n : 0,
      meanPredictivityA: mA.meanPredictiveQuality,
      meanPredictivityB: mB.meanPredictiveQuality,
      meanSurpriseA: mA.meanFreeEnergySurpriseBits,
      meanSurpriseB: mB.meanFreeEnergySurpriseBits,
      energyResidualA: mA.energyConservationResidual,
      energyResidualB: mB.energyConservationResidual,
      platonicDriftL2: pCount > 0 ? platSum / pCount : 0,
      wallTimeMsA,
      wallTimeMsB,
    };
  }

  exportReportCsv(report: BenchmarkReport): string {
    const header = [
      'subsystem',
      'runtime',
      'population',
      'iterations',
      'median_ms',
      'p95_ms',
      'p99_ms',
      'mean_ms',
      'throughput_per_sec',
      'memory_used_mb',
      'notes',
    ].join(',');

    const lines = report.rows.map((r) =>
      [
        `"${r.subsystem}"`,
        `"${r.runtimeLabel}"`,
        r.population,
        r.iterations,
        r.medianMs.toFixed(4),
        r.p95Ms.toFixed(4),
        r.p99Ms.toFixed(4),
        r.meanMs.toFixed(4),
        r.throughputPerSec.toFixed(2),
        r.memoryUsedMB !== null ? r.memoryUsedMB.toFixed(2) : 'N/A',
        `"${r.notes}"`,
      ].join(',')
    );

    return [header, ...lines].join('\n');
  }
}
