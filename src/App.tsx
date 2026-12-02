import { useCallback, useEffect, useRef, useState } from 'react';
import { BenchmarkModal } from './components/BenchmarkModal';
import { BottomMetricsPanel } from './components/BottomMetricsPanel';
import { LeftConfigPanel } from './components/LeftConfigPanel';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ResearchLabModal, type ResearchLabTabId } from './components/ResearchLabModal';
import { RightInspectorPanel } from './components/RightInspectorPanel';
import { TopBar } from './components/TopBar';
import { UniverseModal } from './components/UniverseModal';
import { ViewportStage } from './components/ViewportStage';
import type {
  AdaptationState,
  AuditLogEntry,
  ChamberScenarioId,
  CheckpointSummary,
  ComputeBackendId,
  CustomAnimalSpec,
  EvolutionConfig,
  ExecutionMode,
  ExperimentProtocol,
  FieldLayerDescriptor,
  FieldLayerKind,
  HardwareCapabilities,
  HardwareProfileId,
  IBayesianAnimalState,
  InterventionKind,
  IPlatonicPoint,
  LineageSummary,
  LiveMetricsSnapshot,
  ObservationMode,
  ObstacleDef,
  PhysicalLightSource,
  PhysicsBackendId,
  SliceConfig,
  StreamVisualizationMode,
  TrajectoryFrameSample,
  UniverseConfig,
} from './contracts/scientificContracts';
import { TelemetryRecorder } from './experiment/TelemetryRecorder';
import { TrajectoryRecorder } from './experiment/TrajectoryStudio';
import {
  HardwareAdapter,
  probeHardwareCapabilities,
  readBrowserMemoryMB,
} from './hardware/HardwareAdapter';
import {
  PersistenceService,
  validateAndMigrateSnapshot,
  type SavedUniverseMeta,
} from './persistence/PersistenceService';
import { BabylonRenderer } from './renderer/BabylonRenderer';
import { createDefaultFieldLayers } from './simulation/Fields/FieldExtensibility';
import { createDefaultUniverseConfig } from './simulation/SimulationKernel/SimulationKernel';
import { SimulationClient } from './simulation/worker/SimulationClient';

