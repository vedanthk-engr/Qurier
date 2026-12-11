import type {
  Circuit,
  ErrorBudgetBreakdown,
  GateType,
  HardwareTopology,
  LayerTelemetry,
  PhysicalPadState,
  QuantumGate,
  SimSnapshot,
  SimulationReport,
} from './types';

interface Complex2x2 {
  re: [number, number, number, number];
  im: [number, number, number, number];
}

const INV_SQRT2 = Math.SQRT1_2;

export function getSingleQubitMatrix(type: GateType, params: number[] = []): Complex2x2 {
  switch (type) {
    case 'H':
      return {
        re: [INV_SQRT2, INV_SQRT2, INV_SQRT2, -INV_SQRT2],
        im: [0, 0, 0, 0],
      };
    case 'X':
      return { re: [0, 1, 1, 0], im: [0, 0, 0, 0] };
    case 'Y':
      return { re: [0, 0, 0, 0], im: [0, -1, 1, 0] };
    case 'Z':
      return { re: [1, 0, 0, -1], im: [0, 0, 0, 0] };
    case 'S':
      return { re: [1, 0, 0, 0], im: [0, 0, 0, 1] };
    case 'T': {
      const c = Math.cos(Math.PI / 4);
      const s = Math.sin(Math.PI / 4);
      return { re: [1, 0, 0, c], im: [0, 0, 0, s] };
    }
    case 'SX':
      return { re: [0.5, 0.5, 0.5, 0.5], im: [0.5, -0.5, -0.5, 0.5] };
    case 'RX': {
      const t = (params[0] ?? 0) / 2;
      const c = Math.cos(t);
      const s = Math.sin(t);
      return { re: [c, 0, 0, c], im: [0, -s, -s, 0] };
    }
    case 'RY': {
      const t = (params[0] ?? 0) / 2;
      const c = Math.cos(t);
      const s = Math.sin(t);
      return { re: [c, -s, s, c], im: [0, 0, 0, 0] };
    }
    case 'RZ': {
      const t = (params[0] ?? 0) / 2;
      const c = Math.cos(t);
      const s = Math.sin(t);
      return { re: [c, 0, 0, c], im: [-s, 0, 0, s] };
    }
    default:
      return { re: [1, 0, 0, 1], im: [0, 0, 0, 0] };
  }
}

function applySingleQubitSV(
  re: Float64Array,
  im: Float64Array,
  nQubits: number,
  q: number,
  m: Complex2x2,
): void {
  const dim = 1 << nQubits;
  const bit = 1 << (nQubits - 1 - q);

  for (let i = 0; i < dim; i++) {
    if ((i & bit) !== 0) continue;
    const j = i | bit;
    const ar = re[i];
    const ai = im[i];
    const br = re[j];
    const bi = im[j];

    re[i] = m.re[0] * ar - m.im[0] * ai + (m.re[1] * br - m.im[1] * bi);
    im[i] = m.re[0] * ai + m.im[0] * ar + (m.re[1] * bi + m.im[1] * br);

    re[j] = m.re[2] * ar - m.im[2] * ai + (m.re[3] * br - m.im[3] * bi);
    im[j] = m.re[2] * ai + m.im[2] * ar + (m.re[3] * bi + m.im[3] * br);
  }
}

function applyCnotSV(
  re: Float64Array,
  im: Float64Array,
  nQubits: number,
  ctrl: number,
  tgt: number,
): void {
  const dim = 1 << nQubits;
  const cBit = 1 << (nQubits - 1 - ctrl);
  const tBit = 1 << (nQubits - 1 - tgt);

  for (let i = 0; i < dim; i++) {
    if ((i & cBit) !== 0 && (i & tBit) === 0) {
      const j = i | tBit;
      const tr = re[i];
      const ti = im[i];
      re[i] = re[j];
      im[i] = im[j];
      re[j] = tr;
      im[j] = ti;
    }
  }
}

function applySwapSV(
  re: Float64Array,
  im: Float64Array,
  nQubits: number,
  a: number,
  b: number,
): void {
  const dim = 1 << nQubits;
  const aBit = 1 << (nQubits - 1 - a);
  const bBit = 1 << (nQubits - 1 - b);

  for (let i = 0; i < dim; i++) {
    if ((i & aBit) !== 0 && (i & bBit) === 0) {
      const j = (i ^ aBit) | bBit;
      const tr = re[i];
      const ti = im[i];
      re[i] = re[j];
      im[i] = im[j];
      re[j] = tr;
      im[j] = ti;
    }
  }
}

