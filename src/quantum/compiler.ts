import { findEdgeError, simulateHardwareCircuit } from './simulator';
import type {
  Circuit,
  CircuitMetrics,
  HardwareTopology,
  QuantumGate,
  TopologyViolation,
  ZnePoint,
  ZneResult,
} from './types';

let gateCounter = 1;
export function nextGateId(prefix = 'g'): string {
  return `${prefix}${gateCounter++}`;
}

export function analyzeCircuit(circuit: Circuit, topology?: HardwareTopology, mapping?: number[]): CircuitMetrics {
  const layers = new Array<number>(circuit.nQubits).fill(0);
  let cnotCount = 0;
  let swapCount = 0;
  let survivalProb = 1;

  for (const gate of circuit.gates) {
    if (gate.type === 'CNOT') {
      cnotCount++;
      if (topology) {
        const p0 = mapping ? (mapping[gate.targets[0]] ?? gate.targets[0]) : gate.targets[0];
        const p1 = mapping ? (mapping[gate.targets[1]] ?? gate.targets[1]) : gate.targets[1];
        survivalProb *= 1 - findEdgeError(topology, p0, p1);
      }
    } else if (gate.type === 'SWAP') {
      swapCount++;
      cnotCount += 3;
      if (topology) {
        const p0 = mapping ? (mapping[gate.targets[0]] ?? gate.targets[0]) : gate.targets[0];
        const p1 = mapping ? (mapping[gate.targets[1]] ?? gate.targets[1]) : gate.targets[1];
        const err = findEdgeError(topology, p0, p1);
        survivalProb *= Math.pow(1 - err, 3);
      }
    } else if (topology) {
      survivalProb *= 1 - topology.singleQubitError;
    }

    const startLayer = Math.max(...gate.targets.map((t) => layers[t] ?? 0));
    for (const t of gate.targets) {
      layers[t] = startLayer + 1;
    }
  }

  return {
    gateCount: circuit.gates.length,
    cnotCount,
    swapCount,
    depth: Math.max(0, ...layers),
    estimatedError: 1 - survivalProb,
  };
}

export function isEdgeActive(topology: HardwareTopology, p0: number, p1: number): boolean {
  return topology.edges.some(
    (e) => !e.broken && ((e.u === p0 && e.v === p1) || (e.u === p1 && e.v === p0)),
  );
}

export function findPhysicalViolations(
  physicalCircuit: Circuit,
  topology: HardwareTopology,
): TopologyViolation[] {
  const identity = Array.from({ length: topology.nQubits }, (_, i) => i);
  return findViolations(physicalCircuit, topology, identity);
}

export function findViolations(
  circuit: Circuit,
  topology: HardwareTopology,
  mapping: number[],
): TopologyViolation[] {
  const out: TopologyViolation[] = [];
  for (let i = 0; i < circuit.gates.length; i++) {
    const gate = circuit.gates[i];
    if (gate.type !== 'CNOT' && gate.type !== 'SWAP') continue;
    const p0 = mapping[gate.targets[0]] ?? gate.targets[0];
    const p1 = mapping[gate.targets[1]] ?? gate.targets[1];
    if (!isEdgeActive(topology, p0, p1)) {
      const brokenMatch = topology.edges.some(
        (e) => e.broken && ((e.u === p0 && e.v === p1) || (e.u === p1 && e.v === p0)),
      );
      out.push({
        gateIndex: i,
        gateId: gate.id,
        type: gate.type,
        p0,
        p1,
        reason: brokenMatch ? 'broken-edge' : 'no-edge',
      });
    }
  }
  return out;
}

