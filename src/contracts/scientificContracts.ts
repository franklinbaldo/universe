/**
 * Canonical Scientific Contracts for Bayesian Universe Web Lab (Phase 1 + Phase 2).
 *
 * Architectural boundary:
 * Every scientific subsystem is specified here as a stable interface designed to
 * receive canonical implementations from https://github.com/franklinbaldo/papers
 * (e.g., UnifiedMachine, FastWorld, canonical physics & scientific optics).
 *
 * Provisional implementations live in isolated modules and MUST declare
 * `provenance: 'provisional-phase1' | 'provisional-phase2'` so UI, persistence,
 * and benchmarks never conflate provisional adapters with canonical papers models.
 */

export type ContractProvenance =
  | 'canonical-papers'
  | 'provisional-phase1'
  | 'provisional-phase2'
  | 'provisional-phase3'
  | 'provisional-phase4'
  | 'provisional-phase5'
  | 'provisional-phase6'
  | 'provisional-phase7'
  | 'provisional-phase8'
  | 'provisional-phase9'
  | 'provisional-phase10'
  | 'provisional-phase11'
  | 'provisional-phase12';

export type ExecutionMode = 'scientific' | 'adaptive' | 'headless';
export type ObservationMode = 'universe' | 'animal' | 'anatomy' | 'sensory';
export type PhysicsBackendId = 'rapier' | 'fastworld' | 'reference' | 'webgpu-compute' | 'future-gpu';
export type ComputeBackendId =
  | 'wasm-standard'
  | 'wasm-simd'
  | 'wasm-threads'
  | 'webgpu-compute'
  | 'js-reference';
export type HardwareProfileId = 'minimal' | 'eco' | 'balanced' | 'advanced' | 'experimental';
export type TapeTopology = 'linear' | 'circular' | 'mobius';

export type StreamVisualizationMode =
  | 'individual-bits'
  | 'grouped-segments'
  | 'probabilistic-geometry'
  | 'semantic-colors'
  | 'compact';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface UniverseDimensions {
  width: number;
  height: number;
  depth: number;
  voxelResolution: number;
}

export interface EvolutionConfig {
  enabled: boolean;
  reproductionThresholdSEU: number;
  mutationRate: number; // [0..0.5]
  maxPopulationCap: number;
}

export interface UniverseConfig {
  id: string;
  name: string;
  seed: number;
  dimensions: UniverseDimensions;
  population: number;
  initialEnergy: number; // Simulated Energy Units (SEU)
  streamCount: number;
  streamLength: number; // L
  semanticGroupSize: number; // N bits per semantic color group
  simulationHz: number; // Fixed scientific tick rate
  physicsBackend: PhysicsBackendId;
  computeBackend: ComputeBackendId;
  hardwareProfile: HardwareProfileId;
  executionMode: ExecutionMode;
  obstacleCount: number;
  lightSourceCount: number;
  evolution: EvolutionConfig;
}

export interface ObstacleDef {
  id: string;
  position: Vec3;
  halfExtents: Vec3;
  opticalOpacity: number; // 0 = transparent, (0,1) = translucent attenuator, 1 = opaque
}

export interface PhysicalLightSource {
  id: string;
  position: Vec3;
  intensity: number; // Simulated luminous flux (SLF), NOT Babylon.js scene light intensity
  wavelengthBand: number; // Discrete spectral index [0..3] for scientific optics
  emissionBitPattern: number[]; // Deterministic periodic bit signature
}

export interface SliceConfig {
  enabled: boolean;
  axis: 'x' | 'y' | 'z';
  position: number; // Normalized [-1, 1] across universe half-extent
}

export type FieldLayerKind =
  | 'spherical-waves'
  | 'circular-waves'
  | 'vortices'
  | 'concentric-bubbles'
  | 'local-clocks'
  | 'spatial-communication'
  | 'energy-fields';