function applyGateSV(re: Float64Array, im: Float64Array, nQubits: number, gate: QuantumGate): void {
  if (gate.type === 'CNOT') {
    applyCnotSV(re, im, nQubits, gate.targets[0], gate.targets[1]);
  } else if (gate.type === 'SWAP') {
    applySwapSV(re, im, nQubits, gate.targets[0], gate.targets[1]);
  } else {
    const mat = getSingleQubitMatrix(gate.type, gate.params);
    applySingleQubitSV(re, im, nQubits, gate.targets[0], mat);
  }
}

function blochFromSV(
  re: Float64Array,
  im: Float64Array,
  nQubits: number,
): Array<[number, number, number]> {
  const dim = 1 << nQubits;
  const out: Array<[number, number, number]> = [];
  for (let q = 0; q < nQubits; q++) {
    const bit = 1 << (nQubits - 1 - q);
    let bx = 0;
    let by = 0;
    let bz = 0;
    for (let i = 0; i < dim; i++) {
      if ((i & bit) !== 0) {
        bz -= re[i] * re[i] + im[i] * im[i];
      } else {
        const j = i | bit;
        bz += re[i] * re[i] + im[i] * im[i];
        bx += 2 * (re[i] * re[j] + im[i] * im[j]);
        by += 2 * (re[i] * im[j] - im[i] * re[j]);
      }
    }
    out.push([bx, by, bz]);
  }
  return out;
}

export function simulateIdealStatevector(circuit: Circuit): {
  re: Float64Array;
  im: Float64Array;
  probs: number[];
  snapshots: SimSnapshot[];
  blochVectors: Array<[number, number, number]>;
} {
  const n = circuit.nQubits;
  const dim = 1 << n;
  const re = new Float64Array(dim);
  const im = new Float64Array(dim);
  re[0] = 1;

  const probsOf = () => {
    const p = new Array<number>(dim);
    for (let i = 0; i < dim; i++) p[i] = re[i] * re[i] + im[i] * im[i];
    return p;
  };

  const snapshots: SimSnapshot[] = [
    {
      stepIndex: -1,
      probs: probsOf(),
      blochVectors: blochFromSV(re, im, n),
    },
  ];

  for (let idx = 0; idx < circuit.gates.length; idx++) {
    applyGateSV(re, im, n, circuit.gates[idx]);
    snapshots.push({
      stepIndex: idx,
      probs: probsOf(),
      blochVectors: blochFromSV(re, im, n),
    });
  }

  return {
    re,
    im,
    probs: probsOf(),
    snapshots,
    blochVectors: blochFromSV(re, im, n),
  };
}

function applySingleQubitDM(
  rhoRe: Float64Array,
  rhoIm: Float64Array,
  nQubits: number,
  q: number,
  m: Complex2x2,
): void {
  const dim = 1 << nQubits;
  const bit = 1 << (nQubits - 1 - q);

  for (let r = 0; r < dim; r++) {
    if ((r & bit) !== 0) continue;
    const r1 = r | bit;
    for (let c = 0; c < dim; c++) {
      const i0 = r * dim + c;
      const i1 = r1 * dim + c;
      const ar = rhoRe[i0];
      const ai = rhoIm[i0];
      const br = rhoRe[i1];
      const bi = rhoIm[i1];
      rhoRe[i0] = m.re[0] * ar - m.im[0] * ai + (m.re[1] * br - m.im[1] * bi);
      rhoIm[i0] = m.re[0] * ai + m.im[0] * ar + (m.re[1] * bi + m.im[1] * br);
      rhoRe[i1] = m.re[2] * ar - m.im[2] * ai + (m.re[3] * br - m.im[3] * bi);
      rhoIm[i1] = m.re[2] * ai + m.im[2] * ar + (m.re[3] * bi + m.im[3] * br);
    }
  }

  for (let r = 0; r < dim; r++) {
    for (let c = 0; c < dim; c++) {
      if ((c & bit) !== 0) continue;
      const c1 = c | bit;
      const i0 = r * dim + c;
      const i1 = r * dim + c1;
      const ar = rhoRe[i0];
      const ai = rhoIm[i0];
      const br = rhoRe[i1];
      const bi = rhoIm[i1];

      rhoRe[i0] = ar * m.re[0] + ai * m.im[0] + (br * m.re[1] + bi * m.im[1]);
      rhoIm[i0] = ai * m.re[0] - ar * m.im[0] + (bi * m.re[1] - br * m.im[1]);
      rhoRe[i1] = ar * m.re[2] + ai * m.im[2] + (br * m.re[3] + bi * m.im[3]);
      rhoIm[i1] = ai * m.re[2] - ar * m.im[2] + (bi * m.re[3] - br * m.im[3]);
    }
  }
}

