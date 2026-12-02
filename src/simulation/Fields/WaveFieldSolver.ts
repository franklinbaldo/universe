import type {
  ActiveCommSegment,
  CircularWaveRing,
  ConcentricHorizonBubble,
  FieldSnapshotState,
  IBayesianAnimalState,
  IBitStreamState,
  InformationVortexCore,
  PhysicalLightSource,
  SphericalWaveFront,
  UniverseDimensions,
} from '../../contracts/scientificContracts';

/**
 * Phase 3 Computational Wave & Field Propagator (`provisional-phase3`).
 *
 * Replaces unsimulated Phase 1/2 field slots with real deterministic computational
 * wave and field dynamics derived strictly from live simulation state:
 *  - Spherical Waves: causal expanding 3D wavefronts emitted by high-surprise events
 *    and collision-contact communication trades, with inverse-square amplitude decay.
 *  - Circular Waves: planar equatorial ripples emitted from active 3D bit streams.
 *  - Information Vortices: discrete 3D velocity-field curl (∇ × v) over a voxel lattice
 *    detecting coherent rotational circulation cores.
 *  - Concentric Bubbles: nested causal horizon shells around physical light sources.
 */
export class WaveFieldSolver {
  readonly provenance = 'provisional-phase3' as const;

  private sphericalWaves: SphericalWaveFront[] = [];
  private circularWaves: CircularWaveRing[] = [];
  private vortices: InformationVortexCore[] = [];
  private concentricBubbles: ConcentricHorizonBubble[] = [];
  private nextWaveId = 1;
  private totalWaveEnergy = 0;

  // Pre-allocated coarse 3D velocity grid (6 x 5 x 6 = 180 cells) for zero-alloc curl
  private readonly gx = 6;
  private readonly gy = 5;
  private readonly gz = 6;
  private readonly vxGrid = new Float32Array(6 * 5 * 6);
  private readonly vyGrid = new Float32Array(6 * 5 * 6);
  private readonly vzGrid = new Float32Array(6 * 5 * 6);
  private readonly countGrid = new Uint16Array(6 * 5 * 6);

  reset(): void {
    this.sphericalWaves = [];
    this.circularWaves = [];
    this.vortices = [];
    this.concentricBubbles = [];
    this.nextWaveId = 1;
    this.totalWaveEnergy = 0;
  }