export interface FieldLayerDescriptor {
  kind: FieldLayerKind;
  label: string;
  description: string;
  computationallySimulated: boolean;
  visualOverlayEnabled: boolean;
  provenance: ContractProvenance;
}

export interface SphericalWaveFront {
  id: number;
  origin: Vec3;
  radius: number;
  maxRadius: number;
  amplitude: number;
  waveSpeed: number;
  sourceKind: 'surprise-pulse' | 'collision-trade';
  emittedAtTick: number;
}

export interface CircularWaveRing {
  id: number;
  origin: Vec3;
  radius: number;
  maxRadius: number;
  amplitude: number;
  streamId: string;
  emittedAtTick: number;
}

export interface InformationVortexCore {
  id: number;
  center: Vec3;
  axis: Vec3;
  circulation: number;
  radius: number;
}

export interface ConcentricHorizonBubble {
  id: string;
  center: Vec3;
  baseRadius: number;
  shellCount: number;
  shellSpacing: number;
  phaseOffset: number;
  intensity: number;
}

export interface FieldSnapshotState {
  sphericalWaves: SphericalWaveFront[];
  circularWaves: CircularWaveRing[];
  vortices: InformationVortexCore[];
  concentricBubbles: ConcentricHorizonBubble[];
  totalWaveEnergy: number;
}

export interface SerializedRandomState {
  algorithm: 'xoshiro128ss';
  seed: number;
  state: [number, number, number, number];
  calls: number;
}

/**
 * Simulated energy ledger — strictly tracks simulated internal energy units (SEU),
 * never real physical electrical consumption (Watts / Joules).
 */
export interface EnergyLedgerSnapshot {
  unit: 'SEU';
  totalInjected: number;
  totalActiveInAnimals: number;
  totalMetabolicConsumed: number;
  totalLearningConsumed: number;
  totalMotorConsumed: number;
  totalSensoryConsumed: number;
  totalMarketVolume: number;
  conservationResidual: number;
}

export interface AuditLogEntry {
  tick: number;
  timestampMs: number;
  category:
    | 'mode'
    | 'hardware-adaptation'
    | 'backend'
    | 'config'
    | 'persistence'
    | 'evolution'
    | 'intervention';
  message: string;
  affectsScientificDeterminism: boolean;
}

export type InterventionKind =
  | 'stream-regime-shift'
  | 'optical-pulse'
  | 'zero-sum-energy-shift';

export interface CheckpointSummary {
  id: string;
  tick: number;
  recordedAtMs: number;
  label: string;
  pinned: boolean;
  activePopulation: number;
  totalPopulation: number;
  meanPredictiveQuality: number;
  meanFreeEnergySurpriseBits: number;
  maxGeneration: number;
  simulatedEnergyActiveSEU: number;
}

export interface LineageRecord {
  animalId: number;
  parentId: number | null;
  founderId: number;
  generation: number;
  bornAtTick: number;
  diedAtTick: number | null;
  initialTopology: TapeTopology;
  lastPredictiveQuality: number;
  lastFreeEnergySurprise: number;
  offspringCount: number;
}

export interface FounderClanStat {
  founderId: number;
  totalMembers: number;
  livingMembers: number;
  maxGeneration: number;
  meanPredictiveQuality: number;
  dominantTopology: TapeTopology;
}

export interface LineageSummary {
  totalRecorded: number;
  livingCount: number;
  maxGeneration: number;
  founderCount: number;
  topologyCounts: Record<TapeTopology, number>;
  topFounders: FounderClanStat[];
  recentNodes: LineageRecord[];
}

export type SweepParameterKind =
  | 'population'
  | 'initialEnergy'
  | 'physicsBackend'
  | 'mutationRate'
  | 'semanticGroupSize';

export interface ParameterSweepConfig {
  parameter: SweepParameterKind;
  values: Array<number | PhysicsBackendId>;
  baseSeed: number;
  seedsPerValue: number;
  ticksPerTrial: number;
  basePopulation: number;
  enableEvolution: boolean;
}