export function shortestPath(
  topology: HardwareTopology,
  src: number,
  dst: number,
): { path: number[]; cost: number } | null {
  const n = topology.nQubits;
  const dist = new Array<number>(n).fill(Infinity);
  const prev = new Array<number>(n).fill(-1);
  const visited = new Array<boolean>(n).fill(false);
  dist[src] = 0;

  for (let iter = 0; iter < n; iter++) {
    let u = -1;
    for (let i = 0; i < n; i++) {
      if (!visited[i] && (u === -1 || dist[i] < dist[u])) u = i;
    }
    if (u === -1 || dist[u] === Infinity) break;
    visited[u] = true;
    if (u === dst) break;

    for (const e of topology.edges) {
      if (e.broken) continue;
      const v = e.u === u ? e.v : e.v === u ? e.u : -1;
      if (v === -1 || visited[v]) continue;
      // Weight hop count + noise penalty so agent avoids weak/noisy couplers
      const w = 1 + e.errorRate * 25;
      if (dist[u] + w < dist[v]) {
        dist[v] = dist[u] + w;
        prev[v] = u;
      }
    }
  }

  if (dist[dst] === Infinity) return null;
  const path: number[] = [];
  let curr = dst;
  while (curr !== -1) {
    path.push(curr);
    curr = prev[curr];
  }
  path.reverse();
  return { path, cost: dist[dst] };
}

function generateMappings(nLogical: number, nPhysical: number): number[][] {
  const results: number[][] = [];
  const used = new Array<boolean>(nPhysical).fill(false);
  const curr = new Array<number>(nLogical);

  const dfs = (depth: number) => {
    if (depth === nLogical) {
      results.push([...curr]);
      return;
    }
    for (let p = 0; p < nPhysical; p++) {
      if (used[p]) continue;
      used[p] = true;
      curr[depth] = p;
      dfs(depth + 1);
      used[p] = false;
    }
  };

  dfs(0);
  return results;
}

export function chooseOptimalLayout(
  circuit: Circuit,
  topology: HardwareTopology,
): number[] {
  const nL = circuit.nQubits;
  const nP = topology.nQubits;
  const twoQubitPairs: Array<[number, number]> = [];
  for (const g of circuit.gates) {
    if (g.type === 'CNOT' || g.type === 'SWAP') {
      twoQubitPairs.push([g.targets[0], g.targets[1]]);
    }
  }

  if (twoQubitPairs.length === 0 || nP > 6) {
    return Array.from({ length: nL }, (_, i) => i);
  }

  // Exact search over layouts (at most 6! = 720 permutations -> < 1 ms)
  const candidates = generateMappings(nL, nP);
  let bestMapping = candidates[0] ?? Array.from({ length: nL }, (_, i) => i);
  let bestScore = Infinity;

  for (const map of candidates) {
    let score = 0;
    let valid = true;
    for (const [l0, l1] of twoQubitPairs) {
      const sp = shortestPath(topology, map[l0], map[l1]);
      if (!sp) {
        valid = false;
        break;
      }
      const hops = sp.path.length - 1;
      score += (hops - 1) * 3 + sp.cost;
    }
    if (valid && score < bestScore) {
      bestScore = score;
      bestMapping = map;
    }
  }

  return bestMapping;
}

/**
 * Checks if a logical circuit is a pure star-GHZ (H on root followed by CNOT(root, k))
 * and synthesizes a zero-SWAP spanning-tree GHZ directly on the active hardware coupling map!
 */
