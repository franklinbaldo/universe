/// <reference lib="webworker" />

import { SimulationKernel } from '../SimulationKernel/SimulationKernel';
import type { WorkerCommand, WorkerResponse } from './workerProtocol';

const ctx: DedicatedWorkerGlobalScope = self as unknown as DedicatedWorkerGlobalScope;

const kernel = new SimulationKernel();
let selectedAnimalId: number | null = 1;
let lastLoopMs = performance.now();
let lastFrameEmitMs = performance.now();
let loopTimer: ReturnType<typeof setInterval> | null = null;
let initialized = false;

function post(msg: WorkerResponse, transferables?: Transferable[]): void {
  if (transferables && transferables.length > 0) {
    ctx.postMessage(msg, transferables);
  } else {
    ctx.postMessage(msg);
  }
}

function emitFrameNow(): void {
  const frame = kernel.buildRenderFramePacket(selectedAnimalId);
  const transferBuffer = frame.animalBuffer.buffer;
  post({ type: 'FRAME', frame, sentAtMs: performance.now() }, [transferBuffer]);
  lastFrameEmitMs = performance.now();
}

function ensurePumpLoop(): void {
  if (loopTimer !== null) return;
  lastLoopMs = performance.now();
  loopTimer = setInterval(() => {
    if (!initialized) return;
    const now = performance.now();
    const elapsed = now - lastLoopMs;
    lastLoopMs = now;

    const executed = kernel.advanceWallClock(elapsed);
    const cadenceIntervalMs = 1000 / Math.max(2, kernel.getSnapshotCadenceHz());
    const dueForEmit = now - lastFrameEmitMs >= cadenceIntervalMs;

    if (executed > 0 && dueForEmit) {
      emitFrameNow();
    } else if (!kernel.scheduler.isRunning() && now - lastFrameEmitMs >= 750) {
      // Quiet heartbeat when paused so UI telemetry stays synced
      emitFrameNow();
    }
  }, 8);
}