  step(
    tick: number,
    dt: number,
    dimensions: UniverseDimensions,
    animals: IBayesianAnimalState[],
    streams: IBitStreamState[],
    lightSources: PhysicalLightSource[],
    commSegments: ActiveCommSegment[]
  ): FieldSnapshotState {
    const maxDim = Math.max(dimensions.width, dimensions.height, dimensions.depth);
    const maxSphericalRadius = maxDim * 0.42;

    // 1. Advance existing spherical waves with inverse-square attenuation
    const nextSpherical: SphericalWaveFront[] = [];
    for (let i = 0; i < this.sphericalWaves.length; i++) {
      const w = this.sphericalWaves[i];
      const nextRadius = w.radius + w.waveSpeed * dt;
      const nextAmp = w.amplitude * (1 / (1 + 0.08 * dt * nextRadius));
      if (nextRadius < w.maxRadius && nextAmp >= 0.05) {
        nextSpherical.push({
          ...w,
          radius: nextRadius,
          amplitude: nextAmp,
        });
      }
    }

    // Emit new spherical wavefronts from collision-contact trades (capped for bounded cost)
    for (let i = 0; i < commSegments.length && nextSpherical.length < 18; i++) {
      const seg = commSegments[i];
      if (seg.channel !== 'collision-contact') continue;
      nextSpherical.push({
        id: this.nextWaveId++,
        origin: {
          x: (seg.fromPos.x + seg.toPos.x) * 0.5,
          y: (seg.fromPos.y + seg.toPos.y) * 0.5,
          z: (seg.fromPos.z + seg.toPos.z) * 0.5,
        },
        radius: 0.75,
        maxRadius: maxSphericalRadius * 0.72,
        amplitude: 1.0,
        waveSpeed: 10.5,
        sourceKind: 'collision-trade',
        emittedAtTick: tick,
      });
    }

    // Emit surprise pulse spherical waves when an animal encounters high Free Energy Surprise
    if (tick % 6 === 0 && nextSpherical.length < 18) {
      let bestAnimal: IBayesianAnimalState | null = null;
      let bestSurprise = 1.42;
      for (let i = 0; i < animals.length; i++) {
        const a = animals[i];
        if (a.alive && a.freeEnergySurpriseBits > bestSurprise) {
          bestSurprise = a.freeEnergySurpriseBits;
          bestAnimal = a;
        }
      }
      if (bestAnimal) {
        nextSpherical.push({
          id: this.nextWaveId++,
          origin: { ...bestAnimal.position },
          radius: 0.65,
          maxRadius: maxSphericalRadius,
          amplitude: Math.min(1.2, bestSurprise * 0.45),
          waveSpeed: 13.0,
          sourceKind: 'surprise-pulse',
          emittedAtTick: tick,
        });
      }
    }
    this.sphericalWaves = nextSpherical;

    // 2. Advance circular equatorial waves emitted by 3D bit streams
    const nextCircular: CircularWaveRing[] = [];
    for (let i = 0; i < this.circularWaves.length; i++) {
      const c = this.circularWaves[i];
      const nextRadius = c.radius + 9.0 * dt;
      const nextAmp = c.amplitude * Math.exp(-0.55 * dt);
      if (nextRadius < c.maxRadius && nextAmp >= 0.06) {
        nextCircular.push({ ...c, radius: nextRadius, amplitude: nextAmp });
      }
    }
    if (tick % 10 === 0 && streams.length > 0 && nextCircular.length < 14) {
      const s = streams[(tick / 10) % streams.length | 0];
      nextCircular.push({
        id: this.nextWaveId++,
        origin: { ...s.origin },
        radius: 0.9,
        maxRadius: maxDim * 0.38,
        amplitude: 0.95,
        streamId: s.id,
        emittedAtTick: tick,
      });
    }
    this.circularWaves = nextCircular;

    // 3. Compute 3D velocity-field curl (∇ × v) on coarse lattice to detect Information Vortices
    this.vxGrid.fill(0);
    this.vyGrid.fill(0);
    this.vzGrid.fill(0);
    this.countGrid.fill(0);

    const hx = dimensions.width * 0.5;
    const hy = dimensions.height * 0.5;
    const hz = dimensions.depth * 0.5;
    const cellW = dimensions.width / this.gx;
    const cellH = dimensions.height / this.gy;
    const cellD = dimensions.depth / this.gz;

    for (let i = 0; i < animals.length; i++) {
      const a = animals[i];
      if (!a.alive) continue;
      const ix = Math.max(0, Math.min(this.gx - 1, Math.floor((a.position.x + hx) / cellW)));
      const iy = Math.max(0, Math.min(this.gy - 1, Math.floor((a.position.y + hy) / cellH)));
      const iz = Math.max(0, Math.min(this.gz - 1, Math.floor((a.position.z + hz) / cellD)));
      const idx = (iy * this.gz + iz) * this.gx + ix;
      this.vxGrid[idx] += a.velocity.x;
      this.vyGrid[idx] += a.velocity.y;
      this.vzGrid[idx] += a.velocity.z;
      this.countGrid[idx] += 1;
    }

    for (let i = 0; i < this.countGrid.length; i++) {
      const c = this.countGrid[i];
      if (c > 1) {
        const inv = 1 / c;
        this.vxGrid[i] *= inv;
        this.vyGrid[i] *= inv;
        this.vzGrid[i] *= inv;
      }
    }

    const detectedVortices: InformationVortexCore[] = [];
    const idx3 = (x: number, y: number, z: number) => (y * this.gz + z) * this.gx + x;
    const inv2dx = 1 / (2 * cellW);
    const inv2dy = 1 / (2 * cellH);
    const inv2dz = 1 / (2 * cellD);

    for (let y = 1; y < this.gy - 1; y++) {
      for (let z = 1; z < this.gz - 1; z++) {
        for (let x = 1; x < this.gx - 1; x++) {
          const dvz_dy = (this.vzGrid[idx3(x, y + 1, z)] - this.vzGrid[idx3(x, y - 1, z)]) * inv2dy;
          const dvy_dz = (this.vyGrid[idx3(x, y, z + 1)] - this.vyGrid[idx3(x, y, z - 1)]) * inv2dz;
          const dvx_dz = (this.vxGrid[idx3(x, y, z + 1)] - this.vxGrid[idx3(x, y, z - 1)]) * inv2dz;
          const dvz_dx = (this.vzGrid[idx3(x + 1, y, z)] - this.vzGrid[idx3(x - 1, y, z)]) * inv2dx;
          const dvy_dx = (this.vyGrid[idx3(x + 1, y, z)] - this.vyGrid[idx3(x - 1, y, z)]) * inv2dx;
          const dvx_dy = (this.vxGrid[idx3(x, y + 1, z)] - this.vxGrid[idx3(x, y - 1, z)]) * inv2dy;

          const wx = dvz_dy - dvy_dz;
          const wy = dvx_dz - dvz_dx;
          const wz = dvy_dx - dvx_dy;
          const mag = Math.sqrt(wx * wx + wy * wy + wz * wz);

          if (mag >= 0.28) {
            detectedVortices.push({
              id: idx3(x, y, z) + 1,
              center: {
                x: -hx + (x + 0.5) * cellW,
                y: -hy + (y + 0.5) * cellH,
                z: -hz + (z + 0.5) * cellD,
              },
              axis: { x: wx / mag, y: wy / mag, z: wz / mag },
              circulation: mag,
              radius: Math.min(3.6, 1.1 + mag * 1.15),
            });
          }
        }
      }
    }
    detectedVortices.sort((a, b) => b.circulation - a.circulation);
    this.vortices = detectedVortices.slice(0, 10);

    // 4. Concentric causal horizon bubbles around physical light sources
    const phase = (tick * dt * 0.65) % 1;
    this.concentricBubbles = lightSources.map((src) => ({
      id: `horizon-${src.id}`,
      center: { ...src.position },
      baseRadius: 1.6,
      shellCount: 3,
      shellSpacing: 2.8,
      phaseOffset: phase,
      intensity: src.intensity,
    }));

    // Total simulated wave energy proxy (dimensionless field norm)
    let waveE = 0;
    for (let i = 0; i < this.sphericalWaves.length; i++) {
      waveE += this.sphericalWaves[i].amplitude * this.sphericalWaves[i].amplitude;
    }
    for (let i = 0; i < this.circularWaves.length; i++) {
      waveE += this.circularWaves[i].amplitude * this.circularWaves[i].amplitude * 0.5;
    }
    for (let i = 0; i < this.vortices.length; i++) {
      waveE += this.vortices[i].circulation * 0.25;
    }
    this.totalWaveEnergy = waveE;

    return this.snapshot();
  }