export function trySynthesizeTreeGHZ(
  circuit: Circuit,
  topology: HardwareTopology,
): { circuit: Circuit; mapping: number[]; summary: string } | null {
  if (circuit.nQubits < 3 || circuit.gates.length !== circuit.nQubits) return null;
  const first = circuit.gates[0];
  if (first.type !== 'H') return null;
  const root = first.targets[0];
  const seenTargets = new Set<number>([root]);

  for (let i = 1; i < circuit.gates.length; i++) {
    const g = circuit.gates[i];
    if (g.type !== 'CNOT' || g.targets[0] !== root || seenTargets.has(g.targets[1])) {
      return null;
    }
    seenTargets.add(g.targets[1]);
  }
  if (seenTargets.size !== circuit.nQubits) return null;

  // Find lowest-noise connected tree of size nQubits in the topology (Prim's MST)
  const nL = circuit.nQubits;
  const nP = topology.nQubits;
  let bestTree: { rootPhys: number; edges: Array<[number, number]>; totalErr: number } | null = null;

  for (let start = 0; start < nP; start++) {
    const inTree = new Set<number>([start]);
    const treeEdges: Array<[number, number]> = [];
    let totalErr = 0;

    while (inTree.size < nL) {
      let bestEdge: { u: number; v: number; err: number } | null = null;
      for (const e of topology.edges) {
        if (e.broken) continue;
        const uIn = inTree.has(e.u);
        const vIn = inTree.has(e.v);
        if (uIn === vIn) continue;
        const from = uIn ? e.u : e.v;
        const to = uIn ? e.v : e.u;
        if (!bestEdge || e.errorRate < bestEdge.err) {
          bestEdge = { u: from, v: to, err: e.errorRate };
        }
      }
      if (!bestEdge) break;
      inTree.add(bestEdge.v);
      treeEdges.push([bestEdge.u, bestEdge.v]);
      totalErr += bestEdge.err;
    }

    if (treeEdges.length === nL - 1) {
      if (!bestTree || totalErr < bestTree.totalErr) {
        bestTree = { rootPhys: start, edges: treeEdges, totalErr };
      }
    }
  }

  if (!bestTree) return null;

  // Build mapping so logical root -> bestTree.rootPhys and remaining logicals -> tree nodes
  const physNodes = [bestTree.rootPhys, ...bestTree.edges.map((e) => e[1])];
  const mapping = new Array<number>(nL);
  mapping[root] = bestTree.rootPhys;
  let nextIdx = 1;
  for (let l = 0; l < nL; l++) {
    if (l === root) continue;
    mapping[l] = physNodes[nextIdx++];
  }

  const gates: QuantumGate[] = [
    {
      id: nextGateId('opt'),
      type: 'H',
      targets: [bestTree.rootPhys],
      origin: 'optimizer',
      note: `Root Hadamard placed on P${bestTree.rootPhys}`,
    },
    ...bestTree.edges.map(([u, v]) => ({
      id: nextGateId('opt'),
      type: 'CNOT' as const,
      targets: [u, v],
      origin: 'optimizer' as const,
      note: `Spanning-tree GHZ CNOT(P${u}→P${v}), zero SWAPs needed`,
    })),
  ];

  return {
    circuit: {
      name: `${circuit.name} (Tree-Synthesized)`,
      nQubits: nP,
      gates,
    },
    mapping,
    summary: `Algebraically re-synthesized star GHZ into a hardware-native spanning tree rooted at P${bestTree.rootPhys}, eliminating all SWAP overhead.`,
  };
}

export interface RouteResult {
  physicalCircuit: Circuit;
  initialMapping: number[];
  finalMapping: number[];
  insertedSwaps: number;
  disconnected: boolean;
  routingNotes: string[];
}