ctx.onmessage = async (event: MessageEvent<WorkerCommand>) => {
  const cmd = event.data;
  try {
    switch (cmd.type) {
      case 'INIT': {
        await kernel.init(cmd.config);
        if (cmd.scheduledInterventions && cmd.scheduledInterventions.length > 0) {
          kernel.setScheduledInterventions(cmd.scheduledInterventions);
        }
        initialized = true;
        selectedAnimalId = kernel.getAnimals().length > 0 ? kernel.getAnimals()[0].id : null;
        ensurePumpLoop();
        const frame = kernel.buildRenderFramePacket(selectedAnimalId);
        const buf = frame.animalBuffer.buffer;
        post(
          {
            type: 'WORLD_READY',
            config: kernel.getConfig(),
            obstacles: kernel.getObstacles(),
            lightSources: kernel.getLightSources(),
            frame,
          },
          [buf]
        );
        break;
      }

      case 'START': {
        kernel.scheduler.start();
        lastLoopMs = performance.now();
        emitFrameNow();
        break;
      }

      case 'PAUSE': {
        kernel.scheduler.pause();
        emitFrameNow();
        break;
      }

      case 'STEP_TICK': {
        kernel.scheduler.pause();
        kernel.stepSingle();
        emitFrameNow();
        break;
      }

      case 'SET_SPEED': {
        kernel.scheduler.setSpeedMultiplier(cmd.multiplier);
        emitFrameNow();
        break;
      }

      case 'SET_SIMULATION_HZ': {
        kernel.scheduler.setTargetHz(cmd.hz);
        kernel.recordExternalAudit({
          category: 'config',
          message: `Fixed scientific tick frequency set to ${cmd.hz} Hz (dt=${(1 / cmd.hz).toFixed(4)}s).`,
          affectsScientificDeterminism: true,
        });
        emitFrameNow();
        break;
      }

      case 'SET_EXECUTION_MODE': {
        kernel.setExecutionMode(cmd.mode);
        emitFrameNow();
        break;
      }

      case 'SET_EVOLUTION': {
        kernel.setEvolutionConfig(cmd.evolution);
        emitFrameNow();
        break;
      }

      case 'SWITCH_PHYSICS': {
        await kernel.switchPhysicsBackend(cmd.backend);
        emitFrameNow();
        break;
      }

      case 'SWITCH_COMPUTE': {
        kernel.setComputeBackend(cmd.backend);
        emitFrameNow();
        break;
      }

      case 'RECORD_CHECKPOINT': {
        kernel.recordCheckpoint(cmd.label, cmd.pinned ?? true);
        emitFrameNow();
        break;
      }

      case 'RESTORE_CHECKPOINT': {
        const ok = await kernel.restoreCheckpoint(cmd.checkpointId);
        if (ok) {
          const frame = kernel.buildRenderFramePacket(selectedAnimalId);
          const buf = frame.animalBuffer.buffer;
          post(
            {
              type: 'WORLD_READY',
              config: kernel.getConfig(),
              obstacles: kernel.getObstacles(),
              lightSources: kernel.getLightSources(),
              frame,
            },
            [buf]
          );
        }
        break;
      }

      case 'TOGGLE_CHECKPOINT_PIN': {
        kernel.toggleCheckpointPin(cmd.checkpointId);
        emitFrameNow();
        break;
      }

      case 'SET_CHECKPOINT_INTERVAL': {
        kernel.setCheckpointInterval(cmd.intervalTicks);
        emitFrameNow();
        break;
      }

      case 'APPLY_INTERVENTION': {
        kernel.applyIntervention(cmd.kind);
        emitFrameNow();
        break;
      }

      case 'SET_SCHEDULED_INTERVENTIONS': {
        kernel.setScheduledInterventions(cmd.items);
        emitFrameNow();
        break;
      }

      case 'ADD_OBSTACLE': {
        await kernel.addObstacle(cmd.obstacle);
        const frame = kernel.buildRenderFramePacket(selectedAnimalId);
        const buf = frame.animalBuffer.buffer;
        post(
          {
            type: 'WORLD_READY',
            config: kernel.getConfig(),
            obstacles: kernel.getObstacles(),
            lightSources: kernel.getLightSources(),
            frame,
          },
          [buf]
        );
        break;
      }

      case 'REMOVE_OBSTACLE': {
        const removed = await kernel.removeObstacle(cmd.id);
        if (removed) {
          const frame = kernel.buildRenderFramePacket(selectedAnimalId);
          const buf = frame.animalBuffer.buffer;
          post(
            {
              type: 'WORLD_READY',
              config: kernel.getConfig(),
              obstacles: kernel.getObstacles(),
              lightSources: kernel.getLightSources(),
              frame,
            },
            [buf]
          );
        }
        break;
      }

      case 'ADD_LIGHT_SOURCE': {
        kernel.addLightSource(cmd.lightSource);
        const frame = kernel.buildRenderFramePacket(selectedAnimalId);
        const buf = frame.animalBuffer.buffer;
        post(
          {
            type: 'WORLD_READY',
            config: kernel.getConfig(),
            obstacles: kernel.getObstacles(),
            lightSources: kernel.getLightSources(),
            frame,
          },
          [buf]
        );
        break;
      }

      case 'REMOVE_LIGHT_SOURCE': {
        const removed = kernel.removeLightSource(cmd.id);
        if (removed) {
          const frame = kernel.buildRenderFramePacket(selectedAnimalId);
          const buf = frame.animalBuffer.buffer;
          post(
            {
              type: 'WORLD_READY',
              config: kernel.getConfig(),
              obstacles: kernel.getObstacles(),
              lightSources: kernel.getLightSources(),
              frame,
            },
            [buf]
          );
        }
        break;
      }

      case 'MOVE_OBSTACLE': {
        const moved = await kernel.moveObstacle(cmd.id, cmd.position);
        if (moved) {
          const frame = kernel.buildRenderFramePacket(selectedAnimalId);
          const buf = frame.animalBuffer.buffer;
          post(
            {
              type: 'WORLD_READY',
              config: kernel.getConfig(),
              obstacles: kernel.getObstacles(),
              lightSources: kernel.getLightSources(),
              frame,
            },
            [buf]
          );
        }
        break;
      }

      case 'MOVE_LIGHT_SOURCE': {
        const moved = kernel.moveLightSource(cmd.id, cmd.position);
        if (moved) {
          const frame = kernel.buildRenderFramePacket(selectedAnimalId);
          const buf = frame.animalBuffer.buffer;
          post(
            {
              type: 'WORLD_READY',
              config: kernel.getConfig(),
              obstacles: kernel.getObstacles(),
              lightSources: kernel.getLightSources(),
              frame,
            },
            [buf]
          );
        }
        break;
      }

      case 'APPLY_SCENARIO_TEMPLATE': {
        await kernel.applyScenarioTemplate(cmd.templateId);
        const frame = kernel.buildRenderFramePacket(selectedAnimalId);
        const buf = frame.animalBuffer.buffer;
        post(
          {
            type: 'WORLD_READY',
            config: kernel.getConfig(),
            obstacles: kernel.getObstacles(),
            lightSources: kernel.getLightSources(),
            frame,
          },
          [buf]
        );
        break;
      }

      case 'SPAWN_CUSTOM_ANIMAL': {
        const spawned = kernel.spawnCustomAnimal(cmd.spec);
        selectedAnimalId = spawned.id;
        emitFrameNow();
        break;
      }

      case 'REQUEST_CHECKPOINT_PAYLOAD': {
        const payload = kernel.getCheckpointPayload(cmd.checkpointId);
        post({ type: 'CHECKPOINT_PAYLOAD_EXPORT', requestId: cmd.requestId, payload });
        break;
      }

      case 'SELECT_ANIMAL': {
        selectedAnimalId = cmd.animalId;
        emitFrameNow();
        break;
      }

      case 'SET_ADAPTATION': {
        kernel.setSnapshotCadenceHz(cmd.snapshotCadenceHz);
        if (kernel.getConfig().executionMode !== 'scientific') {
          kernel.scheduler.setTimeDilationFactor(cmd.timeDilationFactor);
        }
        if (cmd.reason) {
          kernel.recordExternalAudit({
            category: 'hardware-adaptation',
            message: cmd.reason,
            affectsScientificDeterminism: false,
          });
        }
        break;
      }

      case 'REQUEST_SNAPSHOT': {
        const payload = kernel.exportSnapshotPayload();
        post({ type: 'SNAPSHOT_EXPORT', requestId: cmd.requestId, payload });
        break;
      }

      case 'LOAD_SNAPSHOT': {
        await kernel.restoreSnapshotPayload(cmd.payload);
        initialized = true;
        selectedAnimalId = kernel.getAnimals().length > 0 ? kernel.getAnimals()[0].id : null;
        ensurePumpLoop();
        const frame = kernel.buildRenderFramePacket(selectedAnimalId);
        const buf = frame.animalBuffer.buffer;
        post(
          {
            type: 'WORLD_READY',
            config: kernel.getConfig(),
            obstacles: kernel.getObstacles(),
            lightSources: kernel.getLightSources(),
            frame,
          },
          [buf]
        );
        post({ type: 'SNAPSHOT_LOADED', requestId: cmd.requestId, success: true });
        break;
      }

      case 'PING': {
        post({ type: 'PONG', sentAtMs: cmd.sentAtMs, workerMs: performance.now() });
        break;
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    post({ type: 'ERROR', message });
  }
};
