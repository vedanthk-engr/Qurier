import type { HardwareTopology } from './types';

export const TOPOLOGIES: HardwareTopology[] = [
  {
    id: 'linear-4',
    name: 'Linear-4',
    subtitle: '4Q Nearest-Neighbor Chain',
    nQubits: 4,
    positions: [
      { x: -2.4, y: 0, label: 'P0' },
      { x: -0.8, y: 0, label: 'P1' },
      { x: 0.8, y: 0, label: 'P2' },
      { x: 2.4, y: 0, label: 'P3' },
    ],
    edges: [
      { u: 0, v: 1, errorRate: 0.009, durationNs: 280 },
      { u: 1, v: 2, errorRate: 0.014, durationNs: 320 },
      { u: 2, v: 3, errorRate: 0.01, durationNs: 290 },
    ],
    singleQubitError: 0.001,
    readoutError: 0.014,
    t1Us: 120,
    t2Us: 85,
  },
  {
    id: 't-grid-5',
    name: 'T-Grid 5Q',
    subtitle: '5Q Cross-Resonance T-Coupler',
    nQubits: 5,
    positions: [
      { x: -2.2, y: -0.7, label: 'P0' },
      { x: -0.7, y: -0.7, label: 'P1' },
      { x: 0.8, y: -0.7, label: 'P2' },
      { x: 2.3, y: -0.7, label: 'P3' },
      { x: -0.7, y: 0.95, label: 'P4' },
    ],
    edges: [
      { u: 0, v: 1, errorRate: 0.008, durationNs: 260 },
      { u: 1, v: 2, errorRate: 0.011, durationNs: 300 },
      { u: 2, v: 3, errorRate: 0.015, durationNs: 340 },
      { u: 1, v: 4, errorRate: 0.009, durationNs: 270 },
    ],
    singleQubitError: 0.0009,
    readoutError: 0.012,
    t1Us: 140,
    t2Us: 95,
  },
  {
    id: 'ring-5',
    name: 'Cryo-Ring 5Q',
    subtitle: '5Q Asymmetric Ring Bus',
    nQubits: 5,
    positions: [
      { x: 0, y: -1.7, label: 'P0' },
      { x: 1.65, y: -0.5, label: 'P1' },
      { x: 1.0, y: 1.4, label: 'P2' },
      { x: -1.0, y: 1.4, label: 'P3' },
      { x: -1.65, y: -0.5, label: 'P4' },
    ],
    edges: [
      { u: 0, v: 1, errorRate: 0.008, durationNs: 260 },
      { u: 1, v: 2, errorRate: 0.012, durationNs: 300 },
      { u: 2, v: 3, errorRate: 0.036, durationNs: 460 },
      { u: 3, v: 4, errorRate: 0.009, durationNs: 275 },
      { u: 4, v: 0, errorRate: 0.01, durationNs: 285 },
    ],
    singleQubitError: 0.001,
    readoutError: 0.013,
    t1Us: 130,
    t2Us: 90,
  },
  {
    id: 'heavy-hex-6',
    name: 'Hex-Bridge 6Q',
    subtitle: '6Q Dual-Path Superconducting Lattice',
    nQubits: 6,
    positions: [
      { x: -2.0, y: -1.05, label: 'P0' },
      { x: 0.0, y: -1.05, label: 'P1' },
      { x: 2.0, y: -1.05, label: 'P2' },
      { x: -2.0, y: 1.05, label: 'P3' },
      { x: 0.0, y: 1.05, label: 'P4' },
      { x: 2.0, y: 1.05, label: 'P5' },
    ],
    edges: [
      { u: 0, v: 1, errorRate: 0.007, durationNs: 250 },
      { u: 1, v: 2, errorRate: 0.018, durationNs: 340 },
      { u: 3, v: 4, errorRate: 0.009, durationNs: 270 },
      { u: 4, v: 5, errorRate: 0.008, durationNs: 260 },
      { u: 0, v: 3, errorRate: 0.011, durationNs: 290 },
      { u: 1, v: 4, errorRate: 0.032, durationNs: 430 },
      { u: 2, v: 5, errorRate: 0.01, durationNs: 280 },
    ],
    singleQubitError: 0.0008,
    readoutError: 0.011,
    t1Us: 155,
    t2Us: 105,
  },
];

export function getTopology(id: string): HardwareTopology {
  const found = TOPOLOGIES.find((t) => t.id === id) ?? TOPOLOGIES[0];
  return {
    ...found,
    positions: found.positions.map((p) => ({ ...p })),
    edges: found.edges.map((e) => ({ ...e })),
  };
}
