import type {
  ChamberScenarioId,
  ComputeBackendId,
  CustomAnimalSpec,
  ExecutionMode,
  InterventionKind,
  ISnapshotPayload,
  ObstacleDef,
  PhysicalLightSource,
  PhysicsBackendId,
  RenderFramePacket,
  ScheduledIntervention,
  UniverseConfig,
  Vec3,
} from '../../contracts/scientificContracts';
import type { WorkerCommand, WorkerResponse } from './workerProtocol';

export interface WorldReadyPayload {
  config: UniverseConfig;
  obstacles: ObstacleDef[];
  lightSources: PhysicalLightSource[];
  frame: RenderFramePacket;
}

export interface SimulationClientListeners {
  onWorldReady?: (payload: WorldReadyPayload) => void;
  onFrame?: (frame: RenderFramePacket, ipcLatencyMs: number) => void;
  onError?: (message: string) => void;
}

/**
 * Main-thread bridge to the decoupled Simulation Web Worker.
 * Never mutates scientific state directly; strictly sends commands and receives
 * read-only snapshots/transferable buffers.
 */
export class SimulationClient {
  private worker: Worker;
  private listeners: SimulationClientListeners = {};
  private pendingSnapshots = new Map<string, (payload: ISnapshotPayload) => void>();
  private pendingCheckpointPayloads = new Map<string, (payload: ISnapshotPayload | null) => void>();
  private pendingLoads = new Map<string, (ok: boolean, error?: string) => void>();
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private measuredRoundtripMs = 0;

  constructor(listeners: SimulationClientListeners) {
    this.listeners = listeners;
    this.worker = new Worker(new URL('./simulation.worker.ts', import.meta.url), {
      type: 'module',
    });

    this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      switch (msg.type) {
        case 'WORLD_READY':
          this.listeners.onWorldReady?.({
            config: msg.config,
            obstacles: msg.obstacles,
            lightSources: msg.lightSources,
            frame: msg.frame,
          });
          break;
        case 'FRAME':
          this.listeners.onFrame?.(msg.frame, this.measuredRoundtripMs * 0.5);
          break;
        case 'SNAPSHOT_EXPORT': {
          const resolve = this.pendingSnapshots.get(msg.requestId);
          if (resolve) {
            this.pendingSnapshots.delete(msg.requestId);
            resolve(msg.payload);
          }
          break;
        }
        case 'CHECKPOINT_PAYLOAD_EXPORT': {
          const resolve = this.pendingCheckpointPayloads.get(msg.requestId);
          if (resolve) {
            this.pendingCheckpointPayloads.delete(msg.requestId);
            resolve(msg.payload);
          }
          break;
        }
        case 'SNAPSHOT_LOADED': {
          const resolve = this.pendingLoads.get(msg.requestId);
          if (resolve) {
            this.pendingLoads.delete(msg.requestId);
            resolve(msg.success, msg.error);
          }
          break;
        }
        case 'PONG': {
          this.measuredRoundtripMs = Math.max(0.05, performance.now() - msg.sentAtMs);
          break;
        }
        case 'ERROR':
          this.listeners.onError?.(msg.message);
          break;
      }
    };

    this.worker.onerror = (err) => {
      this.listeners.onError?.(err.message || 'Simulation worker error');
    };

