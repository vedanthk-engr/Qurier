import {
  analyzeCircuit,
  chooseOptimalLayout,
  decomposeSwaps,
  findViolations,
  nextGateId,
  optimizeCircuit,
  routeCircuit,
  runZneMitigation,
  simulateHardwareCircuit,
  trySynthesizeTreeGHZ,
  type Circuit,
  type CircuitMetrics,
  type GateType,
  type HardwareTopology,
  type QuantumGate,
  type SimulationReport,
  type TopologyViolation,
  type ZneResult,
} from '../quantum';

export type AgentStageId = 'plan' | 'generate' | 'audit' | 'optimize' | 'verify';

export interface PromptPreset {
  id: string;
  label: string;
  prompt: string;
  defaultTopologyId: string;
  badge: string;
}

export const PROMPT_PRESETS: PromptPreset[] = [
  {
    id: 'ghz-3-linear',
    label: '3Q GHZ (Linear)',
    prompt: 'Create a 3-qubit GHZ state optimized for linear hardware connectivity',
    defaultTopologyId: 'linear-4',
    badge: 'Track 08 Spec',
  },
  {
    id: 'ghz-4-ring',
    label: '4Q GHZ (Fault-Aware)',
    prompt: 'Create a 4-qubit GHZ state avoiding high-noise or faulted couplers',
    defaultTopologyId: 'ring-5',
    badge: 'Fault Routing',
  },
  {
    id: 'teleport-3',
    label: 'Teleportation',
    prompt: 'Teleport qubit q0 state |+⟩ to distant qubit q2 with SWAP routing',
    defaultTopologyId: 'linear-4',
    badge: 'SWAP Routing',
  },
  {
    id: 'bv-4',
    label: 'Bernstein–Vazirani',
    prompt: 'Build a 4-qubit Bernstein-Vazirani oracle for secret string 101',
    defaultTopologyId: 't-grid-5',
    badge: 'Oracle',
  },
  {
    id: 'w-3',
    label: '3Q W-State',
    prompt: 'Create a 3-qubit symmetric W-state on Linear-4',
    defaultTopologyId: 'linear-4',
    badge: 'Entanglement',
  },
  {
    id: 'qft-3',
    label: '3Q QFT',
    prompt: 'Synthesize a 3-qubit Quantum Fourier Transform and minimize CNOTs',
    defaultTopologyId: 't-grid-5',
    badge: 'CNOT Reduction',
  },
  {
    id: 'grover-2',
    label: '2Q Grover Search',
    prompt: 'Build a 2-qubit Grover search for |11⟩ with ZNE error mitigation',
    defaultTopologyId: 'linear-4',
    badge: 'ZNE Mitigation',
  },
  {
    id: 'cluster-5',
    label: '5Q Hex Mesh',
    prompt: 'Create a 5-qubit entangled cluster state on Hex-Bridge avoiding noisy center edge',
    defaultTopologyId: 'heavy-hex-6',
    badge: 'Multi-Path',
  },
  {
    id: 'qec-bitflip',
    label: '5Q Bit-Flip QEC',
    prompt: 'Build a 5-qubit bit-flip QEC syndrome extraction circuit for T-Grid',
    defaultTopologyId: 't-grid-5',
    badge: 'Error Correction',
  },
  {
    id: 'vqe-ansatz',
    label: '4Q VQE Ansatz',
    prompt: 'Synthesize a 4-qubit VQE hardware-efficient chemistry ansatz on Cryo-Ring',
    defaultTopologyId: 'ring-5',
    badge: 'VQE Chemistry',
  },
];

export type CircuitFamily =
  | 'ghz'
  | 'teleport'
  | 'qft'
  | 'grover'
  | 'cluster'
  | 'bell'
  | 'bv'
  | 'w'
  | 'swaptest'
  | 'qec'
  | 'vqe'
  | 'dsl';

export interface ParsedIntent {
  family: CircuitFamily;
  nQubits: number;
  enableZne: boolean;
  goalSummary: string;
  constraints: string[];
  customGates?: QuantumGate[];
}