const persistence = new PersistenceService();

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<BabylonRenderer | null>(null);
  const clientRef = useRef<SimulationClient | null>(null);
  const hardwareAdapterRef = useRef<HardwareAdapter>(new HardwareAdapter('eco'));
  const telemetryRecorderRef = useRef<TelemetryRecorder>(new TelemetryRecorder(5000));
  const trajectoryRecorderRef = useRef<TrajectoryRecorder>(new TrajectoryRecorder(240));

  const [config, setConfig] = useState<UniverseConfig>(() => createDefaultUniverseConfig());
  const [capabilities, setCapabilities] = useState<HardwareCapabilities | null>(null);
  const [adaptation, setAdaptation] = useState<AdaptationState>(() =>
    hardwareAdapterRef.current.getState()
  );
  const [graphicsBackendLabel, setGraphicsBackendLabel] = useState('Initializing GPU...');
  const [contextLost, setContextLost] = useState(false);

  const [metrics, setMetrics] = useState<LiveMetricsSnapshot | null>(null);
  const [measuredFps, setMeasuredFps] = useState(0);
  const [ipcLatencyMs, setIpcLatencyMs] = useState(0);
  const [memoryUsedMB, setMemoryUsedMB] = useState<number | null>(null);
  const [selectedAnimal, setSelectedAnimal] = useState<IBayesianAnimalState | null>(null);
  const [obstacles, setObstacles] = useState<ObstacleDef[]>([]);
  const [lightSources, setLightSources] = useState<PhysicalLightSource[]>([]);
  const [platonicPoints, setPlatonicPoints] = useState<IPlatonicPoint[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditLogEntry[]>([]);
  const [checkpoints, setCheckpoints] = useState<CheckpointSummary[]>([]);
  const [lineageSummary, setLineageSummary] = useState<LineageSummary | null>(null);
  const [checkpointInterval, setCheckpointInterval] = useState(25);
  const [telemetryRecording, setTelemetryRecording] = useState(false);
  const [telemetrySampleCount, setTelemetrySampleCount] = useState(0);
  const [trajectoryRecording, setTrajectoryRecording] = useState(false);
  const [trajectoryFrames, setTrajectoryFrames] = useState<TrajectoryFrameSample[]>([]);

  const [observationMode, setObservationMode] = useState<ObservationMode>('universe');
  const [cameraMode, setCameraMode] = useState<'orbit' | 'free'>('orbit');
  const [editMode, setEditMode] = useState(false);
  const [streamMode, setStreamMode] = useState<StreamVisualizationMode>('probabilistic-geometry');
  const [sliceConfig, setSliceConfig] = useState<SliceConfig>({
    enabled: false,
    axis: 'y',
    position: 0,
  });
  const [showVoxels, setShowVoxels] = useState(false);
  const [fieldLayers, setFieldLayers] = useState<FieldLayerDescriptor[]>(() =>
    createDefaultFieldLayers()
  );
  const [autosaveSeconds, setAutosaveSeconds] = useState(0);

  // Responsive panel visibility
  const [leftOpen, setLeftOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [rightOpen, setRightOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1200 : false
  );

  // Modals & status toast
  const [universeModalMode, setUniverseModalMode] = useState<'create' | 'load' | null>(null);
  const [benchmarkOpen, setBenchmarkOpen] = useState(false);
  const [researchLabOpen, setResearchLabOpen] = useState(false);
  const [researchLabTab, setResearchLabTab] = useState<ResearchLabTabId>('protocols');
  const [compareAnimalId, setCompareAnimalId] = useState<number | null>(null);
  const [savedList, setSavedList] = useState<SavedUniverseMeta[]>([]);
  const [modalStatus, setModalStatus] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);

  // Ref for latest executionMode inside timers without re-mounting worker
  const executionModeRef = useRef<ExecutionMode>(config.executionMode);
  executionModeRef.current = config.executionMode;

  const latestMetricsRef = useRef<LiveMetricsSnapshot | null>(null);
  latestMetricsRef.current = metrics;

  // Boot Hardware Probe + BabylonRenderer + Decoupled Simulation Worker
  useEffect(() => {
    let disposed = false;

    async function bootstrap() {
      const caps = await probeHardwareCapabilities();
      if (disposed) return;
      setCapabilities(caps);
      setMemoryUsedMB(caps.memoryUsedMB);

      const initialProfile = caps.recommendedProfile;
      const initialAdaptation = hardwareAdapterRef.current.setProfile(initialProfile);
      setAdaptation(initialAdaptation);

      // Initialize Babylon.js WebGPU -> WebGL2 renderer
      if (canvasRef.current) {
        const renderer = new BabylonRenderer(canvasRef.current, {
          onAnimalPicked: (animalId) => {
            clientRef.current?.selectAnimal(animalId);
            setRightOpen(true);
          },
          onContextLost: (lost) => setContextLost(lost),
          onObstacleMoved: (id, pos) => {
            clientRef.current?.moveObstacle(id, pos);
            showToast(`Moved obstacle '${id}' to (${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}).`);
          },
          onLightMoved: (id, pos) => {
            clientRef.current?.moveLightSource(id, pos);
            showToast(`Moved spectral light '${id}' to (${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}).`);
          },
        });
        rendererRef.current = renderer;
        try {
          const info = await renderer.init();
          if (!disposed) {
            setGraphicsBackendLabel(info.backend.toUpperCase());
            renderer.applyAdaptation(initialAdaptation);
          }
        } catch (err) {
          if (!disposed) {
            setGraphicsBackendLabel('Render Init Failed');
            showToast(
              `Graphics fallback error: ${err instanceof Error ? err.message : String(err)}`
            );
          }
        }
      }

      // Boot decoupled Simulation Worker
      const bootConfig = createDefaultUniverseConfig();
      bootConfig.hardwareProfile = initialProfile;
      bootConfig.computeBackend = caps.wasmSimdSupported ? 'wasm-simd' : 'wasm-standard';
      setConfig(bootConfig);

      const client = new SimulationClient({
        onWorldReady: ({ config: readyCfg, obstacles: readyObstacles, lightSources: lights, frame }) => {
          if (disposed) return;
          setConfig(readyCfg);
          setObstacles(readyObstacles);
          setLightSources(lights);
          setMetrics(frame.metrics);
          setSelectedAnimal(frame.selectedAnimal);
          setPlatonicPoints(frame.platonicPoints);
          setAuditEntries(frame.recentAuditEntries);
          setCheckpoints(frame.checkpoints ?? []);
          setLineageSummary(frame.lineageSummary ?? null);
          rendererRef.current?.loadWorldGeometry(readyCfg, readyObstacles, lights);
          rendererRef.current?.setHeadlessPaused(readyCfg.executionMode === 'headless');
          rendererRef.current?.applyFrame(frame);
        },
        onFrame: (frame, latencyMs) => {
          if (disposed) return;
          setMetrics(frame.metrics);
          setIpcLatencyMs(latencyMs);
          setSelectedAnimal(frame.selectedAnimal);
          setPlatonicPoints(frame.platonicPoints);
          setAuditEntries(frame.recentAuditEntries);
          setCheckpoints(frame.checkpoints ?? []);
          setLineageSummary(frame.lineageSummary ?? null);
          if (telemetryRecorderRef.current.record(frame.metrics)) {
            setTelemetrySampleCount(telemetryRecorderRef.current.getSampleCount());
          }
          if (trajectoryRecorderRef.current.capture(frame)) {
            setTrajectoryFrames([...trajectoryRecorderRef.current.getFrames()]);
          }
          rendererRef.current?.applyFrame(frame);
        },
        onError: (message) => {
          if (!disposed) showToast(`Simulation worker error: ${message}`);
        },
      });
      clientRef.current = client;
      client.initUniverse(bootConfig);
      client.setAdaptation(initialAdaptation.snapshotCadenceHz, initialAdaptation.timeDilationFactor);
      client.start();
    }

    bootstrap();

    return () => {
      disposed = true;
      clientRef.current?.dispose();
      clientRef.current = null;
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, [showToast]);

  // Periodic live host FPS, memory, and HardwareAdapter evaluation loop
  useEffect(() => {
    const id = setInterval(() => {
      const fps = rendererRef.current?.getMeasuredFps() ?? 0;
      setMeasuredFps(fps);
      const mem = readBrowserMemoryMB();
      setMemoryUsedMB(mem.usedMB);

      const m = latestMetricsRef.current;
      if (m && executionModeRef.current !== 'headless') {
        const res = hardwareAdapterRef.current.evaluateTelemetry(
          fps,
          m.tickDurationMs,
          executionModeRef.current
        );
        if (res.changed) {
          setAdaptation(res.state);
          rendererRef.current?.applyAdaptation(res.state);
          clientRef.current?.setAdaptation(
            res.state.snapshotCadenceHz,
            res.state.timeDilationFactor,
            res.reason
          );
        }
      }
    }, 2000);
    return () => clearInterval(id);
  }, []);

  // Configurable Local Autosave (OPFS / IndexedDB)
  useEffect(() => {
    if (autosaveSeconds <= 0) return;
    const id = setInterval(async () => {
      if (!clientRef.current) return;
      try {
        const payload = await clientRef.current.requestSnapshot();
        await persistence.saveLocal(payload, `autosave-${payload.config.id}`);
        showToast(`Autosaved checkpoint at tick ${payload.tick}`);
      } catch {
        // Silent retry on next interval
      }
    }, autosaveSeconds * 1000);
    return () => clearInterval(id);
  }, [autosaveSeconds, showToast]);

  // Handlers
  const refreshSavedList = useCallback(async () => {
    const items = await persistence.listLocal();
    setSavedList(items);
  }, []);

  const handleSaveUniverse = useCallback(async () => {
    if (!clientRef.current) return;
    try {
      const payload = await clientRef.current.requestSnapshot();
      const meta = await persistence.saveLocal(payload);
      showToast(
        `Saved '${meta.name}' at tick ${meta.tick} to ${meta.storageMedium.toUpperCase()} (${(
          meta.bytes / 1024
        ).toFixed(1)} KB).`
      );
    } catch (err) {
      showToast(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [showToast]);

  const handleLoadLocal = useCallback(
    async (item: SavedUniverseMeta) => {
      setModalStatus('Validating checksum & schema...');
      const res = await persistence.loadLocal(item.key, item.storageMedium);
      if (!res.valid || !res.envelope) {
        setModalStatus(res.error ?? 'Snapshot validation failed.');
        return;
      }
      const loadRes = await clientRef.current?.loadSnapshot(res.envelope.payload);
      if (loadRes?.success) {
        setModalStatus(null);
        setUniverseModalMode(null);
        showToast(
          `Restored '${item.name}' at tick ${res.envelope.payload.tick}${
            res.migrated ? ' (migrated to v4)' : ''
          }.`
        );
      } else {
        setModalStatus(loadRes?.error ?? 'Worker failed to load snapshot.');
      }
    },
    [showToast]
  );

  const handleDeleteLocal = useCallback(
    async (item: SavedUniverseMeta) => {
      await persistence.deleteLocal(item.key, item.storageMedium);
      await refreshSavedList();
    },
    [refreshSavedList]
  );

  const handleExportCurrentFile = useCallback(async () => {
    if (!clientRef.current) return;
    try {
      const payload = await clientRef.current.requestSnapshot();
      await persistence.exportToFile(payload);
      setModalStatus(`Exported portable snapshot at tick ${payload.tick}.`);
    } catch (err) {
      setModalStatus(`Export failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, []);

  const handleImportFile = useCallback(
    async (rawJson: string) => {
      setModalStatus('Validating portable snapshot file...');
      const res = await validateAndMigrateSnapshot(rawJson);
      if (!res.valid || !res.envelope) {
        setModalStatus(res.error ?? 'Integrity validation failed.');
        return;
      }
      const loadRes = await clientRef.current?.loadSnapshot(res.envelope.payload);
      if (loadRes?.success) {
        setModalStatus(null);
        setUniverseModalMode(null);
        showToast(
          `Imported '${res.envelope.payload.config.name}' at tick ${res.envelope.payload.tick}.`
        );
      } else {
        setModalStatus(loadRes?.error ?? 'Failed to restore imported snapshot.');
      }
    },
    [showToast]
  );

  const handleApplyNewConfig = useCallback((next: UniverseConfig) => {
    setConfig(next);
    clientRef.current?.initUniverse(next);
    clientRef.current?.start();
  }, []);

  const handleSetExecutionMode = useCallback((mode: ExecutionMode) => {
    setConfig((prev) => ({ ...prev, executionMode: mode }));
    clientRef.current?.setExecutionMode(mode);
    rendererRef.current?.setHeadlessPaused(mode === 'headless');
  }, []);

  const handleSwitchPhysics = useCallback(
    (backend: PhysicsBackendId) => {
      setConfig((prev) => ({ ...prev, physicsBackend: backend }));
      clientRef.current?.switchPhysics(backend);
      const label =
        backend === 'rapier'
          ? 'Rapier 3D (WASM)'
          : backend === 'fastworld'
            ? 'FastWorld (SoA Deterministic)'
            : backend === 'webgpu-compute' || backend === 'future-gpu'
              ? 'WebGPU WGSL Compute'
              : 'ReferencePhysics (TS)';
      showToast(`Physics backend switched to ${label}.`);
    },
    [showToast]
  );

  const handleSwitchCompute = useCallback(
    (backend: ComputeBackendId) => {
      setConfig((prev) => ({ ...prev, computeBackend: backend }));
      clientRef.current?.switchCompute(backend);
      showToast(`Compute backend switched to ${backend}.`);
    },
    [showToast]
  );

  const handleUpdateEvolution = useCallback((evo: EvolutionConfig) => {
    setConfig((prev) => ({ ...prev, evolution: evo }));
    clientRef.current?.setEvolution(evo);
  }, []);

  const handleSetSimulationHz = useCallback((hz: number) => {
    setConfig((prev) => ({ ...prev, simulationHz: hz }));
    clientRef.current?.setSimulationHz(hz);
  }, []);

  const handleSetHardwareProfile = useCallback((profile: HardwareProfileId) => {
    setConfig((prev) => ({ ...prev, hardwareProfile: profile }));
    const nextState = hardwareAdapterRef.current.setProfile(profile);
    setAdaptation(nextState);
    rendererRef.current?.applyAdaptation(nextState);
    clientRef.current?.setAdaptation(
      nextState.snapshotCadenceHz,
      nextState.timeDilationFactor,
      `Hardware profile manually set to '${profile}'.`
    );
  }, []);

  const handleSetObservationMode = useCallback((mode: ObservationMode) => {
    setObservationMode(mode);
    rendererRef.current?.setObservationMode(mode);
    if (mode !== 'universe') {
      setRightOpen(true);
    }
  }, []);

  const handleSetCameraMode = useCallback((mode: 'orbit' | 'free') => {
    setCameraMode(mode);
    rendererRef.current?.setCameraMode(mode);
  }, []);

  const handleSetStreamMode = useCallback((mode: StreamVisualizationMode) => {
    setStreamMode(mode);
    rendererRef.current?.setStreamVisualizationMode(mode);
  }, []);

  const handleSetSliceConfig = useCallback((slice: SliceConfig) => {
    setSliceConfig(slice);
    rendererRef.current?.setSliceConfig(slice);
  }, []);

  const handleToggleVoxels = useCallback((show: boolean) => {
    setShowVoxels(show);
    rendererRef.current?.setVoxelGridVisible(show);
  }, []);

  const handleToggleFieldLayer = useCallback((kind: FieldLayerKind) => {
    setFieldLayers((prev) => {
      const updated = prev.map((layer) =>
        layer.kind === kind && layer.computationallySimulated
          ? { ...layer, visualOverlayEnabled: !layer.visualOverlayEnabled }
          : layer
      );
      const isOn = (k: FieldLayerKind) =>
        updated.find((l) => l.kind === k)?.visualOverlayEnabled ?? false;
      rendererRef.current?.setFieldOverlays({
        commLinks: isOn('spatial-communication'),
        localClocks: isOn('local-clocks'),
        energyField: isOn('energy-fields'),
        sphericalWaves: isOn('spherical-waves'),
        circularWaves: isOn('circular-waves'),
        vortices: isOn('vortices'),
        concentricBubbles: isOn('concentric-bubbles'),
      });
      return updated;
    });
  }, []);

  const handleApplyIntervention = useCallback(
    (kind: InterventionKind) => {
      clientRef.current?.applyIntervention(kind);
      const label =
        kind === 'stream-regime-shift'
          ? 'Bit-stream Bernoulli regime inverted (1 - P)'
          : kind === 'optical-pulse'
            ? 'Optical signatures inverted (+15% SLF pulse)'
            : 'Zero-sum SEU transfer applied (X<0 → X≥0)';
      showToast(`Audited intervention: ${label}.`);
    },
    [showToast]
  );

  const handleRecordCheckpoint = useCallback(
    (label?: string, pinned = true) => {
      clientRef.current?.recordCheckpoint(label, pinned);
      showToast(
        `Pinned replay checkpoint${label ? ` '${label}'` : ''} at tick ${
          latestMetricsRef.current?.tick ?? 0
        }.`
      );
    },
    [showToast]
  );

  const handleRestoreCheckpoint = useCallback(
    (checkpointId: string) => {
      clientRef.current?.restoreCheckpoint(checkpointId);
      const cp = checkpoints.find((c) => c.id === checkpointId);
      showToast(`Rewound universe deterministically to T${cp?.tick ?? '?'} (${cp?.label ?? checkpointId}).`);
    },
    [checkpoints, showToast]
  );

  const handleToggleCheckpointPin = useCallback((checkpointId: string) => {
    clientRef.current?.toggleCheckpointPin(checkpointId);
  }, []);

  const handleSetCheckpointInterval = useCallback((intervalTicks: number) => {
    setCheckpointInterval(intervalTicks);
    clientRef.current?.setCheckpointInterval(intervalTicks);
  }, []);

  const handleLoadProtocol = useCallback(
    (protocol: ExperimentProtocol) => {
      setConfig(protocol.config);
      clientRef.current?.initUniverse(protocol.config, protocol.scheduledInterventions);
      clientRef.current?.start();
      showToast(
        `Launched protocol '${protocol.name}' (seed ${protocol.config.seed}${
          protocol.scheduledInterventions.length > 0
            ? `, ${protocol.scheduledInterventions.length} scheduled perturbation(s)`
            : ''
        }).`
      );
    },
    [showToast]
  );

  const handleRequestLivePayload = useCallback(async () => {
    if (!clientRef.current) return null;
    return clientRef.current.requestSnapshot();
  }, []);

  const handleRequestCheckpointPayload = useCallback(async (checkpointId: string) => {
    if (!clientRef.current) return null;
    return clientRef.current.requestCheckpointPayload(checkpointId);
  }, []);

  const handleToggleTelemetryRecording = useCallback(() => {
    const rec = telemetryRecorderRef.current;
    if (rec.isRecording()) {
      rec.stop();
      setTelemetryRecording(false);
      showToast(`Stopped telemetry capture (${rec.getSampleCount()} ticks recorded).`);
    } else {
      rec.start();
      setTelemetryRecording(true);
      showToast('Started continuous tick-by-tick telemetry recording.');
    }
  }, [showToast]);

  const triggerDownload = useCallback((content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, []);

  const handleExportTelemetryCsv = useCallback(() => {
    const rec = telemetryRecorderRef.current;
    triggerDownload(rec.exportCsv(), `telemetry-${config.id}-${rec.getSampleCount()}ticks.csv`, 'text/csv');
    showToast(`Exported ${rec.getSampleCount()} recorded ticks to CSV.`);
  }, [config.id, showToast, triggerDownload]);

  const handleExportTelemetryJson = useCallback(() => {
    const rec = telemetryRecorderRef.current;
    triggerDownload(
      rec.exportJson(),
      `telemetry-${config.id}-${rec.getSampleCount()}ticks.json`,
      'application/json'
    );
    showToast(`Exported ${rec.getSampleCount()} recorded ticks to JSON.`);
  }, [config.id, showToast, triggerDownload]);

  const handleClearTelemetry = useCallback(() => {
    telemetryRecorderRef.current.clear();
    setTelemetrySampleCount(0);
  }, []);

  const handleAddObstacle = useCallback(
    (opacity: number) => {
      clientRef.current?.addObstacle({ opticalOpacity: opacity });
      showToast(
        opacity < 0.99
          ? `Added translucent optical filter (opacity=${opacity.toFixed(2)}) to chamber.`
          : 'Added opaque rigid obstacle to chamber.'
      );
    },
    [showToast]
  );

  const handleRemoveObstacle = useCallback(
    (id: string) => {
      clientRef.current?.removeObstacle(id);
      showToast(`Removed obstacle '${id}'.`);
    },
    [showToast]
  );

  const handleAddLightSource = useCallback(() => {
    clientRef.current?.addLightSource();
    showToast('Added physical spectral light source for SpectralOpticsEngine.');
  }, [showToast]);

  const handleRemoveLightSource = useCallback(
    (id: string) => {
      clientRef.current?.removeLightSource(id);
      showToast(`Removed physical light source '${id}'.`);
    },
    [showToast]
  );

  const handleApplyScenarioTemplate = useCallback(
    (templateId: ChamberScenarioId) => {
      clientRef.current?.applyScenarioTemplate(templateId);
      showToast(`Applied chamber scenario template '${templateId}' (0 SEU residual).`);
    },
    [showToast]
  );

  const handleToggleEditMode = useCallback(() => {
    setEditMode((prev) => {
      const next = !prev;
      rendererRef.current?.setEditMode(next);
      showToast(
        next
          ? '3D Edit Mode enabled: click any obstacle or amber light emitter to drag along X/Y/Z.'
          : '3D Edit Mode disabled.'
      );
      return next;
    });
  }, [showToast]);

  const handleToggleTrajectoryRecording = useCallback(() => {
    const rec = trajectoryRecorderRef.current;
    if (rec.isRecording()) {
      rec.stop();
      setTrajectoryRecording(false);
      showToast(`Paused trajectory capture (${rec.getFrameCount()} frames stored).`);
    } else {
      rec.start();
      setTrajectoryRecording(true);
      showToast('Started compact trajectory frame capture for Studio scrubbing.');
    }
  }, [showToast]);

  const handleClearTrajectory = useCallback(() => {
    trajectoryRecorderRef.current.clear();
    setTrajectoryFrames([]);
  }, []);

  const handleSpawnCustomAnimal = useCallback(
    (spec: CustomAnimalSpec) => {
      clientRef.current?.spawnCustomAnimal(spec);
      setRightOpen(true);
      showToast(
        `Spawned custom ${spec.primaryTopology} probe (${spec.machineCount}M, prior=${(
          spec.priorBias * 100
        ).toFixed(0)}%, ${spec.energyMode}).`
      );
    },
    [showToast]
  );

  // Global laboratory keyboard transport & observation shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (universeModalMode !== null || benchmarkOpen || researchLabOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (latestMetricsRef.current?.running) {
          clientRef.current?.pause();
        } else {
          clientRef.current?.start();
        }
      } else if (e.key === '.') {
        e.preventDefault();
        clientRef.current?.stepTick();
      } else if (e.key === '1') {
        handleSetObservationMode('universe');
      } else if (e.key === '2') {
        handleSetObservationMode('animal');
      } else if (e.key === '3') {
        handleSetObservationMode('anatomy');
      } else if (e.key === '4') {
        handleSetObservationMode('sensory');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [benchmarkOpen, handleSetObservationMode, researchLabOpen, universeModalMode]);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#07090E] text-[#E2E8F0] overflow-hidden">
      {/* Top Laboratory Toolbar */}
      <TopBar
        universeName={config.name}
        running={metrics?.running ?? false}
        tick={metrics?.tick ?? 0}
        speedMultiplier={metrics?.simulationSpeedMultiplier ?? 1}
        executionMode={config.executionMode}
        observationMode={observationMode}
        onStart={() => clientRef.current?.start()}
        onPause={() => clientRef.current?.pause()}
        onStepTick={() => clientRef.current?.stepTick()}
        onSetSpeed={(s) => clientRef.current?.setSpeed(s)}
        onSave={handleSaveUniverse}
        onOpenLoadModal={() => {
          setModalStatus(null);
          setUniverseModalMode('load');
        }}
        onOpenCreateModal={() => setUniverseModalMode('create')}
        onOpenBenchmark={() => setBenchmarkOpen(true)}
        onOpenResearchLab={() => {
          setResearchLabTab('protocols');
          setResearchLabOpen(true);
        }}
        onSetObservationMode={handleSetObservationMode}
        onToggleLeftDrawer={() => setLeftOpen((v) => !v)}
        onToggleRightDrawer={() => setRightOpen((v) => !v)}
        leftOpen={leftOpen}
        rightOpen={rightOpen}
      />

      <OfflineIndicator />

      {/* Main Split-Console Workspace */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        {/* Left Config Panel (Fixed column on lg+, overlay drawer on small screens) */}
        {leftOpen && (
          <div className="absolute inset-y-0 left-0 z-30 lg:static lg:z-auto h-full shadow-2xl lg:shadow-none">
            <LeftConfigPanel
              config={config}
              capabilities={capabilities}
              adaptation={adaptation}
              streamMode={streamMode}
              sliceConfig={sliceConfig}
              showVoxels={showVoxels}
              autosaveSeconds={autosaveSeconds}
              fieldLayers={fieldLayers}
              obstacles={obstacles}
              lightSources={lightSources}
              onApplyNewConfig={handleApplyNewConfig}
              onSetExecutionMode={handleSetExecutionMode}
              onSwitchPhysics={handleSwitchPhysics}
              onSwitchCompute={handleSwitchCompute}
              onSetSimulationHz={handleSetSimulationHz}
              onSetHardwareProfile={handleSetHardwareProfile}
              onSetStreamMode={handleSetStreamMode}
              onSetSliceConfig={handleSetSliceConfig}
              onToggleVoxels={handleToggleVoxels}
              onSetAutosaveSeconds={setAutosaveSeconds}
              onToggleFieldLayer={handleToggleFieldLayer}
              onUpdateEvolution={handleUpdateEvolution}
              onApplyIntervention={handleApplyIntervention}
              onPinCheckpoint={() => handleRecordCheckpoint(undefined, true)}
              onAddObstacle={handleAddObstacle}
              onRemoveObstacle={handleRemoveObstacle}
              onAddLightSource={handleAddLightSource}
              onRemoveLightSource={handleRemoveLightSource}
              onApplyScenarioTemplate={handleApplyScenarioTemplate}
              onSpawnCustomAnimal={handleSpawnCustomAnimal}
            />
          </div>
        )}

        {/* Central 3D Babylon.js / Headless / Anatomy / Sensory Stage */}
        <ViewportStage
          canvasRef={canvasRef}
          graphicsBackendLabel={graphicsBackendLabel}
          contextLost={contextLost}
          executionMode={config.executionMode}
          observationMode={observationMode}
          cameraMode={cameraMode}
          editMode={editMode}
          selectedAnimal={selectedAnimal}
          lightSources={lightSources}
          platonicPoints={platonicPoints}
          semanticGroupSize={config.semanticGroupSize}
          metrics={metrics}
          onSetCameraMode={handleSetCameraMode}
          onResetCamera={() => rendererRef.current?.resetCamera()}
          onToggleEditMode={handleToggleEditMode}
          onSetObservationMode={handleSetObservationMode}
          onResumeVisualRendering={() => handleSetExecutionMode('adaptive')}
          onNotify={showToast}
        />

        {/* Right Animal Inspector Panel */}
        {rightOpen && (
          <div className="absolute inset-y-0 right-0 z-30 xl:static xl:z-auto h-full shadow-2xl xl:shadow-none">
            <RightInspectorPanel
              animal={selectedAnimal}
              totalPopulation={metrics?.totalPopulation ?? config.population}
              observationMode={observationMode}
              onSelectAnimal={(id) => clientRef.current?.selectAnimal(id)}
              onSetObservationMode={handleSetObservationMode}
              onCompareAnimal={(id) => {
                setCompareAnimalId(id);
                setResearchLabTab('atlas');
                setResearchLabOpen(true);
              }}
            />
          </div>
        )}

        {/* Non-blocking Laboratory Toast */}
        {toast && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-40 bg-[#182032] border border-cyan-500/45 text-slate-100 px-4 py-2 rounded text-xs font-mono shadow-xl max-w-md text-center">
            {toast}
          </div>
        )}
      </div>

      {/* Bottom Live Measured Metrics Strip */}
      <BottomMetricsPanel
        metrics={metrics}
        measuredFps={measuredFps}
        ipcLatencyMs={ipcLatencyMs}
        memoryUsedMB={memoryUsedMB}
        auditEntries={auditEntries}
        telemetryRecording={telemetryRecording}
        telemetrySampleCount={telemetrySampleCount}
        onToggleTelemetryRecording={handleToggleTelemetryRecording}
        onExportTelemetryCsv={handleExportTelemetryCsv}
        onExportTelemetryJson={handleExportTelemetryJson}
        onClearTelemetry={handleClearTelemetry}
      />

      {/* Modals */}
      <UniverseModal
        mode={universeModalMode}
        currentConfig={config}
        savedList={savedList}
        statusMessage={modalStatus}
        onClose={() => setUniverseModalMode(null)}
        onCreateUniverse={handleApplyNewConfig}
        onRefreshList={refreshSavedList}
        onLoadLocal={handleLoadLocal}
        onDeleteLocal={handleDeleteLocal}
        onExportCurrentFile={handleExportCurrentFile}
        onImportFile={handleImportFile}
      />

      <BenchmarkModal
        open={benchmarkOpen}
        capabilities={capabilities}
        measureRenderFrame={() => rendererRef.current?.measureSingleRenderMs() ?? null}
        measureWorkerPingMs={() => clientRef.current?.getMeasuredIpcLatencyMs() ?? 0}
        onClose={() => setBenchmarkOpen(false)}
      />

      <ResearchLabModal
        open={researchLabOpen}
        initialTab={researchLabTab}
        initialCompareAnimalId={compareAnimalId}
        currentConfig={config}
        capabilities={capabilities}
        checkpoints={checkpoints}
        lineageSummary={lineageSummary}
        currentTick={metrics?.tick ?? 0}
        checkpointInterval={checkpointInterval}
        trajectoryRecording={trajectoryRecording}
        trajectoryFrames={trajectoryFrames}
        onToggleTrajectoryRecording={handleToggleTrajectoryRecording}
        onClearTrajectory={handleClearTrajectory}
        getTelemetryCsv={() => telemetryRecorderRef.current.exportCsv()}
        onClose={() => setResearchLabOpen(false)}
        onLoadProtocol={handleLoadProtocol}
        onRequestLivePayload={handleRequestLivePayload}
        onRequestCheckpointPayload={handleRequestCheckpointPayload}
        onRecordCheckpoint={handleRecordCheckpoint}
        onRestoreCheckpoint={handleRestoreCheckpoint}
        onToggleCheckpointPin={handleToggleCheckpointPin}
        onSetCheckpointInterval={handleSetCheckpointInterval}
        onInspectAnimal={(animalId) => {
          clientRef.current?.selectAnimal(animalId);
          setRightOpen(true);
        }}
      />
    </div>
  );
}