  snapshot(): FieldSnapshotState {
    return {
      sphericalWaves: this.sphericalWaves.map((w) => ({ ...w, origin: { ...w.origin } })),
      circularWaves: this.circularWaves.map((c) => ({ ...c, origin: { ...c.origin } })),
      vortices: this.vortices.map((v) => ({
        ...v,
        center: { ...v.center },
        axis: { ...v.axis },
      })),
      concentricBubbles: this.concentricBubbles.map((b) => ({
        ...b,
        center: { ...b.center },
      })),
      totalWaveEnergy: this.totalWaveEnergy,
    };
  }

  restore(state?: FieldSnapshotState): void {
    if (!state) {
      this.reset();
      return;
    }
    this.sphericalWaves = (state.sphericalWaves ?? []).map((w) => ({
      ...w,
      origin: { ...w.origin },
    }));
    this.circularWaves = (state.circularWaves ?? []).map((c) => ({
      ...c,
      origin: { ...c.origin },
    }));
    this.vortices = (state.vortices ?? []).map((v) => ({
      ...v,
      center: { ...v.center },
      axis: { ...v.axis },
    }));
    this.concentricBubbles = (state.concentricBubbles ?? []).map((b) => ({
      ...b,
      center: { ...b.center },
    }));
    this.totalWaveEnergy = state.totalWaveEnergy ?? 0;
    const maxId = Math.max(
      0,
      ...this.sphericalWaves.map((w) => w.id),
      ...this.circularWaves.map((c) => c.id)
    );
    this.nextWaveId = maxId + 1;
  }
}