export interface SweepTrialResult {
  valueLabel: string;
  seed: number;
  meanPredictiveQuality: number;
  meanFreeEnergySurpriseBits: number;
  meanEntropy: number;
  survivalRate: number;
  energyConservationResidual: number;
  communicationEvents: number;
  birthsTotal: number;
  wallTimeMs: number;
}

export interface SweepPointAggregate {
  valueLabel: string;
  trials: number;
  predictivityMean: number;
  predictivityStd: number;
  surpriseMean: number;
  surpriseStd: number;
  entropyMean: number;
  survivalRateMean: number;
  maxConservationResidual: number;
  commEventsMean: number;
  birthsMean: number;
  wallTimeMeanMs: number;
}

export interface ParameterSweepReport {
  generatedAtIso: string;
  config: ParameterSweepConfig;
  hardware: HardwareCapabilities | null;
  energyDisclaimer: string;
  aggregates: SweepPointAggregate[];
  trials: SweepTrialResult[];
}

export interface ScheduledIntervention {
  id: string;
  atTick: number;
  kind: InterventionKind;
  executed?: boolean;
}

export type ProtocolCategory =
  | 'equilibrium'
  | 'perturbation'
  | 'evolution'
  | 'optics'
  | 'thermodynamics'
  | 'waves';

export interface ExperimentProtocol {
  format: 'bayesian-universe-protocol';
  version: 1;
  id: string;
  name: string;
  category: ProtocolCategory;
  hypothesis: string;
  expectedObservables: string;
  config: UniverseConfig;
  scheduledInterventions: ScheduledIntervention[];
}

export type CounterfactualTreatmentKind =
  | 'none'
  | InterventionKind
  | 'switch-physics-reference'
  | 'switch-physics-fastworld';

export interface CounterfactualTickPoint {
  tick: number;
  predictivityA: number;
  predictivityB: number;
  surpriseA: number;
  surpriseB: number;
  entropyA: number;
  entropyB: number;
  marketPriceA: number;
  marketPriceB: number;
  positionL2Delta: number;
  energyResidualA: number;
  energyResidualB: number;
}

export interface CounterfactualBranchReport {
  generatedAtIso: string;
  anchorLabel: string;
  branchTick: number;
  ticksEvaluated: number;
  treatment: CounterfactualTreatmentKind;
  treatmentLabel: string;
  peakSurpriseDeltaBits: number;
  finalPredictivityDelta: number;
  finalPositionL2Delta: number;
  finalPlatonicDriftL2: number;
  maxEnergyResidualA: number;
  maxEnergyResidualB: number;
  wallTimeMs: number;
  energyDisclaimer: string;
  series: CounterfactualTickPoint[];
}

export interface TelemetrySample {
  tick: number;
  ticksPerSecond: number;
  tickDurationMs: number;
  meanPredictiveQuality: number;
  meanFreeEnergySurpriseBits: number;
  meanEntropy: number;
  meanMarketClearingPriceSEU: number;
  activePopulation: number;
  totalPopulation: number;
  maxGeneration: number;
  activeWaveCount: number;
  activeVortexCount: number;
  simulatedEnergyActiveSEU: number;
  simulatedEnergyConsumedSEU: number;
  energyConservationResidual: number;
}

export interface IBayesianCellState {
  id: string;
  alpha: number;
  beta: number;
  contextMask: number;
  posteriorMean: number;
  entropyBits: number;
  updates: number;
}

export interface ITapeState {
  id: string;
  topology: TapeTopology;
  length: number;
  headPosition: number;
  headDirection: 1 | -1;
  twistParity: 0 | 1; // Flips on traversal wrap for 'mobius' topology
  probabilities: number[];
}

/**
 * Canonical target interface for UnifiedMachine from franklinbaldo/papers.
 */
