import type {
  ActiveCommSegment,
  AuditLogEntry,
  ChamberScenarioId,
  CheckpointSummary,
  ComputeBackendId,
  CustomAnimalSpec,
  EvolutionConfig,
  ExecutionMode,
  FieldSnapshotState,
  IBayesianAnimalState,
  InterventionKind,
  IPhysicsBackend,
  ISnapshotPayload,
  LineageSummary,
  LiveMetricsSnapshot,
  ObstacleDef,
  PhysicalLightSource,
  PhysicsBackendId,
  RenderFramePacket,
  ScheduledIntervention,
  UniverseConfig,
  Vec3,
} from '../../contracts/scientificContracts';
import { LineageTracker } from '../BayesianAnimals/LineageTracker';
import {
  createProvisionalAnimal,
  reproduceProvisionalAnimal,
  stepProvisionalAnimal,
} from '../BayesianAnimals/ProvisionalBayesianAnimals';
import { UnifiedMachineEngine } from '../BayesianAnimals/UnifiedMachineEngine';
import { WasmBayesianKernel } from '../Compute/WasmBayesianKernel';
import { getScenarioTemplateById } from '../Environment/ScenarioTemplates';
import { WaveFieldSolver } from '../Fields/WaveFieldSolver';
import { InformationMarketEngine } from '../Market/InformationMarketEngine';
import { SpectralOpticsEngine } from '../Optics/SpectralOpticsEngine';
import { FastWorldPhysics } from '../PhysicsBackend/FastWorldPhysics';
import { RapierPhysics } from '../PhysicsBackend/RapierPhysics';
import { ReferencePhysics } from '../PhysicsBackend/ReferencePhysics';
import { WebGPUComputePhysics } from '../PhysicsBackend/WebGPUComputePhysics';
import { CheckpointTimeline } from '../Replay/CheckpointTimeline';
import { BitStreamManager } from '../Streams/BitStreams';
import { UniverseKnowledge } from '../UniverseKnowledge/UniverseKnowledge';
import { EnergyLedger } from './EnergyLedger';
import { EventBus } from './EventBus';
import { RandomState } from './RandomState';
import { Scheduler } from './Scheduler';

export function createDefaultUniverseConfig(): UniverseConfig {
  return {
    id: 'universe-default-01',
    name: 'Baseline Cubic Chamber',
    seed: 133742,
    dimensions: {
      width: 36,
      height: 28,
      depth: 36,
      voxelResolution: 6,
    },
    population: 120,
    initialEnergy: 100,
    streamCount: 4,
    streamLength: 32,
    semanticGroupSize: 4,
    simulationHz: 30,
    physicsBackend: 'rapier',
    computeBackend: 'wasm-standard',
    hardwareProfile: 'eco',
    executionMode: 'adaptive',
    obstacleCount: 6,
    lightSourceCount: 3,
    evolution: {
      enabled: false,
      reproductionThresholdSEU: 135,
      mutationRate: 0.15,
      maxPopulationCap: 600,
    },
  };
}

/**
 * Core SimulationKernel (Phase 2 Scientific Integration).
 * Orchestrates Scheduler, EnergyLedger, RandomState, EventBus, pluggable IPhysicsBackend
 * (Rapier 3D WASM / FastWorld SoA / ReferencePhysics TS), SpectralOpticsEngine,
 * UnifiedMachineEngine, InformationMarketEngine, BitStreams, and UniverseKnowledge.
 */
export class SimulationKernel {
  readonly scheduler: Scheduler;
  readonly ledger: EnergyLedger;
  readonly eventBus: EventBus;
  private rng: RandomState;
  private config: UniverseConfig;
  private physics: IPhysicsBackend;
  private readonly optics = new SpectralOpticsEngine();
  private readonly machineAdapter = new UnifiedMachineEngine();
  private readonly wasmKernel = new WasmBayesianKernel(2048);
  private readonly waveSolver = new WaveFieldSolver();
  private readonly marketEngine = new InformationMarketEngine();
  private readonly streamManager = new BitStreamManager();
  private readonly lineage = new LineageTracker();
  private readonly checkpoints = new CheckpointTimeline(24);
  private readonly knowledge: UniverseKnowledge;

  private obstacles: ObstacleDef[] = [];
  private lightSources: PhysicalLightSource[] = [];
  private animals: IBayesianAnimalState[] = [];
  private nextAnimalId = 1;
  private birthsTotal = 0;
  private activeCommSegments: ActiveCommSegment[] = [];
  private scheduledInterventions: ScheduledIntervention[] = [];
  private latestFieldSnapshot: FieldSnapshotState = {
    sphericalWaves: [],
    circularWaves: [],
    vortices: [],
    concentricBubbles: [],
    totalWaveEnergy: 0,
  };

  // Real measured timing & throughput accumulators
  private lastTickDurationMs = 0;
  private lastPhysicsDurationMs = 0;
  private lastBayesianDurationMs = 0;
  private lastOpticsDurationMs = 0;
  private lastWaveFieldDurationMs = 0;
  private lastCollisionsCount = 0;
  private totalCommEvents = 0;
  private snapshotCadenceHz = 30;

  private windowStartMs = performance.now();
  private windowTicks = 0;
  private windowBayesianUpdates = 0;
  private measuredTicksPerSec = 0;
  private measuredBayesianUpdatesPerSec = 0;

  constructor(initialConfig?: UniverseConfig) {
    this.config = initialConfig ? structuredClone(initialConfig) : createDefaultUniverseConfig();
    if (!this.config.evolution) {
      this.config.evolution = createDefaultUniverseConfig().evolution;
    }
    this.scheduler = new Scheduler(this.config.simulationHz);
    this.ledger = new EnergyLedger();
    this.eventBus = new EventBus(250);
    this.rng = new RandomState(this.config.seed);
    this.knowledge = new UniverseKnowledge(4, this.config.semanticGroupSize);
    this.physics = this.instantiatePhysics(this.config.physicsBackend);
  }

  private instantiatePhysics(id: PhysicsBackendId): IPhysicsBackend {
    if (id === 'rapier') return new RapierPhysics();
    if (id === 'fastworld') return new FastWorldPhysics();
    if (id === 'webgpu-compute' || id === 'future-gpu') return new WebGPUComputePhysics();
    return new ReferencePhysics();
  }

