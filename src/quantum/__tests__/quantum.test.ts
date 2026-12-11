import { describe, expect, it } from 'vitest';
import {
  PROMPT_PRESETS,
  benchmarkAcrossTopologies,
  compileLogicalCircuit,
  parsePrompt,
  runAgentWorkflow,
} from '../../agent/agent';
import {
  TOPOLOGIES,
  analyzeCircuit,
  decomposeSwaps,
  findPhysicalViolations,
  foldCircuitForZne,
  getTopology,
  optimizeCircuit,
  routeCircuit,
  runZneMitigation,
  simulateHardwareCircuit,
  simulateIdealStatevector,
  toOpenQASM3,
  toQiskitPython,
  type Circuit,
} from '../index';

describe('Quantum Statevector, Density Matrix & Bloch Vectors', () => {
  it('simulates ideal 3-qubit GHZ state probabilities accurately', () => {
    const ghz: Circuit = {
      name: 'GHZ-3',
      nQubits: 3,
      gates: [
        { id: '1', type: 'H', targets: [0] },
        { id: '2', type: 'CNOT', targets: [0, 1] },
        { id: '3', type: 'CNOT', targets: [0, 2] },
      ],
    };
    const ideal = simulateIdealStatevector(ghz);
    expect(ideal.probs[0]).toBeCloseTo(0.5, 10);
    expect(ideal.probs[7]).toBeCloseTo(0.5, 10);
    expect(ideal.blochVectors).toHaveLength(3);
    expect(ideal.snapshots).toHaveLength(4);
  });

  it('computes reduced density-matrix Bloch vectors & purity accurately', () => {
    const topo = getTopology('linear-4');
    topo.edges.forEach((e) => {
      e.errorRate = 0;
    });
    topo.singleQubitError = 0;
    topo.readoutError = 0;

    // Product state |+> on P0, |0> on P1..P3 -> purity 1.0, Bloch_X(P0) = 1
    const prod: Circuit = {
      name: 'Prod',
      nQubits: 2,
      gates: [{ id: '1', type: 'H', targets: [0] }],
    };
    const prodSim = simulateHardwareCircuit(prod, prod, topo, [0, 1], 1);
    expect(prodSim.physicalPadStates[0].bloch[0]).toBeCloseTo(1, 8);
    expect(prodSim.physicalPadStates[0].purity).toBeCloseTo(1, 8);
    expect(prodSim.avgEntanglementEntropy).toBeCloseTo(0, 8);
    expect(prodSim.physicalPadStates[1].bloch[2]).toBeCloseTo(1, 8);

    // Maximally entangled Bell pair (P0, P1) -> reduced purity = 0.5, S1 = 1 bit, schedule = 35 + 280 ns
    const bell: Circuit = {
      name: 'Bell',
      nQubits: 2,
      gates: [
        { id: '1', type: 'H', targets: [0] },
        { id: '2', type: 'CNOT', targets: [0, 1] },
      ],
    };
    const bellSim = simulateHardwareCircuit(bell, bell, topo, [0, 1], 1);
    expect(bellSim.physicalPadStates[0].purity).toBeCloseTo(0.5, 8);
    expect(bellSim.physicalPadStates[1].purity).toBeCloseTo(0.5, 8);
    expect(bellSim.avgEntanglementEntropy).toBeCloseTo(1, 8);
    expect(bellSim.statePurity).toBeCloseTo(1, 8);
    expect(bellSim.hellingerFidelity).toBeCloseTo(1, 8);
    expect(bellSim.scheduleDurationNs).toBe(315);
    expect(bellSim.couplerTraffic[0]).toBe(1);
    expect(bellSim.mutualInformation[0][1]).toBeCloseTo(2, 5);
    expect(bellSim.mutualInformation[0][2]).toBeCloseTo(0, 5);
    expect(bellSim.densitySample.magnitudes[0][bellSim.densitySample.magnitudes.length - 1]).toBeCloseTo(
      0.5,
      3,
    );
  });

  it('tracks physical SWAP permutation exactly on noisy density matrix', () => {
    const bell: Circuit = {
      name: 'Bell-02',
      nQubits: 3,
      gates: [
        { id: '1', type: 'H', targets: [0] },
        { id: '2', type: 'CNOT', targets: [0, 2] },
      ],
    };
    const topo = getTopology('linear-4');
    topo.edges.forEach((e) => {
      e.errorRate = 0;
    });
    topo.singleQubitError = 0;
    topo.readoutError = 0;

    const routed = routeCircuit(bell, topo, [0, 1, 2]);
    expect(routed.insertedSwaps).toBe(1);
    const decomposed = decomposeSwaps(routed.physicalCircuit);

    const sim = simulateHardwareCircuit(bell, decomposed, topo, routed.finalMapping, 1);
    expect(sim.stateFidelity).toBeCloseTo(1, 10);
    expect(sim.noisyProbs[0]).toBeCloseTo(0.5, 10);
    expect(sim.noisyProbs[5]).toBeCloseTo(0.5, 10);
  });

  it('preserves ideal unitary under ZNE gate folding (1x, 3x, 5x)', () => {
    const topo = getTopology('linear-4');
    const c: Circuit = {
      name: 'Test',
      nQubits: 3,
      gates: [
        { id: '1', type: 'H', targets: [0] },
        { id: '2', type: 'RZ', targets: [1], params: [Math.PI / 3] },
        { id: '3', type: 'CNOT', targets: [0, 1] },
        { id: '4', type: 'CNOT', targets: [1, 2] },
      ],
    };

    const f3 = foldCircuitForZne(c, 3);
    const f5 = foldCircuitForZne(c, 5);
    const p1 = simulateIdealStatevector(c).probs;
    const p3 = simulateIdealStatevector(f3).probs;
    const p5 = simulateIdealStatevector(f5).probs;

    for (let i = 0; i < p1.length; i++) {
      expect(p3[i]).toBeCloseTo(p1[i], 10);
      expect(p5[i]).toBeCloseTo(p1[i], 10);
    }

    const zne = runZneMitigation(c, c, topo, [0, 1, 2]);
    expect(zne.points[0].fidelity).toBeGreaterThan(zne.points[1].fidelity);
    expect(zne.points[1].fidelity).toBeGreaterThan(zne.points[2].fidelity);
    expect(zne.mitigatedFidelity).toBeGreaterThanOrEqual(zne.rawFidelity);
  });
});