export interface IBayesianMachineState {
  id: string;
  provenance: ContractProvenance;
  boundStreamId: string;
  coupledFromMachineId: string | null;
  contextOrder: number;
  tape: ITapeState;
  cells: IBayesianCellState[];
  lastPrediction: number;
  lastObservedBit: 0 | 1;
  predictiveQuality: number; // 1 - running Brier score in [0, 1]
  entropy: number;
  freeEnergySurpriseBits: number; // -log2 P(observedBit | prior)
  klDivergenceBits: number; // Exact KL(Beta_post || Beta_prior)
  cumulativeLearningCost: number;
}

export interface IOrganNode {
  id: string;
  kind: 'sensory' | 'machine' | 'semantic' | 'motor' | 'market';
  label: string;
  activity: number; // [0..1]
  energyCostPerTick: number;
}

export interface IAnatomyEdge {
  from: string;
  to: string;
  weight: number;
  bandwidthBits: number;
  channel: 'sensory-input' | 'belief-update' | 'semantic-projection' | 'motor-drive' | 'market-bid';
}

export interface ISensoryOpticalEvent {
  tick: number;
  sourceId: string;
  arrived: boolean;
  occludedByObstacleId: string | null;
  transmittance: number; // [0..1] cumulative optical transmittance through obstacles
  incidenceCosine: number; // [0..1] directional sensitivity alignment
  distance: number;
  perceivedIntensity: number;
  wavelengthBand: number;
  decodedBit: 0 | 1;
}

export interface IInternalMarketTrade {
  tick: number;
  sellerOrganId: string;
  buyerOrganId: string;
  informationGainBits: number;
  clearingPriceSEU: number;
  priceSEU: number;
}

export interface ICommunicationEvent {
  tick: number;
  fromAnimalId: number;
  toAnimalId: number;
  streamId: string;
  channel: 'collision-contact' | 'spatial-broadcast';
  bitsExchanged: number;
  semanticDistance: number;
  energyCostSEU: number;
}

export interface ISemanticOrganState {
  id: string;
  platonicCoords: [number, number, number];
  lastWordIndex: number;
  coherence: number;
}

export interface IMotorOrganState {
  id: string;
  desiredImpulse: Vec3;
  energySpentLastTick: number;
}

export interface IBayesianAnimalState {
  id: number;
  provenance: ContractProvenance;
  generation: number;
  parentId: number | null;
  position: Vec3;
  velocity: Vec3;
  orientation: Quat;
  radius: number;
  energy: number; // SEU
  ageTicks: number;
  alive: boolean;
  collisionCount: number;
  predictiveQuality: number;
  entropy: number;
  freeEnergySurpriseBits: number;
  klDivergenceBits: number;
  localClockPhase: number; // [0..1) phase derived from deterministic machine head cycle
  learningCostTotal: number;
  internalMarketBalance: number;
  marketClearingPriceSEU: number;
  machines: IBayesianMachineState[];
  semanticOrgan: ISemanticOrganState;
  motorOrgan: IMotorOrganState;
  anatomyNodes: IOrganNode[];
  anatomyEdges: IAnatomyEdge[];
  recentSensoryEvents: ISensoryOpticalEvent[];
  recentMarketTrades: IInternalMarketTrade[];
  recentCommunications: ICommunicationEvent[];
}

export interface IBitStreamState {
  id: string;
  origin: Vec3;
  direction: Vec3;
  length: number;
  semanticGroupSize: number;
  bits: number[];
  segmentConditionalProbs: number[];
  semanticGroupColors: [number, number, number][];
}

export interface IPlatonicPoint {
  wordIndex: number;
  coords: [number, number, number];
  observations: number;
}

export interface IUniverseKnowledgeState {
  provenance: ContractProvenance;
  contextOrder: number;
  conditionalCounts: [number, number][];
  platonicSpace: IPlatonicPoint[];
  totalContributions: number;
}

export interface PhysicsBodyInit {
  id: number;
  position: Vec3;
  velocity: Vec3;
  radius: number;
  mass: number;
}

export interface PhysicsBodyTransform {
  id: number;
  position: Vec3;
  velocity: Vec3;
  orientation: Quat;
}

