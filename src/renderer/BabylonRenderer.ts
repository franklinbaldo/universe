import {
  ArcRotateCamera,
  Color3,
  Color4,
  Engine,
  HemisphericLight,
  LinesMesh,
  Matrix,
  Mesh,
  MeshBuilder,
  Plane,
  PointLight,
  PositionGizmo,
  Scene,
  StandardMaterial,
  UniversalCamera,
  UtilityLayerRenderer,
  Vector3,
  WebGPUEngine,
  type AbstractEngine,
} from '@babylonjs/core';
import type {
  AdaptationState,
  IBayesianAnimalState,
  IBitStreamState,
  ObservationMode,
  ObstacleDef,
  PhysicalLightSource,
  RenderFramePacket,
  SliceConfig,
  StreamVisualizationMode,
  UniverseConfig,
  Vec3,
} from '../contracts/scientificContracts';
import { aggregateDistantAnimals } from './SpatialAggregator';

export interface RendererInitResult {
  backend: 'webgpu' | 'webgl2' | 'webgl1';
  description: string;
}

/**
 * Decoupled Babylon.js 3D Laboratory Renderer (Phase 2).
 *
 * Strictly consumes read-only snapshots & transferable Float32Array packets
 * from the Simulation Worker. Never mutates scientific state and never supplies
 * Babylon.js visual illumination as sensory input to Bayesian animals.
 */
export class BabylonRenderer {
  private canvas: HTMLCanvasElement;
  private engine: AbstractEngine | null = null;
  private scene: Scene | null = null;
  private orbitCamera: ArcRotateCamera | null = null;
  private freeCamera: UniversalCamera | null = null;
  private activeCameraMode: 'orbit' | 'free' = 'orbit';
  private observationMode: ObservationMode = 'universe';
  private headlessPaused = false;

  // Scene object groups
  private chamberLines: LinesMesh | null = null;
  private voxelGridLines: LinesMesh | null = null;
  private sliceGuideMesh: Mesh | null = null;
  private obstacleMeshes: Mesh[] = [];
  private lightMeshes: Mesh[] = [];
  private streamMeshes: Array<Mesh | LinesMesh> = [];
  private opticalRayMeshes: LinesMesh[] = [];
  private commLineMeshes: LinesMesh[] = [];
  private localClockMeshes: LinesMesh[] = [];
  private energyFieldMeshes: Mesh[] = [];
  private sphericalWaveMeshes: Mesh[] = [];
  private circularWaveMeshes: LinesMesh[] = [];
  private vortexMeshes: LinesMesh[] = [];
  private concentricBubbleMeshes: LinesMesh[] = [];

  // Thin-instanced animal & Step-4 distant cluster representations
  private animalPrototype: Mesh | null = null;
  private clusterPrototype: Mesh | null = null;
  private selectionRing: Mesh | null = null;
  private latestAnimalBuffer: Float32Array = new Float32Array(0);
  private latestAnimalCount = 0;
  private selectedAnimalId: number | null = null;
  private selectedAnimalPos = new Vector3(0, 0, 0);

  // Materials
  private obstacleOpaqueMat: StandardMaterial | null = null;
  private obstacleTranslucentMat: StandardMaterial | null = null;
  private lightMat: StandardMaterial | null = null;
  private animalMat: StandardMaterial | null = null;
  private clusterMat: StandardMaterial | null = null;
  private selectionMat: StandardMaterial | null = null;
  private sliceMat: StandardMaterial | null = null;

  // Visual state
  private universeConfig: UniverseConfig | null = null;
  private lightSources: PhysicalLightSource[] = [];
  private streamMode: StreamVisualizationMode = 'probabilistic-geometry';
  private showVoxels = false;
  private showCommLinks = true;
  private showLocalClocks = false;
  private showEnergyField = false;
  private showSphericalWaves = true;
  private showCircularWaves = false;
  private showVortices = false;
  private showConcentricBubbles = false;
  private sliceConfig: SliceConfig = { enabled: false, axis: 'y', position: 0 };
  private adaptation: AdaptationState | null = null;

  // Phase 10: Interactive 3D Gizmo Environment Editor
  private editMode = false;
  private utilityLayer: UtilityLayerRenderer | null = null;
  private positionGizmo: PositionGizmo | null = null;
  private attachedEditMeta: { kind: 'obstacle' | 'light'; id: string } | null = null;
  private lastWorldKey: string | null = null;

