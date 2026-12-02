import type {
  AdaptationState,
  ExecutionMode,
  HardwareCapabilities,
  HardwareProfileId,
  HardwareProfileSpec,
} from '../contracts/scientificContracts';

/**
 * Minimal valid WebAssembly module containing a v128.const SIMD128 instruction.
 * Used for genuine runtime WASM SIMD detection without trusting user-agent strings.
 */
const MINIMAL_WASM_SIMD_BYTES = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b, 0x03,
  0x02, 0x01, 0x00, 0x0a, 0x16, 0x01, 0x14, 0x00,
  0xfd, 0x0c, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x0b,
]);

/**
 * Configurable hardware profiles.
 * Population numbers are experimental research targets, NOT guaranteed host capacities.
 */
export const HARDWARE_PROFILES: Record<HardwareProfileId, HardwareProfileSpec> = {
  minimal: {
    id: 'minimal',
    label: 'Minimal',
    experimentalPopulationTarget: 100,
    targetFps: 15,
    defaultVisualQuality: 'low',
    maxDirectDrawAnimals: 150,
    snapshotCadenceHz: 15,
  },
  eco: {
    id: 'eco',
    label: 'Eco',
    experimentalPopulationTarget: 1000,
    targetFps: 30,
    defaultVisualQuality: 'medium',
    maxDirectDrawAnimals: 1200,
    snapshotCadenceHz: 24,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    experimentalPopulationTarget: 10000,
    targetFps: 30,
    defaultVisualQuality: 'medium',
    maxDirectDrawAnimals: 4000,
    snapshotCadenceHz: 30,
  },
  advanced: {
    id: 'advanced',
    label: 'Advanced',
    experimentalPopulationTarget: 100000,
    targetFps: 60,
    defaultVisualQuality: 'high',
    maxDirectDrawAnimals: 15000,
    snapshotCadenceHz: 30,
  },
  experimental: {
    id: 'experimental',
    label: 'Experimental',
    experimentalPopulationTarget: 1000000,
    targetFps: null, // Configurable
    defaultVisualQuality: 'low',
    maxDirectDrawAnimals: 25000,
    snapshotCadenceHz: 15,
  },
};

export function detectWasmSimdSupport(): boolean {
  try {
    if (typeof WebAssembly === 'undefined' || typeof WebAssembly.validate !== 'function') {
      return false;
    }
    return WebAssembly.validate(MINIMAL_WASM_SIMD_BYTES);
  } catch {
    return false;
  }
}

export function readBrowserMemoryMB(): { usedMB: number | null; limitMB: number | null } {
  const perf = performance as Performance & {
    memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
  };
  if (perf && perf.memory) {
    return {
      usedMB: perf.memory.usedJSHeapSize / (1024 * 1024),
      limitMB: perf.memory.jsHeapSizeLimit / (1024 * 1024),
    };
  }
  return { usedMB: null, limitMB: null };
}

/**
 * Executes a brief deterministic calibration micro-benchmark (~15ms) measuring
 * local Bayesian conjugate update + vector throughput on the active host.
 */
export function runCalibrationMicroBench(): number {
  const iterations = 40000;
  let alpha = 1.5;
  let beta = 1.5;
  let acc = 0;
  const start = performance.now();
  for (let i = 0; i < iterations; i++) {
    const bit = (i ^ (i >> 3)) & 1;
    if (bit === 1) alpha += 1;
    else beta += 1;
    if (alpha + beta > 64) {
      alpha *= 0.9;
      beta *= 0.9;
    }
    const p = alpha / (alpha + beta);
    acc += p * (1 - p);
  }
  const elapsed = Math.max(0.05, performance.now() - start);
  // Prevent dead-code elimination
  if (acc < -1) console.debug(acc);
  return iterations / elapsed;
}