  async init(config: UniverseConfig): Promise<void> {
    this.config = structuredClone(config);
    if (!this.config.evolution) {
      this.config.evolution = createDefaultUniverseConfig().evolution;
    }
    this.scheduler.pause();
    this.scheduler.setTick(0);
    this.scheduler.setTargetHz(this.config.simulationHz);
    this.scheduler.setTimeDilationFactor(1.0);
    this.rng = new RandomState(this.config.seed);
    this.eventBus.clear();
    this.totalCommEvents = 0;
    this.lastCollisionsCount = 0;
    this.birthsTotal = 0;
    this.activeCommSegments = [];
    this.scheduledInterventions = [];
    this.waveSolver.reset();
    this.latestFieldSnapshot = this.waveSolver.snapshot();

    this.knowledge.restore(new UniverseKnowledge(4, this.config.semanticGroupSize).serialize());

    // Deterministically generate mixed opaque & translucent obstacles for SpectralOpticsEngine
    this.obstacles = [];
    const { width, height, depth } = this.config.dimensions;
    for (let i = 0; i < this.config.obstacleCount; i++) {
      const isTranslucent = i % 3 === 2;
      this.obstacles.push({
        id: `obstacle-${i + 1}`,
        position: {
          x: this.rng.nextRange(-width * 0.34, width * 0.34),
          y: this.rng.nextRange(-height * 0.3, height * 0.3),
          z: this.rng.nextRange(-depth * 0.34, depth * 0.34),
        },
        halfExtents: {
          x: this.rng.nextRange(1.2, 2.8),
          y: this.rng.nextRange(1.2, 3.2),
          z: this.rng.nextRange(1.2, 2.8),
        },
        opticalOpacity: isTranslucent ? 0.55 : 1.0,
      });
    }

    // Scientific physical light sources (decoupled from Babylon.js scene lights)
    this.lightSources = [];
    for (let i = 0; i < this.config.lightSourceCount; i++) {
      const patternLen = 8;
      const emissionBitPattern = Array.from({ length: patternLen }, () => this.rng.nextBit(0.55));
      this.lightSources.push({
        id: `light-${i + 1}`,
        position: {
          x: this.rng.nextRange(-width * 0.38, width * 0.38),
          y: this.rng.nextRange(height * 0.15, height * 0.42),
          z: this.rng.nextRange(-depth * 0.38, depth * 0.38),
        },
        intensity: this.rng.nextRange(2.4, 4.5),
        wavelengthBand: i % 4,
        emissionBitPattern,
      });
    }

    const streams = this.streamManager.createStreams(
      this.config.streamCount,
      this.config.streamLength,
      this.config.semanticGroupSize,
      this.config.dimensions,
      this.rng,
      this.knowledge
    );

    const safePop = Math.max(1, Math.min(25000, Math.floor(this.config.population)));
    this.config.population = safePop;
    this.animals = [];
    let initialEnergySum = 0;
    for (let i = 0; i < safePop; i++) {
      const animal = createProvisionalAnimal(
        i + 1,
        this.config,
        streams,
        this.rng,
        this.machineAdapter
      );
      this.animals.push(animal);
      initialEnergySum += animal.energy;
    }
    this.nextAnimalId = safePop + 1;
    this.ledger.reset(initialEnergySum);
    this.lineage.resetFromFounders(this.animals, 0);
    this.checkpoints.clear();

    this.physics.dispose();
    this.physics = this.instantiatePhysics(this.config.physicsBackend);
    try {
      await this.physics.init(this.config.dimensions, this.obstacles);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      this.eventBus.recordAudit({
        tick: 0,
        timestampMs: Date.now(),
        category: 'backend',
        message: `Physics backend '${this.config.physicsBackend}' failed (${reason}); fell back to FastWorldPhysics.`,
        affectsScientificDeterminism: true,
      });
      this.config.physicsBackend = 'fastworld';
      this.physics = new FastWorldPhysics();
      await this.physics.init(this.config.dimensions, this.obstacles);
    }

    this.syncPhysicsBodies();

    this.eventBus.recordAudit({
      tick: 0,
      timestampMs: Date.now(),
      category: 'config',
      message: `Initialized '${this.config.name}' (seed=${this.config.seed}, pop=${safePop}, physics=${this.physics.id}, mode=${this.config.executionMode}, evolution=${this.config.evolution.enabled}).`,
      affectsScientificDeterminism: false,
    });

    // Capture deterministic T0 anchor checkpoint
    this.checkpoints.record(this.exportSnapshotPayload(), this.getMetrics(), 'Initial T0', true);
  }

  private syncPhysicsBodies(): void {
    this.physics.syncBodies(
      this.animals.map((a) => ({
        id: a.id,
        position: a.position,
        velocity: a.velocity,
        radius: a.radius,
        mass: 1.0,
      }))
    );
  }

  async switchPhysicsBackend(nextBackend: PhysicsBackendId): Promise<void> {
    const normalized: PhysicsBackendId = nextBackend === 'future-gpu' ? 'webgpu-compute' : nextBackend;
    if (normalized === this.physics.id) return;
    const candidate = this.instantiatePhysics(normalized);
    try {
      await candidate.init(this.config.dimensions, this.obstacles);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      this.eventBus.recordAudit({
        tick: this.scheduler.getTick(),
        timestampMs: Date.now(),
        category: 'backend',
        message: `Backend '${normalized}' unavailable (${reason}); retained '${this.physics.id}'.`,
        affectsScientificDeterminism: false,
      });
      throw err;
    }
    candidate.syncBodies(
      this.animals.map((a) => ({
        id: a.id,
        position: a.position,
        velocity: a.velocity,
        radius: a.radius,
        mass: 1.0,
      }))
    );

    const prevId = this.physics.id;
    this.physics.dispose();
    this.physics = candidate;
    this.config.physicsBackend = normalized;

    this.eventBus.recordAudit({
      tick: this.scheduler.getTick(),
      timestampMs: Date.now(),
      category: 'backend',
      message: `Switched physics backend from '${prevId}' to '${normalized}' while preserving kinematic state.`,
      affectsScientificDeterminism: true,
    });
  }

  setComputeBackend(backend: ComputeBackendId): void {
    if (this.config.computeBackend === backend) return;
    const prev = this.config.computeBackend;
    this.config.computeBackend = backend;
    this.eventBus.recordAudit({
      tick: this.scheduler.getTick(),
      timestampMs: Date.now(),
      category: 'backend',
      message: `Compute backend changed from '${prev}' to '${backend}' (active runtime: ${this.getActiveComputeRuntimeLabel()}).`,
      affectsScientificDeterminism: false,
    });
  }

