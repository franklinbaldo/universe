# Canonical Integration Guide (`franklinbaldo/papers` → Bayesian Universe Web Lab)

This document specifies how another engineering session can connect the canonical scientific implementations from `https://github.com/franklinbaldo/papers` (which is currently private/inaccessible externally) into **Bayesian Universe Web Lab** without breaking the Web Worker boundary, Babylon.js renderer, persistence schema, or hardware adaptation system.

---

## 1. Architectural Separation Principle (Phase 1 → Phase 12)

Bayesian Universe Web Lab strictly separates **Canonical Scientific Contracts** from **Isolated Provisional Adapters**:

- **Canonical Contracts**: `src/contracts/scientificContracts.ts`
  - Defines stable data structures and engine interfaces (`IUnifiedMachineAdapter`, `IFastWorldAdapter`, `IPhysicsBackend`, `IScientificOpticsEngine`, `FieldSnapshotState`, `CheckpointSummary`, `LineageSummary`, `ParameterSweepReport`, `ExperimentProtocol`, `ScheduledIntervention`, `CounterfactualBranchReport`, `TelemetrySample`, `PopulationAnalyticsReport`, `AnimalBayesianDiff`, `CustomAnimalSpec`, `NetworkMarketReport`, `ParallelBatchResult`, `ChamberScenarioTemplate`, `ExperimentPublicationBundle`, `CanonicalConformanceReport`, `UniverseComparisonResult`, `ISnapshotEnvelope` v4).
- **Phase 12 Canonical Integration Conformance Validator** (`provenance: 'provisional-phase12'`):
  - `src/contracts/CanonicalConformanceValidator.ts` & `src/components/StudioCanonicalTab.tsx` — Runs empirical mathematical contract certification (`runCanonicalConformanceSuite`) against any drop-in `IUnifiedMachineAdapter`, `IPhysicsBackend`, `IScientificOpticsEngine`, and `EnergyLedger` (Beta posterior conservation, Gibbs KL inequality, Möbius parity flip, bit-exact deterministic physics replay, Beer-Lambert optical bounds, and zero SEU conservation residual), honestly reporting provisional vs. `canonical-papers` provenance.
- **Phase 11 Trajectory Recording Studio, WebM Capture & Reproducible Publication Bundle** (`provenance: 'provisional-phase11'`):
  - `src/experiment/TrajectoryStudio.ts` & `src/components/ViewportStage.tsx` — Compact `TrajectoryRecorder` for continuous tick-by-tick spatial scrubbing, native `HTMLCanvasElement.captureStream` + `MediaRecorder` direct 3D viewport `.webm` video recording, and one-click `buildExperimentPublicationBundle` + `exportBundleMarkdown` packaging signed v4 snapshots, protocols, Population Atlas, Network/Market analytics, and CSV telemetry into one portable publication artifact.
- **Phase 10 Interactive 3D Viewport Gizmo Editor & Chamber Scenario Templates** (`provenance: 'provisional-phase10'`):
  - `src/renderer/BabylonRenderer.ts` (`PositionGizmo` + `UtilityLayerRenderer`) & `src/simulation/Environment/ScenarioTemplates.ts` — Toggleable 3D Edit Mode allowing researchers to click and drag rigid obstacles and physical spectral light emitters along X/Y/Z directly inside the 3D scene (`MOVE_OBSTACLE`, `MOVE_LIGHT_SOURCE`) without resetting the camera, plus 4 curated deterministic Chamber Scenario Templates (`Double-Slit Optical Chamber`, `Translucent Attenuation Labyrinth`, `Dark Isolation Chamber`, `Symmetric Quad-Emitter Arena`) applied live via `APPLY_SCENARIO_TEMPLATE` with `0` SEU residual.
- **Phase 9 Parallel Multi-Worker SoA Pool & WebGPU WGSL Bayesian Compute** (`provenance: 'provisional-phase9'`):
  - `src/simulation/Compute/ParallelBayesianCompute.ts` — Genuine WGSL `@compute @workgroup_size(64)` Bayesian Beta compute shader (`WEBGPU_BAYESIAN_BETA_WGSL`), `WebGPUBayesianAccelerator` with honest non-WebGPU fallback, and `ParallelBayesianPartitioner` partitioning SoA Beta batches across WASM linear-memory slices (with `SharedArrayBuffer` + `Atomics` coordination when `crossOriginIsolated`) verified for exact float32 parity.