function parseDslCircuit(rawPrompt: string, maxQ: number): { nQubits: number; gates: QuantumGate[] } | null {
  if (!rawPrompt.includes(';')) return null;
  const tokens = rawPrompt
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
  if (tokens.length === 0) return null;

  const gates: QuantumGate[] = [];
  let maxUsedQ = 1;

  for (const tok of tokens) {
    if (gates.length >= 64) break;
    const m = tok.match(/^([a-zA-Z]+)(?:\(([^)]+)\))?\s+(.+)$/);
    if (!m) continue;
    let gName = m[1].toUpperCase();
    if (gName === 'CX') gName = 'CNOT';
    const paramExpr = m[2];
    const qMatches = [...m[3].matchAll(/q?(\d+)/gi)].map((x) => parseInt(x[1], 10));

    let paramVal: number | undefined;
    if (paramExpr) {
      const cleaned = paramExpr.replace(/pi/gi, String(Math.PI));
      const divM = cleaned.match(/^(-?[\d.]+)\s*\/\s*([\d.]+)$/);
      if (divM) paramVal = Number(divM[1]) / Number(divM[2]);
      else if (Number.isFinite(Number(cleaned))) paramVal = Number(cleaned);
      if (paramVal !== undefined) {
        paramVal = Math.max(-6.3, Math.min(6.3, paramVal));
      }
    }

    if ((gName === 'CNOT' || gName === 'SWAP') && qMatches.length >= 2) {
      const [a, b] = qMatches;
      if (a >= 0 && b >= 0 && a < maxQ && b < maxQ && a !== b) {
        maxUsedQ = Math.max(maxUsedQ, a, b);
        gates.push({ id: nextGateId('dsl'), type: gName, targets: [a, b], origin: 'user' });
      }
    } else if (
      ['H', 'X', 'Y', 'Z', 'S', 'T', 'SX', 'RX', 'RY', 'RZ'].includes(gName) &&
      qMatches.length >= 1
    ) {
      const q = qMatches[0];
      if (q >= 0 && q < maxQ) {
        maxUsedQ = Math.max(maxUsedQ, q);
        gates.push({
          id: nextGateId('dsl'),
          type: gName as GateType,
          targets: [q],
          params: paramVal !== undefined ? [paramVal] : undefined,
          origin: 'user',
        });
      }
    }
  }

  if (gates.length === 0) return null;
  return { nQubits: Math.min(maxQ, Math.max(2, maxUsedQ + 1)), gates };
}

export function parsePrompt(rawPrompt: string, topology: HardwareTopology): ParsedIntent {
  const maxQ = topology.nQubits;
  const dsl = parseDslCircuit(rawPrompt, maxQ);
  const brokenCount = topology.edges.filter((e) => e.broken).length;
  const constraints: string[] = [
    `Target QPU: ${topology.name} (${topology.nQubits} physical qubits)`,
    `Active couplers: ${topology.edges.length - brokenCount}/${topology.edges.length}`,
  ];
  if (brokenCount > 0) {
    constraints.push(`Faulted edges detected: ${brokenCount} (must route around)`);
  }

  if (dsl) {
    return {
      family: 'dsl',
      nQubits: dsl.nQubits,
      enableZne: true,
      goalSummary: `Custom ${dsl.nQubits}-qubit gate sequence (${dsl.gates.length} gates)`,
      constraints,
      customGates: dsl.gates,
    };
  }

  const lower = rawPrompt.toLowerCase();
  const qMatch = lower.match(/(\d+)\s*[-\s]?qubit/);
  const requestedQ = qMatch ? Math.max(2, Math.min(maxQ, parseInt(qMatch[1], 10))) : null;

  let family: CircuitFamily = 'ghz';
  if (lower.includes('qec') || lower.includes('syndrome') || lower.includes('bit-flip')) family = 'qec';
  else if (lower.includes('vqe') || lower.includes('ansatz') || lower.includes('chemistry')) family = 'vqe';
  else if (lower.includes('bernstein') || lower.includes('vazirani') || lower.includes('bv')) family = 'bv';
  else if (lower.includes('w-state') || lower.includes('w state')) family = 'w';
  else if (lower.includes('swap test') || lower.includes('swap-test')) family = 'swaptest';
  else if (lower.includes('teleport')) family = 'teleport';
  else if (lower.includes('qft') || lower.includes('fourier')) family = 'qft';
  else if (lower.includes('grover') || lower.includes('search')) family = 'grover';
  else if (lower.includes('cluster') || lower.includes('mesh')) family = 'cluster';
  else if (lower.includes('bell') && !lower.includes('ghz')) family = 'bell';

  let nQubits = requestedQ ?? 3;
  if (family === 'bell') nQubits = Math.min(maxQ, requestedQ ?? 2);
  if (family === 'teleport' || family === 'w' || family === 'swaptest') {
    nQubits = Math.min(maxQ, Math.max(3, requestedQ ?? 3));
  }
  if (family === 'qec') nQubits = Math.min(maxQ, Math.max(3, requestedQ ?? 5));
  if (family === 'vqe') nQubits = Math.min(maxQ, Math.max(3, requestedQ ?? 4));
  if (family === 'bv') nQubits = Math.min(maxQ, Math.max(3, requestedQ ?? 4));
  if (family === 'grover') nQubits = Math.min(maxQ, Math.max(2, requestedQ ?? 2));
  if (family === 'cluster') nQubits = Math.min(maxQ, requestedQ ?? Math.min(5, maxQ));
  if (family === 'qft') nQubits = Math.min(maxQ, Math.max(2, requestedQ ?? 3));
  nQubits = Math.max(2, Math.min(maxQ, nQubits));

  return {
    family,
    nQubits,
    enableZne: true,
    goalSummary: `${nQubits}-qubit ${family.toUpperCase()} circuit compiled for ${topology.name}`,
    constraints,
  };
}