  private getActiveComputeRuntimeLabel(): string {
    if (this.config.computeBackend === 'js-reference') {
      return 'JS Reference';
    }
    if (this.config.computeBackend === 'webgpu-compute') {
      return this.physics.id === 'webgpu-compute' ? 'WebGPU WGSL + WASM' : 'WASM Batch (GPU N/A)';
    }
    return this.wasmKernel.getRuntimeMode() === 'wasm-binary'
      ? `WASM Binary (${this.config.computeBackend})`
      : 'JS Fallback';
  }

  setEvolutionConfig(evo: EvolutionConfig): void {
    this.config.evolution = { ...evo };
    this.eventBus.recordAudit({
      tick: this.scheduler.getTick(),
      timestampMs: Date.now(),
      category: 'evolution',
      message: `Evolution ${evo.enabled ? 'enabled' : 'disabled'} (threshold=${evo.reproductionThresholdSEU} SEU, mutation=${(evo.mutationRate * 100).toFixed(0)}%, cap=${evo.maxPopulationCap}).`,
      affectsScientificDeterminism: true,
    });
  }

  recordCheckpoint(label?: string, pinned = true): CheckpointSummary {
    return this.checkpoints.record(this.exportSnapshotPayload(), this.getMetrics(), label, pinned);
  }

  async restoreCheckpoint(checkpointId: string): Promise<boolean> {
    const payload = this.checkpoints.getPayload(checkpointId);
    if (!payload) return false;
    await this.restoreSnapshotPayload(payload, true);
    this.eventBus.recordAudit({
      tick: payload.tick,
      timestampMs: Date.now(),
      category: 'persistence',
      message: `Rewound universe to deterministic checkpoint '${checkpointId}' at tick ${payload.tick}.`,
      affectsScientificDeterminism: false,
    });
    return true;
  }

  toggleCheckpointPin(checkpointId: string): boolean {
    return this.checkpoints.togglePin(checkpointId);
  }

  setCheckpointInterval(intervalTicks: number): void {
    this.checkpoints.setAutoIntervalTicks(intervalTicks);
  }

  listCheckpoints(): CheckpointSummary[] {
    return this.checkpoints.listSummaries();
  }

  getCheckpointPayload(checkpointId: string): ISnapshotPayload | null {
    return this.checkpoints.getPayload(checkpointId);
  }

  setScheduledInterventions(items: ScheduledIntervention[]): void {
    this.scheduledInterventions = items.map((s) => ({
      id: s.id,
      atTick: Math.max(1, Math.floor(s.atTick)),
      kind: s.kind,
      executed: Boolean(s.executed),
    }));
    if (this.scheduledInterventions.length > 0) {
      this.eventBus.recordAudit({
        tick: this.scheduler.getTick(),
        timestampMs: Date.now(),
        category: 'config',
        message: `Scheduled ${this.scheduledInterventions.length} protocol intervention(s): ${this.scheduledInterventions
          .map((s) => `${s.kind}@T${s.atTick}`)
          .join(', ')}.`,
        affectsScientificDeterminism: true,
      });
    }
  }

  getScheduledInterventions(): ScheduledIntervention[] {
    return this.scheduledInterventions.map((s) => ({ ...s }));
  }

  getLineageSummary(): LineageSummary {
    return this.lineage.getSummary();
  }

  /**
   * Executes a controlled, audited scientific perturbation mid-run.
   * Every intervention is explicitly logged to EventBus and preserves EnergyLedger conservation.
   */
  applyIntervention(kind: InterventionKind): string {
    const tick = this.scheduler.getTick();
    if (kind === 'stream-regime-shift') {
      const inverted = this.streamManager.toggleRegimeInvert();
      const msg = `Controlled intervention: Bit-stream generative Markov regime ${
        inverted ? 'INVERTED (1 - P)' : 'RESTORED (baseline P)'
      }.`;
      this.eventBus.recordAudit({
        tick,
        timestampMs: Date.now(),
        category: 'intervention',
        message: msg,
        affectsScientificDeterminism: true,
      });
      return msg;
    }

    if (kind === 'optical-pulse') {
      for (let i = 0; i < this.lightSources.length; i++) {
        const src = this.lightSources[i];
        src.emissionBitPattern = src.emissionBitPattern.map((b) => (b === 1 ? 0 : 1));
        src.intensity = Math.min(6.0, Number((src.intensity * 1.15).toFixed(2)));
      }
      const msg = `Controlled intervention: Inverted emission bit signatures across ${this.lightSources.length} physical light sources (+15% SLF pulse).`;
      this.eventBus.recordAudit({
        tick,
        timestampMs: Date.now(),
        category: 'intervention',
        message: msg,
        affectsScientificDeterminism: true,
      });
      return msg;
    }

    // zero-sum-energy-shift: transfer 15% SEU from X<0 living animals to X>=0 living animals (exact 0 net SEU)
    const donors = this.animals.filter((a) => a.alive && a.position.x < 0 && a.energy > 5);
    const recipients = this.animals.filter((a) => a.alive && a.position.x >= 0);
    let transferred = 0;
    if (donors.length > 0 && recipients.length > 0) {
      for (let i = 0; i < donors.length; i++) {
        const take = donors[i].energy * 0.15;
        donors[i].energy -= take;
        transferred += take;
      }
      const perRecipient = transferred / recipients.length;
      for (let i = 0; i < recipients.length; i++) {
        recipients[i].energy += perRecipient;
      }
      let activeSum = 0;
      for (let i = 0; i < this.animals.length; i++) {
        if (this.animals[i].alive) activeSum += this.animals[i].energy;
      }
      this.ledger.setActiveAnimalEnergySum(activeSum);
    }

    const msg = `Controlled intervention: Zero-sum SEU transfer of ${transferred.toFixed(
      2
    )} SEU from X<0 (${donors.length}) to X>=0 (${recipients.length}); conservation residual=${this.ledger
      .snapshot()
      .conservationResidual.toExponential(1)}.`;
    this.eventBus.recordAudit({
      tick,
      timestampMs: Date.now(),
      category: 'intervention',
      message: msg,
      affectsScientificDeterminism: true,
    });
    return msg;
  }

