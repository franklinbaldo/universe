import type { FieldLayerDescriptor } from '../../contracts/scientificContracts';

/**
 * Extensibility registry for spatial waves, fields, and propagation layers (Phase 3).
 *
 * Scientific honesty contract:
 * Every layer marked `computationallySimulated: true` is actively computed inside
 * the Simulation Worker (`WaveFieldSolver`, `InformationMarketEngine`, `UnifiedMachineEngine`)
 * and rendered strictly from read-only worker snapshots.
 */
export function createDefaultFieldLayers(): FieldLayerDescriptor[] {
  return [
    {
      kind: 'spatial-communication',
      label: 'Spatial Communication Market',
      description: 'Real collision-contact and spatial broadcast bit-exchanges between animals.',
      computationallySimulated: true,
      visualOverlayEnabled: true,
      provenance: 'provisional-phase2',
    },
    {
      kind: 'local-clocks',
      label: 'Local Information Clocks',
      description: 'Real deterministic tape-head cycle phases computed per animal.',
      computationallySimulated: true,
      visualOverlayEnabled: false,
      provenance: 'provisional-phase2',
    },
    {
      kind: 'energy-fields',
      label: 'Simulated Energy Field (SEU)',
      description: 'Spatial density of active animal simulated energy units.',
      computationallySimulated: true,
      visualOverlayEnabled: false,
      provenance: 'provisional-phase2',
    },
    {
      kind: 'spherical-waves',
      label: 'Spherical Information Waves',
      description: 'Causal 3D wavefronts emitted by Free-Energy Surprise pulses & contact trades.',
      computationallySimulated: true,
      visualOverlayEnabled: true,
      provenance: 'provisional-phase3',
    },
    {
      kind: 'circular-waves',
      label: 'Circular Stream Waves',
      description: 'Planar equatorial ripples propagating from physicalized 3D bit streams.',
      computationallySimulated: true,
      visualOverlayEnabled: false,
      provenance: 'provisional-phase3',
    },
    {
      kind: 'vortices',
      label: 'Information Vortices (∇ × v)',
      description: 'Coherent 3D velocity-field curl cores extracted on the chamber voxel grid.',
      computationallySimulated: true,
      visualOverlayEnabled: false,
      provenance: 'provisional-phase3',
    },
    {
      kind: 'concentric-bubbles',
      label: 'Concentric Causal Horizons',
      description: 'Nested causal temporal horizon shells radiating around physical light sources.',
      computationallySimulated: true,
      visualOverlayEnabled: false,
      provenance: 'provisional-phase3',
    },
  ];
}