function applyCnotDM(
  rhoRe: Float64Array,
  rhoIm: Float64Array,
  nQubits: number,
  ctrl: number,
  tgt: number,
): void {
  const dim = 1 << nQubits;
  const cBit = 1 << (nQubits - 1 - ctrl);
  const tBit = 1 << (nQubits - 1 - tgt);

  for (let r = 0; r < dim; r++) {
    if ((r & cBit) !== 0 && (r & tBit) === 0) {
      const r2 = r | tBit;
      for (let c = 0; c < dim; c++) {
        const i0 = r * dim + c;
        const i1 = r2 * dim + c;
        const tr = rhoRe[i0];
        const ti = rhoIm[i0];
        rhoRe[i0] = rhoRe[i1];
        rhoIm[i0] = rhoIm[i1];
        rhoRe[i1] = tr;
        rhoIm[i1] = ti;
      }
    }
  }

  for (let r = 0; r < dim; r++) {
    for (let c = 0; c < dim; c++) {
      if ((c & cBit) !== 0 && (c & tBit) === 0) {
        const c2 = c | tBit;
        const i0 = r * dim + c;
        const i1 = r * dim + c2;
        const tr = rhoRe[i0];
        const ti = rhoIm[i0];
        rhoRe[i0] = rhoRe[i1];
        rhoIm[i0] = rhoIm[i1];
        rhoRe[i1] = tr;
        rhoIm[i1] = ti;
      }
    }
  }
}

function applySwapDM(
  rhoRe: Float64Array,
  rhoIm: Float64Array,
  nQubits: number,
  a: number,
  b: number,
): void {
  const dim = 1 << nQubits;
  const aBit = 1 << (nQubits - 1 - a);
  const bBit = 1 << (nQubits - 1 - b);

  for (let r = 0; r < dim; r++) {
    if ((r & aBit) !== 0 && (r & bBit) === 0) {
      const r2 = (r ^ aBit) | bBit;
      for (let c = 0; c < dim; c++) {
        const i0 = r * dim + c;
        const i1 = r2 * dim + c;
        const tr = rhoRe[i0];
        const ti = rhoIm[i0];
        rhoRe[i0] = rhoRe[i1];
        rhoIm[i0] = rhoIm[i1];
        rhoRe[i1] = tr;
        rhoIm[i1] = ti;
      }
    }
  }

  for (let r = 0; r < dim; r++) {
    for (let c = 0; c < dim; c++) {
      if ((c & aBit) !== 0 && (c & bBit) === 0) {
        const c2 = (c ^ aBit) | bBit;
        const i0 = r * dim + c;
        const i1 = r * dim + c2;
        const tr = rhoRe[i0];
        const ti = rhoIm[i0];
        rhoRe[i0] = rhoRe[i1];
        rhoIm[i0] = rhoIm[i1];
        rhoRe[i1] = tr;
        rhoIm[i1] = ti;
      }
    }
  }
}

function depolarizeSingleDM(
  rhoRe: Float64Array,
  rhoIm: Float64Array,
  nQubits: number,
  q: number,
  p: number,
): void {
  if (p <= 0) return;
  const dim = 1 << nQubits;
  const bit = 1 << (nQubits - 1 - q);
  const keep = 1 - p;
  const halfP = 0.5 * p;

  for (let r = 0; r < dim; r++) {
    for (let c = 0; c < dim; c++) {
      const rSet = (r & bit) !== 0;
      const cSet = (c & bit) !== 0;
      const idx = r * dim + c;
      if (rSet !== cSet) {
        rhoRe[idx] *= keep;
        rhoIm[idx] *= keep;
      } else if (!rSet && !cSet) {
        const idx11 = (r | bit) * dim + (c | bit);
        const re00 = rhoRe[idx];
        const im00 = rhoIm[idx];
        const re11 = rhoRe[idx11];
        const im11 = rhoIm[idx11];
        const trRe = re00 + re11;
        const trIm = im00 + im11;
        rhoRe[idx] = keep * re00 + halfP * trRe;
        rhoIm[idx] = keep * im00 + halfP * trIm;
        rhoRe[idx11] = keep * re11 + halfP * trRe;
        rhoIm[idx11] = keep * im11 + halfP * trIm;
      }
    }
  }
}

function depolarizeTwoQubitDM(
  rhoRe: Float64Array,
  rhoIm: Float64Array,
  nQubits: number,
  q0: number,
  q1: number,
  p: number,
): void {
  if (p <= 0) return;
  const dim = 1 << nQubits;
  const b0 = 1 << (nQubits - 1 - q0);
  const b1 = 1 << (nQubits - 1 - q1);
  const mask = b0 | b1;
  const keep = 1 - p;
  const quarterP = 0.25 * p;

  for (let r = 0; r < dim; r++) {
    if ((r & mask) !== 0) continue;
    for (let c = 0; c < dim; c++) {
      if ((c & mask) !== 0) continue;

      let trRe = 0;
      let trIm = 0;
      const offs = [0, b1, b0, mask];
      for (const o of offs) {
        const idx = (r | o) * dim + (c | o);
        trRe += rhoRe[idx];
        trIm += rhoIm[idx];
      }

      for (const ro of offs) {
        for (const co of offs) {
          const idx = (r | ro) * dim + (c | co);
          if (ro === co) {
            rhoRe[idx] = keep * rhoRe[idx] + quarterP * trRe;
            rhoIm[idx] = keep * rhoIm[idx] + quarterP * trIm;
          } else {
            rhoRe[idx] *= keep;
            rhoIm[idx] *= keep;
          }
        }
      }
    }
  }
}