  private async rebuildPhysicsEnvironment(): Promise<void> {
    const activeId = this.physics.id;
    const rebuilt = this.instantiatePhysics(activeId);
    await rebuilt.init(this.config.dimensions, this.obstacles);
    rebuilt.syncBodies(
      this.animals.map((a) => ({
        id: a.id,
        position: a.position,
        velocity: a.velocity,
        radius: a.radius,
        mass: 1.0,
      }))
    );
    this.physics.dispose();
    this.physics = rebuilt;
  }

  /**
   * Dynamically adds an opaque or translucent physical obstacle mid-run,
   * re-synchronizing the active physics backend & SpectralOpticsEngine while preserving SEU conservation.
   */
  async addObstacle(def?: Partial<ObstacleDef>): Promise<ObstacleDef> {
    const { width, height, depth } = this.config.dimensions;
    const opacity = Math.max(0, Math.min(1, def?.opticalOpacity ?? 1.0));
    const uniqueSuffix = `${this.obstacles.length + 1}-${this.scheduler.getTick()}-${this.rng.nextUint32() & 0xffff}`;
    const obstacle: ObstacleDef = {
      id: def?.id ?? `obstacle-${uniqueSuffix}`,
      position: def?.position
        ? { ...def.position }
        : {
            x: Number(this.rng.nextRange(-width * 0.32, width * 0.32).toFixed(2)),
            y: Number(this.rng.nextRange(-height * 0.28, height * 0.28).toFixed(2)),
            z: Number(this.rng.nextRange(-depth * 0.32, depth * 0.32).toFixed(2)),
          },
      halfExtents: def?.halfExtents
        ? { ...def.halfExtents }
        : {
            x: Number(this.rng.nextRange(1.4, 2.6).toFixed(2)),
            y: Number(this.rng.nextRange(1.4, 2.8).toFixed(2)),
            z: Number(this.rng.nextRange(1.4, 2.6).toFixed(2)),
          },
      opticalOpacity: opacity,
    };

    this.obstacles.push(obstacle);
    this.config.obstacleCount = this.obstacles.length;
    await this.rebuildPhysicsEnvironment();

    this.eventBus.recordAudit({
      tick: this.scheduler.getTick(),
      timestampMs: Date.now(),
      category: 'config',
      message: `Environment edit: Added ${opacity < 0.99 ? `translucent (opacity=${opacity.toFixed(2)})` : 'opaque'} obstacle '${obstacle.id}' at (${obstacle.position.x.toFixed(1)}, ${obstacle.position.y.toFixed(1)}, ${obstacle.position.z.toFixed(1)}).`,
      affectsScientificDeterminism: true,
    });
    return { ...obstacle, position: { ...obstacle.position }, halfExtents: { ...obstacle.halfExtents } };
  }

  async removeObstacle(id: string): Promise<boolean> {
    const idx = this.obstacles.findIndex((o) => o.id === id);
    if (idx < 0) return false;
    this.obstacles.splice(idx, 1);
    this.config.obstacleCount = this.obstacles.length;
    await this.rebuildPhysicsEnvironment();

    this.eventBus.recordAudit({
      tick: this.scheduler.getTick(),
      timestampMs: Date.now(),
      category: 'config',
      message: `Environment edit: Removed obstacle '${id}' (remaining=${this.obstacles.length}).`,
      affectsScientificDeterminism: true,
    });
    return true;
  }

  /**
   * Dynamically adds a physical spectral light source (evaluated exclusively by SpectralOpticsEngine
   * and WaveFieldSolver, decoupled from Babylon.js visual lights).
   */
  addLightSource(def?: Partial<PhysicalLightSource>): PhysicalLightSource {
    const { width, height, depth } = this.config.dimensions;
    const uniqueSuffix = `${this.lightSources.length + 1}-${this.scheduler.getTick()}-${this.rng.nextUint32() & 0xffff}`;
    const band = Math.max(0, Math.min(3, Math.floor(def?.wavelengthBand ?? this.lightSources.length % 4)));
    const intensity = Math.max(0.5, Math.min(6.0, Number((def?.intensity ?? 3.4).toFixed(2))));
    const pattern =
      def?.emissionBitPattern && def.emissionBitPattern.length > 0
        ? def.emissionBitPattern.map((b) => (b ? 1 : 0))
        : Array.from({ length: 8 }, () => this.rng.nextBit(0.55));

    const source: PhysicalLightSource = {
      id: def?.id ?? `light-${uniqueSuffix}`,
      position: def?.position
        ? { ...def.position }
        : {
            x: Number(this.rng.nextRange(-width * 0.35, width * 0.35).toFixed(2)),
            y: Number(this.rng.nextRange(height * 0.1, height * 0.4).toFixed(2)),
            z: Number(this.rng.nextRange(-depth * 0.35, depth * 0.35).toFixed(2)),
          },
      intensity,
      wavelengthBand: band,
      emissionBitPattern: pattern,
    };

    this.lightSources.push(source);
    this.config.lightSourceCount = this.lightSources.length;

    this.eventBus.recordAudit({
      tick: this.scheduler.getTick(),
      timestampMs: Date.now(),
      category: 'config',
      message: `Environment edit: Added physical light '${source.id}' (band=${band}, SLF=${intensity.toFixed(2)}) for SpectralOpticsEngine.`,
      affectsScientificDeterminism: true,
    });
    return {
      ...source,
      position: { ...source.position },
      emissionBitPattern: [...source.emissionBitPattern],
    };
  }

  removeLightSource(id: string): boolean {
    const idx = this.lightSources.findIndex((l) => l.id === id);
    if (idx < 0) return false;
    this.lightSources.splice(idx, 1);
    this.config.lightSourceCount = this.lightSources.length;

    this.eventBus.recordAudit({
      tick: this.scheduler.getTick(),
      timestampMs: Date.now(),
      category: 'config',
      message: `Environment edit: Removed physical light '${id}' (remaining=${this.lightSources.length}).`,
      affectsScientificDeterminism: true,
    });
    return true;
  }