  // Measured FPS & frame timing
  private lastRenderTimeMs = 0;
  private measuredFps = 0;
  private lastFrameTimestamp = performance.now();
  private onAnimalPicked?: (animalId: number) => void;
  private onContextLost?: (lost: boolean) => void;
  private onObstacleMoved?: (id: string, pos: Vec3) => void;
  private onLightMoved?: (id: string, pos: Vec3) => void;
  private resizeHandler: () => void;
  private contextLostHandler: (e: Event) => void;
  private contextRestoredHandler: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: {
      onAnimalPicked?: (animalId: number) => void;
      onContextLost?: (lost: boolean) => void;
      onObstacleMoved?: (id: string, pos: Vec3) => void;
      onLightMoved?: (id: string, pos: Vec3) => void;
    }
  ) {
    this.canvas = canvas;
    this.onAnimalPicked = callbacks.onAnimalPicked;
    this.onContextLost = callbacks.onContextLost;
    this.onObstacleMoved = callbacks.onObstacleMoved;
    this.onLightMoved = callbacks.onLightMoved;

    this.resizeHandler = () => {
      this.engine?.resize();
    };
    this.contextLostHandler = (e: Event) => {
      e.preventDefault();
      this.onContextLost?.(true);
    };
    this.contextRestoredHandler = () => {
      this.onContextLost?.(false);
    };
  }

  async init(): Promise<RendererInitResult> {
    let backend: RendererInitResult['backend'] = 'webgl2';

    if (await WebGPUEngine.IsSupportedAsync) {
      try {
        const wgpu = new WebGPUEngine(this.canvas, {
          antialias: true,
          adaptToDeviceRatio: true,
        });
        await wgpu.initAsync();
        this.engine = wgpu;
        backend = 'webgpu';
      } catch {
        this.engine = null;
      }
    }

    if (!this.engine) {
      const glEngine = new Engine(this.canvas, true, {
        antialias: true,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
      });
      this.engine = glEngine;
      backend = glEngine.webGLVersion >= 2 ? 'webgl2' : 'webgl1';
    }

    this.canvas.addEventListener('webglcontextlost', this.contextLostHandler);
    this.canvas.addEventListener('webglcontextrestored', this.contextRestoredHandler);
    window.addEventListener('resize', this.resizeHandler);

    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.027, 0.035, 0.055, 1.0);
    this.scene.ambientColor = new Color3(0.14, 0.17, 0.22);

    // Visual-only laboratory lighting (strictly decoupled from SpectralOpticsEngine)
    const hemi = new HemisphericLight('lab-hemi', new Vector3(0.2, 1, 0.3), this.scene);
    hemi.intensity = 0.72;
    hemi.groundColor = new Color3(0.06, 0.09, 0.14);

    const key = new PointLight('lab-key', new Vector3(26, 28, -24), this.scene);
    key.intensity = 0.55;
    key.diffuse = new Color3(0.82, 0.91, 1.0);

    this.orbitCamera = new ArcRotateCamera(
      'orbit-cam',
      -Math.PI * 0.28,
      Math.PI * 0.36,
      58,
      Vector3.Zero(),
      this.scene
    );
    this.orbitCamera.attachControl(this.canvas, true);
    this.orbitCamera.wheelPrecision = 14;
    this.orbitCamera.minZ = 0.2;
    this.orbitCamera.maxZ = 500;
    this.orbitCamera.lowerRadiusLimit = 3;
    this.orbitCamera.upperRadiusLimit = 180;

    this.freeCamera = new UniversalCamera('free-cam', new Vector3(0, 14, -46), this.scene);
    this.freeCamera.setTarget(Vector3.Zero());
    this.freeCamera.speed = 0.7;
    this.freeCamera.keysUp = [87, 38];
    this.freeCamera.keysDown = [83, 40];
    this.freeCamera.keysLeft = [65, 37];
    this.freeCamera.keysRight = [68, 39];
    this.freeCamera.minZ = 0.2;
    this.freeCamera.maxZ = 500;

    this.scene.activeCamera = this.orbitCamera;

    this.obstacleOpaqueMat = new StandardMaterial('obstacle-opaque-mat', this.scene);
    this.obstacleOpaqueMat.diffuseColor = new Color3(0.15, 0.2, 0.28);
    this.obstacleOpaqueMat.specularColor = new Color3(0.08, 0.12, 0.16);
    this.obstacleOpaqueMat.alpha = 0.9;

    this.obstacleTranslucentMat = new StandardMaterial('obstacle-translucent-mat', this.scene);
    this.obstacleTranslucentMat.diffuseColor = new Color3(0.12, 0.36, 0.46);
    this.obstacleTranslucentMat.emissiveColor = new Color3(0.03, 0.1, 0.14);
    this.obstacleTranslucentMat.alpha = 0.38;

    this.lightMat = new StandardMaterial('light-mat', this.scene);
    this.lightMat.emissiveColor = new Color3(0.96, 0.62, 0.04);
    this.lightMat.diffuseColor = new Color3(0.96, 0.62, 0.04);

    this.animalMat = new StandardMaterial('animal-mat', this.scene);
    this.animalMat.diffuseColor = new Color3(1, 1, 1);
    this.animalMat.emissiveColor = new Color3(0.08, 0.14, 0.18);
    this.animalMat.specularColor = new Color3(0.25, 0.35, 0.42);

    this.clusterMat = new StandardMaterial('cluster-mat', this.scene);
    this.clusterMat.diffuseColor = new Color3(0.9, 0.95, 1.0);
    this.clusterMat.emissiveColor = new Color3(0.08, 0.25, 0.34);
    this.clusterMat.alpha = 0.72;
    this.clusterMat.wireframe = true;

    this.selectionMat = new StandardMaterial('selection-mat', this.scene);
    this.selectionMat.emissiveColor = new Color3(0.02, 0.71, 0.83);
    this.selectionMat.wireframe = true;

    this.sliceMat = new StandardMaterial('slice-mat', this.scene);
    this.sliceMat.emissiveColor = new Color3(0.02, 0.71, 0.83);
    this.sliceMat.alpha = 0.14;
    this.sliceMat.backFaceCulling = false;

    this.animalPrototype = MeshBuilder.CreateSphere(
      'animal-proto',
      { diameter: 0.96, segments: 10 },
      this.scene
    );
    this.animalPrototype.material = this.animalMat;
    this.animalPrototype.isPickable = false;
    this.animalPrototype.thinInstanceEnablePicking = false;

    this.clusterPrototype = MeshBuilder.CreatePolyhedron(
      'cluster-proto',
      { type: 1, size: 0.9 },
      this.scene
    );
    this.clusterPrototype.material = this.clusterMat;
    this.clusterPrototype.isPickable = false;
    this.clusterPrototype.setEnabled(false);

    this.selectionRing = MeshBuilder.CreateSphere(
      'selection-ring',
      { diameter: 1.65, segments: 12 },
      this.scene
    );
    this.selectionRing.material = this.selectionMat;
    this.selectionRing.isPickable = false;
    this.selectionRing.setEnabled(false);

    // Phase 10: UtilityLayer & PositionGizmo for live 3D obstacle/light editing
    this.utilityLayer = new UtilityLayerRenderer(this.scene);
    this.positionGizmo = new PositionGizmo(this.utilityLayer);
    this.positionGizmo.scaleRatio = 1.15;
    this.positionGizmo.updateGizmoRotationToMatchAttachedMesh = false;
    this.positionGizmo.onDragEndObservable.add(() => {
      const attached = this.positionGizmo?.attachedMesh;
      if (!attached || !this.attachedEditMeta) return;
      const dim = this.universeConfig?.dimensions;
      if (dim) {
        const hx = dim.width * 0.5 - 1.0;
        const hy = dim.height * 0.5 - 1.0;
        const hz = dim.depth * 0.5 - 1.0;
        attached.position.x = Math.max(-hx, Math.min(hx, attached.position.x));
        attached.position.y = Math.max(-hy, Math.min(hy, attached.position.y));
        attached.position.z = Math.max(-hz, Math.min(hz, attached.position.z));
      }
      const nextPos: Vec3 = {
        x: Number(attached.position.x.toFixed(2)),
        y: Number(attached.position.y.toFixed(2)),
        z: Number(attached.position.z.toFixed(2)),
      };
      if (this.attachedEditMeta.kind === 'obstacle') {
        this.onObstacleMoved?.(this.attachedEditMeta.id, nextPos);
      } else {
        this.onLightMoved?.(this.attachedEditMeta.id, nextPos);
      }
    });

    this.scene.onPointerDown = () => {
      if (this.editMode && this.scene) {
        const pick = this.scene.pick(
          this.scene.pointerX,
          this.scene.pointerY,
          (mesh) => Boolean(mesh.metadata?.editKind)
        );
        if (pick?.hit && pick.pickedMesh?.metadata?.editKind) {
          const meta = pick.pickedMesh.metadata as { editKind: 'obstacle' | 'light'; id: string };
          this.attachedEditMeta = { kind: meta.editKind, id: meta.id };
          if (this.positionGizmo) {
            this.positionGizmo.attachedMesh = pick.pickedMesh;
          }
          return;
        }
        // Clicked empty space while in edit mode -> detach gizmo before checking animal pick
        if (this.positionGizmo) {
          this.positionGizmo.attachedMesh = null;
        }
        this.attachedEditMeta = null;
      }
      this.pickNearestAnimalAtPointer();
    };

    this.startRenderLoop();

    return {
      backend,
      description: this.engine.description || backend.toUpperCase(),
    };
  }

  setEditMode(enabled: boolean): void {
    this.editMode = enabled;
    for (let i = 0; i < this.obstacleMeshes.length; i++) {
      this.obstacleMeshes[i].isPickable = enabled;
    }
    for (let i = 0; i < this.lightMeshes.length; i++) {
      this.lightMeshes[i].isPickable = enabled;
    }
    if (!enabled) {
      if (this.positionGizmo) {
        this.positionGizmo.attachedMesh = null;
      }
      this.attachedEditMeta = null;
    }
  }

  private startRenderLoop(): void {
    if (!this.engine || !this.scene) return;
    this.engine.runRenderLoop(() => {
      if (this.headlessPaused || !this.scene || !this.engine) return;

      const capFps = this.adaptation?.renderFpsCap ?? 60;
      const now = performance.now();
      const minInterval = capFps > 0 ? 1000 / capFps : 0;
      if (minInterval > 0 && now - this.lastFrameTimestamp < minInterval - 1.5) {
        return;
      }

      if (
        (this.observationMode === 'animal' || this.observationMode === 'sensory') &&
        this.orbitCamera &&
        this.selectedAnimalId !== null &&
        this.activeCameraMode === 'orbit'
      ) {
        this.orbitCamera.target = Vector3.Lerp(this.orbitCamera.target, this.selectedAnimalPos, 0.14);
      }

      const r0 = performance.now();
      this.scene.render();
      this.lastRenderTimeMs = performance.now() - r0;

      const delta = now - this.lastFrameTimestamp;
      if (delta > 0) {
        const instFps = 1000 / delta;
        this.measuredFps = this.measuredFps === 0 ? instFps : this.measuredFps * 0.85 + instFps * 0.15;
      }
      this.lastFrameTimestamp = now;
    });
  }

  setHeadlessPaused(paused: boolean): void {
    this.headlessPaused = paused;
    if (!this.engine) return;
    if (paused) {
      this.engine.stopRenderLoop();
      this.measuredFps = 0;
    } else {
      this.lastFrameTimestamp = performance.now();
      this.startRenderLoop();
    }
  }

  measureSingleRenderMs(): number | null {
    if (!this.scene || this.headlessPaused) return null;
    const t0 = performance.now();
    this.scene.render();
    return performance.now() - t0;
  }

  getMeasuredFps(): number {
    return this.headlessPaused ? 0 : this.measuredFps;
  }

  setCameraMode(mode: 'orbit' | 'free'): void {
    if (!this.scene || !this.orbitCamera || !this.freeCamera) return;
    if (this.activeCameraMode === mode) return;
    this.activeCameraMode = mode;

    this.orbitCamera.detachControl();
    this.freeCamera.detachControl();

    if (mode === 'free') {
      this.freeCamera.position.copyFrom(this.orbitCamera.position);
      this.freeCamera.setTarget(this.orbitCamera.target);
      this.scene.activeCamera = this.freeCamera;
      this.freeCamera.attachControl(this.canvas, true);
    } else {
      this.orbitCamera.setPosition(this.freeCamera.position);
      this.scene.activeCamera = this.orbitCamera;
      this.orbitCamera.attachControl(this.canvas, true);
    }
  }

  resetCamera(): void {
    if (!this.orbitCamera) return;
    this.setCameraMode('orbit');
    this.orbitCamera.target = Vector3.Zero();
    const dim = this.universeConfig?.dimensions;
    const span = dim ? Math.max(dim.width, dim.height, dim.depth) : 36;
    this.orbitCamera.radius = span * 1.55;
    this.orbitCamera.alpha = -Math.PI * 0.28;
    this.orbitCamera.beta = Math.PI * 0.36;
  }

  setObservationMode(mode: ObservationMode): void {
    this.observationMode = mode;
    if (mode === 'universe' && this.orbitCamera) {
      this.orbitCamera.target = Vector3.Zero();
    } else if (mode === 'animal' && this.orbitCamera && this.selectedAnimalId !== null) {
      this.setCameraMode('orbit');
      this.orbitCamera.radius = Math.min(this.orbitCamera.radius, 12);
    } else if (mode === 'sensory' && this.orbitCamera && this.selectedAnimalId !== null) {
      this.setCameraMode('orbit');
      this.orbitCamera.radius = Math.min(this.orbitCamera.radius, 18);
    }
  }

  setStreamVisualizationMode(mode: StreamVisualizationMode): void {
    this.streamMode = mode;
  }

  setVoxelGridVisible(visible: boolean): void {
    this.showVoxels = visible;
    if (this.voxelGridLines) {
      this.voxelGridLines.setEnabled(visible);
    }
  }

  setFieldOverlays(opts: {
    commLinks: boolean;
    localClocks: boolean;
    energyField: boolean;
    sphericalWaves: boolean;
    circularWaves: boolean;
    vortices: boolean;
    concentricBubbles: boolean;
  }): void {
    this.showCommLinks = opts.commLinks;
    this.showLocalClocks = opts.localClocks;
    this.showEnergyField = opts.energyField;
    this.showSphericalWaves = opts.sphericalWaves;
    this.showCircularWaves = opts.circularWaves;
    this.showVortices = opts.vortices;
    this.showConcentricBubbles = opts.concentricBubbles;

    if (!this.showCommLinks) this.clearMeshes(this.commLineMeshes);
    if (!this.showLocalClocks) this.clearMeshes(this.localClockMeshes);
    if (!this.showEnergyField) this.clearMeshes(this.energyFieldMeshes);
    if (!this.showSphericalWaves) this.clearMeshes(this.sphericalWaveMeshes);
    if (!this.showCircularWaves) this.clearMeshes(this.circularWaveMeshes);
    if (!this.showVortices) this.clearMeshes(this.vortexMeshes);
    if (!this.showConcentricBubbles) this.clearMeshes(this.concentricBubbleMeshes);
  }

  setSliceConfig(slice: SliceConfig): void {
    this.sliceConfig = { ...slice };
    if (!this.scene || !this.universeConfig) return;

    if (!slice.enabled) {
      this.scene.clipPlane = null;
      if (this.sliceGuideMesh) this.sliceGuideMesh.setEnabled(false);
      return;
    }

    const { width, height, depth } = this.universeConfig.dimensions;
    const half =
      slice.axis === 'x' ? width * 0.5 : slice.axis === 'y' ? height * 0.5 : depth * 0.5;
    const coord = slice.position * half;

    if (slice.axis === 'x') {
      this.scene.clipPlane = new Plane(1, 0, 0, -coord);
    } else if (slice.axis === 'y') {
      this.scene.clipPlane = new Plane(0, 1, 0, -coord);
    } else {
      this.scene.clipPlane = new Plane(0, 0, 1, -coord);
    }

    this.rebuildSliceGuide(width, height, depth, slice.axis, coord);
  }

  applyAdaptation(state: AdaptationState): void {
    this.adaptation = state;
    if (!this.engine) return;
    const scale =
      state.visualQuality === 'high' ? 1.0 : state.visualQuality === 'medium' ? 1.25 : 1.75;
    this.engine.setHardwareScalingLevel(scale);
  }

  loadWorldGeometry(
    config: UniverseConfig,
    obstacles: ObstacleDef[],
    lightSources: PhysicalLightSource[]
  ): void {
    if (!this.scene) return;
    this.universeConfig = config;
    this.lightSources = lightSources;

    this.chamberLines?.dispose();
    this.voxelGridLines?.dispose();
    this.clearMeshes(this.obstacleMeshes);
    this.clearMeshes(this.lightMeshes);

    const { width, height, depth, voxelResolution } = config.dimensions;
    const hx = width * 0.5;
    const hy = height * 0.5;
    const hz = depth * 0.5;

    const edgeLines: Vector3[][] = [
      [new Vector3(-hx, -hy, -hz), new Vector3(hx, -hy, -hz)],
      [new Vector3(hx, -hy, -hz), new Vector3(hx, -hy, hz)],
      [new Vector3(hx, -hy, hz), new Vector3(-hx, -hy, hz)],
      [new Vector3(-hx, -hy, hz), new Vector3(-hx, -hy, -hz)],
      [new Vector3(-hx, hy, -hz), new Vector3(hx, hy, -hz)],
      [new Vector3(hx, hy, -hz), new Vector3(hx, hy, hz)],
      [new Vector3(hx, hy, hz), new Vector3(-hx, hy, hz)],
      [new Vector3(-hx, hy, hz), new Vector3(-hx, hy, -hz)],
      [new Vector3(-hx, -hy, -hz), new Vector3(-hx, hy, -hz)],
      [new Vector3(hx, -hy, -hz), new Vector3(hx, hy, -hz)],
      [new Vector3(hx, -hy, hz), new Vector3(hx, hy, hz)],
      [new Vector3(-hx, -hy, hz), new Vector3(-hx, hy, hz)],
    ];

    const step = Math.max(4, Math.round(width / 8));
    for (let x = -hx + step; x < hx; x += step) {
      edgeLines.push([new Vector3(x, -hy, -hz), new Vector3(x, -hy, hz)]);
    }
    for (let z = -hz + step; z < hz; z += step) {
      edgeLines.push([new Vector3(-hx, -hy, z), new Vector3(hx, -hy, z)]);
    }

    this.chamberLines = MeshBuilder.CreateLineSystem(
      'chamber-bounds',
      { lines: edgeLines },
      this.scene
    );
    this.chamberLines.color = new Color3(0.18, 0.28, 0.4);
    this.chamberLines.isPickable = false;

    const vLines: Vector3[][] = [];
    const res = Math.max(2, Math.min(10, voxelResolution));
    const dx = width / res;
    const dy = height / res;
    const dz = depth / res;
    for (let iy = 1; iy < res; iy++) {
      const y = -hy + iy * dy;
      for (let iz = 0; iz <= res; iz += 2) {
        const z = -hz + iz * dz;
        vLines.push([new Vector3(-hx, y, z), new Vector3(hx, y, z)]);
      }
      for (let ix = 0; ix <= res; ix += 2) {
        const x = -hx + ix * dx;
        vLines.push([new Vector3(x, y, -hz), new Vector3(x, y, hz)]);
      }
    }
    this.voxelGridLines = MeshBuilder.CreateLineSystem('voxel-lattice', { lines: vLines }, this.scene);
    this.voxelGridLines.color = new Color3(0.08, 0.34, 0.42);
    this.voxelGridLines.alpha = 0.35;
    this.voxelGridLines.setEnabled(this.showVoxels);
    this.voxelGridLines.isPickable = false;

    // Physical Obstacles: visually distinguish translucent optical attenuators (< 0.95) from opaque blockers
    for (const obs of obstacles) {
      const box = MeshBuilder.CreateBox(
        obs.id,
        {
          width: obs.halfExtents.x * 2,
          height: obs.halfExtents.y * 2,
          depth: obs.halfExtents.z * 2,
        },
        this.scene
      );
      box.position.set(obs.position.x, obs.position.y, obs.position.z);
      const isTranslucent = obs.opticalOpacity < 0.95;
      box.material = isTranslucent ? this.obstacleTranslucentMat : this.obstacleOpaqueMat;
      box.enableEdgesRendering();
      box.edgesWidth = 1.6;
      box.edgesColor = isTranslucent
        ? new Color4(0.06, 0.72, 0.85, 0.8)
        : new Color4(0.32, 0.44, 0.58, 0.7);
      box.metadata = { editKind: 'obstacle', id: obs.id };
      box.isPickable = this.editMode;
      this.obstacleMeshes.push(box);
    }

    for (const src of lightSources) {
      const orb = MeshBuilder.CreateIcoSphere(src.id, { radius: 0.72, subdivisions: 2 }, this.scene);
      orb.position.set(src.position.x, src.position.y, src.position.z);
      orb.material = this.lightMat;
      orb.metadata = { editKind: 'light', id: src.id };
      orb.isPickable = this.editMode;
      this.lightMeshes.push(orb);
    }

    // Re-attach 3D PositionGizmo if the previously selected editable mesh still exists
    if (this.positionGizmo) {
      if (this.editMode && this.attachedEditMeta) {
        const targetPool =
          this.attachedEditMeta.kind === 'obstacle' ? this.obstacleMeshes : this.lightMeshes;
        const matched = targetPool.find((m) => m.metadata?.id === this.attachedEditMeta?.id) ?? null;
        this.positionGizmo.attachedMesh = matched;
        if (!matched) this.attachedEditMeta = null;
      } else {
        this.positionGizmo.attachedMesh = null;
      }
    }

    this.setSliceConfig(this.sliceConfig);

    const worldKey = `${config.id}:${width}x${height}x${depth}`;
    if (this.lastWorldKey !== worldKey) {
      this.lastWorldKey = worldKey;
      this.resetCamera();
    }
  }

  applyFrame(frame: RenderFramePacket): void {
    if (!this.scene || !this.animalPrototype || this.headlessPaused) return;

    this.latestAnimalBuffer = frame.animalBuffer;
    this.latestAnimalCount = frame.animalCount;
    this.selectedAnimalId = frame.selectedAnimal?.id ?? null;

    const count = frame.animalCount;
    if (count > 0) {
      const camPos = this.scene.activeCamera?.position ?? Vector3.Zero();
      const useAggregation = Boolean(this.adaptation?.distantAggregationActive && count > 300);
      const agg = aggregateDistantAnimals(frame.animalBuffer, count, camPos, {
        enabled: useAggregation,
        nearRadius: 28,
        maxDirectDraw: 360,
        clusterCellSize: 7.5,
        selectedAnimalId: this.selectedAnimalId,
      });

      const tmpMatrix = Matrix.Identity();

      // 1. Direct individual Thin Instances (near camera or full population when unaggregated)
      if (agg.directIndices.length > 0) {
        const matrices = new Float32Array(agg.directIndices.length * 16);
        const colors = new Float32Array(agg.directIndices.length * 4);

        for (let outIdx = 0; outIdx < agg.directIndices.length; outIdx++) {
          const i = agg.directIndices[outIdx];
          const base = i * 8;
          const id = frame.animalBuffer[base + 0];
          const x = frame.animalBuffer[base + 1];
          const y = frame.animalBuffer[base + 2];
          const z = frame.animalBuffer[base + 3];
          const energyRatio = frame.animalBuffer[base + 4];
          const predQ = frame.animalBuffer[base + 5];
          const alive = frame.animalBuffer[base + 6] > 0.5;
          const clockPhase = frame.animalBuffer[base + 7];

          const scale = alive ? 0.72 + Math.min(0.65, energyRatio * 0.35) : 0.45;
          Matrix.ScalingToRef(scale, scale, scale, tmpMatrix);
          tmpMatrix.setTranslationFromFloats(x, y, z);
          tmpMatrix.copyToArray(matrices, outIdx * 16);

          if (!alive) {
            colors[outIdx * 4 + 0] = 0.25;
            colors[outIdx * 4 + 1] = 0.29;
            colors[outIdx * 4 + 2] = 0.36;
            colors[outIdx * 4 + 3] = 0.55;
          } else if (id === this.selectedAnimalId) {
            colors[outIdx * 4 + 0] = 0.04;
            colors[outIdx * 4 + 1] = 0.85;
            colors[outIdx * 4 + 2] = 0.96;
            colors[outIdx * 4 + 3] = 1.0;
          } else {
            colors[outIdx * 4 + 0] = 0.12 + (1 - predQ) * 0.72;
            colors[outIdx * 4 + 1] = 0.42 + predQ * 0.44;
            colors[outIdx * 4 + 2] = 0.55 + clockPhase * 0.38;
            colors[outIdx * 4 + 3] = 1.0;
          }

          if (id === this.selectedAnimalId) {
            this.selectedAnimalPos.set(x, y, z);
          }
        }

        this.animalPrototype.setEnabled(true);
        this.animalPrototype.thinInstanceSetBuffer('matrix', matrices, 16, false);
        this.animalPrototype.thinInstanceSetBuffer('color', colors, 4, false);
        this.animalPrototype.thinInstanceCount = agg.directIndices.length;
      } else {
        this.animalPrototype.setEnabled(false);
      }

      // 2. Step-4 Distant Visual Cluster Proxies (zero animals dropped)
      if (this.clusterPrototype && agg.clusters.length > 0) {
        const cMatrices = new Float32Array(agg.clusters.length * 16);
        const cColors = new Float32Array(agg.clusters.length * 4);

        for (let c = 0; c < agg.clusters.length; c++) {
          const cl = agg.clusters[c];
          const scale = Math.min(3.2, 0.95 + Math.cbrt(cl.count) * 0.65);
          Matrix.ScalingToRef(scale, scale, scale, tmpMatrix);
          tmpMatrix.setTranslationFromFloats(cl.center.x, cl.center.y, cl.center.z);
          tmpMatrix.copyToArray(cMatrices, c * 16);

          cColors[c * 4 + 0] = 0.15 + (1 - cl.meanPredictiveQuality) * 0.7;
          cColors[c * 4 + 1] = 0.55 + cl.meanPredictiveQuality * 0.35;
          cColors[c * 4 + 2] = 0.85;
          cColors[c * 4 + 3] = 0.85;
        }

        this.clusterPrototype.setEnabled(true);
        this.clusterPrototype.thinInstanceSetBuffer('matrix', cMatrices, 16, false);
        this.clusterPrototype.thinInstanceSetBuffer('color', cColors, 4, false);
        this.clusterPrototype.thinInstanceCount = agg.clusters.length;
      } else if (this.clusterPrototype) {
        this.clusterPrototype.setEnabled(false);
      }
    } else {
      this.animalPrototype.setEnabled(false);
      this.clusterPrototype?.setEnabled(false);
    }

    if (this.selectionRing && frame.selectedAnimal) {
      const p = frame.selectedAnimal.position;
      this.selectedAnimalPos.set(p.x, p.y, p.z);
      this.selectionRing.position.set(p.x, p.y, p.z);
      this.selectionRing.setEnabled(true);
    } else if (this.selectionRing) {
      this.selectionRing.setEnabled(false);
    }

    this.renderBitStreams(frame.streams);
    this.renderSensoryOpticalRays(frame.selectedAnimal);
    this.renderFieldOverlays(frame);
  }

  private renderBitStreams(streams: IBitStreamState[]): void {
    if (!this.scene || !this.universeConfig) return;
    this.clearMeshes(this.streamMeshes);

    const spanX = this.universeConfig.dimensions.width * 0.76;
    const mode = this.streamMode;

    for (let s = 0; s < streams.length; s++) {
      const stream = streams[s];
      const len = stream.bits.length;
      if (len === 0) continue;

      const N = Math.max(1, stream.semanticGroupSize);
      const stepCount = mode === 'grouped-segments' ? Math.ceil(len / N) : len;
      const segLen = (spanX / Math.max(1, stepCount)) * (mode === 'compact' ? 0.62 : 0.88);
      const segHeight = mode === 'compact' ? 0.14 : 0.28;

      const proto = MeshBuilder.CreateBox(
        `${stream.id}-seg`,
        { width: segLen, height: segHeight, depth: segHeight },
        this.scene
      );
      const mat = new StandardMaterial(`${stream.id}-mat`, this.scene);
      mat.diffuseColor = new Color3(1, 1, 1);
      mat.emissiveColor = new Color3(0.18, 0.22, 0.28);
      proto.material = mat;
      proto.isPickable = false;

      const matrices = new Float32Array(stepCount * 16);
      const colors = new Float32Array(stepCount * 4);
      const spinePoints: Vector3[] = [];

      let cursorX = stream.origin.x;
      let cursorY = stream.origin.y;
      const cursorZ = stream.origin.z;

      for (let i = 0; i < stepCount; i++) {
        const bitIdx = mode === 'grouped-segments' ? i * N : i;
        const bit = stream.bits[bitIdx] ?? 0;
        const condProb = stream.segmentConditionalProbs[bitIdx] ?? 0.5;
        const groupIdx = Math.min(stream.semanticGroupColors.length - 1, Math.floor(bitIdx / N));
        const semRgb = stream.semanticGroupColors[groupIdx] ?? [0.4, 0.55, 0.68];

        const tiltRad =
          mode === 'probabilistic-geometry' || mode === 'semantic-colors'
            ? (condProb - 0.5) * 1.25
            : 0;

        const mRot = Matrix.RotationZ(tiltRad);
        const cx = cursorX + segLen * 0.5;
        const mPos = Matrix.Translation(cx, cursorY, cursorZ);
        const mFinal = mRot.multiply(mPos);
        mFinal.copyToArray(matrices, i * 16);
        spinePoints.push(new Vector3(cx, cursorY, cursorZ));

        cursorX += spanX / Math.max(1, stepCount);
        if (mode === 'probabilistic-geometry' || mode === 'semantic-colors') {
          cursorY += Math.sin(tiltRad) * segLen * 0.45;
        }

        if (mode === 'semantic-colors' || mode === 'grouped-segments') {
          colors[i * 4 + 0] = semRgb[0];
          colors[i * 4 + 1] = semRgb[1];
          colors[i * 4 + 2] = semRgb[2];
          colors[i * 4 + 3] = 0.95;
        } else if (mode === 'individual-bits' || mode === 'compact') {
          if (bit === 1) {
            colors[i * 4 + 0] = 0.04;
            colors[i * 4 + 1] = 0.76;
            colors[i * 4 + 2] = 0.88;
          } else {
            colors[i * 4 + 0] = 0.24;
            colors[i * 4 + 1] = 0.31;
            colors[i * 4 + 2] = 0.42;
          }
          colors[i * 4 + 3] = 0.92;
        } else {
          colors[i * 4 + 0] = 0.1 + condProb * 0.82;
          colors[i * 4 + 1] = 0.55 + (1 - Math.abs(condProb - 0.5) * 2) * 0.25;
          colors[i * 4 + 2] = 0.9 - condProb * 0.65;
          colors[i * 4 + 3] = 0.95;
        }
      }

      proto.thinInstanceSetBuffer('matrix', matrices, 16, false);
      proto.thinInstanceSetBuffer('color', colors, 4, false);
      proto.thinInstanceCount = stepCount;
      this.streamMeshes.push(proto);

      // Conditional-probability curvature spine line
      if (
        spinePoints.length >= 2 &&
        (mode === 'probabilistic-geometry' || mode === 'semantic-colors')
      ) {
        const spine = MeshBuilder.CreateLines(`${stream.id}-spine`, { points: spinePoints }, this.scene);
        spine.color = new Color3(0.45, 0.75, 0.88);
        spine.alpha = 0.45;
        spine.isPickable = false;
        this.streamMeshes.push(spine);
      }
    }
  }

  private renderSensoryOpticalRays(selected: IBayesianAnimalState | null): void {
    if (!this.scene) return;
    this.clearMeshes(this.opticalRayMeshes);
    if (!selected) return;

    const showRays = this.observationMode === 'sensory' || this.observationMode === 'animal';
    if (!showRays) return;

    const posA = new Vector3(selected.position.x, selected.position.y, selected.position.z);

    for (const ev of selected.recentSensoryEvents) {
      const src = this.lightSources.find((l) => l.id === ev.sourceId);
      if (!src) continue;
      const posS = new Vector3(src.position.x, src.position.y, src.position.z);

      const line = MeshBuilder.CreateLines(`opt-ray-${src.id}`, { points: [posS, posA] }, this.scene);
      if (!ev.arrived) {
        line.color = new Color3(0.78, 0.22, 0.28); // Fully occluded
        line.alpha = 0.35;
      } else if (ev.transmittance < 0.95) {
        line.color = new Color3(0.06, 0.78, 0.88); // Attenuated through translucent obstacle
        line.alpha = 0.75;
      } else {
        line.color = new Color3(0.96, 0.68, 0.14); // Direct unobstructed arrival
        line.alpha = 0.92;
      }
      line.isPickable = false;
      this.opticalRayMeshes.push(line);
    }
  }

  private renderFieldOverlays(frame: RenderFramePacket): void {
    if (!this.scene) return;
    this.clearMeshes(this.commLineMeshes);
    this.clearMeshes(this.localClockMeshes);
    this.clearMeshes(this.energyFieldMeshes);
    this.clearMeshes(this.sphericalWaveMeshes);
    this.clearMeshes(this.circularWaveMeshes);
    this.clearMeshes(this.vortexMeshes);
    this.clearMeshes(this.concentricBubbleMeshes);

    // 1. Real Spatial Communication Market links (collision contacts + spatial broadcasts)
    if (this.showCommLinks && frame.activeCommSegments.length > 0) {
      const contactLines: Vector3[][] = [];
      const broadcastLines: Vector3[][] = [];

      for (let i = 0; i < frame.activeCommSegments.length; i++) {
        const seg = frame.activeCommSegments[i];
        const pts = [
          new Vector3(seg.fromPos.x, seg.fromPos.y, seg.fromPos.z),
          new Vector3(seg.toPos.x, seg.toPos.y, seg.toPos.z),
        ];
        if (seg.channel === 'collision-contact') contactLines.push(pts);
        else broadcastLines.push(pts);
      }

      if (contactLines.length > 0) {
        const sys = MeshBuilder.CreateLineSystem('comm-contact', { lines: contactLines }, this.scene);
        sys.color = new Color3(0.06, 0.85, 0.56);
        sys.isPickable = false;
        this.commLineMeshes.push(sys);
      }
      if (broadcastLines.length > 0) {
        const sys = MeshBuilder.CreateLineSystem('comm-broadcast', { lines: broadcastLines }, this.scene);
        sys.color = new Color3(0.04, 0.72, 0.88);
        sys.alpha = 0.65;
        sys.isPickable = false;
        this.commLineMeshes.push(sys);
      }
    }

    // 2. Real Local Information Clocks (machine head phase hands in 3D space)
    if (this.showLocalClocks && frame.animalCount > 0) {
      const clockHands: Vector3[][] = [];
      const cap = Math.min(80, frame.animalCount);
      for (let i = 0; i < cap; i++) {
        const b = i * 8;
        if (frame.animalBuffer[b + 6] < 0.5) continue;
        const x = frame.animalBuffer[b + 1];
        const y = frame.animalBuffer[b + 2];
        const z = frame.animalBuffer[b + 3];
        const angle = frame.animalBuffer[b + 7] * Math.PI * 2;
        clockHands.push([
          new Vector3(x, y, z),
          new Vector3(x + Math.cos(angle) * 1.15, y + 0.35, z + Math.sin(angle) * 1.15),
        ]);
      }
      if (clockHands.length > 0) {
        const sys = MeshBuilder.CreateLineSystem('local-clocks', { lines: clockHands }, this.scene);
        sys.color = new Color3(0.95, 0.72, 0.16);
        sys.alpha = 0.85;
        sys.isPickable = false;
        this.localClockMeshes.push(sys);
      }
    }

    // 3. Simulated Energy Field (SEU) density shells
    if (this.showEnergyField && frame.animalCount > 0) {
      const cap = Math.min(24, frame.animalCount);
      for (let i = 0; i < cap; i++) {
        const b = i * 8;
        const eRatio = frame.animalBuffer[b + 4];
        if (eRatio <= 0.1) continue;
        const shell = MeshBuilder.CreateSphere(
          `seu-field-${i}`,
          { diameter: 1.5 + eRatio * 1.4, segments: 6 },
          this.scene
        );
        shell.position.set(frame.animalBuffer[b + 1], frame.animalBuffer[b + 2], frame.animalBuffer[b + 3]);
        const mat = new StandardMaterial(`seu-mat-${i}`, this.scene);
        mat.emissiveColor = new Color3(0.95, 0.62, 0.08);
        mat.alpha = 0.07;
        mat.wireframe = true;
        shell.material = mat;
        shell.isPickable = false;
        this.energyFieldMeshes.push(shell);
      }
    }

    const fs = frame.fieldSnapshot;
    if (!fs) return;

    // 4. Phase 3 Spherical Information Waves (causal expanding wireframe shells)
    if (this.showSphericalWaves && fs.sphericalWaves.length > 0) {
      const cap = Math.min(12, fs.sphericalWaves.length);
      for (let i = 0; i < cap; i++) {
        const w = fs.sphericalWaves[i];
        const sphere = MeshBuilder.CreateIcoSphere(
          `sph-wave-${w.id}`,
          { radius: Math.max(0.2, w.radius), subdivisions: 2 },
          this.scene
        );
        sphere.position.set(w.origin.x, w.origin.y, w.origin.z);
        const mat = new StandardMaterial(`sph-wave-mat-${w.id}`, this.scene);
        mat.emissiveColor =
          w.sourceKind === 'surprise-pulse'
            ? new Color3(0.06, 0.78, 0.92)
            : new Color3(0.16, 0.88, 0.56);
        mat.alpha = Math.max(0.04, Math.min(0.32, w.amplitude * 0.28));
        mat.wireframe = true;
        sphere.material = mat;
        sphere.isPickable = false;
        this.sphericalWaveMeshes.push(sphere);
      }
    }

    // 5. Phase 3 Circular Stream Waves (expanding equatorial XZ rings)
    if (this.showCircularWaves && fs.circularWaves.length > 0) {
      const ringLines: Vector3[][] = [];
      const segs = 28;
      for (let i = 0; i < fs.circularWaves.length; i++) {
        const c = fs.circularWaves[i];
        const pts: Vector3[] = [];
        for (let s = 0; s <= segs; s++) {
          const theta = (s / segs) * Math.PI * 2;
          pts.push(
            new Vector3(
              c.origin.x + Math.cos(theta) * c.radius,
              c.origin.y,
              c.origin.z + Math.sin(theta) * c.radius
            )
          );
        }
        ringLines.push(pts);
      }
      if (ringLines.length > 0) {
        const sys = MeshBuilder.CreateLineSystem('circular-waves', { lines: ringLines }, this.scene);
        sys.color = new Color3(0.35, 0.82, 0.98);
        sys.alpha = 0.55;
        sys.isPickable = false;
        this.circularWaveMeshes.push(sys);
      }
    }

    // 6. Phase 3 Information Vortices (3D velocity-curl axes + helical streamlines)
    if (this.showVortices && fs.vortices.length > 0) {
      const vortexLines: Vector3[][] = [];
      for (let i = 0; i < fs.vortices.length; i++) {
        const v = fs.vortices[i];
        const c = new Vector3(v.center.x, v.center.y, v.center.z);
        const ax = new Vector3(v.axis.x, v.axis.y, v.axis.z).normalize();
        const ref = Math.abs(ax.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
        const u = Vector3.Cross(ax, ref).normalize();
        const w = Vector3.Cross(ax, u).normalize();

        // Axial curl vector
        vortexLines.push([
          c.subtract(ax.scale(v.radius * 0.8)),
          c.add(ax.scale(v.radius * 0.8)),
        ]);

        // Helical circulation loop around curl axis
        const helix: Vector3[] = [];
        const steps = 22;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const ang = t * Math.PI * 4;
          const r = v.radius * (0.45 + 0.35 * Math.sin(t * Math.PI));
          const offset = u
            .scale(Math.cos(ang) * r)
            .add(w.scale(Math.sin(ang) * r))
            .add(ax.scale((t - 0.5) * v.radius * 1.4));
          helix.push(c.add(offset));
        }
        vortexLines.push(helix);
      }
      if (vortexLines.length > 0) {
        const sys = MeshBuilder.CreateLineSystem('vortices-field', { lines: vortexLines }, this.scene);
        sys.color = new Color3(0.68, 0.45, 0.98);
        sys.alpha = 0.8;
        sys.isPickable = false;
        this.vortexMeshes.push(sys);
      }
    }

    // 7. Phase 3 Concentric Causal Horizon Bubbles (3 orthogonal great-circles per shell)
    if (this.showConcentricBubbles && fs.concentricBubbles.length > 0) {
      const horizonLines: Vector3[][] = [];
      const segs = 24;
      for (let b = 0; b < fs.concentricBubbles.length; b++) {
        const h = fs.concentricBubbles[b];
        for (let k = 0; k < h.shellCount; k++) {
          const r = h.baseRadius + (k + h.phaseOffset) * h.shellSpacing;
          const xy: Vector3[] = [];
          const xz: Vector3[] = [];
          for (let s = 0; s <= segs; s++) {
            const ang = (s / segs) * Math.PI * 2;
            const ca = Math.cos(ang) * r;
            const sa = Math.sin(ang) * r;
            xy.push(new Vector3(h.center.x + ca, h.center.y + sa, h.center.z));
            xz.push(new Vector3(h.center.x + ca, h.center.y, h.center.z + sa));
          }
          horizonLines.push(xy, xz);
        }
      }
      if (horizonLines.length > 0) {
        const sys = MeshBuilder.CreateLineSystem('concentric-horizons', { lines: horizonLines }, this.scene);
        sys.color = new Color3(0.96, 0.62, 0.08);
        sys.alpha = 0.35;
        sys.isPickable = false;
        this.concentricBubbleMeshes.push(sys);
      }
    }
  }

  private rebuildSliceGuide(
    width: number,
    height: number,
    depth: number,
    axis: 'x' | 'y' | 'z',
    coord: number
  ): void {
    if (!this.scene) return;
    this.sliceGuideMesh?.dispose();

    const w = axis === 'x' ? depth : width;
    const h = axis === 'y' ? depth : height;
    const plane = MeshBuilder.CreatePlane('slice-guide', { width: w, height: h }, this.scene);
    plane.material = this.sliceMat;
    plane.isPickable = false;

    if (axis === 'x') {
      plane.rotation.y = Math.PI * 0.5;
      plane.position.set(coord, 0, 0);
    } else if (axis === 'y') {
      plane.rotation.x = Math.PI * 0.5;
      plane.position.set(0, coord, 0);
    } else {
      plane.position.set(0, 0, coord);
    }
    this.sliceGuideMesh = plane;
  }

  private pickNearestAnimalAtPointer(): void {
    if (!this.scene || !this.onAnimalPicked || this.latestAnimalCount === 0) return;
    const ray = this.scene.createPickingRay(
      this.scene.pointerX,
      this.scene.pointerY,
      Matrix.Identity(),
      this.scene.activeCamera
    );

    let bestId: number | null = null;
    let bestRayDist = Infinity;
    const hitRadiusSq = 1.15 * 1.15;

    for (let i = 0; i < this.latestAnimalCount; i++) {
      const b = i * 8;
      const px = this.latestAnimalBuffer[b + 1];
      const py = this.latestAnimalBuffer[b + 2];
      const pz = this.latestAnimalBuffer[b + 3];

      const ox = px - ray.origin.x;
      const oy = py - ray.origin.y;
      const oz = pz - ray.origin.z;
      const t = ox * ray.direction.x + oy * ray.direction.y + oz * ray.direction.z;
      if (t <= 0) continue;

      const cx = ray.origin.x + ray.direction.x * t - px;
      const cy = ray.origin.y + ray.direction.y * t - py;
      const cz = ray.origin.z + ray.direction.z * t - pz;
      const distSq = cx * cx + cy * cy + cz * cz;

      if (distSq <= hitRadiusSq && t < bestRayDist) {
        bestRayDist = t;
        bestId = Math.round(this.latestAnimalBuffer[b + 0]);
      }
    }

    if (bestId !== null) {
      this.onAnimalPicked(bestId);
    }
  }

  private clearMeshes(arr: Array<Mesh | LinesMesh>): void {
    for (let i = 0; i < arr.length; i++) {
      arr[i].dispose();
    }
    arr.length = 0;
  }

  dispose(): void {
    window.removeEventListener('resize', this.resizeHandler);
    this.canvas.removeEventListener('webglcontextlost', this.contextLostHandler);
    this.canvas.removeEventListener('webglcontextrestored', this.contextRestoredHandler);
    this.positionGizmo?.dispose();
    this.utilityLayer?.dispose();
    this.positionGizmo = null;
    this.utilityLayer = null;
    this.engine?.stopRenderLoop();
    this.scene?.dispose();
    this.engine?.dispose();
    this.scene = null;
    this.engine = null;
  }
}