- **Phase 8 Communication Network, Information Market & Custom Specimen Synthesizer** (`provenance: 'provisional-phase8'`):
  - `src/experiment/NetworkMarketAnalyzer.ts` & `src/components/NetworkMarketTab.tsx` — Reconstructs inter-animal communication graphs (density, degree, connected components, clustering coefficient, contact vs broadcast channels, top hubs, spatial XZ graph SVG) and aggregates internal organ market flows (VWAP clearing price, organ-pair volume matrix) with Edge CSV / JSON / Markdown exports.
  - `SimulationKernel.spawnCustomAnimal(spec)` + `SPAWN_CUSTOM_ANIMAL` worker command — Mid-run synthesis of custom 1–3 machine Bayesian specimens with configurable tape topology (`linear`/`circular`/`mobius`), Beta prior bias/strength, and strict `0` SEU conservation residual (`zero-sum` donor transfer or `audited-injection`).
- **Phase 7 Population Analytics, SharedPlatonicSpaces Atlas & Animal Bayesian Diff** (`provenance: 'provisional-phase7'`):
  - `src/experiment/PopulationAnalyzer.ts` & `src/components/PopulationAtlasTab.tsx` — Snapshot-driven census analyzer computing population quantile histograms, exact SEU Gini inequality, tape topology performance breakdown (`linear` vs `circular` vs `mobius`), 2D projected `SharedPlatonicSpaces` manifold atlas, Order-4 `GlobalProbabilities` matrix (`P(1|ctx)` across all 16 binary contexts), exact symmetric Beta KL Animal-to-Animal Bayesian Diff, and CSV/JSON/Markdown exports.
- **Phase 6 Offline-First PWA & Live 3D Environment Authoring** (`provenance: 'provisional-phase6'`):
  - `vite.config.ts`, `public/*` icons, `src/hooks/usePWAInstall.ts`, `src/components/PWAInstallButton.tsx` — Installable static Progressive Web App (`vite-plugin-pwa` + Workbox precaching of Babylon.js/WASM bundles + offline status banner + iOS Safari install guide) enabling full offline local laboratory execution.
  - `SimulationKernel.addObstacle` / `removeObstacle` / `addLightSource` / `removeLightSource` + Worker `WORLD_READY` synchronization — Live mid-run authoring of opaque/translucent chamber obstacles and physical spectral light emitters with immediate physics collider & `SpectralOpticsEngine` re-sync and `0` SEU conservation residual.
- **Phase 5 Reproducible Protocol Packs, Counterfactual A/B Branching & Telemetry Capture** (`provenance: 'provisional-phase5'`):
  - `src/experiment/ProtocolLibrary.ts` — 6 curated scientific protocol packs with explicit hypotheses, deterministic seeds, tick-scheduled perturbations, and portable JSON protocol export/import validation.
  - `src/experiment/CounterfactualBranchRunner.ts` — Clones any frozen live universe or historical checkpoint into paired deterministic Control (A) and Treatment (B) kernels, measuring tick-by-tick causal divergence in predictivity, Free-Energy Surprise, kinematics, and SharedPlatonicSpaces drift, with JSON/CSV/Markdown reporting.
  - `src/experiment/TelemetryRecorder.ts` — Bounded continuous live tick-by-tick dataset recorder with deduplication and CSV/JSON export directly from the oscilloscope strip.
  - Deterministic tick-scheduled interventions (`SimulationKernel.setScheduledInterventions`) persisted inside snapshots and audited in `EventBus`.