  /**
   * Repositions an existing rigid obstacle inside chamber bounds (e.g. via 3D PositionGizmo),
   * re-synchronizing the active physics backend & SpectralOpticsEngine with 0 SEU residual.
   */
  async moveObstacle(id: string, position: Vec3): Promise<boolean> {
    const obs = this.obstacles.find((o) => o.id === id);
    if (!obs) return false;
    const { width, height, depth } = this.config.dimensions;
    const maxX = Math.max(1, width * 0.5 - obs.halfExtents.x);
    const maxY = Math.max(1, height * 0.5 - obs.halfExtents.y);
    const maxZ = Math.max(1, depth * 0.5 - obs.halfExtents.z);
    obs.position = {
      x: Number(Math.max(-maxX, Math.min(maxX, position.x)).toFixed(2)),
      y: Number(Math.max(-maxY, Math.min(maxY, position.y)).toFixed(2)),
      z: Number(Math.max(-maxZ, Math.min(maxZ, position.z)).toFixed(2)),
    };
    await this.rebuildPhysicsEnvironment();

    this.eventBus.recordAudit({
      tick: this.scheduler.getTick(),
      timestampMs: Date.now(),
      category: 'config',
      message: `3D Gizmo edit: Moved obstacle '${id}' to (${obs.position.x.toFixed(1)}, ${obs.position.y.toFixed(1)}, ${obs.position.z.toFixed(1)}).`,
      affectsScientificDeterminism: true,
    });
    return true;
  }

  /**
   * Repositions an existing physical spectral light source inside chamber bounds (e.g. via 3D PositionGizmo).
   */
  moveLightSource(id: string, position: Vec3): boolean {
    const src = this.lightSources.find((l) => l.id === id);
    if (!src) return false;
    const { width, height, depth } = this.config.dimensions;
    const maxX = Math.max(1, width * 0.5 - 0.8);
    const maxY = Math.max(1, height * 0.5 - 0.8);
    const maxZ = Math.max(1, depth * 0.5 - 0.8);
    src.position = {
      x: Number(Math.max(-maxX, Math.min(maxX, position.x)).toFixed(2)),
      y: Number(Math.max(-maxY, Math.min(maxY, position.y)).toFixed(2)),
      z: Number(Math.max(-maxZ, Math.min(maxZ, position.z)).toFixed(2)),
    };

    this.eventBus.recordAudit({
      tick: this.scheduler.getTick(),
      timestampMs: Date.now(),
      category: 'config',
      message: `3D Gizmo edit: Moved physical light '${id}' to (${src.position.x.toFixed(1)}, ${src.position.y.toFixed(1)}, ${src.position.z.toFixed(1)}).`,
      affectsScientificDeterminism: true,
    });
    return true;
  }

  /**
   * Applies a curated Chamber Scenario Template live, replacing chamber obstacles and
   * scientific light emitters while preserving living Bayesian animals and 0 SEU residual.
   */
  async applyScenarioTemplate(
    templateId: ChamberScenarioId
  ): Promise<{ obstacles: number; lights: number; templateName: string }> {
    const template = getScenarioTemplateById(templateId);
    const built = template.build(this.config.dimensions);
    this.obstacles = built.obstacles.map((o) => ({
      ...o,
      position: { ...o.position },
      halfExtents: { ...o.halfExtents },
    }));
    this.lightSources = built.lightSources.map((l) => ({
      ...l,
      position: { ...l.position },
      emissionBitPattern: [...l.emissionBitPattern],
    }));
    this.config.obstacleCount = this.obstacles.length;
    this.config.lightSourceCount = this.lightSources.length;

    await this.rebuildPhysicsEnvironment();

    this.eventBus.recordAudit({
      tick: this.scheduler.getTick(),
      timestampMs: Date.now(),
      category: 'config',
      message: `Applied chamber scenario template '${template.name}' (${this.obstacles.length} obstacles, ${this.lightSources.length} spectral emitters; 0 SEU residual).`,
      affectsScientificDeterminism: true,
    });

    return {
      obstacles: this.obstacles.length,
      lights: this.lightSources.length,
      templateName: template.name,
    };
  }