function applyReadoutErrorProbs(probs: number[], nQubits: number, rErr: number): number[] {
  if (rErr <= 0) return probs;
  let curr = [...probs];
  const keep = 1 - rErr;
  const dim = 1 << nQubits;

  for (let q = 0; q < nQubits; q++) {
    const bit = 1 << (nQubits - 1 - q);
    const next = new Array<number>(dim);
    for (let i = 0; i < dim; i++) {
      if ((i & bit) !== 0) continue;
      const j = i | bit;
      next[i] = keep * curr[i] + rErr * curr[j];
      next[j] = rErr * curr[i] + keep * curr[j];
    }
    curr = next;
  }
  return curr;
}

export function mitigateReadoutProbs(noisyProbs: number[], nQubits: number, rErr: number): number[] {
  if (rErr <= 0 || rErr >= 0.48) return [...noisyProbs];
  let curr = [...noisyProbs];
  const invDet = 1 / (1 - 2 * rErr);
  const keep = (1 - rErr) * invDet;
  const flip = -rErr * invDet;
  const dim = 1 << nQubits;

  for (let q = 0; q < nQubits; q++) {
    const bit = 1 << (nQubits - 1 - q);
    const next = new Array<number>(dim);
    for (let i = 0; i < dim; i++) {
      if ((i & bit) !== 0) continue;
      const j = i | bit;
      next[i] = keep * curr[i] + flip * curr[j];
      next[j] = flip * curr[i] + keep * curr[j];
    }
    curr = next;
  }

  // Project onto probability simplex (clip negatives & renormalize)
  let sum = 0;
  for (let i = 0; i < dim; i++) {
    curr[i] = Math.max(0, curr[i]);
    sum += curr[i];
  }
  if (sum > 1e-12) {
    for (let i = 0; i < dim; i++) curr[i] /= sum;
  }
  return curr;
}

export function sampleMeasurements(probs: number[], shots = 4096, seed = 20261214): number[] {
  const dim = probs.length;
  const counts = new Array<number>(dim).fill(0);
  const cdf = new Array<number>(dim);
  let acc = 0;
  for (let i = 0; i < dim; i++) {
    acc += Math.max(0, probs[i]);
    cdf[i] = acc;
  }
  if (acc <= 0) return [...probs];
  for (let i = 0; i < dim; i++) cdf[i] /= acc;

  let t = seed >>> 0;
  const nextRand = () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };

  for (let s = 0; s < shots; s++) {
    const u = nextRand();
    let idx = dim - 1;
    for (let i = 0; i < dim; i++) {
      if (u <= cdf[i]) {
        idx = i;
        break;
      }
    }
    counts[idx]++;
  }
  return counts.map((c) => c / shots);
}

export function formatBitstring(index: number, nQubits: number): string {
  return index.toString(2).padStart(nQubits, '0');
}

export function findEdgeError(topology: HardwareTopology, p0: number, p1: number): number {
  const edge = topology.edges.find(
    (e) => !e.broken && ((e.u === p0 && e.v === p1) || (e.u === p1 && e.v === p0)),
  );
  if (edge) return edge.errorRate;
  return 0.45;
}

function mapLogicalIndexToPhysical(
  logicalIdx: number,
  nLogical: number,
  nPhysical: number,
  finalMapping: number[],
): number {
  let physIdx = 0;
  for (let q = 0; q < nLogical; q++) {
    if (((logicalIdx >> (nLogical - 1 - q)) & 1) !== 0) {
      const p = finalMapping[q];
      physIdx |= 1 << (nPhysical - 1 - p);
    }
  }
  return physIdx;
}

