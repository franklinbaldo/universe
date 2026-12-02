# Bayesian Universe Web Lab (Phases 1–12 Complete)

An interactive, installable, offline-capable 3D scientific laboratory built with React, TypeScript, Vite PWA, Babylon.js (WebGPU with automatic WebGL2 fallback and 3D PositionGizmo authoring), Rapier 3D WebAssembly physics, FastWorld SoA deterministic physics, compiled binary WebAssembly batch compute, WebGPU WGSL compute shaders, and Web Workers for simulating, authoring 3D scenarios, synthesizing custom Bayesian specimens, analyzing networks & markets, recording WebM/trajectories, exporting reproducible publication bundles, and certifying canonical `franklinbaldo/papers` contract conformance completely locally on-device.

## Commands

```bash
# Install dependencies
npm install

# Run local development server on port 3000
npm run dev

# Type-check codebase
npm run lint

# Run automated 35-test core verification suite
npm test

# Build static installable PWA production bundle
npm run build
```

## Architecture Summary

- **Phase 12 — Canonical Integration Conformance Validator (`src/contracts/CanonicalConformanceValidator.ts`)**: Empirically certifies any drop-in `IUnifiedMachineAdapter`, `IPhysicsBackend`, `IScientificOpticsEngine`, and `EnergyLedger` against 6 mathematical invariants (Beta conservation, Gibbs KL, Möbius parity, deterministic replay, Beer-Lambert optics, 0 SEU residual) with honest `provisional-*` vs. `canonical-papers` provenance reporting.
- **Phase 11 — Trajectory Studio, WebM Capture & Publication Bundles (`src/experiment/TrajectoryStudio.ts` & `ViewportStage.tsx`)**: Compact trajectory recorder with interactive spatial X-Z time-scrubbing, native 30fps browser `captureStream` + `MediaRecorder` `.webm` viewport recording, and one-click signed Publication Bundle JSON & Markdown Lab Paper export.
- **Phase 10 — Interactive 3D Gizmo Editor & Chamber Scenario Templates (`BabylonRenderer.ts` & `ScenarioTemplates.ts`)**: Live Babylon.js `PositionGizmo` dragging for rigid obstacles and physical spectral light emitters with instant worker physics/optics sync and camera preservation, plus 4 curated deterministic chamber templates (`Double-Slit Optics`, `Attenuation Maze`, `Dark Isolation`, `Quad-Emitter Arena`).
- **Phase 9 — Parallel SoA Pool & WebGPU WGSL Bayesian Compute (`ParallelBayesianCompute.ts`)**: Genuine `@compute @workgroup_size(64)` WGSL Beta posterior shader (`WEBGPU_BAYESIAN_BETA_WGSL`), honest WebGPU probe, and multi-partition WASM SoA batch compute (`SharedArrayBuffer` + `Atomics` when `crossOriginIsolated`) verified for exact float32 parity.
- **`src/experiment/NetworkMarketAnalyzer.ts` & `src/components/NetworkMarketTab.tsx` & Custom Specimen Synthesizer**: Reconstructs emergent inter-animal communication graphs (density, degree, connected components, clustering coefficient, contact vs broadcast channels, interactive top-down XZ graph SVG, top hubs) and aggregates internal organ market clearing flows (VWAP `SEU/bit`, organ-pair volume matrix) with CSV/JSON/Markdown exports; plus live mid-run synthesis of custom 1–3 machine Bayesian specimens (`linear`/`circular`/`mobius`, configurable Beta prior bias, `zero-sum` or `audited-injection` SEU conservation).
- **`src/experiment/PopulationAnalyzer.ts` & `src/components/PopulationAtlasTab.tsx`**: Snapshot-driven population census analytics computing quantile histograms (Predictivity, Free-Energy Surprise, SEU), exact SEU Gini inequality, tape topology performance tables (`linear` / `circular` / `mobius`), interactive 2D `SharedPlatonicSpaces` manifold projections (`XY`/`XZ`/`YZ`), Order-4 `GlobalProbabilities` binary-context heatmap, exact symmetric Beta KL Animal-to-Animal Bayesian Diff (deep-linked directly from the 3D Animal Inspector), and CSV/JSON/Markdown exports.
- **`vite.config.ts` & `src/hooks/usePWAInstall.ts` & `src/components/PWAInstallButton.tsx`**: Offline-first Progressive Web App configuration (`vite-plugin-pwa` + Workbox precaching of Babylon.js and Rapier WASM assets), custom standalone manifest + PNG/maskable/Apple touch icons, Chromium install prompt, iOS Safari install guide, and offline-mode indicator banner.
- **Live 3D Environment Authoring & Keyboard Transport**: Mid-run creation and removal of opaque rigid obstacles, translucent optical filters (`0.55` opacity Beer-Lambert attenuation), and physical spectral light emitters (`SimulationKernel.addObstacle`/`removeObstacle`/`addLightSource`/`removeLightSource`) with live physics/optics re-sync, `0` SEU residual, and global keyboard shortcuts (`Space` Play/Pause, `.` Single-Tick Step, `1`–`4` Observation Modes).
- **`src/contracts/scientificContracts.ts`**: Canonical TypeScript interfaces separating scientific contracts (`IUnifiedMachineAdapter`, `IFastWorldAdapter`, `IPhysicsBackend`, `IScientificOpticsEngine`, `FieldSnapshotState`, `CheckpointSummary`, `LineageSummary`, `ParameterSweepReport`, `ExperimentProtocol`, `CounterfactualBranchReport`, `TelemetrySample`, `UniverseComparisonResult`, `ISnapshotEnvelope` v4) from isolated provisional adapters.
- **`src/experiment/ProtocolLibrary.ts` & `CounterfactualBranchRunner.ts` & `TelemetryRecorder.ts`**: 6 curated reproducible scientific protocol packs with tick-scheduled perturbations & portable JSON import/export; paired Control vs. Treatment Counterfactual A/B causal divergence analyzer from live or checkpointed anchors; and continuous live tick-by-tick dataset recording with CSV/JSON export.
- **`src/simulation/SimulationKernel/`**: Decoupled `Scheduler`, `RandomState` (serializable Xoshiro128**), `EnergyLedger` (Simulated Energy Units `SEU` with zero-residual conservation), `EventBus`, immediate & tick-scheduled audited interventions (`stream-regime-shift`, `optical-pulse`, `zero-sum-energy-shift`), and `SimulationKernel`.
- **`src/simulation/Replay/CheckpointTimeline.ts` & `src/simulation/BayesianAnimals/LineageTracker.ts`**: Bounded deterministic replay ring buffer with `T0` anchor, pin protection, configurable auto-capture cadence, and bit-exact rewind; plus founder-clade evolutionary genealogy tracking across multi-generation conservative divisions.
- **`src/experiment/ParameterSweepRunner.ts` & `src/components/ResearchLabModal.tsx`**: 5-tab Scientific Experimentation Workbench uniting Protocol Packs, Counterfactual A/B Branching, Multi-Seed Parameter Sweeps (SVG ±1σ response curves & JSON/CSV/Markdown lab reports), Replay Checkpoints, and Clickable Lineage Genealogy.
- **`src/simulation/Compute/WasmBayesianKernel.ts`**: Compiled binary WebAssembly module (zero external build tooling) executing Structure-of-Arrays Beta posterior updates, Brier quality scoring, and elastic chamber boundary kinematics directly inside linear `WebAssembly.Memory`.
- **`src/simulation/PhysicsBackend/`**: Hot-swappable `RapierPhysics` (`@dimforge/rapier3d-compat` WASM), `FastWorldPhysics` (zero-allocation SoA deterministic spatial hash with O(1) neighbor queries), `WebGPUComputePhysics` (genuine WGSL `@compute` shader pipeline with honest fallback on non-WebGPU hosts), and `ReferencePhysics` (pure-TS deterministic reference).
- **`src/simulation/Fields/WaveFieldSolver.ts`**: Deterministic computational propagation for all 4 wave/field layers — Spherical Information Waves, Circular Stream Waves, 3D Velocity-Curl Information Vortices (`∇ × v`), and Concentric Causal Horizon Bubbles — alongside Spatial Communication Market links, Local Information Clocks, and SEU Energy Fields.
- **`src/simulation/BayesianAnimals/` & `Optics/` & `Market/`**: Order-3 `UnifiedMachineEngine` (8 Beta cells, 16-slot linear/circular/Möbius tapes, exact Lanczos Beta KL divergence, Free Energy Surprise, inter-machine coupling), `SpectralOpticsEngine` (translucent + opaque ray-AABB transmittance and directional cone, decoupled from Babylon.js lighting), `InformationMarketEngine`, and conservative 50/50 SEU evolutionary division.
- **`src/renderer/BabylonRenderer.ts` & `SpatialAggregator.ts`**: Babylon.js 3D cubic universe with Thin Instances, Step-4 distant spatial cluster aggregation (conserving 100% of alive animals without deletion), all 7 simulated wave/field 3D overlays, translucent & opaque obstacles, 5 stream visualization modes, X/Y/Z cross-section slice plane, optional voxel lattice, Orbit/Free/Follow cameras, ray-picking, optical sensory rays, WebGL context-loss recovery, and full GPU pause in Headless mode.
- **`src/persistence/PersistenceService.ts`**: OPFS primary storage with IndexedDB fallback, configurable autosave, SHA-256 / FNV-1a integrity verification, lossless chained schema migration (`v0 -> v1 -> v2 -> v3 -> v4`), and portable JSON file export/import.
- **`src/benchmark/BenchmarkRunner.ts` & `BottomMetricsPanel.tsx`**: Empirical benchmarking across Rapier, FastWorld, ReferencePhysics, UnifiedMachine, compiled WASM Binary Kernel, WebGPU WGSL Compute (honest probe), Worker IPC, v4 serialization, Babylon.js rendering, and Headless high-scale runs (`N = 200 / 1000 / 2500`), plus the **Universe Comparator**, live SVG oscilloscope sparklines, and live CSV/JSON telemetry capture.

## Scientific Honesty Disclosures

1. **Provisional vs. Canonical Provenance**: Because `https://github.com/franklinbaldo/papers` is private and not directly accessible, Phase 1–12 engines implement canonical contracts with explicit `provisional-phase1` through `provisional-phase12` provenance. Use the built-in **Studio & Canonical** conformance validator and `INTEGRATION.md` when dropping in canonical `franklinbaldo/papers` code.
2. **WebGPU Compute Availability**: `WebGPUComputePhysics`, `WebGPUBayesianAccelerator`, and the WebGPU benchmarks dispatch genuine WGSL compute shaders when `navigator.gpu` is present, and honestly report unavailability / fall back to `FastWorldPhysics` / partitioned WASM SoA on non-WebGPU hosts without fabricating GPU timings.
3. **Simulated Energy Units (SEU)**: All energy accounting tracked by `EnergyLedger` represents internal simulated conservation units (`SEU`), never physical host electrical power (Watts/Joules).
4. **Browser Memory & Threads**: `performance.memory` is Chromium-specific (`N/A` on Safari/Firefox); `SharedArrayBuffer` requires COOP/COEP headers (`crossOriginIsolated = true`).