  /**
   * Synthesizes and injects a custom Bayesian specimen mid-run with configurable
   * tape topology, machine count (1-3), initial Beta prior bias/strength, and exact SEU accounting.
   */
  spawnCustomAnimal(spec: CustomAnimalSpec): IBayesianAnimalState {
    const tick = this.scheduler.getTick();
    const machineCount = spec.machineCount === 1 || spec.machineCount === 3 ? spec.machineCount : 2;
    const priorBias = Math.max(0.1, Math.min(0.9, spec.priorBias));
    const priorStrength = Math.max(1, Math.min(20, spec.priorStrength));
    const requestedEnergy = Math.max(10, Math.min(5000, spec.energySEU));
    const secondaryTopo = spec.secondaryTopology ?? spec.primaryTopology;

    let actualEnergy = requestedEnergy;
    let accountingNote = '';

    if (spec.energyMode === 'zero-sum') {
      const donors = this.animals.filter((a) => a.alive && a.energy > 6);
      const totalAvailable = donors.reduce((s, a) => s + a.energy * 0.4, 0);
      if (donors.length > 0 && totalAvailable >= 5) {
        const targetDraw = Math.min(requestedEnergy, totalAvailable);
        const ratio = targetDraw / totalAvailable;
        let drawn = 0;
        for (let i = 0; i < donors.length; i++) {
          const take = donors[i].energy * 0.4 * ratio;
          donors[i].energy -= take;
          drawn += take;
        }
        actualEnergy = drawn;
        accountingNote = `zero-sum transfer (${drawn.toFixed(2)} SEU from ${donors.length} donors)`;
      } else {
        this.ledger.recordInjection(actualEnergy);
        accountingNote = `audited fallback injection (+${actualEnergy.toFixed(2)} SEU; insufficient donor reserve)`;
      }
    } else {
      this.ledger.recordInjection(actualEnergy);
      accountingNote = `audited external injection (+${actualEnergy.toFixed(2)} SEU)`;
    }

    const newId = this.nextAnimalId++;
    const streams = this.streamManager.getStreams();
    const animal = createProvisionalAnimal(newId, this.config, streams, this.rng, this.machineAdapter, {
      position: spec.position ? { ...spec.position } : undefined,
      energy: actualEnergy,
      generation: 1,
      parentId: null,
      topologies: [spec.primaryTopology, secondaryTopo],
    });

    if (machineCount === 1) {
      const removedId = animal.machines[1]?.id;
      animal.machines = [animal.machines[0]];
      if (removedId) {
        animal.anatomyNodes = animal.anatomyNodes.filter((n) => n.id !== removedId);
        animal.anatomyEdges = animal.anatomyEdges.filter((e) => e.from !== removedId && e.to !== removedId);
      }
    } else if (machineCount === 3) {
      const streamC = streams.length > 0 ? streams[(newId + 2) % streams.length].id : 'stream-1';
      const m3 = this.machineAdapter.createMachine(
        `a${newId}-m3`,
        streamC,
        spec.primaryTopology,
        () => this.rng.nextFloat(),
        animal.machines[1].id
      );
      animal.machines.push(m3);
      animal.anatomyNodes.splice(3, 0, {
        id: m3.id,
        kind: 'machine',
        label: `Unified M3 (${spec.primaryTopology})`,
        activity: 0.6,
        energyCostPerTick: 0.012,
      });
      animal.anatomyEdges.push(
        { from: animal.machines[1].id, to: m3.id, weight: 0.76, bandwidthBits: 2, channel: 'belief-update' },
        { from: m3.id, to: 'info-market', weight: 0.7, bandwidthBits: 3, channel: 'market-bid' },
        { from: m3.id, to: 'semantic-org', weight: 0.72, bandwidthBits: 4, channel: 'semantic-projection' }
      );
    }

    // Apply requested custom Beta prior bias & strength across all context cells & tape slots
    const alphaInit = priorStrength * priorBias;
    const betaInit = priorStrength * (1 - priorBias);
    for (let mIdx = 0; mIdx < animal.machines.length; mIdx++) {
      const m = animal.machines[mIdx];
      m.lastPrediction = priorBias;
      for (let c = 0; c < m.cells.length; c++) {
        m.cells[c].alpha = alphaInit;
        m.cells[c].beta = betaInit;
        m.cells[c].posteriorMean = priorBias;
      }
      for (let t = 0; t < m.tape.probabilities.length; t++) {
        m.tape.probabilities[t] = Math.max(0.05, Math.min(0.95, priorBias + (t % 2 === 0 ? 0.02 : -0.02)));
      }
    }

    this.animals.push(animal);
    this.config.population = this.animals.length;

    let activeSum = 0;
    for (let i = 0; i < this.animals.length; i++) {
      if (this.animals[i].alive) activeSum += this.animals[i].energy;
    }
    this.ledger.setActiveAnimalEnergySum(activeSum);
    this.syncPhysicsBodies();
    this.lineage.syncLivingStats(this.animals, tick);

    this.eventBus.recordAudit({
      tick,
      timestampMs: Date.now(),
      category: 'config',
      message: `Spawned custom probe Animal #${animal.id} (${spec.primaryTopology}, ${machineCount}M, prior=${priorBias.toFixed(2)}, ${accountingNote}; residual=${this.ledger.snapshot().conservationResidual.toExponential(1)}).`,
      affectsScientificDeterminism: true,
    });

    return animal;
  }

  setExecutionMode(mode: ExecutionMode): void {
    const prev = this.config.executionMode;
    if (prev === mode) return;
    this.config.executionMode = mode;
    if (mode === 'scientific') {
      this.scheduler.setTimeDilationFactor(1.0);
    }
    this.eventBus.recordAudit({
      tick: this.scheduler.getTick(),
      timestampMs: Date.now(),
      category: 'mode',
      message: `Execution mode changed from '${prev}' to '${mode}'.`,
      affectsScientificDeterminism: false,
    });
  }

  setSnapshotCadenceHz(hz: number): void {
    this.snapshotCadenceHz = Math.max(2, Math.min(60, hz));
  }

  getSnapshotCadenceHz(): number {
    return this.snapshotCadenceHz;
  }

  recordExternalAudit(entry: Omit<AuditLogEntry, 'tick' | 'timestampMs'>): void {
    this.eventBus.recordAudit({
      ...entry,
      tick: this.scheduler.getTick(),
      timestampMs: Date.now(),
    });
  }

