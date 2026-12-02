import type {
  ChamberScenarioId,
  ChamberScenarioTemplate,
  ObstacleDef,
  PhysicalLightSource,
  UniverseDimensions,
} from '../../contracts/scientificContracts';

/**
 * Curated Deterministic Chamber Scenario Templates (Phase 10).
 *
 * Each template generates dimension-scaled rigid obstacles (opaque & translucent)
 * and scientific physical light sources strictly for SpectralOpticsEngine and physics
 * backends — never touching Babylon.js visual lights.
 */
export const CHAMBER_SCENARIO_TEMPLATES: ChamberScenarioTemplate[] = [
  {
    id: 'double-slit',
    name: 'Double-Slit Optical Chamber',
    shortLabel: 'Double-Slit Optics',
    description:
      'Central opaque barrier wall with two calibrated optical apertures and dual directional spectral emitters.',
    build: (dim: UniverseDimensions) => {
      const w = dim.width;
      const h = dim.height;
      const d = dim.depth;
      const wallThick = Math.max(0.9, d * 0.045);
      const wallHalfY = h * 0.42;

      const obstacles: ObstacleDef[] = [
        {
          id: 'slit-wall-left',
          position: { x: -w * 0.31, y: 0, z: 0 },
          halfExtents: { x: w * 0.14, y: wallHalfY, z: wallThick },
          opticalOpacity: 1.0,
        },
        {
          id: 'slit-wall-center',
          position: { x: 0, y: 0, z: 0 },
          halfExtents: { x: w * 0.075, y: wallHalfY, z: wallThick },
          opticalOpacity: 1.0,
        },
        {
          id: 'slit-wall-right',
          position: { x: w * 0.31, y: 0, z: 0 },
          halfExtents: { x: w * 0.14, y: wallHalfY, z: wallThick },
          opticalOpacity: 1.0,
        },
        {
          id: 'slit-filter-aperture-a',
          position: { x: -w * 0.125, y: 0, z: d * 0.09 },
          halfExtents: { x: w * 0.055, y: h * 0.25, z: 0.7 },
          opticalOpacity: 0.45,
        },
      ];

      const lightSources: PhysicalLightSource[] = [
        {
          id: 'slit-emitter-primary',
          position: { x: 0, y: h * 0.18, z: -d * 0.36 },
          intensity: 4.8,
          wavelengthBand: 0,
          emissionBitPattern: [1, 1, 0, 1, 0, 1, 1, 0],
        },
        {
          id: 'slit-emitter-reference',
          position: { x: 0, y: -h * 0.12, z: -d * 0.36 },
          intensity: 3.6,
          wavelengthBand: 2,
          emissionBitPattern: [1, 0, 1, 0, 1, 1, 0, 0],
        },
      ];

      return { obstacles, lightSources };
    },
  },
  {
    id: 'attenuation-labyrinth',
    name: 'Translucent Attenuation Labyrinth',
    shortLabel: 'Attenuation Maze',
    description:
      'Staggered Beer-Lambert translucent filters (opacity 0.35–0.70) creating graded sensory SNR zones.',
    build: (dim: UniverseDimensions) => {
      const w = dim.width;
      const h = dim.height;
      const d = dim.depth;

      const obstacles: ObstacleDef[] = [
        {
          id: 'maze-filter-1',
          position: { x: -w * 0.22, y: 0, z: -d * 0.18 },
          halfExtents: { x: w * 0.16, y: h * 0.34, z: 1.1 },
          opticalOpacity: 0.4,
        },
        {
          id: 'maze-filter-2',
          position: { x: w * 0.2, y: 0, z: 0 },
          halfExtents: { x: w * 0.18, y: h * 0.34, z: 1.1 },
          opticalOpacity: 0.62,
        },
        {
          id: 'maze-filter-3',
          position: { x: -w * 0.16, y: 0, z: d * 0.2 },
          halfExtents: { x: w * 0.18, y: h * 0.34, z: 1.1 },
          opticalOpacity: 0.72,
        },
        {
          id: 'maze-pillar-opaque',
          position: { x: 0, y: 0, z: 0 },
          halfExtents: { x: 1.6, y: h * 0.38, z: 1.6 },
          opticalOpacity: 1.0,
        },
      ];

      const lightSources: PhysicalLightSource[] = [
        {
          id: 'maze-beacon-nw',
          position: { x: -w * 0.36, y: h * 0.25, z: -d * 0.36 },
          intensity: 4.4,
          wavelengthBand: 1,
          emissionBitPattern: [1, 1, 1, 0, 1, 0, 0, 1],
        },
        {
          id: 'maze-beacon-se',
          position: { x: w * 0.36, y: h * 0.25, z: d * 0.36 },
          intensity: 4.1,
          wavelengthBand: 3,
          emissionBitPattern: [0, 1, 1, 0, 1, 1, 0, 1],
        },
      ];

      return { obstacles, lightSources };
    },
  },
  {
    id: 'dark-isolation',
    name: 'Dark Isolation Chamber',
    shortLabel: 'Dark Isolation',
    description:
      'Zero optical emitters with a central acoustic-contact partition so animals rely purely on bit streams & collisions.',
    build: (dim: UniverseDimensions) => {
      const h = dim.height;
      const obstacles: ObstacleDef[] = [
        {
          id: 'dark-core-monolith',
          position: { x: 0, y: 0, z: 0 },
          halfExtents: { x: 2.2, y: h * 0.26, z: 2.2 },
          opticalOpacity: 1.0,
        },
      ];
      return { obstacles, lightSources: [] };
    },
  },
  {
    id: 'quad-emitter-arena',
    name: 'Symmetric Quad-Emitter Arena',
    shortLabel: 'Quad-Emitter Arena',
    description:
      'Open arena with 4 corner spectral beacons (bands 0–3) and 4 radial translucent lenses for rich directional optics.',
    build: (dim: UniverseDimensions) => {
      const w = dim.width;
      const h = dim.height;
      const d = dim.depth;
      const rx = w * 0.22;
      const rz = d * 0.22;

      const obstacles: ObstacleDef[] = [
        {
          id: 'arena-lens-ne',
          position: { x: rx, y: 0, z: rz },
          halfExtents: { x: 1.5, y: h * 0.24, z: 1.5 },
          opticalOpacity: 0.48,
        },
        {
          id: 'arena-lens-nw',
          position: { x: -rx, y: 0, z: rz },
          halfExtents: { x: 1.5, y: h * 0.24, z: 1.5 },
          opticalOpacity: 0.48,
        },
        {
          id: 'arena-lens-se',
          position: { x: rx, y: 0, z: -rz },
          halfExtents: { x: 1.5, y: h * 0.24, z: 1.5 },
          opticalOpacity: 0.48,
        },
        {
          id: 'arena-lens-sw',
          position: { x: -rx, y: 0, z: -rz },
          halfExtents: { x: 1.5, y: h * 0.24, z: 1.5 },
          opticalOpacity: 0.48,
        },
      ];

      const lx = w * 0.38;
      const lz = d * 0.38;
      const ly = h * 0.3;

      const lightSources: PhysicalLightSource[] = [
        {
          id: 'quad-band-0',
          position: { x: lx, y: ly, z: lz },
          intensity: 3.9,
          wavelengthBand: 0,
          emissionBitPattern: [1, 0, 1, 1, 0, 0, 1, 0],
        },
        {
          id: 'quad-band-1',
          position: { x: -lx, y: ly, z: lz },
          intensity: 3.9,
          wavelengthBand: 1,
          emissionBitPattern: [1, 1, 0, 0, 1, 0, 1, 1],
        },
        {
          id: 'quad-band-2',
          position: { x: lx, y: ly, z: -lz },
          intensity: 3.9,
          wavelengthBand: 2,
          emissionBitPattern: [0, 1, 1, 0, 1, 1, 0, 0],
        },
        {
          id: 'quad-band-3',
          position: { x: -lx, y: ly, z: -lz },
          intensity: 3.9,
          wavelengthBand: 3,
          emissionBitPattern: [0, 0, 1, 1, 1, 0, 1, 0],
        },
      ];

      return { obstacles, lightSources };
    },
  },
];

export function getScenarioTemplateById(id: ChamberScenarioId): ChamberScenarioTemplate {
  const found = CHAMBER_SCENARIO_TEMPLATES.find((t) => t.id === id);
  if (!found) {
    throw new Error(`Unknown chamber scenario template '${id}'.`);
  }
  return found;
}