describe('Compiler Passes, QASM/Qiskit Export & Autonomous AI Agent', () => {
  it('detects coupling violations and optimizes 3Q GHZ on Linear-4 saving CNOTs', () => {
    const topo = getTopology('linear-4');
    const run = runAgentWorkflow(PROMPT_PRESETS[0].prompt, topo);

    expect(run.violations.length).toBeGreaterThan(0);
    expect(run.naiveMetrics.cnotCount).toBe(5);
    expect(run.optimizedMetrics.cnotCount).toBe(2);
    expect(run.cnotSaved).toBe(3);
    expect(run.optimizedSim!.stateFidelity).toBeGreaterThan(run.naiveSim!.stateFidelity);
    expect(run.noiseSweep).toHaveLength(5);
    expect(run.steps).toHaveLength(5);
  });

  it('cancels redundant gates and H·Z·H -> X in peephole optimizer', () => {
    const c: Circuit = {
      name: 'Redundant',
      nQubits: 2,
      gates: [
        { id: '1', type: 'H', targets: [0] },
        { id: '2', type: 'Z', targets: [0] },
        { id: '3', type: 'H', targets: [0] },
        { id: '4', type: 'CNOT', targets: [0, 1] },
        { id: '5', type: 'CNOT', targets: [0, 1] },
      ],
    };
    const { optimized, removedCount } = optimizeCircuit(c);
    expect(removedCount).toBe(4);
    expect(optimized.gates).toHaveLength(1);
    expect(optimized.gates[0].type).toBe('X');
  });

  it('parses inline QASM-style DSL prompts and exports OpenQASM 3.0 & Qiskit', () => {
    const topo = getTopology('linear-4');
    const intent = parsePrompt('H q0; RZ(pi/4) q1; CNOT q0, q2', topo);
    expect(intent.family).toBe('dsl');
    expect(intent.nQubits).toBe(3);

    const run = runAgentWorkflow('H q0; RZ(pi/4) q1; CNOT q0, q2', topo);
    expect(run.disconnected).toBe(false);
    expect(findPhysicalViolations(run.optimizedCircuit, topo)).toHaveLength(0);

    const qasm = toOpenQASM3(run.optimizedCircuit);
    expect(qasm).toContain('OPENQASM 3.0;');
    expect(qasm).toContain('rz(pi/4)');

    const py = toQiskitPython(run.optimizedCircuit, topo, run.optimizedInitialMapping);
    expect(py).toContain('from qiskit import QuantumCircuit');
    expect(py).toContain('CouplingMap');
  });

  it('routes around broken coupler edges on Ring-5 and reports partition when fully cut', () => {
    const ring = getTopology('ring-5');
    ring.edges[0].broken = true;
    const run = runAgentWorkflow('Create a 4-qubit GHZ state', ring);
    expect(run.disconnected).toBe(false);
    expect(findPhysicalViolations(run.optimizedCircuit, ring)).toHaveLength(0);
    expect(analyzeCircuit(run.optimizedCircuit).cnotCount).toBeGreaterThanOrEqual(3);

    ring.edges[4].broken = true;
    const partitioned = runAgentWorkflow('Create a 5-qubit GHZ state', ring);
    expect(partitioned.disconnected).toBe(true);
  });

  it('supports live recompilation of custom user-edited circuits', () => {
    const topo = getTopology('t-grid-5');
    const custom: Circuit = {
      name: 'User Custom',
      nQubits: 4,
      gates: [
        { id: 'u1', type: 'H', targets: [0] },
        { id: 'u2', type: 'CNOT', targets: [0, 3] },
        { id: 'u3', type: 'CNOT', targets: [3, 2] },
      ],
    };
    const res = compileLogicalCircuit('Custom', custom, topo);
    expect(res.disconnected).toBe(false);
    expect(findPhysicalViolations(res.optimizedCircuit, topo)).toHaveLength(0);
    expect(res.optimizedSim!.stateFidelity).toBeGreaterThan(0.8);
  });

  it('runs all 8 preset agent workflows cleanly (including BV and W-State)', () => {
    for (const preset of PROMPT_PRESETS) {
      const topo = getTopology(preset.defaultTopologyId);
      const res = runAgentWorkflow(preset.prompt, topo);
      expect(res.disconnected).toBe(false);
      expect(res.optimizedSim).not.toBeNull();
      expect(res.optimizedSim!.stateFidelity).toBeGreaterThan(0.5);
      expect(res.optimizedSim!.equivalenceFidelity).toBeGreaterThan(0.999);
    }
  });

  it('recovers readout probabilities via M^-1 inversion, samples shots, and fuses Clifford phases', () => {
    const topo = getTopology('linear-4');
    topo.edges.forEach((e) => {
      e.errorRate = 0;
    });
    topo.singleQubitError = 0;
    topo.readoutError = 0.08;

    const bell: Circuit = {
      name: 'Bell-RO',
      nQubits: 2,
      gates: [
        { id: 'r1', type: 'H', targets: [0] },
        { id: 'r2', type: 'CNOT', targets: [0, 1] },
      ],
    };
    const sim = simulateHardwareCircuit(bell, bell, topo, [0, 1], 1);
    expect(sim.mitigatedProbs[0]).toBeCloseTo(0.5, 4);
    expect(sim.mitigatedProbs[3]).toBeCloseTo(0.5, 4);
    expect(sim.sampledShotsProbs.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);

    const clifford: Circuit = {
      name: 'Clifford',
      nQubits: 1,
      gates: [
        { id: 'c1', type: 'T', targets: [0] },
        { id: 'c2', type: 'T', targets: [0] },
        { id: 'c3', type: 'S', targets: [0] },
      ],
    };
    const opt = optimizeCircuit(clifford);
    expect(opt.optimized.gates).toHaveLength(1);
    expect(opt.optimized.gates[0].type).toBe('Z');
  });

  it('extracts QEC bit-flip syndrome, benchmarks across topologies, and sanitizes exports', () => {
    const tGrid = getTopology('t-grid-5');
    const qecRun = runAgentWorkflow('Build a 5-qubit bit-flip QEC syndrome extraction circuit', tGrid);
    expect(qecRun.disconnected).toBe(false);
    expect(qecRun.optimizedSim!.equivalenceFidelity).toBeCloseTo(1, 5);
    // For X fault on q1, syndrome ancillas (q3, q4) = (1, 1) -> ideal probs reside strictly in indices ending with 11 (mod 4 === 3)
    let validSyndromeMass = 0;
    qecRun.optimizedSim!.idealProbs.forEach((p, idx) => {
      if ((idx & 0b11) === 0b11) validSyndromeMass += p;
    });
    expect(validSyndromeMass).toBeCloseTo(1, 5);

    const bench = benchmarkAcrossTopologies(qecRun.logicalCircuit, TOPOLOGIES);
    expect(bench).toHaveLength(TOPOLOGIES.length);
    expect(bench.find((r) => r.topologyId === 'linear-4')?.supported).toBe(false);
    expect(bench.find((r) => r.topologyId === 't-grid-5')?.supported).toBe(true);

    const dirty: Circuit = {
      name: 'Unsafe\n// inject',
      nQubits: 2,
      gates: [{ id: 's1', type: 'H', targets: [0], note: 'line1\nline2' }],
    };
    const qasm = toOpenQASM3(dirty);
    expect(qasm).not.toContain('\ninject');
    expect(qasm).not.toContain('line1\nline2');
  });
});