    // Measure actual Worker IPC latency every 1.5s
    this.pingTimer = setInterval(() => {
      this.send({ type: 'PING', sentAtMs: performance.now() });
    }, 1500);
  }

  private send(cmd: WorkerCommand): void {
    this.worker.postMessage(cmd);
  }

  initUniverse(config: UniverseConfig, scheduledInterventions?: ScheduledIntervention[]): void {
    this.send({ type: 'INIT', config, scheduledInterventions });
  }

  start(): void {
    this.send({ type: 'START' });
  }

  pause(): void {
    this.send({ type: 'PAUSE' });
  }

  stepTick(): void {
    this.send({ type: 'STEP_TICK' });
  }

  setSpeed(multiplier: number): void {
    this.send({ type: 'SET_SPEED', multiplier });
  }

  setSimulationHz(hz: number): void {
    this.send({ type: 'SET_SIMULATION_HZ', hz });
  }

  setExecutionMode(mode: ExecutionMode): void {
    this.send({ type: 'SET_EXECUTION_MODE', mode });
  }

  setEvolution(evolution: UniverseConfig['evolution']): void {
    this.send({ type: 'SET_EVOLUTION', evolution });
  }

  switchPhysics(backend: PhysicsBackendId): void {
    this.send({ type: 'SWITCH_PHYSICS', backend });
  }

  switchCompute(backend: ComputeBackendId): void {
    this.send({ type: 'SWITCH_COMPUTE', backend });
  }

  recordCheckpoint(label?: string, pinned = true): void {
    this.send({ type: 'RECORD_CHECKPOINT', label, pinned });
  }

  restoreCheckpoint(checkpointId: string): void {
    this.send({ type: 'RESTORE_CHECKPOINT', checkpointId });
  }

  toggleCheckpointPin(checkpointId: string): void {
    this.send({ type: 'TOGGLE_CHECKPOINT_PIN', checkpointId });
  }

  setCheckpointInterval(intervalTicks: number): void {
    this.send({ type: 'SET_CHECKPOINT_INTERVAL', intervalTicks });
  }

  applyIntervention(kind: InterventionKind): void {
    this.send({ type: 'APPLY_INTERVENTION', kind });
  }

  setScheduledInterventions(items: ScheduledIntervention[]): void {
    this.send({ type: 'SET_SCHEDULED_INTERVENTIONS', items });
  }

  addObstacle(obstacle?: Partial<ObstacleDef>): void {
    this.send({ type: 'ADD_OBSTACLE', obstacle });
  }

  removeObstacle(id: string): void {
    this.send({ type: 'REMOVE_OBSTACLE', id });
  }

  addLightSource(lightSource?: Partial<PhysicalLightSource>): void {
    this.send({ type: 'ADD_LIGHT_SOURCE', lightSource });
  }

  removeLightSource(id: string): void {
    this.send({ type: 'REMOVE_LIGHT_SOURCE', id });
  }

  moveObstacle(id: string, position: Vec3): void {
    this.send({ type: 'MOVE_OBSTACLE', id, position });
  }

  moveLightSource(id: string, position: Vec3): void {
    this.send({ type: 'MOVE_LIGHT_SOURCE', id, position });
  }

  applyScenarioTemplate(templateId: ChamberScenarioId): void {
    this.send({ type: 'APPLY_SCENARIO_TEMPLATE', templateId });
  }

  spawnCustomAnimal(spec: CustomAnimalSpec): void {
    this.send({ type: 'SPAWN_CUSTOM_ANIMAL', spec });
  }

  selectAnimal(animalId: number | null): void {
    this.send({ type: 'SELECT_ANIMAL', animalId });
  }

  setAdaptation(snapshotCadenceHz: number, timeDilationFactor: number, reason?: string): void {
    this.send({
      type: 'SET_ADAPTATION',
      snapshotCadenceHz,
      timeDilationFactor,
      reason,
    });
  }

  requestSnapshot(): Promise<ISnapshotPayload> {
    return new Promise((resolve) => {
      const requestId = `snap-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      this.pendingSnapshots.set(requestId, resolve);
      this.send({ type: 'REQUEST_SNAPSHOT', requestId });
    });
  }

  requestCheckpointPayload(checkpointId: string): Promise<ISnapshotPayload | null> {
    return new Promise((resolve) => {
      const requestId = `cp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      this.pendingCheckpointPayloads.set(requestId, resolve);
      this.send({ type: 'REQUEST_CHECKPOINT_PAYLOAD', checkpointId, requestId });
    });
  }

  loadSnapshot(payload: ISnapshotPayload): Promise<{ success: boolean; error?: string }> {
    return new Promise((resolve) => {
      const requestId = `load-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      this.pendingLoads.set(requestId, (success, error) => resolve({ success, error }));
      this.send({ type: 'LOAD_SNAPSHOT', payload, requestId });
    });
  }

  getMeasuredIpcLatencyMs(): number {
    return this.measuredRoundtripMs * 0.5;
  }

  dispose(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.worker.terminate();
  }
}