export async function probeHardwareCapabilities(): Promise<HardwareCapabilities> {
  const wasmSupported = typeof WebAssembly === 'object';
  const wasmSimdSupported = detectWasmSimdSupport();
  const sharedArrayBufferSupported = typeof SharedArrayBuffer !== 'undefined';
  const crossOriginIsolated = typeof globalThis.crossOriginIsolated === 'boolean'
    ? globalThis.crossOriginIsolated
    : false;
  const logicalCores =
    typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
      ? navigator.hardwareConcurrency
      : 2;

  let webgpuAvailable = false;
  let webgpuAdapterInfo = 'Unavailable';
  let maxGpuBufferBytes: number | null = null;

  const navWithGpu = typeof navigator !== 'undefined'
    ? (navigator as Navigator & {
        gpu?: {
          requestAdapter: () => Promise<{
            limits?: { maxBufferSize?: number };
            info?: { vendor?: string; architecture?: string; description?: string };
          } | null>;
        };
      })
    : undefined;

  if (navWithGpu?.gpu) {
    try {
      const adapter = await navWithGpu.gpu.requestAdapter();
      if (adapter) {
        webgpuAvailable = true;
        maxGpuBufferBytes = adapter.limits?.maxBufferSize ?? null;
        const info = adapter.info;
        webgpuAdapterInfo = info
          ? [info.vendor, info.architecture, info.description].filter(Boolean).join(' / ') || 'WebGPU Adapter'
          : 'WebGPU Adapter';
      }
    } catch {
      webgpuAvailable = false;
    }
  }

  let webgl2Available = false;
  let webgl1Available = false;
  if (typeof document !== 'undefined') {
    try {
      const probeCanvas = document.createElement('canvas');
      const gl2 = probeCanvas.getContext('webgl2');
      if (gl2) {
        webgl2Available = true;
      } else {
        const gl1 = probeCanvas.getContext('webgl');
        if (gl1) webgl1Available = true;
      }
    } catch {
      // Headless / DOM-less environment
    }
  }

  const activeGraphicsBackend: HardwareCapabilities['activeGraphicsBackend'] = webgpuAvailable
    ? 'webgpu'
    : webgl2Available
      ? 'webgl2'
      : webgl1Available
        ? 'webgl1'
        : 'none';

  const mem = readBrowserMemoryMB();
  const calibrationOpsPerMs = runCalibrationMicroBench();

  // Recommend profile empirically from observed calibration + cores + GPU capability
  let recommendedProfile: HardwareProfileId = 'minimal';
  if (webgpuAvailable && logicalCores >= 8 && calibrationOpsPerMs > 3500) {
    recommendedProfile = 'advanced';
  } else if ((webgpuAvailable || webgl2Available) && logicalCores >= 6 && calibrationOpsPerMs > 2000) {
    recommendedProfile = 'balanced';
  } else if (webgl2Available && logicalCores >= 4 && calibrationOpsPerMs > 900) {
    recommendedProfile = 'eco';
  }

  return {
    webgpuAvailable,
    webgpuAdapterInfo,
    webgl2Available,
    webgl1Available,
    activeGraphicsBackend,
    wasmSupported,
    wasmSimdSupported,
    sharedArrayBufferSupported,
    crossOriginIsolated,
    logicalCores,
    maxGpuBufferBytes,
    memoryUsedMB: mem.usedMB,
    memoryLimitMB: mem.limitMB,
    calibrationOpsPerMs,
    recommendedProfile,
  };
}

/**
 * HardwareAdapter enforces the strict 6-step adaptation hierarchy without ever
 * altering scientific equations, deleting animals, or reducing sensory precision:
 *   1. Visual quality reduction
 *   2. Render frequency reduction
 *   3. Instanced rendering (Thin Instances)
 *   4. Distant visual aggregation
 *   5. Snapshot transfer cadence reduction
 *   6. Simulation time dilation (wall-clock slowdown only; fixed dt invariant)
 */
export class HardwareAdapter {
  private profile: HardwareProfileSpec;
  private level: AdaptationState['level'] = 0;

  constructor(profileId: HardwareProfileId = 'eco') {
    this.profile = HARDWARE_PROFILES[profileId];
  }

  setProfile(profileId: HardwareProfileId): AdaptationState {
    this.profile = HARDWARE_PROFILES[profileId];
    this.level = 0;
    return this.getState();
  }

  getProfile(): HardwareProfileSpec {
    return this.profile;
  }