export function buildLogicalCircuit(intent: ParsedIntent): Circuit {
  if (intent.family === 'dsl' && intent.customGates) {
    return {
      name: 'Custom QASM Sequence',
      nQubits: intent.nQubits,
      gates: intent.customGates.map((g) => ({ ...g })),
    };
  }

  const n = intent.nQubits;
  const gates: QuantumGate[] = [];

  switch (intent.family) {
    case 'bell': {
      gates.push(
        { id: nextGateId('l'), type: 'H', targets: [0], origin: 'logical', note: 'Create superposition on q0' },
        { id: nextGateId('l'), type: 'CNOT', targets: [0, n - 1], origin: 'logical', note: `Entangle q0 with distant q${n - 1}` },
      );
      return { name: `Bell Pair (q0, q${n - 1})`, nQubits: n, gates };
    }

    case 'ghz': {
      gates.push({ id: nextGateId('l'), type: 'H', targets: [0], origin: 'logical', note: 'Superpose anchor qubit q0' });
      for (let i = 1; i < n; i++) {
        gates.push({
          id: nextGateId('l'),
          type: 'CNOT',
          targets: [0, i],
          origin: 'logical',
          note: `Entangle q0 → q${i}`,
        });
      }
      return { name: `${n}-Qubit GHZ`, nQubits: n, gates };
    }

    case 'w': {
      // 3-qubit W state (|001> + |010> + |100>)/sqrt(3)
      const theta = 2 * Math.acos(1 / Math.sqrt(3));
      gates.push(
        { id: nextGateId('l'), type: 'RY', targets: [0], params: [theta], origin: 'logical', note: '1/3 amplitude split on q0' },
        { id: nextGateId('l'), type: 'RY', targets: [1], params: [Math.PI / 4], origin: 'logical' },
        { id: nextGateId('l'), type: 'CNOT', targets: [0, 1], origin: 'logical' },
        { id: nextGateId('l'), type: 'RY', targets: [1], params: [-Math.PI / 4], origin: 'logical' },
        { id: nextGateId('l'), type: 'CNOT', targets: [1, 2], origin: 'logical' },
        { id: nextGateId('l'), type: 'CNOT', targets: [0, 1], origin: 'logical' },
        { id: nextGateId('l'), type: 'X', targets: [0], origin: 'logical', note: 'Flip anchor into W-basis' },
      );
      return { name: '3-Qubit W-State', nQubits: n, gates };
    }

    case 'bv': {
      // Bernstein-Vazirani oracle with ancilla at q(n-1) and secret string alternating 101...
      const anc = n - 1;
      gates.push(
        { id: nextGateId('l'), type: 'X', targets: [anc], origin: 'logical', note: 'Prepare |−⟩ ancilla' },
        { id: nextGateId('l'), type: 'H', targets: [anc], origin: 'logical' },
      );
      for (let i = 0; i < anc; i++) {
        gates.push({ id: nextGateId('l'), type: 'H', targets: [i], origin: 'logical' });
      }
      for (let i = 0; i < anc; i++) {
        if (i % 2 === 0) {
          gates.push({
            id: nextGateId('l'),
            type: 'CNOT',
            targets: [i, anc],
            origin: 'logical',
            note: `Secret bit s[${i}]=1 oracle`,
          });
        }
      }
      for (let i = 0; i < anc; i++) {
        gates.push({ id: nextGateId('l'), type: 'H', targets: [i], origin: 'logical' });
      }
      return { name: `${n}Q Bernstein–Vazirani`, nQubits: n, gates };
    }

    case 'swaptest': {
      // Quantum Swap Test comparing q1 (|0>) and q2 (|1>) via ancilla q0
      gates.push(
        { id: nextGateId('l'), type: 'X', targets: [2], origin: 'logical', note: 'Prepare test state |1⟩ on q2' },
        { id: nextGateId('l'), type: 'H', targets: [0], origin: 'logical', note: 'Ancilla superposition' },
        // CSWAP decomposition proxy via Fredkin-style CNOTs between (1,2) controlled by 0
        { id: nextGateId('l'), type: 'CNOT', targets: [2, 1], origin: 'logical' },
        { id: nextGateId('l'), type: 'CNOT', targets: [0, 2], origin: 'logical' },
        { id: nextGateId('l'), type: 'CNOT', targets: [1, 2], origin: 'logical' },
        { id: nextGateId('l'), type: 'H', targets: [0], origin: 'logical', note: 'Interfere ancilla' },
      );
      return { name: '3-Qubit Swap Test', nQubits: n, gates };
    }

    case 'teleport': {
      gates.push(
        { id: nextGateId('l'), type: 'H', targets: [0], origin: 'logical', note: 'Prepare payload state |+⟩ on q0' },
        { id: nextGateId('l'), type: 'H', targets: [1], origin: 'logical', note: 'Entangle Bell channel (q1, q2)' },
        { id: nextGateId('l'), type: 'CNOT', targets: [1, 2], origin: 'logical' },
        { id: nextGateId('l'), type: 'CNOT', targets: [0, 1], origin: 'logical', note: 'Alice BSM entangle' },
        { id: nextGateId('l'), type: 'H', targets: [0], origin: 'logical', note: 'Alice BSM Hadamard' },
        { id: nextGateId('l'), type: 'CNOT', targets: [1, 2], origin: 'logical', note: 'Coherent X correction' },
        { id: nextGateId('l'), type: 'H', targets: [2], origin: 'logical', note: 'CZ basis change' },
        { id: nextGateId('l'), type: 'CNOT', targets: [0, 2], origin: 'logical', note: 'Long-range coherent Z correction q0→q2' },
        { id: nextGateId('l'), type: 'H', targets: [2], origin: 'logical', note: 'CZ basis restore' },
      );
      return { name: 'Coherent Teleportation', nQubits: n, gates };
    }

    case 'qft': {
      for (let i = 0; i < n; i++) {
        gates.push({ id: nextGateId('l'), type: 'H', targets: [i], origin: 'logical' });
        for (let j = i + 1; j < n; j++) {
          const angle = Math.PI / Math.pow(2, j - i);
          gates.push(
            { id: nextGateId('l'), type: 'RZ', targets: [j], params: [angle / 2], origin: 'logical' },
            { id: nextGateId('l'), type: 'CNOT', targets: [i, j], origin: 'logical' },
            { id: nextGateId('l'), type: 'RZ', targets: [j], params: [-angle / 2], origin: 'logical' },
            { id: nextGateId('l'), type: 'CNOT', targets: [i, j], origin: 'logical' },
          );
        }
      }
      if (n >= 2) {
        gates.push({ id: nextGateId('l'), type: 'SWAP', targets: [0, n - 1], origin: 'logical', note: 'QFT bit-reversal SWAP' });
      }
      return { name: `${n}-Qubit QFT`, nQubits: n, gates };
    }

    case 'grover': {
      gates.push(
        { id: nextGateId('l'), type: 'H', targets: [0], origin: 'logical' },
        { id: nextGateId('l'), type: 'H', targets: [1], origin: 'logical' },
        { id: nextGateId('l'), type: 'H', targets: [1], origin: 'logical' },
        { id: nextGateId('l'), type: 'CNOT', targets: [0, 1], origin: 'logical', note: 'Oracle CZ marks |11⟩' },
        { id: nextGateId('l'), type: 'H', targets: [1], origin: 'logical' },
        { id: nextGateId('l'), type: 'H', targets: [0], origin: 'logical' },
        { id: nextGateId('l'), type: 'H', targets: [1], origin: 'logical' },
        { id: nextGateId('l'), type: 'X', targets: [0], origin: 'logical' },
        { id: nextGateId('l'), type: 'X', targets: [1], origin: 'logical' },
        { id: nextGateId('l'), type: 'H', targets: [1], origin: 'logical' },
        { id: nextGateId('l'), type: 'CNOT', targets: [0, 1], origin: 'logical', note: 'Diffusion reflection' },
        { id: nextGateId('l'), type: 'H', targets: [1], origin: 'logical' },
        { id: nextGateId('l'), type: 'X', targets: [0], origin: 'logical' },
        { id: nextGateId('l'), type: 'X', targets: [1], origin: 'logical' },
        { id: nextGateId('l'), type: 'H', targets: [0], origin: 'logical' },
        { id: nextGateId('l'), type: 'H', targets: [1], origin: 'logical' },
      );
      return { name: '2-Qubit Grover (|11⟩)', nQubits: n, gates };
    }

    case 'qec': {
      // 3-Qubit Repetition Encode + Bit-Flip Syndrome Extraction (q0..q2 data, q3..q4 ancillas)
      gates.push(
        { id: nextGateId('l'), type: 'H', targets: [0], origin: 'logical', note: 'Prepare logical |+⟩' },
        { id: nextGateId('l'), type: 'CNOT', targets: [0, 1], origin: 'logical', note: 'Encode redundancy q1' },
        { id: nextGateId('l'), type: 'CNOT', targets: [0, 2], origin: 'logical', note: 'Encode redundancy q2' },
        { id: nextGateId('l'), type: 'X', targets: [1], origin: 'logical', note: 'Inject bit-flip fault on q1' },
      );
      if (n >= 5) {
        gates.push(
          { id: nextGateId('l'), type: 'CNOT', targets: [0, 3], origin: 'logical', note: 'Syndrome Z0Z1 → anc3' },
          { id: nextGateId('l'), type: 'CNOT', targets: [1, 3], origin: 'logical' },
          { id: nextGateId('l'), type: 'CNOT', targets: [1, 4], origin: 'logical', note: 'Syndrome Z1Z2 → anc4' },
          { id: nextGateId('l'), type: 'CNOT', targets: [2, 4], origin: 'logical' },
        );
      }
      return { name: '[[3,1,3]] Bit-Flip QEC', nQubits: n, gates };
    }

    case 'vqe': {
      const angles = [Math.PI / 3, Math.PI / 5, Math.PI / 4, -Math.PI / 6];
      for (let i = 0; i < n; i++) {
        gates.push({
          id: nextGateId('l'),
          type: 'RY',
          targets: [i],
          params: [angles[i % angles.length]],
          origin: 'logical',
          note: 'VQE variational ansatz layer 1',
        });
      }
      for (let i = 0; i < n - 1; i++) {
        gates.push({ id: nextGateId('l'), type: 'CNOT', targets: [i, i + 1], origin: 'logical' });
      }
      if (n >= 3) {
        gates.push({ id: nextGateId('l'), type: 'CNOT', targets: [n - 1, 0], origin: 'logical', note: 'Circular VQE entangler' });
      }
      for (let i = 0; i < n; i++) {
        gates.push({
          id: nextGateId('l'),
          type: 'RZ',
          targets: [i],
          params: [angles[(i + 1) % angles.length] * 0.8],
          origin: 'logical',
        });
      }
      return { name: `${n}Q VQE Ansatz`, nQubits: n, gates };
    }

    case 'cluster':
    default: {
      for (let i = 0; i < n; i++) {
        gates.push({ id: nextGateId('l'), type: 'H', targets: [i], origin: 'logical' });
      }
      for (let i = 0; i < n - 1; i++) {
        gates.push({ id: nextGateId('l'), type: 'CNOT', targets: [i, i + 1], origin: 'logical' });
      }
      if (n >= 4) {
        gates.push({ id: nextGateId('l'), type: 'CNOT', targets: [0, n - 1], origin: 'logical', note: 'Long-range ring closure' });
      }
      return { name: `${n}-Qubit Cluster Mesh`, nQubits: n, gates };
    }
  }
}

