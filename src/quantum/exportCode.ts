import type { Circuit, HardwareTopology, QuantumGate } from './types';

function formatParam(rad: number): string {
  const ratio = rad / Math.PI;
  if (Math.abs(ratio - 0.5) < 1e-6) return 'pi/2';
  if (Math.abs(ratio + 0.5) < 1e-6) return '-pi/2';
  if (Math.abs(ratio - 0.25) < 1e-6) return 'pi/4';
  if (Math.abs(ratio + 0.25) < 1e-6) return '-pi/4';
  if (Math.abs(ratio - 1) < 1e-6) return 'pi';
  return rad.toFixed(4);
}

function safeComment(raw: string): string {
  return raw.replace(/[\r\n\u0000-\u001f\u007f]/g, ' ').trim();
}

function gateToQasmLine(g: QuantumGate): string {
  const comment = g.note ? ` // [${g.origin ?? 'logical'}] ${safeComment(g.note)}` : '';
  switch (g.type) {
    case 'CNOT':
      return `cx q[${g.targets[0]}], q[${g.targets[1]}];${comment}`;
    case 'SWAP':
      return `swap q[${g.targets[0]}], q[${g.targets[1]}];${comment}`;
    case 'RX':
    case 'RY':
    case 'RZ':
      return `${g.type.toLowerCase()}(${formatParam(g.params?.[0] ?? 0)}) q[${g.targets[0]}];${comment}`;
    default:
      return `${g.type.toLowerCase()} q[${g.targets[0]}];${comment}`;
  }
}

export function toOpenQASM3(circuit: Circuit): string {
  const lines = [
    'OPENQASM 3.0;',
    'include "stdgates.inc";',
    `// ${safeComment(circuit.name)}`,
    `qubit[${circuit.nQubits}] q;`,
    `bit[${circuit.nQubits}] c;`,
    '',
    ...circuit.gates.map(gateToQasmLine),
    '',
    'c = measure q;',
  ];
  return lines.join('\n');
}

export function toQiskitPython(
  circuit: Circuit,
  topology: HardwareTopology,
  initialMapping: number[],
): string {
  const edgesLiteral = topology.edges
    .filter((e) => !e.broken)
    .map((e) => `[${e.u}, ${e.v}], [${e.v}, ${e.u}]`)
    .join(', ');

  const gateLines = circuit.gates.map((g) => {
    const comment = g.note ? `  # ${safeComment(g.note)}` : '';
    switch (g.type) {
      case 'CNOT':
        return `qc.cx(${g.targets[0]}, ${g.targets[1]})${comment}`;
      case 'SWAP':
        return `qc.swap(${g.targets[0]}, ${g.targets[1]})${comment}`;
      case 'RX':
      case 'RY':
      case 'RZ':
        return `qc.${g.type.toLowerCase()}(${formatParam(g.params?.[0] ?? 0).replace(/pi/g, 'np.pi')}, ${g.targets[0]})${comment}`;
      default:
        return `qc.${g.type.toLowerCase()}(${g.targets[0]})${comment}`;
    }
  });

  return [
    'import numpy as np',
    'from qiskit import QuantumCircuit',
    'from qiskit.transpiler import CouplingMap',
    '',
    `# Hardware: ${topology.name} (${topology.subtitle})`,
    `# Agent initial layout: ${initialMapping.map((p, l) => `q${l}->P${p}`).join(', ')}`,
    `coupling_map = CouplingMap([${edgesLiteral}])`,
    '',
    `qc = QuantumCircuit(${circuit.nQubits}, ${circuit.nQubits})`,
    ...gateLines,
    'qc.measure_all()',
    'print(qc.draw())',
  ].join('\n');
}