export function routeCircuit(
  logicalCircuit: Circuit,
  topology: HardwareTopology,
  initialMapping: number[],
): RouteResult {
  const currMap = [...initialMapping];
  const gates: QuantumGate[] = [];
  const routingNotes: string[] = [];
  let insertedSwaps = 0;

  // Build reverse lookup: physical -> logical (or -1)
  const physToLog = new Array<number>(topology.nQubits).fill(-1);
  for (let l = 0; l < currMap.length; l++) {
    physToLog[currMap[l]] = l;
  }

  for (const gate of logicalCircuit.gates) {
    if (gate.type !== 'CNOT' && gate.type !== 'SWAP') {
      const p = currMap[gate.targets[0]];
      gates.push({
        ...gate,
        id: nextGateId('r'),
        targets: [p],
        origin: gate.origin ?? 'logical',
      });
      continue;
    }

    const l0 = gate.targets[0];
    const l1 = gate.targets[1];
    let p0 = currMap[l0];
    const p1 = currMap[l1];

    if (isEdgeActive(topology, p0, p1)) {
      gates.push({
        ...gate,
        id: nextGateId('r'),
        targets: [p0, p1],
        origin: gate.origin ?? 'logical',
      });
      continue;
    }

    const sp = shortestPath(topology, p0, p1);
    if (!sp) {
      return {
        physicalCircuit: { name: logicalCircuit.name, nQubits: topology.nQubits, gates },
        initialMapping,
        finalMapping: currMap,
        insertedSwaps,
        disconnected: true,
        routingNotes: [
          `No active coupling path between P${p0} (q${l0}) and P${p1} (q${l1}) — chip topology is partitioned by broken edges.`,
        ],
      };
    }

    // Move p0 along sp.path up to sp.path[len - 2] using adjacent SWAPs
    const routePath = sp.path;
    for (let step = 0; step < routePath.length - 2; step++) {
      const a = routePath[step];
      const b = routePath[step + 1];
      gates.push({
        id: nextGateId('sw'),
        type: 'SWAP',
        targets: [a, b],
        origin: 'router',
        note: `Inserted SWAP(P${a}↔P${b}) to route q${l0} toward P${p1}`,
      });
      insertedSwaps++;

      const logA = physToLog[a];
      const logB = physToLog[b];
      physToLog[a] = logB;
      physToLog[b] = logA;
      if (logA !== -1) currMap[logA] = b;
      if (logB !== -1) currMap[logB] = a;
      p0 = b;
    }

    routingNotes.push(
      `Routed ${gate.type}(q${l0}→q${l1}) via path ${routePath.map((p) => `P${p}`).join('→')} (+${routePath.length - 2} SWAP).`,
    );

    gates.push({
      ...gate,
      id: nextGateId('r'),
      targets: [p0, p1],
      origin: gate.origin ?? 'logical',
    });
  }

  return {
    physicalCircuit: {
      name: `${logicalCircuit.name} (Routed)`,
      nQubits: topology.nQubits,
      gates,
    },
    initialMapping,
    finalMapping: currMap,
    insertedSwaps,
    disconnected: false,
    routingNotes,
  };
}

export function decomposeSwaps(circuit: Circuit): Circuit {
  const gates: QuantumGate[] = [];
  for (const g of circuit.gates) {
    if (g.type !== 'SWAP') {
      gates.push({ ...g });
    } else {
      const [a, b] = g.targets;
      gates.push(
        { id: nextGateId('d'), type: 'CNOT', targets: [a, b], origin: 'decomposer', note: g.note },
        { id: nextGateId('d'), type: 'CNOT', targets: [b, a], origin: 'decomposer', note: 'SWAP decomposition (2/3)' },
        { id: nextGateId('d'), type: 'CNOT', targets: [a, b], origin: 'decomposer', note: 'SWAP decomposition (3/3)' },
      );
    }
  }
  return {
    name: `${circuit.name} (Basis)`,
    nQubits: circuit.nQubits,
    gates,
  };
}

function sameTargets(a: QuantumGate, b: QuantumGate): boolean {
  if (a.targets.length !== b.targets.length) return false;
  if (a.type === 'SWAP') {
    return (
      (a.targets[0] === b.targets[0] && a.targets[1] === b.targets[1]) ||
      (a.targets[0] === b.targets[1] && a.targets[1] === b.targets[0])
    );
  }
  return a.targets.every((t, idx) => t === b.targets[idx]);
}

function isSelfInverse(type: QuantumGate['type']): boolean {
  return type === 'H' || type === 'X' || type === 'Y' || type === 'Z' || type === 'CNOT' || type === 'SWAP';
}