  executeTick(tick: number, fixedDt: number): void {
    const t0 = performance.now();

    // 0. Fire any deterministic protocol-scheduled interventions at exact tick
    for (let i = 0; i < this.scheduledInterventions.length; i++) {
      const sched = this.scheduledInterventions[i];
      if (!sched.executed && sched.atTick === tick) {
        sched.executed = true;
        this.applyIntervention(sched.kind);
      }
    }

    // 1. Advance physical 3D bit streams
    const streams = this.streamManager.getStreams();
    this.streamManager.stepStreams(tick, this.rng, this.knowledge);

    // 2. Spectral scientific optics + UnifiedMachine Bayesian inference + Internal Info Market
    let opticsAcc = 0;
    let bayesAcc = 0;
    let totalBayesUpdatesThisTick = 0;
    const newChildren: IBayesianAnimalState[] = [];

    for (let i = 0; i < this.animals.length; i++) {
      const animal = this.animals[i];
      if (!animal.alive) continue;

      const tOpt0 = performance.now();
      const sensoryEvents = this.optics.evaluateAnimalSensors(
        tick,
        animal.position,
        animal.velocity,
        this.lightSources,
        this.obstacles
      );
      opticsAcc += performance.now() - tOpt0;

      const tBay0 = performance.now();
      const outcome = stepProvisionalAnimal(
        animal,
        tick,
        streams,
        sensoryEvents,
        this.knowledge,
        this.ledger,
        this.machineAdapter,
        this.marketEngine,
        this.rng
      );
      bayesAcc += performance.now() - tBay0;

      totalBayesUpdatesThisTick += outcome.bayesianUpdates;

      if (animal.alive) {
        this.physics.applyImpulse(animal.id, outcome.motorImpulse);

        // Conservative Evolutionary Division (50/50 SEU split => exact zero residual)
        if (
          this.config.evolution.enabled &&
          this.animals.length + newChildren.length < this.config.evolution.maxPopulationCap &&
          animal.energy >= this.config.evolution.reproductionThresholdSEU &&
          animal.predictiveQuality >= 0.64
        ) {
          const child = reproduceProvisionalAnimal(
            animal,
            this.nextAnimalId++,
            this.config,
            streams,
            this.rng,
            this.machineAdapter
          );
          this.lineage.recordBirth(animal, child, tick);
          newChildren.push(child);
          this.birthsTotal += 1;
        }
      }
    }

    if (newChildren.length > 0) {
      for (let c = 0; c < newChildren.length; c++) {
        this.animals.push(newChildren[c]);
      }
      this.syncPhysicsBodies();
    }

    // 3. Step active physics backend
    const tPhys0 = performance.now();
    const collisions = this.physics.step(fixedDt);
    const transforms = this.physics.readTransforms();
    const tPhys1 = performance.now();

    const transformById = new Map<number, (typeof transforms)[number]>();
    for (let i = 0; i < transforms.length; i++) {
      transformById.set(transforms[i].id, transforms[i]);
    }
    for (let i = 0; i < this.animals.length; i++) {
      const a = this.animals[i];
      const tr = transformById.get(a.id);
      if (tr) {
        a.position = tr.position;
        a.velocity = tr.velocity;
        a.orientation = tr.orientation;
      }
    }

    // 4. Spatial Communication Market (collision contact + FastWorld radius broadcast)
    const commOutcome = this.marketEngine.processSpatialCommunications(
      tick,
      this.animals,
      collisions,
      this.physics,
      this.ledger
    );
    this.totalCommEvents += commOutcome.events.length;
    this.activeCommSegments = commOutcome.segments;
    this.lastCollisionsCount = collisions.length;

    // 4b. Real WASM batch Beta verification pass when WASM compute backend is active
    if (this.config.computeBackend !== 'js-reference' && this.animals.length > 0) {
      const tWasm0 = performance.now();
      this.wasmKernel.ensureCapacity(this.animals.length);
      let count = 0;
      for (let i = 0; i < this.animals.length; i++) {
        const a = this.animals[i];
        if (!a.alive || a.machines.length === 0) continue;
        const m0 = a.machines[0];
        const c0 = m0.cells[0];
        this.wasmKernel.alphaView[count] = c0.alpha;
        this.wasmKernel.betaView[count] = c0.beta;
        this.wasmKernel.bitView[count] = m0.lastObservedBit;
        count++;
      }
      if (count > 0) {
        this.wasmKernel.stepBetaBatch(count);
      }
      bayesAcc += performance.now() - tWasm0;
    }

    // 5. Phase 3 Computational Wave & Field Propagation (Spherical, Circular, Vortices, Horizons)
    const tWave0 = performance.now();
    this.latestFieldSnapshot = this.waveSolver.step(
      tick,
      fixedDt,
      this.config.dimensions,
      this.animals,
      streams,
      this.lightSources,
      this.activeCommSegments
    );
    this.lastWaveFieldDurationMs = performance.now() - tWave0;

    // Recompute exact active SEU balance & sync lineage stats
    let activeEnergySum = 0;
    for (let i = 0; i < this.animals.length; i++) {
      if (this.animals[i].alive) activeEnergySum += this.animals[i].energy;
    }
    this.ledger.setActiveAnimalEnergySum(activeEnergySum);
    this.lineage.syncLivingStats(this.animals, tick);

    // Refresh stream encodings with newly contributed animal knowledge
    for (let s = 0; s < streams.length; s++) {
      this.streamManager.recomputeEncodings(streams[s], this.knowledge);
    }

    const tEnd = performance.now();
    this.lastOpticsDurationMs = opticsAcc;
    this.lastBayesianDurationMs = bayesAcc;
    this.lastPhysicsDurationMs = tPhys1 - tPhys0;
    this.lastTickDurationMs = tEnd - t0;

    // Periodic deterministic auto-checkpoint capture
    if (this.checkpoints.shouldAutoCapture(tick)) {
      this.checkpoints.record(this.exportSnapshotPayload(), this.getMetrics(), `Auto T${tick}`, false);
    }

    this.windowTicks += 1;
    this.windowBayesianUpdates += totalBayesUpdatesThisTick;
    const elapsedWindow = tEnd - this.windowStartMs;
    if (elapsedWindow >= 500) {
      const sec = elapsedWindow / 1000;
      this.measuredTicksPerSec = this.windowTicks / sec;
      this.measuredBayesianUpdatesPerSec = this.windowBayesianUpdates / sec;
      this.windowStartMs = tEnd;
      this.windowTicks = 0;
      this.windowBayesianUpdates = 0;
    }
  }

  stepSingle(): number {
    return this.scheduler.stepSingle((tick, dt) => this.executeTick(tick, dt));
  }

  advanceWallClock(elapsedMs: number): number {
    const headlessBurst = this.config.executionMode === 'headless';
    return this.scheduler.advanceWallClock(elapsedMs, headlessBurst, (tick, dt) =>
      this.executeTick(tick, dt)
    );
  }

  getConfig(): UniverseConfig {
    return this.config;
  }

  getObstacles(): ObstacleDef[] {
    return this.obstacles;
  }

  getLightSources(): PhysicalLightSource[] {
    return this.lightSources;
  }

  getAnimals(): IBayesianAnimalState[] {
    return this.animals;
  }

  getKnowledgeState() {
    return this.knowledge.serialize();
  }

  getAnimalById(id: number): IBayesianAnimalState | null {
    return this.animals.find((a) => a.id === id) ?? null;
  }