export interface AgentStepTrace {
  id: AgentStageId;
  index: number;
  title: string;
  toolCall: string;
  status: 'ok' | 'warn' | 'error';
  summary: string;
  details: string[];
}

export interface NoiseSweepPoint {
  noiseMultiplier: string;
  naive: number;
  optimized: number;
  zne: number;
}

export interface AgentRunResult {
  prompt: string;
  topologyId: string;
  intent: ParsedIntent;
  logicalCircuit: Circuit;
  naiveInitialMapping: number[];
  naiveRoutedCircuit: Circuit;
  naiveFinalMapping: number[];
  naiveMetrics: CircuitMetrics;
  naiveSim: SimulationReport | null;
  optimizedInitialMapping: number[];
  optimizedCircuit: Circuit;
  optimizedFinalMapping: number[];
  optimizedMetrics: CircuitMetrics;
  optimizedSim: SimulationReport | null;
  violations: TopologyViolation[];
  zne: ZneResult | null;
  noiseSweep: NoiseSweepPoint[];
  disconnected: boolean;
  steps: AgentStepTrace[];
  cnotSaved: number;
  swapSaved: number;
}

export function compileLogicalCircuit(
  prompt: string,
  logicalCircuit: Circuit,
  topology: HardwareTopology,
  intentOverride?: ParsedIntent,
  customPlanRationale?: string,
): AgentRunResult {
  const intent = intentOverride ?? parsePrompt(prompt, topology);
  const naiveInitialMapping = Array.from({ length: logicalCircuit.nQubits }, (_, i) => i);

  const planStep: AgentStepTrace = {
    id: 'plan',
    index: 1,
    title: 'Plan & Parse Intent',
    toolCall: `parse_quantum_intent(prompt, topology="${topology.id}")`,
    status: 'ok',
    summary: customPlanRationale ?? `Targeting ${intent.goalSummary}.`,
    details: [
      ...intent.constraints,
      `Strategy: check native layout & algebraic synthesis before SWAP insertion.`,
    ],
  };

  const logicalMetrics = analyzeCircuit(logicalCircuit);
  const genStep: AgentStepTrace = {
    id: 'generate',
    index: 2,
    title: 'Generate Logical Circuit',
    toolCall: `synthesize_logical("${intent.family}", n=${logicalCircuit.nQubits})`,
    status: 'ok',
    summary: `Synthesized ${logicalMetrics.gateCount} logical gates (${logicalMetrics.cnotCount} CNOTs, depth ${logicalMetrics.depth}).`,
    details: [
      `Circuit: ${logicalCircuit.name}`,
      `Ideal logical statevector acts on ${1 << logicalCircuit.nQubits} basis amplitudes.`,
    ],
  };

  const violations = findViolations(logicalCircuit, topology, naiveInitialMapping);
  const naiveRoute = routeCircuit(logicalCircuit, topology, naiveInitialMapping);
  const naiveDecomposed = decomposeSwaps(naiveRoute.physicalCircuit);
  const naiveMetrics = analyzeCircuit(naiveDecomposed, topology);

  const auditStep: AgentStepTrace = {
    id: 'audit',
    index: 3,
    title: 'Audit Coupling Map',
    toolCall: `check_coupling_map(circuit, mapping=[${naiveInitialMapping.map((p) => `P${p}`).join(',')}])`,
    status: naiveRoute.disconnected ? 'error' : violations.length > 0 ? 'warn' : 'ok',
    summary: naiveRoute.disconnected
      ? 'Hardware graph is disconnected across required qubits!'
      : violations.length > 0
        ? `Found ${violations.length} coupling violation(s) on trivial layout.`
        : 'All 2-qubit gates match nearest-neighbor couplers.',
    details:
      violations.length > 0
        ? violations.map(
            (v) =>
              `Gate #${v.gateIndex + 1} ${v.type}(P${v.p0}, P${v.p1}): ${
                v.reason === 'broken-edge' ? 'coupler faulted/offline' : 'not physically connected'
              }`,
          )
        : ['Zero non-adjacent CNOTs under initial layout.'],
  };

  const treeAttempt = trySynthesizeTreeGHZ(logicalCircuit, topology);
  const bestLayout = chooseOptimalLayout(logicalCircuit, topology);
  const smartRoute = routeCircuit(logicalCircuit, topology, bestLayout);
  const smartDecomposed = decomposeSwaps(smartRoute.physicalCircuit);
  const smartOpt = optimizeCircuit(smartDecomposed);
  const smartOptMetrics = analyzeCircuit(smartOpt.optimized, topology);

  let chosenInitialMapping = bestLayout;
  let chosenCircuit = smartOpt.optimized;
  let chosenFinalMapping = smartRoute.finalMapping;
  let chosenMetrics = smartOptMetrics;
  let disconnected = smartRoute.disconnected;
  const optDetails: string[] = [];

  if (treeAttempt) {
    const treeOpt = optimizeCircuit(treeAttempt.circuit);
    const treeMetrics = analyzeCircuit(treeOpt.optimized, topology);
    if (treeMetrics.cnotCount <= smartOptMetrics.cnotCount) {
      chosenInitialMapping = treeAttempt.mapping;
      chosenCircuit = treeOpt.optimized;
      chosenFinalMapping = treeAttempt.mapping;
      chosenMetrics = treeMetrics;
      disconnected = false;
      optDetails.push(treeAttempt.summary);
    }
  }

  if (optDetails.length === 0) {
    optDetails.push(
      `Noise-aware layout: ${chosenInitialMapping.map((p, l) => `q${l}→P${p}`).join(', ')}`,
    );
    if (smartRoute.routingNotes.length > 0) {
      optDetails.push(...smartRoute.routingNotes);
    } else {
      optDetails.push('Layout eliminated need for extra SWAP routing.');
    }
    if (smartOpt.removedCount > 0) {
      optDetails.push(`Peephole optimizer cancelled ${smartOpt.removedCount} redundant gate(s).`);
      optDetails.push(...smartOpt.notes.slice(0, 3));
    }
  }

  const cnotSaved = Math.max(0, naiveMetrics.cnotCount - chosenMetrics.cnotCount);
  const swapSaved = Math.max(0, naiveRoute.insertedSwaps - (treeAttempt ? 0 : smartRoute.insertedSwaps));

  const optimizeStep: AgentStepTrace = {
    id: 'optimize',
    index: 4,
    title: 'Route SWAPs & Optimize',
    toolCall: treeAttempt
      ? 'synthesize_tree_ghz() + cancel_redundant_gates()'
      : 'noise_aware_layout() + dijkstra_swap() + optimize_peephole()',
    status: disconnected ? 'error' : 'ok',
    summary: disconnected
      ? 'Unable to route: faulted edges isolated required physical qubits.'
      : `Reduced CNOTs ${naiveMetrics.cnotCount} → ${chosenMetrics.cnotCount} (saved ${cnotSaved}), depth ${naiveMetrics.depth} → ${chosenMetrics.depth}.`,
    details: optDetails,
  };

  let naiveSim: SimulationReport | null = null;
  let optimizedSim: SimulationReport | null = null;
  let zne: ZneResult | null = null;
  const noiseSweep: NoiseSweepPoint[] = [];

  if (!disconnected) {
    naiveSim = simulateHardwareCircuit(
      logicalCircuit,
      naiveDecomposed,
      topology,
      naiveRoute.finalMapping,
      1,
    );
    optimizedSim = simulateHardwareCircuit(
      logicalCircuit,
      chosenCircuit,
      topology,
      chosenFinalMapping,
      1,
    );
    zne = runZneMitigation(logicalCircuit, chosenCircuit, topology, chosenFinalMapping);

    // Compute sensitivity stress-test curve across 0.5x .. 2.5x noise scales
    for (const scale of [0.5, 1.0, 1.5, 2.0, 2.5]) {
      const nSim = simulateHardwareCircuit(
        logicalCircuit,
        naiveDecomposed,
        topology,
        naiveRoute.finalMapping,
        scale,
      );
      const oSim = simulateHardwareCircuit(
        logicalCircuit,
        chosenCircuit,
        topology,
        chosenFinalMapping,
        scale,
      );
      const estZne = Math.min(0.999, oSim.stateFidelity + zne.gain * scale * 0.75);
      noiseSweep.push({
        noiseMultiplier: `${scale}×`,
        naive: Number((nSim.stateFidelity * 100).toFixed(1)),
        optimized: Number((oSim.stateFidelity * 100).toFixed(1)),
        zne: Number((estZne * 100).toFixed(1)),
      });
    }
  }

  const verifyStep: AgentStepTrace = {
    id: 'verify',
    index: 5,
    title: 'Simulate & ZNE Mitigate',
    toolCall: 'run_density_matrix() + zne_gate_folding(scales=[1,3,5])',
    status: disconnected ? 'error' : 'ok',
    summary:
      optimizedSim && naiveSim && zne
        ? `Hardware fidelity ${(naiveSim.stateFidelity * 100).toFixed(1)}% → ${(
            optimizedSim.stateFidelity * 100
          ).toFixed(1)}% (ZNE ${(zne.mitigatedFidelity * 100).toFixed(1)}%).`
        : 'Verification halted because chip topology is partitioned.',
    details:
      optimizedSim && naiveSim && zne
        ? [
            `Naïve routed fidelity: ${(naiveSim.stateFidelity * 100).toFixed(2)}%`,
            `Agent-optimized fidelity: ${(optimizedSim.stateFidelity * 100).toFixed(2)}%`,
            `ZNE mitigated (1×/3×/5× folding): ${(zne.mitigatedFidelity * 100).toFixed(2)}% (+${(
              zne.gain * 100
            ).toFixed(2)}%)`,
          ]
        : ['Restore a broken coupler on the 3D chip to reconnect the QPU.'],
  };

  return {
    prompt,
    topologyId: topology.id,
    intent,
    logicalCircuit,
    naiveInitialMapping,
    naiveRoutedCircuit: naiveDecomposed,
    naiveFinalMapping: naiveRoute.finalMapping,
    naiveMetrics,
    naiveSim,
    optimizedInitialMapping: chosenInitialMapping,
    optimizedCircuit: chosenCircuit,
    optimizedFinalMapping: chosenFinalMapping,
    optimizedMetrics: chosenMetrics,
    optimizedSim,
    violations,
    zne,
    noiseSweep,
    disconnected,
    steps: [planStep, genStep, auditStep, optimizeStep, verifyStep],
    cnotSaved,
    swapSaved,
  };
}

