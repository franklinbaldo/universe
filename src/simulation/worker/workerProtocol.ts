import type {
  AuditLogEntry,
  ChamberScenarioId,
  ComputeBackendId,
  CustomAnimalSpec,
  EvolutionConfig,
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

export type WorkerCommand =
  | { type: 'INIT'; config: UniverseConfig; scheduledInterventions?: ScheduledIntervention[] }
  | { type: 'START' }
  | { type: 'PAUSE' }
  | { type: 'STEP_TICK' }
  | { type: 'SET_SPEED'; multiplier: number }
  | { type: 'SET_SIMULATION_HZ'; hz: number }
  | { type: 'SET_EXECUTION_MODE'; mode: ExecutionMode }
  | { type: 'SET_EVOLUTION'; evolution: EvolutionConfig }
  | { type: 'SWITCH_PHYSICS'; backend: PhysicsBackendId }
  | { type: 'SWITCH_COMPUTE'; backend: ComputeBackendId }
  | { type: 'RECORD_CHECKPOINT'; label?: string; pinned?: boolean }
  | { type: 'RESTORE_CHECKPOINT'; checkpointId: string }
  | { type: 'TOGGLE_CHECKPOINT_PIN'; checkpointId: string }
  | { type: 'SET_CHECKPOINT_INTERVAL'; intervalTicks: number }
  | { type: 'APPLY_INTERVENTION'; kind: InterventionKind }
  | { type: 'SET_SCHEDULED_INTERVENTIONS'; items: ScheduledIntervention[] }
  | { type: 'ADD_OBSTACLE'; obstacle?: Partial<ObstacleDef> }
  | { type: 'REMOVE_OBSTACLE'; id: string }
  | { type: 'ADD_LIGHT_SOURCE'; lightSource?: Partial<PhysicalLightSource> }
  | { type: 'REMOVE_LIGHT_SOURCE'; id: string }
  | { type: 'MOVE_OBSTACLE'; id: string; position: Vec3 }
  | { type: 'MOVE_LIGHT_SOURCE'; id: string; position: Vec3 }
  | { type: 'APPLY_SCENARIO_TEMPLATE'; templateId: ChamberScenarioId }
  | { type: 'SPAWN_CUSTOM_ANIMAL'; spec: CustomAnimalSpec }
  | { type: 'REQUEST_CHECKPOINT_PAYLOAD'; checkpointId: string; requestId: string }
  | { type: 'SELECT_ANIMAL'; animalId: number | null }
  | { type: 'SET_ADAPTATION'; snapshotCadenceHz: number; timeDilationFactor: number; reason?: string }
  | { type: 'REQUEST_SNAPSHOT'; requestId: string }
  | { type: 'LOAD_SNAPSHOT'; payload: ISnapshotPayload; requestId: string }
  | { type: 'PING'; sentAtMs: number };

export type WorkerResponse =
  | {
      type: 'WORLD_READY';
      config: UniverseConfig;
      obstacles: ObstacleDef[];
      lightSources: PhysicalLightSource[];
      frame: RenderFramePacket;
    }
  | { type: 'FRAME'; frame: RenderFramePacket; sentAtMs: number }
  | { type: 'SNAPSHOT_EXPORT'; requestId: string; payload: ISnapshotPayload }
  | { type: 'CHECKPOINT_PAYLOAD_EXPORT'; requestId: string; payload: ISnapshotPayload | null }
  | { type: 'SNAPSHOT_LOADED'; requestId: string; success: boolean; error?: string }
  | { type: 'PONG'; sentAtMs: number; workerMs: number }
  | { type: 'ERROR'; message: string }
  | { type: 'AUDIT'; entry: AuditLogEntry };
