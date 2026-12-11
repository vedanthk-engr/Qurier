export type GateType =
  | 'H'
  | 'X'
  | 'Y'
  | 'Z'
  | 'S'
  | 'T'
  | 'SX'
  | 'RX'
  | 'RY'
  | 'RZ'
  | 'CNOT'
  | 'SWAP';

export type GateOrigin = 'logical' | 'router' | 'decomposer' | 'optimizer' | 'mitigator' | 'user';

export interface QuantumGate {
  id: string;
  type: GateType;
  targets: number[];
  params?: number[];
  origin?: GateOrigin;
  note?: string;
}

export interface Circuit {
  name: string;
  nQubits: number;
  gates: QuantumGate[];
}

export interface CouplingEdge {
  u: number;
  v: number;
  errorRate: number;
  durationNs: number;
  broken?: boolean;
}

export interface QubitPos {
  x: number;
  y: number;
  label: string;
}

export interface HardwareTopology {
  id: string;
  name: string;
  subtitle: string;
  nQubits: number;
  positions: QubitPos[];
  edges: CouplingEdge[];
  singleQubitError: number;
  readoutError: number;
  t1Us: number;
  t2Us: number;
}

export interface TopologyViolation {
  gateIndex: number;
  gateId: string;
  type: GateType;
  p0: number;
  p1: number;
  reason: 'no-edge' | 'broken-edge';
}

export interface CircuitMetrics {
  gateCount: number;
  cnotCount: number;
  swapCount: number;
  depth: number;
  estimatedError: number;
}

export interface SimSnapshot {
  stepIndex: number;
  probs: number[];
  blochVectors: Array<[number, number, number]>;
}

export interface PhysicalPadState {
  bloch: [number, number, number];
  purity: number;
  entropy: number;
}

export interface LayerTelemetry {
  layer: number;
  activeGates: number;
  cnotCount: number;
  durationNs: number;
  survivalPct: number;
}

export interface ErrorBudgetBreakdown {
  singleQPct: number;
  twoQPct: number;
  readoutPct: number;
  decoherencePct: number;
}

export interface DensityMatrixSample {
  labels: string[];
  magnitudes: number[][];
}

export interface SimulationReport {
  idealProbs: number[];
  noisyProbs: number[];
  mitigatedProbs: number[];
  sampledShotsProbs: number[];
  equivalenceFidelity: number;
  stateFidelity: number;
  statePurity: number;
  avgEntanglementEntropy: number;
  hellingerFidelity: number;
  tvd: number;
  klDivergence: number;
  shannonEntropy: number;
  scheduleDurationNs: number;
  t2BudgetPct: number;
  blochVectors: Array<[number, number, number]>;
  physicalPadStates: PhysicalPadState[];
  mutualInformation: number[][];
  densitySample: DensityMatrixSample;
  targetBitstrings: string[];
  targetIdealMass: number;
  targetNoisyMass: number;
  layerProfile: LayerTelemetry[];
  couplerTraffic: number[];
  errorBudget: ErrorBudgetBreakdown;
  snapshots: SimSnapshot[];
}

export interface ZnePoint {
  scale: number;
  label: string;
  fidelity: number;
  targetProb: number;
}

export interface ZneResult {
  points: ZnePoint[];
  mitigatedFidelity: number;
  mitigatedTargetProb: number;
  rawFidelity: number;
  rawTargetProb: number;
  gain: number;
}