- **Phase 4 Scientific Experimentation Workbench** (`provenance: 'provisional-phase4'`):
  - `src/simulation/Replay/CheckpointTimeline.ts` — Bounded deterministic replay checkpoint ring buffer (`T0` anchor, periodic auto-capture, pin protection, and bit-exact rewind preserving timeline history).
  - `src/simulation/BayesianAnimals/LineageTracker.ts` — Evolutionary genealogy & founder clade tracker recording multi-generation splits, deaths, and primary tape topology distributions.
  - `src/experiment/ParameterSweepRunner.ts` — Automated multi-seed Scientific-Mode parameter sweep runner calculating mean ± σ across seeds and exporting reproducible JSON, CSV, and Markdown lab reports.
  - Controlled audited perturbations (`SimulationKernel.applyIntervention`: `stream-regime-shift`, `optical-pulse`, `zero-sum-energy-shift`) recorded in `EventBus` while preserving exact `0` SEU conservation residual.
- **Phase 3 Scale, Compute & Wave Propagators** (`provenance: 'provisional-phase3'`):
  - `src/simulation/Compute/WasmBayesianKernel.ts` — Hand-assembled binary WebAssembly compute module executing SoA Beta posterior updates, Brier quality scoring, and elastic chamber kinematics directly inside linear `WebAssembly.Memory`.
  - `src/simulation/PhysicsBackend/WebGPUComputePhysics.ts` — Genuine WGSL `@compute @workgroup_size(64)` shader physics backend (`WEBGPU_INTEGRATE_WGSL`) with honest non-WebGPU host fallback and empirical GPU dispatch benchmarking.
  - `src/simulation/Fields/WaveFieldSolver.ts` — Deterministic computational solver for Spherical Information Waves, Circular Stream Waves, 3D Velocity-Curl Information Vortices (`∇ × v`), and Concentric Causal Horizons.
  - `src/renderer/SpatialAggregator.ts` — Pure Step-4 distant visual cluster aggregation engine conserving exact alive animal counts across near direct Thin Instances and distant spatial cluster proxies.
- **Phase 2 Scientific Integration Adapters** (`provenance: 'provisional-phase2'`):
  - `src/simulation/BayesianAnimals/UnifiedMachineEngine.ts` — Order-3 context-tree (8 Beta cells), 16-slot linear/circular/Möbius probabilistic tapes, Lanczos log-gamma exact Beta KL divergence, Free Energy Surprise (`-log2 P`), and inter-machine bit coupling.
  - `src/simulation/PhysicsBackend/FastWorldPhysics.ts` — Zero-allocation SoA TypedArray deterministic spatial-hash physics with O(1) `queryNeighbors`.
  - `src/simulation/Optics/SpectralOpticsEngine.ts` — Multi-band ray-AABB cumulative optical transmittance (supporting translucent & opaque obstacles) and directional receptive cone (`incidenceCosine`), fully decoupled from Babylon.js scene lighting.
  - `src/simulation/Market/InformationMarketEngine.ts` — Marginal-utility internal organ market clearing plus spatial broadcast and collision-contact inter-animal information market.
- **Legacy Phase 1 Adapters** (`provenance: 'provisional-phase1'`):
  - `src/simulation/PhysicsBackend/ReferencePhysics.ts` and `src/simulation/Optics/ProvisionalOpticsEngine.ts` remain available for cross-validation and regression comparisons.
- When canonical implementations from `franklinbaldo/papers` are connected, set `provenance: 'canonical-papers'` so UI disclosures, snapshot metadata (`envelope.backends`), and benchmark reports automatically reflect canonical execution.

---

## 2. Step-by-Step Canonical Drop-In Map

### 2.1 Connecting Canonical `UnifiedMachine` (TS or Compiled WASM)

1. Compile or port the canonical `UnifiedMachine` into `src/simulation/BayesianAnimals/CanonicalUnifiedMachine.ts` (or replace `WasmBayesianKernel` with the canonical Rust/C++ `.wasm` binary exporting `step_beta_batch`).
2. Implement `IUnifiedMachineAdapter` with `readonly provenance = 'canonical-papers' as const`.
3. Inject it into `SimulationKernel` replacing `new UnifiedMachineEngine()`.

### 2.2 Connecting Canonical `FastWorld` & GPU Physics

1. Implement `IPhysicsBackend` + `IFastWorldAdapter` (`init`, `syncBodies`, `applyImpulse`, `step`, `readTransforms`, `queryNeighbors`, `dispose`).
2. Register alongside `RapierPhysics`, `FastWorldPhysics`, `WebGPUComputePhysics`, and `ReferencePhysics` in `SimulationKernel.instantiatePhysics(...)`.
3. **Invariant**: Preserve all backends in the hot-swappable switcher, the **Universe Comparator** (`BenchmarkRunner.compareUniverses`), the **Parameter Sweep Runner**, and the **Counterfactual A/B Branch Runner** so canonical engines can be cross-validated under identical seeds.