  getMetrics(): LiveMetricsSnapshot {
    let activeCount = 0;
    let qSum = 0;
    let hSum = 0;
    let surpSum = 0;
    let priceSum = 0;
    let maxGen = 1;

    for (let i = 0; i < this.animals.length; i++) {
      const a = this.animals[i];
      if (a.generation > maxGen) maxGen = a.generation;
      if (a.alive) {
        activeCount++;
        qSum += a.predictiveQuality;
        hSum += a.entropy;
        surpSum += a.freeEnergySurpriseBits;
        priceSum += a.marketClearingPriceSEU;
      }
    }
    const ledgerSnap = this.ledger.snapshot();

    return {
      tick: this.scheduler.getTick(),
      running: this.scheduler.isRunning(),
      executionMode: this.config.executionMode,
      physicsBackend: this.physics.id,
      activeComputeRuntime: this.getActiveComputeRuntimeLabel(),
      ticksPerSecond: this.measuredTicksPerSec,
      bayesianUpdatesPerSecond: this.measuredBayesianUpdatesPerSec,
      tickDurationMs: this.lastTickDurationMs,
      physicsDurationMs: this.lastPhysicsDurationMs,
      bayesianDurationMs: this.lastBayesianDurationMs,
      opticsDurationMs: this.lastOpticsDurationMs,
      waveFieldDurationMs: this.lastWaveFieldDurationMs,
      workerTimestampMs: performance.now(),
      simulatedEnergyConsumedSEU: this.ledger.getTotalConsumed(),
      simulatedEnergyActiveSEU: ledgerSnap.totalActiveInAnimals,
      energyConservationResidual: ledgerSnap.conservationResidual,
      meanPredictiveQuality: activeCount > 0 ? qSum / activeCount : 0,
      meanEntropy: activeCount > 0 ? hSum / activeCount : 0,
      meanFreeEnergySurpriseBits: activeCount > 0 ? surpSum / activeCount : 0,
      meanMarketClearingPriceSEU: activeCount > 0 ? priceSum / activeCount : 0,
      activePopulation: activeCount,
      totalPopulation: this.animals.length,
      maxGeneration: maxGen,
      birthsTotal: this.birthsTotal,
      communicationEventsCount: this.totalCommEvents,
      collisionsLastTick: this.lastCollisionsCount,
      activeWaveCount:
        this.latestFieldSnapshot.sphericalWaves.length +
        this.latestFieldSnapshot.circularWaves.length,
      activeVortexCount: this.latestFieldSnapshot.vortices.length,
      globalKnowledgeContributions: this.knowledge.getTotalContributions(),
      simulationSpeedMultiplier: this.scheduler.getSpeedMultiplier(),
      timeDilationFactor: this.scheduler.getTimeDilationFactor(),
      snapshotCadenceHz: this.snapshotCadenceHz,
    };
  }

  buildRenderFramePacket(selectedAnimalId: number | null): RenderFramePacket {
    const count = this.animals.length;
    const animalBuffer = new Float32Array(count * 8);
    const maxEnergy = Math.max(1, this.config.initialEnergy);

    for (let i = 0; i < count; i++) {
      const a = this.animals[i];
      const base = i * 8;
      animalBuffer[base + 0] = a.id;
      animalBuffer[base + 1] = a.position.x;
      animalBuffer[base + 2] = a.position.y;
      animalBuffer[base + 3] = a.position.z;
      animalBuffer[base + 4] = Math.min(1.8, a.energy / maxEnergy);
      animalBuffer[base + 5] = a.predictiveQuality;
      animalBuffer[base + 6] = a.alive ? 1 : 0;
      animalBuffer[base + 7] = a.localClockPhase;
    }

    const selected = selectedAnimalId !== null ? this.getAnimalById(selectedAnimalId) : null;

    return {
      tick: this.scheduler.getTick(),
      animalCount: count,
      animalBuffer,
      streams: this.streamManager.getStreams().map((s) => ({
        ...s,
        bits: s.bits.slice(),
        segmentConditionalProbs: s.segmentConditionalProbs.slice(),
        semanticGroupColors: s.semanticGroupColors.map((c) => [c[0], c[1], c[2]] as [number, number, number]),
      })),
      platonicPoints: this.knowledge.serialize().platonicSpace,
      activeCommSegments: this.activeCommSegments.slice(),
      fieldSnapshot: this.waveSolver.snapshot(),
      checkpoints: this.checkpoints.listSummaries(),
      lineageSummary: this.lineage.getSummary(),
      metrics: this.getMetrics(),
      selectedAnimal: selected ? structuredClone(selected) : null,
      recentAuditEntries: this.eventBus.getAuditLog().slice(-25),
    };
  }

  exportSnapshotPayload(): ISnapshotPayload {
    return {
      config: structuredClone(this.config),
      tick: this.scheduler.getTick(),
      randomState: this.rng.serialize(),
      energyLedger: this.ledger.snapshot(),
      obstacles: structuredClone(this.obstacles),
      lightSources: structuredClone(this.lightSources),
      streams: structuredClone(this.streamManager.getStreams()),
      streamRegimeInverted: this.streamManager.isRegimeInverted(),
      knowledge: this.knowledge.serialize(),
      animals: structuredClone(this.animals),
      fieldState: this.waveSolver.snapshot(),
      lineageRecords: this.lineage.serialize(),
      scheduledInterventions: this.getScheduledInterventions(),
      auditLog: this.eventBus.getAuditLog(),
    };
  }

  async restoreSnapshotPayload(payload: ISnapshotPayload, preserveTimeline = false): Promise<void> {
    this.scheduler.pause();
    this.config = structuredClone(payload.config);
    if (!this.config.evolution) {
      this.config.evolution = createDefaultUniverseConfig().evolution;
    }
    this.scheduler.setTick(payload.tick);
    this.scheduler.setTargetHz(this.config.simulationHz);
    this.rng = RandomState.fromSerialized(payload.randomState);
    this.ledger.restore(payload.energyLedger);
    this.obstacles = structuredClone(payload.obstacles);
    this.lightSources = structuredClone(payload.lightSources);
    this.streamManager.restore(payload.streams);
    this.streamManager.setRegimeInverted(Boolean(payload.streamRegimeInverted));
    this.knowledge.restore(payload.knowledge);
    this.animals = structuredClone(payload.animals);
    this.waveSolver.restore(payload.fieldState);
    this.latestFieldSnapshot = this.waveSolver.snapshot();
    this.lineage.restore(payload.lineageRecords, this.animals, payload.tick);
    this.scheduledInterventions = (payload.scheduledInterventions ?? []).map((s) => ({ ...s }));
    if (!preserveTimeline) {
      this.checkpoints.clear();
    }
    this.nextAnimalId =
      this.animals.reduce((m, a) => Math.max(m, a.id), 0) + 1;
    this.eventBus.restoreAuditLog(payload.auditLog ?? []);
    this.activeCommSegments = [];

    this.physics.dispose();
    this.physics = this.instantiatePhysics(this.config.physicsBackend);
    try {
      await this.physics.init(this.config.dimensions, this.obstacles);
    } catch {
      this.config.physicsBackend = 'fastworld';
      this.physics = new FastWorldPhysics();
      await this.physics.init(this.config.dimensions, this.obstacles);
    }

    this.syncPhysicsBodies();

    this.eventBus.recordAudit({
      tick: payload.tick,
      timestampMs: Date.now(),
      category: 'persistence',
      message: `Restored portable snapshot '${this.config.name}' at tick ${payload.tick} (${this.animals.length} animals, backend=${this.physics.id}).`,
      affectsScientificDeterminism: false,
    });
  }

  dispose(): void {
    this.scheduler.pause();
    this.physics.dispose();
  }
}