export interface PhysicsCollisionPair {
  bodyA: number;
  bodyB: number;
}

export interface SpatialNeighbor {
  id: number;
  distance: number;
}

export interface IPhysicsBackend {
  readonly id: PhysicsBackendId;
  readonly label: string;
  readonly provenance: ContractProvenance;
  readonly deterministicCrossPlatform: boolean;
  init(dimensions: UniverseDimensions, obstacles: ObstacleDef[]): Promise<void>;
  syncBodies(bodies: PhysicsBodyInit[]): void;
  applyImpulse(bodyId: number, impulse: Vec3): void;
  step(dt: number): PhysicsCollisionPair[];
  readTransforms(): PhysicsBodyTransform[];
  queryNeighbors?(bodyId: number, radius: number): SpatialNeighbor[];
  dispose(): void;
}

export interface IScientificOpticsEngine {
  readonly provenance: ContractProvenance;
  evaluateAnimalSensors(
    tick: number,
    animalPosition: Vec3,
    animalHeading: Vec3,
    lightSources: PhysicalLightSource[],
    obstacles: ObstacleDef[]
  ): ISensoryOpticalEvent[];
}

export interface IUnifiedMachineAdapter {
  readonly provenance: ContractProvenance;
  createMachine(
    id: string,
    boundStreamId: string,
    topology: TapeTopology,
    rng: () => number,
    coupledFromMachineId?: string | null
  ): IBayesianMachineState;
  stepMachine(
    machine: IBayesianMachineState,
    observedBit: 0 | 1,
    contextBits: number,
    coupledBit?: 0 | 1 | null
  ): {
    predictedProb: number;
    learningCostSEU: number;
    bayesianUpdates: number;
    informationGainBits: number;
    freeEnergySurpriseBits: number;
    klDivergenceBits: number;
  };
}

export interface IFastWorldStats {
  activeBodies: number;
  occupiedGridCells: number;
  soaBufferBytes: number;
}

export interface IFastWorldAdapter extends IPhysicsBackend {
  readonly name: string;
  getDescription(): string;
  getFastWorldStats(): IFastWorldStats;
}

/**
 * Portable versioned snapshot envelope (OPFS / IndexedDB / JSON file).
 * schemaVersion 4 adds Phase 4 lineage genealogy records and stream regime state.
 */
export interface ISnapshotEnvelope {
  format: 'bayesian-universe-snapshot';
  schemaVersion: 4;
  savedAtIso: string;
  integrityAlgorithm: 'sha-256' | 'fnv1a-32';
  checksum: string;
  backends: {
    physics: PhysicsBackendId;
    compute: ComputeBackendId;
    animalAdapter: ContractProvenance;
    opticsAdapter: ContractProvenance;
  };
  payload: ISnapshotPayload;
}

export interface ISnapshotPayload {
  config: UniverseConfig;
  tick: number;
  randomState: SerializedRandomState;
  energyLedger: EnergyLedgerSnapshot;
  obstacles: ObstacleDef[];
  lightSources: PhysicalLightSource[];
  streams: IBitStreamState[];
  streamRegimeInverted?: boolean;
  knowledge: IUniverseKnowledgeState;
  animals: IBayesianAnimalState[];
  fieldState?: FieldSnapshotState;
  lineageRecords?: LineageRecord[];
  scheduledInterventions?: ScheduledIntervention[];
  auditLog: AuditLogEntry[];
}