export function optimizeCircuit(circuit: Circuit): {
  optimized: Circuit;
  removedCount: number;
  notes: string[];
} {
  let curr = circuit.gates.map((g) => ({ ...g }));
  let removedCount = 0;
  const notes: string[] = [];

  let changed = true;
  while (changed) {
    changed = false;

    // 1. Cancel adjacent self-inverse pairs acting on the same qubits (ignoring intervening gates on disjoint qubits)
    for (let i = 0; i < curr.length; i++) {
      const a = curr[i];
      if (!isSelfInverse(a.type)) continue;
      const aSet = new Set(a.targets);

      for (let j = i + 1; j < curr.length; j++) {
        const b = curr[j];
        const sharesAny = b.targets.some((t) => aSet.has(t));
        if (!sharesAny) continue;

        if (a.type === b.type && sameTargets(a, b)) {
          curr.splice(j, 1);
          curr.splice(i, 1);
          removedCount += 2;
          notes.push(`Cancelled redundant ${a.type}(${a.targets.map((p) => `P${p}`).join(',')}) pair`);
          changed = true;
        }
        break;
      }
      if (changed) break;
    }
    if (changed) continue;

    // 2. Merge consecutive rotation gates (RX, RY, RZ) on the same qubit
    for (let i = 0; i < curr.length; i++) {
      const a = curr[i];
      if (a.type !== 'RX' && a.type !== 'RY' && a.type !== 'RZ') continue;
      const q = a.targets[0];

      for (let j = i + 1; j < curr.length; j++) {
        const b = curr[j];
        if (!b.targets.includes(q)) continue;
        if (b.type === a.type && b.targets[0] === q) {
          const sum = (a.params?.[0] ?? 0) + (b.params?.[0] ?? 0);
          const norm = Math.atan2(Math.sin(sum), Math.cos(sum));
          if (Math.abs(norm) < 1e-6) {
            curr.splice(j, 1);
            curr.splice(i, 1);
            removedCount += 2;
            notes.push(`Cancelled ${a.type} rotations summing to 0 on P${q}`);
          } else {
            curr[i] = { ...a, params: [norm], origin: 'optimizer' };
            curr.splice(j, 1);
            removedCount += 1;
            notes.push(`Merged adjacent ${a.type} rotations on P${q}`);
          }
          changed = true;
        }
        break;
      }
      if (changed) break;
    }
    if (changed) continue;

    // 3. Simplify H · Z · H -> X and H · X · H -> Z on same qubit
    for (let i = 0; i + 2 < curr.length; i++) {
      const g0 = curr[i];
      const g1 = curr[i + 1];
      const g2 = curr[i + 2];
      if (
        g0.type === 'H' &&
        g2.type === 'H' &&
        (g1.type === 'Z' || g1.type === 'X') &&
        g0.targets[0] === g1.targets[0] &&
        g1.targets[0] === g2.targets[0]
      ) {
        const replacementType = g1.type === 'Z' ? 'X' : 'Z';
        curr.splice(i, 3, {
          id: nextGateId('opt'),
          type: replacementType,
          targets: [g0.targets[0]],
          origin: 'optimizer',
          note: `Simplified H·${g1.type}·H → ${replacementType}`,
        });
        removedCount += 2;
        notes.push(`Conjugation identity H·${g1.type}·H → ${replacementType} on P${g0.targets[0]}`);
        changed = true;
        break;
      }
    }
    if (changed) continue;

    // 4. Phase Clifford algebraic fusion: S·S → Z, T·T → S
    for (let i = 0; i < curr.length; i++) {
      const a = curr[i];
      if (a.type !== 'S' && a.type !== 'T') continue;
      const q = a.targets[0];
      for (let j = i + 1; j < curr.length; j++) {
        const b = curr[j];
        if (!b.targets.includes(q)) continue;
        if (b.type === a.type && b.targets[0] === q) {
          const fused: QuantumGate['type'] = a.type === 'S' ? 'Z' : 'S';
          curr[i] = {
            id: nextGateId('opt'),
            type: fused,
            targets: [q],
            origin: 'optimizer',
            note: `Fused ${a.type}·${b.type} → ${fused}`,
          };
          curr.splice(j, 1);
          removedCount += 1;
          notes.push(`Fused ${a.type}·${b.type} → ${fused} on P${q}`);
          changed = true;
        }
        break;
      }
      if (changed) break;
    }
  }

  return {
    optimized: {
      name: `${circuit.name} (Optimized)`,
      nQubits: circuit.nQubits,
      gates: curr,
    },
    removedCount,
    notes,
  };
}