export function runAgentWorkflow(prompt: string, topology: HardwareTopology): AgentRunResult {
  const intent = parsePrompt(prompt, topology);
  const logicalCircuit = buildLogicalCircuit(intent);
  return compileLogicalCircuit(prompt, logicalCircuit, topology, intent);
}

export interface CrossHardwareBenchmarkRow {
  topologyId: string;
  topologyName: string;
  nQubits: number;
  supported: boolean;
  cnotCount: number;
  depth: number;
  latencyNs: number;
  fidelityPct: number;
  znePct: number;
}

export function benchmarkAcrossTopologies(
  logicalCircuit: Circuit,
  topologies: HardwareTopology[],
): CrossHardwareBenchmarkRow[] {
  return topologies.map((topo) => {
    if (logicalCircuit.nQubits > topo.nQubits) {
      return {
        topologyId: topo.id,
        topologyName: topo.name,
        nQubits: topo.nQubits,
        supported: false,
        cnotCount: 0,
        depth: 0,
        latencyNs: 0,
        fidelityPct: 0,
        znePct: 0,
      };
    }
    const res = compileLogicalCircuit('Cross-Hardware Benchmark', logicalCircuit, topo);
    return {
      topologyId: topo.id,
      topologyName: topo.name,
      nQubits: topo.nQubits,
      supported: !res.disconnected,
      cnotCount: res.optimizedMetrics.cnotCount,
      depth: res.optimizedMetrics.depth,
      latencyNs: res.optimizedSim?.scheduleDurationNs ?? 0,
      fidelityPct: res.optimizedSim ? Number((res.optimizedSim.stateFidelity * 100).toFixed(1)) : 0,
      znePct: res.zne ? Number((res.zne.mitigatedFidelity * 100).toFixed(1)) : 0,
    };
  });
}