export interface LiveMetricsSnapshot {
  tick: number;
  running: boolean;
  executionMode: ExecutionMode;
  physicsBackend: PhysicsBackendId;
  activeComputeRuntime: string;
  ticksPerSecond: number;
  bayesianUpdatesPerSecond: number;
  tickDurationMs: number;
  physicsDurationMs: number;
  bayesianDurationMs: number;
  opticsDurationMs: number;
  waveFieldDurationMs: number;
  workerTimestampMs: number;
  simulatedEnergyConsumedSEU: number;
  simulatedEnergyActiveSEU: number;
  energyConservationResidual: number;
  meanPredictiveQuality: number;
  meanEntropy: number;
  meanFreeEnergySurpriseBits: number;
  meanMarketClearingPriceSEU: number;
  activePopulation: number;
  totalPopulation: number;
  maxGeneration: number;
  birthsTotal: number;
  communicationEventsCount: number;
  collisionsLastTick: number;
  activeWaveCount: number;
  activeVortexCount: number;
  globalKnowledgeContributions: number;
  simulationSpeedMultiplier: number;
  timeDilationFactor: number;
  snapshotCadenceHz: number;
}

export interface ActiveCommSegment {
  fromPos: Vec3;
  toPos: Vec3;
  channel: 'collision-contact' | 'spatial-broadcast';
}

export interface RenderFramePacket {
  tick: number;
  animalCount: number;
  /**
   * Stride 8 Float32Array per animal:
   * [id, x, y, z, energyRatio, predictiveQuality, alive(0|1), localClockPhase]
   */
  animalBuffer: Float32Array;
  streams: IBitStreamState[];
  platonicPoints: IPlatonicPoint[];
  activeCommSegments: ActiveCommSegment[];
  fieldSnapshot: FieldSnapshotState;
  checkpoints: CheckpointSummary[];
  lineageSummary: LineageSummary;
  metrics: LiveMetricsSnapshot;
  selectedAnimal: IBayesianAnimalState | null;
  recentAuditEntries: AuditLogEntry[];
}

export interface HardwareCapabilities {
  webgpuAvailable: boolean;
  webgpuAdapterInfo: string;
  webgl2Available: boolean;
  webgl1Available: boolean;
  activeGraphicsBackend: 'webgpu' | 'webgl2' | 'webgl1' | 'none';
  wasmSupported: boolean;
  wasmSimdSupported: boolean;
  sharedArrayBufferSupported: boolean;
  crossOriginIsolated: boolean;
  logicalCores: number;
  maxGpuBufferBytes: number | null;
  memoryUsedMB: number | null;
  memoryLimitMB: number | null;
  calibrationOpsPerMs: number;
  recommendedProfile: HardwareProfileId;
}

export interface HardwareProfileSpec {
  id: HardwareProfileId;
  label: string;
  experimentalPopulationTarget: number;
  targetFps: number | null;
  defaultVisualQuality: 'low' | 'medium' | 'high';
  maxDirectDrawAnimals: number;
  snapshotCadenceHz: number;
}

export interface AdaptationState {
  level: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  visualQuality: 'high' | 'medium' | 'low';
  renderFpsCap: number;
  thinInstancingEnabled: boolean;
  distantAggregationActive: boolean;
  snapshotCadenceHz: number;
  timeDilationFactor: number;
  activeStepLabel: string;
}

export interface UniverseComparisonResult {
  ticksRun: number;
  labelA: string;
  labelB: string;
  meanPositionL2Delta: number;
  meanPredictivityA: number;
  meanPredictivityB: number;
  meanSurpriseA: number;
  meanSurpriseB: number;
  energyResidualA: number;
  energyResidualB: number;
  platonicDriftL2: number;
  wallTimeMsA: number;
  wallTimeMsB: number;
}

// ============================================================================
// Phase 7: Population Analytics, SharedPlatonicSpaces Atlas & Animal Diff
// ============================================================================

export interface HistogramBin {
  start: number;
  end: number;
  count: number;
}

export interface DistributionSummary {
  count: number;
  min: number;
  p25: number;
  median: number;
  p75: number;
  max: number;
  mean: number;
  std: number;
  bins: HistogramBin[];
}

export interface TopologyPerformanceStat {
  topology: TapeTopology;
  count: number;
  share: number;
  meanPredictivity: number;
  meanSurpriseBits: number;
  meanEnergySEU: number;
  meanKlBits: number;
}