function invertGate(gate: QuantumGate): QuantumGate {
  if (gate.type === 'S') {
    return { ...gate, id: nextGateId('inv'), type: 'RZ', params: [-Math.PI / 2], origin: 'mitigator' };
  }
  if (gate.type === 'T') {
    return { ...gate, id: nextGateId('inv'), type: 'RZ', params: [-Math.PI / 4], origin: 'mitigator' };
  }
  if (gate.type === 'SX') {
    return { ...gate, id: nextGateId('inv'), type: 'RX', params: [-Math.PI / 2], origin: 'mitigator' };
  }
  if (gate.type === 'RX' || gate.type === 'RY' || gate.type === 'RZ') {
    return {
      ...gate,
      id: nextGateId('inv'),
      params: [-(gate.params?.[0] ?? 0)],
      origin: 'mitigator',
    };
  }
  return { ...gate, id: nextGateId('inv'), origin: 'mitigator' };
}

export function foldCircuitForZne(circuit: Circuit, scaleFactor: 1 | 3 | 5): Circuit {
  if (scaleFactor === 1) return circuit;
  const folds = (scaleFactor - 1) / 2;
  const gates: QuantumGate[] = [];

  for (const g of circuit.gates) {
    gates.push({ ...g });
    // Fold all 2-qubit gates (or all gates if no 2-qubit gates) to amplify hardware noise cleanly
    const shouldFold = g.type === 'CNOT' || g.type === 'SWAP' || circuit.gates.every((x) => x.targets.length === 1);
    if (shouldFold) {
      for (let f = 0; f < folds; f++) {
        gates.push(invertGate(g));
        gates.push({ ...g, id: nextGateId('fld'), origin: 'mitigator' });
      }
    }
  }

  return {
    name: `${circuit.name} (ZNE ${scaleFactor}x)`,
    nQubits: circuit.nQubits,
    gates,
  };
}

export function runZneMitigation(
  logicalCircuit: Circuit,
  physicalCircuit: Circuit,
  topology: HardwareTopology,
  finalMapping: number[],
): ZneResult {
  const scales: Array<1 | 3 | 5> = [1, 3, 5];
  const points: ZnePoint[] = scales.map((scale) => {
    const folded = foldCircuitForZne(physicalCircuit, scale);
    const sim = simulateHardwareCircuit(logicalCircuit, folded, topology, finalMapping, 1);
    return {
      scale,
      label: `${scale}×`,
      fidelity: sim.stateFidelity,
      targetProb: sim.targetNoisyMass,
    };
  });

  // Quadratic Richardson extrapolation at x = 0 from x = [1, 3, 5]:
  // L0(0) = (3 * 5) / ((1 - 3)(1 - 5)) = 15/8 = 1.875
  // L1(0) = (1 * 5) / ((3 - 1)(3 - 5)) = -5/4 = -1.25
  // L2(0) = (1 * 3) / ((5 - 1)(5 - 3)) = 3/8 = 0.375
  const richardsonF =
    1.875 * points[0].fidelity - 1.25 * points[1].fidelity + 0.375 * points[2].fidelity;
  const richardsonP =
    1.875 * points[0].targetProb - 1.25 * points[1].targetProb + 0.375 * points[2].targetProb;

  const mitigatedFidelity = Math.max(points[0].fidelity, Math.min(0.999, richardsonF));
  const mitigatedTargetProb = Math.max(points[0].targetProb, Math.min(0.999, richardsonP));

  return {
    points,
    mitigatedFidelity,
    mitigatedTargetProb,
    rawFidelity: points[0].fidelity,
    rawTargetProb: points[0].targetProb,
    gain: mitigatedFidelity - points[0].fidelity,
  };
}