export function simulateHardwareCircuit(
  logicalIdealCircuit: Circuit,
  physicalCircuit: Circuit,
  topology: HardwareTopology,
  finalMapping: number[],
  noiseScale = 1,
): SimulationReport {
  const nL = logicalIdealCircuit.nQubits;
  const nP = topology.nQubits;
  const dimL = 1 << nL;
  const dimP = 1 << nP;

  const ideal = simulateIdealStatevector(logicalIdealCircuit);

  const targetBitstrings: string[] = [];
  let targetIdealMass = 0;
  for (let i = 0; i < dimL; i++) {
    if (ideal.probs[i] > 0.01) {
      targetBitstrings.push(formatBitstring(i, nL));
      targetIdealMass += ideal.probs[i];
    }
  }

  // Exact noisy density matrix on all nP physical qubits
  const rhoRe = new Float64Array(dimP * dimP);
  const rhoIm = new Float64Array(dimP * dimP);
  rhoRe[0] = 1;

  const p1 = Math.min(0.75, topology.singleQubitError * noiseScale);

  for (const gate of physicalCircuit.gates) {
    if (gate.type === 'CNOT') {
      const p0 = gate.targets[0];
      const p1Idx = gate.targets[1];
      applyCnotDM(rhoRe, rhoIm, nP, p0, p1Idx);
      const p2 = Math.min(0.95, findEdgeError(topology, p0, p1Idx) * noiseScale);
      depolarizeTwoQubitDM(rhoRe, rhoIm, nP, p0, p1Idx, p2);
    } else if (gate.type === 'SWAP') {
      const p0 = gate.targets[0];
      const p1Idx = gate.targets[1];
      applySwapDM(rhoRe, rhoIm, nP, p0, p1Idx);
      const edgeErr = findEdgeError(topology, p0, p1Idx);
      const p2 = Math.min(0.95, (1 - Math.pow(1 - edgeErr, 3)) * noiseScale);
      depolarizeTwoQubitDM(rhoRe, rhoIm, nP, p0, p1Idx, p2);
    } else {
      const mat = getSingleQubitMatrix(gate.type, gate.params);
      applySingleQubitDM(rhoRe, rhoIm, nP, gate.targets[0], mat);
      depolarizeSingleDM(rhoRe, rhoIm, nP, gate.targets[0], p1);
    }
  }

  // Compute physical-to-logical reduced fidelity <psi_ideal | rho_reduced | psi_ideal>
  // Note: tracing out unused ancilla qubits leaves off-diagonal terms summed over identical ancilla bits
  const usedPhys = new Set(finalMapping.slice(0, nL));
  const ancillaBits: number[] = [];
  for (let p = 0; p < nP; p++) {
    if (!usedPhys.has(p)) ancillaBits.push(1 << (nP - 1 - p));
  }
  const ancillaMask = ancillaBits.reduce((a, b) => a | b, 0);

  // Marginalize physical density matrix onto the nL mapped logical qubits
  const redRe = new Float64Array(dimL * dimL);
  const redIm = new Float64Array(dimL * dimL);

  const physMap = new Array<number>(dimL);
  for (let l = 0; l < dimL; l++) {
    physMap[l] = mapLogicalIndexToPhysical(l, nL, nP, finalMapping);
  }

  // Enumerate all ancilla states (2^(nP - nL), at most 8)
  const nAnc = ancillaBits.length;
  const ancDim = 1 << nAnc;
  for (let a = 0; a < ancDim; a++) {
    let ancPattern = 0;
    for (let k = 0; k < nAnc; k++) {
      if (((a >> k) & 1) !== 0) ancPattern |= ancillaBits[k];
    }

    for (let rL = 0; rL < dimL; rL++) {
      const rP = (physMap[rL] & ~ancillaMask) | ancPattern;
      for (let cL = 0; cL < dimL; cL++) {
        const cP = (physMap[cL] & ~ancillaMask) | ancPattern;
        redRe[rL * dimL + cL] += rhoRe[rP * dimP + cP];
        redIm[rL * dimL + cL] += rhoIm[rP * dimP + cP];
      }
    }
  }

  let fidelity = 0;
  for (let r = 0; r < dimL; r++) {
    const ar = ideal.re[r];
    const ai = ideal.im[r];
    if (ar === 0 && ai === 0) continue;
    for (let c = 0; c < dimL; c++) {
      const br = ideal.re[c];
      const bi = ideal.im[c];
      if (br === 0 && bi === 0) continue;
      const idx = r * dimL + c;
      const rr = redRe[idx];
      const ri = redIm[idx];
      const xr = ar * rr + ai * ri;
      const xi = ar * ri - ai * rr;
      fidelity += xr * br - xi * bi;
    }
  }
  fidelity = Math.max(0, Math.min(1, fidelity));

  const rawNoisyProbs = new Array<number>(dimL);
  for (let i = 0; i < dimL; i++) {
    rawNoisyProbs[i] = Math.max(0, redRe[i * dimL + i]);
  }
  const effectiveReadout = topology.readoutError * Math.min(1, noiseScale);
  const noisyProbs = applyReadoutErrorProbs(rawNoisyProbs, nL, effectiveReadout);
  const mitigatedProbs = mitigateReadoutProbs(noisyProbs, nL, effectiveReadout);
  const sampledShotsProbs = sampleMeasurements(noisyProbs, 4096, 20261214);

  // Verify exact noiseless unitary equivalence |<psi_ideal | psi_compiled_noiseless>|^2
  const physNoiseless = simulateIdealStatevector({
    name: physicalCircuit.name,
    nQubits: nP,
    gates: physicalCircuit.gates,
  });
  let eqRe = 0;
  let eqIm = 0;
  for (let l = 0; l < dimL; l++) {
    const pIdx = physMap[l];
    const ar = ideal.re[l];
    const ai = ideal.im[l];
    const br = physNoiseless.re[pIdx];
    const bi = physNoiseless.im[pIdx];
    eqRe += ar * br + ai * bi;
    eqIm += ar * bi - ai * br;
  }
  const equivalenceFidelity = Math.max(0, Math.min(1, eqRe * eqRe + eqIm * eqIm));

  const entropyBit = (p: number): number => (p > 1e-12 ? -p * Math.log2(p) : 0);

  let targetNoisyMass = 0;
  let hellingerSum = 0;
  let l1Diff = 0;
  let klDivergence = 0;
  let shannonEntropy = 0;
  for (let i = 0; i < dimL; i++) {
    const pId = Math.max(0, ideal.probs[i]);
    const pNo = Math.max(0, noisyProbs[i]);
    if (pId > 0.01) {
      targetNoisyMass += pNo;
    }
    hellingerSum += Math.sqrt(pId * pNo);
    l1Diff += Math.abs(pId - pNo);
    if (pId > 1e-9) {
      klDivergence += pId * Math.log2(pId / Math.max(1e-6, pNo));
    }
    shannonEntropy += entropyBit(pNo);
  }
  const hellingerFidelity = Math.max(0, Math.min(1, hellingerSum * hellingerSum));
  const tvd = 0.5 * l1Diff;

  // Exact global reduced state purity Tr(rho_red^2)
  let statePurity = 0;
  for (let i = 0; i < dimL * dimL; i++) {
    statePurity += redRe[i] * redRe[i] + redIm[i] * redIm[i];
  }
  statePurity = Math.max(1 / dimL, Math.min(1, statePurity));

  // Top-8 Reduced Density Matrix Coherence Sample |rho_rc|
  const topIndices = Array.from({ length: dimL }, (_, i) => i)
    .sort((a, b) => Math.max(ideal.probs[b], noisyProbs[b]) - Math.max(ideal.probs[a], noisyProbs[a]))
    .slice(0, Math.min(8, dimL))
    .sort((a, b) => a - b);
  const densitySample = {
    labels: topIndices.map((idx) => formatBitstring(idx, nL)),
    magnitudes: topIndices.map((r) =>
      topIndices.map((c) => {
        const re = redRe[r * dimL + c];
        const im = redIm[r * dimL + c];
        return Number(Math.sqrt(re * re + im * im).toFixed(3));
      }),
    ),
  };

  // Exact 8x8 real symmetric Jacobi eigenvalues for 4x4 Hermitian rho_ij -> S(rho_ij)
  const hermitian4x4Entropy = (hRe: Float64Array, hIm: Float64Array): number => {
    const M = 8;
    const mat = new Float64Array(M * M);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const a = hRe[r * 4 + c];
        const b = hIm[r * 4 + c];
        mat[r * M + c] = a;
        mat[(r + 4) * M + (c + 4)] = a;
        mat[r * M + (c + 4)] = -b;
        mat[(r + 4) * M + c] = b;
      }
    }
    for (let iter = 0; iter < 36; iter++) {
      let maxVal = 0;
      let p = 0;
      let q = 1;
      for (let i = 0; i < M; i++) {
        for (let j = i + 1; j < M; j++) {
          const val = Math.abs(mat[i * M + j]);
          if (val > maxVal) {
            maxVal = val;
            p = i;
            q = j;
          }
        }
      }
      if (maxVal < 1e-11) break;
      const app = mat[p * M + p];
      const aqq = mat[q * M + q];
      const apq = mat[p * M + q];
      const tau = (aqq - app) / (2 * apq);
      const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
      const c = 1 / Math.sqrt(1 + t * t);
      const s = t * c;
      mat[p * M + p] = app - t * apq;
      mat[q * M + q] = aqq + t * apq;
      mat[p * M + q] = 0;
      mat[q * M + p] = 0;
      for (let k = 0; k < M; k++) {
        if (k === p || k === q) continue;
        const akp = mat[k * M + p];
        const akq = mat[k * M + q];
        mat[k * M + p] = c * akp - s * akq;
        mat[p * M + k] = mat[k * M + p];
        mat[k * M + q] = s * akp + c * akq;
        mat[q * M + k] = mat[k * M + q];
      }
    }
    const diag = Array.from({ length: M }, (_, i) => Math.max(0, mat[i * M + i])).sort((a, b) => a - b);
    let s2 = 0;
    // Each physical eigenvalue appears twice in the 8x8 realification
    for (let i = 0; i < M; i += 2) {
      const lam = 0.5 * (diag[i] + diag[i + 1]);
      if (lam > 1e-11) s2 -= lam * Math.log2(lam);
    }
    return Math.max(0, s2);
  };

  // Compute reduced Bloch vectors, purities & single-qubit Von Neumann entropy S1
  const binaryEntropy = (p: number): number => {
    if (p <= 1e-12 || p >= 1 - 1e-12) return 0;
    return -p * Math.log2(p) - (1 - p) * Math.log2(1 - p);
  };

  const physicalPadStates: PhysicalPadState[] = [];
  for (let p = 0; p < nP; p++) {
    const bit = 1 << (nP - 1 - p);
    let rho00 = 0;
    let rho11 = 0;
    let rho01Re = 0;
    let rho01Im = 0;
    for (let r = 0; r < dimP; r++) {
      if ((r & bit) !== 0) continue;
      const r1 = r | bit;
      rho00 += rhoRe[r * dimP + r];
      rho11 += rhoRe[r1 * dimP + r1];
      rho01Re += rhoRe[r * dimP + r1];
      rho01Im += rhoIm[r * dimP + r1];
    }
    const bx = 2 * rho01Re;
    const by = -2 * rho01Im;
    const bz = rho00 - rho11;
    const rLen = Math.min(1, Math.sqrt(bx * bx + by * by + bz * bz));
    const purity = Math.max(0.5, Math.min(1, 0.5 * (1 + rLen * rLen)));
    const lambdaPlus = 0.5 * (1 + rLen);
    const entropy = binaryEntropy(lambdaPlus);
    physicalPadStates.push({ bloch: [bx, by, bz], purity, entropy });
  }

  // Compute exact pairwise Quantum Mutual Information I(Pi : Pj) = S(i) + S(j) - S(ij)
  const mutualInformation: number[][] = Array.from({ length: nP }, () => new Array<number>(nP).fill(0));
  const h4Re = new Float64Array(16);
  const h4Im = new Float64Array(16);
  for (let pi = 0; pi < nP; pi++) {
    mutualInformation[pi][pi] = Number((2 * physicalPadStates[pi].entropy).toFixed(3));
    const bitI = 1 << (nP - 1 - pi);
    for (let pj = pi + 1; pj < nP; pj++) {
      const bitJ = 1 << (nP - 1 - pj);
      h4Re.fill(0);
      h4Im.fill(0);
      for (let r = 0; r < dimP; r++) {
        const bi = (r & bitI) !== 0 ? 2 : 0;
        const bj = (r & bitJ) !== 0 ? 1 : 0;
        const row2 = bi | bj;
        const restMask = ~(bitI | bitJ);
        const rRest = r & restMask;
        for (let c = 0; c < dimP; c++) {
          if ((c & restMask) !== rRest) continue;
          const ci = (c & bitI) !== 0 ? 2 : 0;
          const cj = (c & bitJ) !== 0 ? 1 : 0;
          const col2 = ci | cj;
          h4Re[row2 * 4 + col2] += rhoRe[r * dimP + c];
          h4Im[row2 * 4 + col2] += rhoIm[r * dimP + c];
        }
      }
      const sIJ = hermitian4x4Entropy(h4Re, h4Im);
      const mi = Math.max(
        0,
        physicalPadStates[pi].entropy + physicalPadStates[pj].entropy - sIJ,
      );
      const val = Number(mi.toFixed(3));
      mutualInformation[pi][pj] = val;
      mutualInformation[pj][pi] = val;
    }
  }

  let mappedEntropySum = 0;
  for (let l = 0; l < nL; l++) {
    const p = finalMapping[l] ?? l;
    mappedEntropySum += physicalPadStates[p]?.entropy ?? 0;
  }
  const avgEntanglementEntropy = nL > 0 ? mappedEntropySum / nL : 0;

  // ASAP hardware schedule duration (ns), layer-by-layer survival fidelity & coupler traffic
  const SINGLE_Q_NS = 35;
  const wireLayer = new Array<number>(nP).fill(0);
  const wireNs = new Array<number>(nP).fill(0);
  const couplerTraffic = new Array<number>(topology.edges.length).fill(0);
  const layerBuckets = new Map<
    number,
    { activeGates: number; cnotCount: number; maxDurNs: number; stepInfidSum: number }
  >();

  let singleQErrWeight = 0;
  let twoQErrWeight = 0;

  for (const gate of physicalCircuit.gates) {
    const is2Q = gate.targets.length >= 2;
    const q0 = gate.targets[0];
    const q1 = is2Q ? gate.targets[1] : q0;
    const startLayer = Math.max(wireLayer[q0] ?? 0, wireLayer[q1] ?? 0);
    const startNs = Math.max(wireNs[q0] ?? 0, wireNs[q1] ?? 0);

    let durNs = SINGLE_Q_NS;
    let gateErr = p1;

    if (is2Q) {
      const eIdx = topology.edges.findIndex(
        (e) => !e.broken && ((e.u === q0 && e.v === q1) || (e.u === q1 && e.v === q0)),
      );
      if (eIdx >= 0) {
        couplerTraffic[eIdx] += gate.type === 'SWAP' ? 3 : 1;
        const edge = topology.edges[eIdx];
        durNs = gate.type === 'SWAP' ? edge.durationNs * 3 : edge.durationNs;
        gateErr =
          gate.type === 'SWAP'
            ? Math.min(0.95, (1 - Math.pow(1 - edge.errorRate, 3)) * noiseScale)
            : Math.min(0.95, edge.errorRate * noiseScale);
      } else {
        durNs = 320;
        gateErr = Math.min(0.95, 0.08 * noiseScale);
      }
      twoQErrWeight += gateErr;
      wireLayer[q0] = startLayer + 1;
      wireLayer[q1] = startLayer + 1;
      wireNs[q0] = startNs + durNs;
      wireNs[q1] = startNs + durNs;
    } else {
      singleQErrWeight += gateErr;
      wireLayer[q0] = startLayer + 1;
      wireNs[q0] = startNs + durNs;
    }

    const bucket = layerBuckets.get(startLayer + 1) ?? {
      activeGates: 0,
      cnotCount: 0,
      maxDurNs: 0,
      stepInfidSum: 0,
    };
    bucket.activeGates += 1;
    if (is2Q) bucket.cnotCount += gate.type === 'SWAP' ? 3 : 1;
    bucket.maxDurNs = Math.max(bucket.maxDurNs, durNs);
    bucket.stepInfidSum += gateErr;
    layerBuckets.set(startLayer + 1, bucket);
  }

  const scheduleDurationNs = wireNs.reduce((m, v) => Math.max(m, v), 0);
  const t2BudgetPct = topology.t2Us > 0 ? (scheduleDurationNs / (topology.t2Us * 1000)) * 100 : 0;

  const sortedLayers = [...layerBuckets.keys()].sort((a, b) => a - b);
  const layerProfile: LayerTelemetry[] = [];
  let survival = 1;
  for (const lNum of sortedLayers) {
    const b = layerBuckets.get(lNum)!;
    survival *= Math.max(0.1, 1 - b.stepInfidSum);
    layerProfile.push({
      layer: lNum,
      activeGates: b.activeGates,
      cnotCount: b.cnotCount,
      durationNs: b.maxDurNs,
      survivalPct: Number((survival * 100).toFixed(1)),
    });
  }
  if (layerProfile.length === 0) {
    layerProfile.push({ layer: 1, activeGates: 0, cnotCount: 0, durationNs: 0, survivalPct: 100 });
  }

  const readoutErrWeight = effectiveReadout * nL * 0.5;
  const decoherenceWeight = Math.min(0.4, (t2BudgetPct / 100) * nL * 0.35);
  const totalWeight = singleQErrWeight + twoQErrWeight + readoutErrWeight + decoherenceWeight;
  const norm = totalWeight > 1e-9 ? 100 / totalWeight : 0;
  const errorBudget: ErrorBudgetBreakdown =
    totalWeight > 1e-9
      ? {
          singleQPct: Math.round(singleQErrWeight * norm),
          twoQPct: Math.round(twoQErrWeight * norm),
          readoutPct: Math.round(readoutErrWeight * norm),
          decoherencePct: Math.max(
            0,
            100 -
              Math.round(singleQErrWeight * norm) -
              Math.round(twoQErrWeight * norm) -
              Math.round(readoutErrWeight * norm),
          ),
        }
      : { singleQPct: 25, twoQPct: 25, readoutPct: 25, decoherencePct: 25 };

  return {
    idealProbs: ideal.probs,
    noisyProbs,
    mitigatedProbs,
    sampledShotsProbs,
    equivalenceFidelity,
    stateFidelity: fidelity,
    statePurity,
    avgEntanglementEntropy,
    hellingerFidelity,
    tvd,
    klDivergence,
    shannonEntropy,
    scheduleDurationNs,
    t2BudgetPct,
    blochVectors: ideal.blochVectors,
    physicalPadStates,
    mutualInformation,
    densitySample,
    targetBitstrings,
    targetIdealMass,
    targetNoisyMass,
    layerProfile,
    couplerTraffic,
    errorBudget,
    snapshots: ideal.snapshots,
  };
}