export interface GlobalContextProbEntry {
  contextIndex: number;
  contextBits: string;
  count0: number;
  count1: number;
  total: number;
  probOne: number;
  binaryEntropyBits: number;
}

export interface PlatonicAtlasSummary {
  contextOrder: number;
  totalContributions: number;
  centroid: [number, number, number];
  meanSpreadFromCentroid: number;
  maxPairwiseDistance: number;
  points: IPlatonicPoint[];
  globalContextProbs: GlobalContextProbEntry[];
}

export interface PopulationAnalyticsReport {
  provenance: ContractProvenance;
  generatedAtIso: string;
  sourceLabel: string;
  universeId: string;
  universeName: string;
  tick: number;
  totalAnimals: number;
  livingAnimals: number;
  deadAnimals: number;
  energyGini: number;
  totalLivingEnergySEU: number;
  energyConservationResidual: number;
  predictivity: DistributionSummary;
  surpriseBits: DistributionSummary;
  energySEU: DistributionSummary;
  klDivergenceBits: DistributionSummary;
  entropyBits: DistributionSummary;
  topologyStats: TopologyPerformanceStat[];
  platonicAtlas: PlatonicAtlasSummary;
}

export interface AnimalContextDiffRow {
  contextMask: number;
  contextBits: string;
  alphaA: number;
  betaA: number;
  meanA: number;
  updatesA: number;
  alphaB: number;
  betaB: number;
  meanB: number;
  updatesB: number;
  symmetricKlBits: number;
}

export interface AnimalBayesianDiff {
  animalIdA: number;
  animalIdB: number;
  generationA: number;
  generationB: number;
  topologyA: TapeTopology;
  topologyB: TapeTopology;
  meanSymmetricKlBits: number;
  maxContextKlBits: number;
  tapeProbabilityL1: number;
  semanticDistanceL2: number;
  spatialDistance3D: number;
  energyDeltaSEU: number;
  predictivityDelta: number;
  surpriseDeltaBits: number;
  marketClearingDeltaSEU: number;
  kinship: 'identical' | 'parent-child' | 'same-generation' | 'cross-generation';
  contextRows: AnimalContextDiffRow[];
}

// ============================================================================
// Phase 8: Communication Network, Information Market & Custom Specimen Builder
// ============================================================================

export type SpecimenEnergyMode = 'zero-sum' | 'audited-injection';

export interface CustomAnimalSpec {
  primaryTopology: TapeTopology;
  secondaryTopology?: TapeTopology;
  machineCount: 1 | 2 | 3;
  priorBias: number; // [0.1 .. 0.9]
  priorStrength: number; // [1 .. 20] Beta pseudo-count sum (alpha + beta)
  energySEU: number;
  energyMode: SpecimenEnergyMode;
  position?: Vec3;
}

export interface CommunicationGraphEdge {
  fromAnimalId: number;
  toAnimalId: number;
  channel: 'collision-contact' | 'spatial-broadcast';
  events: number;
  totalBits: number;
  meanSemanticDistance: number;
  lastTick: number;
}

export interface SpatialNetworkNode {
  animalId: number;
  x: number;
  z: number;
  degree: number;
  totalBits: number;
  topology: TapeTopology;
  predictiveQuality: number;
}

export interface CommunicationHubStat {
  animalId: number;
  degree: number;
  totalBits: number;
  events: number;
  topology: TapeTopology;
  predictiveQuality: number;
  energySEU: number;
}

export interface OrganMarketFlowRow {
  sellerOrganId: string;
  buyerOrganId: string;
  tradeCount: number;
  totalBits: number;
  totalSEU: number;
  meanClearingPriceSEU: number;
}