### 2.3 Connecting Canonical Scientific Optics & Wave Propagators

1. Replace `SpectralOpticsEngine` with a canonical `IScientificOpticsEngine` (keeping Babylon.js lights strictly visual-only).
2. Replace or extend `WaveFieldSolver` while preserving `FieldSnapshotState` (`sphericalWaves`, `circularWaves`, `vortices`, `concentricBubbles`, `totalWaveEnergy`) so `BabylonRenderer` renders canonical fields directly from read-only worker frames.

### 2.4 Snapshot Format & Schema Migration (`PersistenceService`)

- Current format is **`schemaVersion: 4`** (`CURRENT_SCHEMA_VERSION = 4` in `src/persistence/PersistenceService.ts`), including backward-compatible optional `scheduledInterventions`.
- `validateAndMigrateSnapshot(...)` verifies SHA-256 / FNV-1a checksums against the original stored payload **before** applying lossless chained upgrades (`v0 -> v1 -> v2 -> v3 -> v4`).
- When canonical `papers` state adds new required fields, bump `CURRENT_SCHEMA_VERSION` to `5` and append a `v4 -> v5` migration block.

---

## 3. Verification Checklist

- [ ] `npm run lint` passes with zero TypeScript errors.
- [ ] `npm test` passes all 35 automated verification assertions (Phases 1–8 core engine, physics, optics, WASM/WGSL, wave fields, checkpoints, lineage, sweeps, counterfactuals, PWA/environment authoring, population atlas & diff, network/market & custom specimens; plus Phase 9 parallel SoA & WGSL Beta float32 parity, Phase 10 double-slit scenario & 3D gizmo obstacle/light repositioning, Phase 11 trajectory scrubbing & signed publication bundle export, and Phase 12 6-invariant canonical contract conformance certification).
- [ ] `npm run build` produces a clean static PWA bundle (including `manifest.webmanifest` and Workbox service worker) with zero external API keys required.
- [ ] Switching Physics or Compute backends, editing/dragging chamber obstacles & lights, applying Chamber Scenario Templates, or switching Observation modes (`Universe`, `Animal`, `Anatomy`, `Sensory`), preserves continuity without restarting the worker.
- [ ] Enabling **Headless Mode** pauses Babylon.js rendering completely while worker tick throughput accelerates.


## 4. Rust-first migration (proposed, not yet implemented)

Use a Rust workspace with a native/WASM scientific core, a versioned snapshot and command protocol, and a statically generated Rust frontend (evaluate Leptos CSR + Trunk or Dioxus static export with WASM hydration). SSG alone cannot run an interactive universe. Retain a small JavaScript bridge for Babylon.js and browser APIs until a measured alternative is proven. Keep the existing TypeScript application as a baseline until parity is established.

- `universe-core`: deterministic tick, state, RNG, tape operators and energy; native tests and WASM builds from the same source.
- `universe-web`: WASM worker protocol; renderer consumes read-only snapshots; hardware settings must not silently change scientific laws.
- `universe-site`: static shell and interactive WASM frontend; no server required for simulation.
- `papers`: authoritative reference and pinned fixture generator, not a public source mirror. Review publication permissions before copying private research into this public repository.

Start with UnifiedMachine fixtures from papers PRs #2750–#2753, then physical I11 fixtures from #2806 (R17 mechanics and R19/R20 optics). Keep the original C++ bridge as reference; assess Rust port versus direct C ABI/WASM reuse before replacing it. Require step-by-step comparisons of predictions, head state, tape writes, posterior evidence, energy and RNG, including negative controls, restart and regime switches. Do not infer equivalence from the six local invariant checks. The current validator intentionally leaves canonicalReady false until independent pinned differential evidence is implemented.

The next gate is a reproducible Rust native/WASM vertical slice against those fixtures, followed by static frontend migration; do not remove the TypeScript baseline prematurely.