  getState(): AdaptationState {
    const baseFps = this.profile.targetFps ?? 60;
    const baseQuality = this.profile.defaultVisualQuality;
    const baseSnapHz = this.profile.snapshotCadenceHz;

    switch (this.level) {
      case 0:
        return {
          level: 0,
          visualQuality: baseQuality,
          renderFpsCap: baseFps,
          thinInstancingEnabled: true,
          distantAggregationActive: false,
          snapshotCadenceHz: baseSnapHz,
          timeDilationFactor: 1.0,
          activeStepLabel: 'Nominal (Level 0)',
        };
      case 1:
        return {
          level: 1,
          visualQuality: baseQuality === 'high' ? 'medium' : 'low',
          renderFpsCap: baseFps,
          thinInstancingEnabled: true,
          distantAggregationActive: false,
          snapshotCadenceHz: baseSnapHz,
          timeDilationFactor: 1.0,
          activeStepLabel: 'Step 1: Visual quality reduced',
        };
      case 2:
        return {
          level: 2,
          visualQuality: 'low',
          renderFpsCap: Math.max(15, Math.floor(baseFps * 0.5)),
          thinInstancingEnabled: true,
          distantAggregationActive: false,
          snapshotCadenceHz: baseSnapHz,
          timeDilationFactor: 1.0,
          activeStepLabel: 'Step 2: Render frequency reduced',
        };
      case 3:
        return {
          level: 3,
          visualQuality: 'low',
          renderFpsCap: Math.max(15, Math.floor(baseFps * 0.5)),
          thinInstancingEnabled: true,
          distantAggregationActive: false,
          snapshotCadenceHz: baseSnapHz,
          timeDilationFactor: 1.0,
          activeStepLabel: 'Step 3: Full GPU instancing enforced',
        };
      case 4:
        return {
          level: 4,
          visualQuality: 'low',
          renderFpsCap: 15,
          thinInstancingEnabled: true,
          distantAggregationActive: true,
          snapshotCadenceHz: baseSnapHz,
          timeDilationFactor: 1.0,
          activeStepLabel: 'Step 4: Distant visual aggregation active',
        };
      case 5:
        return {
          level: 5,
          visualQuality: 'low',
          renderFpsCap: 15,
          thinInstancingEnabled: true,
          distantAggregationActive: true,
          snapshotCadenceHz: Math.max(6, Math.floor(baseSnapHz * 0.4)),
          timeDilationFactor: 1.0,
          activeStepLabel: 'Step 5: Snapshot transfer frequency reduced',
        };
      case 6:
      default:
        return {
          level: 6,
          visualQuality: 'low',
          renderFpsCap: 15,
          thinInstancingEnabled: true,
          distantAggregationActive: true,
          snapshotCadenceHz: 6,
          timeDilationFactor: 0.5,
          activeStepLabel: 'Step 6: Simulation time dilation active (dt invariant)',
        };
    }
  }

  /**
   * Evaluates live measured FPS and tick duration and steps the adaptation ladder
   * up or down strictly according to the 6-level priority order.
   * In Scientific Mode, levels 5-6 (snapshot/time dilation) are blocked from silent activation.
   */
  evaluateTelemetry(
    observedFps: number,
    tickDurationMs: number,
    executionMode: ExecutionMode
  ): { changed: boolean; state: AdaptationState; reason?: string } {
    const targetFps = this.profile.targetFps ?? 30;
    const maxLevel: AdaptationState['level'] = executionMode === 'scientific' ? 4 : 6;
    const prevLevel = this.level;

    const underStress = observedFps > 0 && (observedFps < targetFps * 0.72 || tickDurationMs > 38);
    const hasHeadroom = observedFps >= targetFps * 0.94 && tickDurationMs < 16;

    if (underStress && this.level < maxLevel) {
      this.level = (this.level + 1) as AdaptationState['level'];
      const st = this.getState();
      return {
        changed: true,
        state: st,
        reason: `HardwareAdapter escalated to ${st.activeStepLabel} (FPS=${observedFps.toFixed(1)}, tick=${tickDurationMs.toFixed(1)}ms).`,
      };
    }

    if (hasHeadroom && this.level > 0) {
      this.level = (this.level - 1) as AdaptationState['level'];
      const st = this.getState();
      return {
        changed: true,
        state: st,
        reason: `HardwareAdapter recovered to ${st.activeStepLabel} (FPS=${observedFps.toFixed(1)}, tick=${tickDurationMs.toFixed(1)}ms).`,
      };
    }

    return { changed: prevLevel !== this.level, state: this.getState() };
  }
}