export interface NetworkMarketReport {
  provenance: ContractProvenance;
  generatedAtIso: string;
  sourceLabel: string;
  universeId: string;
  universeName: string;
  tick: number;
  chamberWidth: number;
  chamberDepth: number;
  livingAnimals: number;
  activeCommunicators: number;
  edgeCount: number;
  contactEdgeCount: number;
  broadcastEdgeCount: number;
  totalCommEvents: number;
  totalBitsExchanged: number;
  meanSemanticDistance: number;
  graphDensity: number;
  meanDegree: number;
  maxDegree: number;
  connectedComponentCount: number;
  largestComponentSize: number;
  clusteringCoefficient: number;
  topHubs: CommunicationHubStat[];
  spatialNodes: SpatialNetworkNode[];
  edges: CommunicationGraphEdge[];
  totalMarketTrades: number;
  totalMarketBits: number;
  totalMarketVolumeSEU: number;
  vwapClearingPriceSEU: number;
  minClearingPriceSEU: number;
  medianClearingPriceSEU: number;
  maxClearingPriceSEU: number;
  organFlows: OrganMarketFlowRow[];
}

// ============================================================================
// Phase 9: Parallel Multi-Worker & WebGPU WGSL Bayesian Compute
// ============================================================================

export type ParallelComputeMode =
  | 'webgpu-wgsl'
  | 'shared-array-buffer-pool'
  | 'wasm-partitioned-batch';

export interface ParallelBatchResult {
  provenance: ContractProvenance;
  mode: ParallelComputeMode;
  cellCount: number;
  partitionCount: number;
  sharedArrayBufferUsed: boolean;
  webgpuExecuted: boolean;
  webgpuStatus: string;
  durationMs: number;
  updatesPerMs: number;
  maxAbsParityError: number;
  meanPosteriorPred: number;
  meanBrierQuality: number;
}

// ============================================================================
// Phase 10: Interactive 3D Gizmo Editor & Chamber Scenario Templates
// ============================================================================

export type ChamberScenarioId =
  | 'double-slit'
  | 'attenuation-labyrinth'
  | 'dark-isolation'
  | 'quad-emitter-arena';

export interface ChamberScenarioTemplate {
  id: ChamberScenarioId;
  name: string;
  shortLabel: string;
  description: string;
  build: (dimensions: UniverseDimensions) => {
    obstacles: ObstacleDef[];
    lightSources: PhysicalLightSource[];
  };
}

// ============================================================================
// Phase 11: Trajectory Studio & Reproducible Publication Bundle
// ============================================================================

export interface TrajectoryFrameSample {
  tick: number;
  capturedAtMs: number;
  animalCount: number;
  /** Compact Float32 stride-6 per animal: [id, x, y, z, predictiveQuality, alive] */
  positions: Float32Array;
  meanPredictiveQuality: number;
  meanFreeEnergySurpriseBits: number;
  meanEntropy: number;
  activePopulation: number;
  simulatedEnergyActiveSEU: number;
  energyConservationResidual: number;
}

export interface ExperimentPublicationBundle {
  format: 'bayesian-universe-publication-bundle';
  schemaVersion: 1;
  generatedAtIso: string;
  provenance: ContractProvenance;
  protocol: ExperimentProtocol;
  snapshot: ISnapshotEnvelope;
  populationReport: PopulationAnalyticsReport;
  networkReport: NetworkMarketReport;
  telemetryCsv: string;
  trajectoryFrameCount: number;
  energyDisclaimer: string;
}

// ============================================================================
// Phase 12: Canonical Integration Conformance Validator (franklinbaldo/papers)
// ============================================================================

export interface ConformanceCheckItem {
  id: string;
  subsystem: 'UnifiedMachine' | 'PhysicsBackend' | 'ScientificOptics' | 'EnergyLedger';
  contractInvariant: string;
  provenance: ContractProvenance;
  passed: boolean;
  measuredValue: string;
  threshold: string;
  durationMs: number;
}

export interface CanonicalConformanceReport {
  generatedAtIso: string;
  totalChecks: number;
  passedChecks: number;
  allPassed: boolean;
  canonicalReady: boolean;
  provisionalAdaptersDetected: string[];
  checks: ConformanceCheckItem[];
}



