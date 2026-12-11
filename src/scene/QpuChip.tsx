import { Html, Line } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useAgentStore } from '../agent/store';
import { makeBrushedMetalTexture, makePcbWeaveTexture, makeSiliconDieTexture } from './pbrTextures';
import { qpuClock } from './qpuClock';

const PCB_W = 9.4;
const PCB_D = 6.2;
const DIE_W = 6.2;
const DIE_D = 3.8;

function edgeColor(errorRate: number, broken?: boolean): string {
  if (broken) return '#F43F5E';
  if (errorRate < 0.012) return '#34D399';
  if (errorRate < 0.025) return '#F59E0B';
  return '#FB7185';
}

function buildCoaxTube(
  start: THREE.Vector3,
  mid1: THREE.Vector3,
  mid2: THREE.Vector3,
  end: THREE.Vector3,
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([start, mid1, mid2, end]);
  return new THREE.TubeGeometry(curve, 32, 0.036, 12, false);
}

function buildTraceTube(pts: THREE.Vector3[], radius = 0.02): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1);
  return new THREE.TubeGeometry(curve, 32, radius, 8, false);
}

function buildMeanderTube(cx: number, cz: number, dirZ: number): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const y = 0.186;
  pts.push(new THREE.Vector3(cx, y, cz));
  for (let i = 0; i < 6; i++) {
    const z1 = cz + dirZ * (0.22 + i * 0.115);
    const xOff = i % 2 === 0 ? 0.15 : -0.15;
    pts.push(new THREE.Vector3(cx + xOff, y, z1));
    pts.push(new THREE.Vector3(cx - xOff, y, z1 + dirZ * 0.055));
  }
  pts.push(new THREE.Vector3(cx, y, cz + dirZ * 0.96));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.18);
  return new THREE.TubeGeometry(curve, 48, 0.014, 6, false);
}

export function QpuChip() {
  const topology = useAgentStore((s) => s.topology);
  const agentResult = useAgentStore((s) => s.agentResult);
  const circuitView = useAgentStore((s) => s.circuitView);
  const scrubGateIndex = useAgentStore((s) => s.scrubGateIndex);
  const executingOnQpu = useAgentStore((s) => s.executingOnQpu);
  const selectedPhysicalQubit = useAgentStore((s) => s.selectedPhysicalQubit);
  const selectedEdgeIndex = useAgentStore((s) => s.selectedEdgeIndex);
  const showCryoStack = useAgentStore((s) => s.showCryoStack);
  const showEntanglementWeb = useAgentStore((s) => s.showEntanglementWeb);
  const toggleEdgeFault = useAgentStore((s) => s.toggleEdgeFault);
  const setSelectedPhysicalQubit = useAgentStore((s) => s.setSelectedPhysicalQubit);
  const finishQpuExecution = useAgentStore((s) => s.finishQpuExecution);

  const [hoveredEdge, setHoveredEdge] = useState<number | null>(null);

  const pulseRef = useRef<THREE.Mesh>(null);
  const pulseHaloRef = useRef<THREE.Mesh>(null);
  const rippleRef = useRef<THREE.Mesh>(null);
  const radarSweepRef = useRef<THREE.Group>(null);
  const qubitRingRefs = useRef<Array<THREE.Mesh | null>>([]);
  const blochArrowRefs = useRef<Array<THREE.Group | null>>([]);
  const viaMeshRef = useRef<THREE.InstancedMesh>(null);
  const screwMeshRef = useRef<THREE.InstancedMesh>(null);
  const bondPadMeshRef = useRef<THREE.InstancedMesh>(null);
  const azimuthTickRef = useRef<THREE.InstancedMesh>(null);
  const smdCapRef = useRef<THREE.InstancedMesh>(null);
  const ambientDotsRef = useRef<THREE.InstancedMesh>(null);
  const signalDotsRef = useRef<THREE.InstancedMesh>(null);
  const entangleBeadsRef = useRef<THREE.InstancedMesh>(null);
  const busSweepBeadsRef = useRef<THREE.InstancedMesh>(null);
  const cryoPistonRef = useRef<THREE.Mesh>(null);
  const laserSweepRef = useRef<THREE.Mesh>(null);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);
  const upVec = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const blochDir = useMemo(() => new THREE.Vector3(), []);
  const targetQuat = useMemo(() => new THREE.Quaternion(), []);

  // Procedural PBR textures
  const { brushedMetalTex, pcbWeaveTex, siliconDieTex } = useMemo(
    () => ({
      brushedMetalTex: makeBrushedMetalTexture(),
      pcbWeaveTex: makePcbWeaveTexture(),
      siliconDieTex: makeSiliconDieTexture(),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      brushedMetalTex.dispose();
      pcbWeaveTex.dispose();
      siliconDieTex.dispose();
    };
  }, [brushedMetalTex, pcbWeaveTex, siliconDieTex]);

  const activeCircuit = useMemo(() => {
    if (!agentResult) return null;
    if (circuitView === 'logical') return agentResult.logicalCircuit;
    if (circuitView === 'naive') return agentResult.naiveRoutedCircuit;
    return agentResult.optimizedCircuit;
  }, [agentResult, circuitView]);

  const initialMap = useMemo(() => {
    if (!agentResult) return [];
    if (circuitView === 'logical' || circuitView === 'naive') {
      return agentResult.naiveInitialMapping;
    }
    return agentResult.optimizedInitialMapping;
  }, [agentResult, circuitView]);

  const physToLogicalIdx = useMemo(() => {
    const map = new Array<number | null>(topology.nQubits).fill(null);
    initialMap.forEach((p, l) => {
      if (p >= 0 && p < map.length) map[p] = l;
    });
    return map;
  }, [initialMap, topology.nQubits]);

  const physToLogicalLabel = useMemo(
    () => physToLogicalIdx.map((l) => (l !== null ? `q${l}` : null)),
    [physToLogicalIdx],
  );

  const pcbBorderPts = useMemo(() => {
    const hw = PCB_W / 2;
    const hd = PCB_D / 2;
    const y = 0.075;
    return [
      new THREE.Vector3(-hw, y, -hd),
      new THREE.Vector3(hw, y, -hd),
      new THREE.Vector3(hw, y, hd),
      new THREE.Vector3(-hw, y, hd),
      new THREE.Vector3(-hw, y, -hd),
    ];
  }, []);

  const dieBorderPts = useMemo(() => {
    const hw = DIE_W / 2;
    const hd = DIE_D / 2;
    const y = 0.168;
    return [
      new THREE.Vector3(-hw, y, -hd),
      new THREE.Vector3(hw, y, -hd),
      new THREE.Vector3(hw, y, hd),
      new THREE.Vector3(-hw, y, hd),
      new THREE.Vector3(-hw, y, -hd),
    ];
  }, []);

  // 24 multi-part SMA coaxial launch connectors
  const smaConnectors = useMemo(() => {
    const list: Array<{ pos: [number, number, number]; rotY: number }> = [];
    for (let i = -3; i <= 3; i++) {
      list.push({ pos: [i * 1.15, 0.08, -PCB_D * 0.5 - 0.06], rotY: 0 });
      list.push({ pos: [i * 1.15, 0.08, PCB_D * 0.5 + 0.06], rotY: Math.PI });
    }
    for (let j = -1; j <= 1; j++) {
      list.push({ pos: [-PCB_W * 0.5 - 0.06, 0.08, j * 1.35], rotY: Math.PI / 2 });
      list.push({ pos: [PCB_W * 0.5 + 0.06, 0.08, j * 1.35], rotY: -Math.PI / 2 });
    }
    return list;
  }, []);

  // 12 curved semi-rigid gold coax cables + gold crimp ferrules
  const { coaxGeometries, ferrulePositions } = useMemo(() => {
    const cables: THREE.TubeGeometry[] = [];
    const ferrules: Array<{ pos: [number, number, number]; rotY: number }> = [];
    const selectedPorts = smaConnectors.filter((_, idx) => idx % 2 === 0);
    selectedPorts.forEach((conn, idx) => {
      const [sx, sy, sz] = conn.pos;
      const outDirX = Math.sin(conn.rotY);
      const outDirZ = -Math.cos(conn.rotY);
      const start = new THREE.Vector3(sx, sy + 0.02, sz);
      const mid1 = new THREE.Vector3(sx + outDirX * 0.65, sy + 0.16, sz + outDirZ * 0.65);
      const mid2 = new THREE.Vector3(
        sx + outDirX * 1.35,
        0.95 + (idx % 3) * 0.22,
        sz + outDirZ * 1.35,
      );
      const end = new THREE.Vector3(sx * 0.85 + outDirX * 1.5, 2.05, sz * 0.85 + outDirZ * 1.5);
      cables.push(buildCoaxTube(start, mid1, mid2, end));
      ferrules.push({
        pos: [sx + outDirX * 0.18, sy + 0.02, sz + outDirZ * 0.18],
        rotY: conn.rotY,
      });
    });
    return { coaxGeometries: cables, ferrulePositions: ferrules };
  }, [smaConnectors]);

  // 8 Cylindrical Brass RF Attenuator / Bandpass Cans mounted on PCB wings
  const rfAttenuators = useMemo(() => {
    const cans: Array<{ pos: [number, number, number]; rotY: number }> = [];
    for (const xSign of [-1, 1]) {
      for (const zOff of [-2.05, -0.55, 0.55, 2.05]) {
        cans.push({ pos: [xSign * 3.85, 0.125, zOff], rotY: Math.PI / 2 });
      }
    }
    return cans;
  }, []);

  // Differential-pair gold coplanar feedlines + meandering resonators + coax jumpers + 44 gold wirebonds
  const { feeds, meanders, wirebonds, bondBallCoords } = useMemo(() => {
    const fList: THREE.TubeGeometry[] = [];
    const mList: THREE.TubeGeometry[] = [];
    const wList: THREE.TubeGeometry[] = [];
    const bList: Array<[number, number, number]> = [];

    topology.positions.forEach((pos, idx) => {
      const dirZ = pos.y <= 0 ? -1 : 1;
      const edgeZ = dirZ * (PCB_D * 0.5 - 0.12);
      const edgeX = Math.max(-3.6, Math.min(3.6, pos.x * 1.25));

      // Differential pair (two parallel microstrip lines!)
      for (const dx of [-0.032, 0.032]) {
        fList.push(
          buildTraceTube([
            new THREE.Vector3(pos.x + dx, 0.175, pos.y),
            new THREE.Vector3(pos.x + dx, 0.175, pos.y + dirZ * 0.52),
            new THREE.Vector3(edgeX + dx, 0.095, dirZ * (DIE_D * 0.5 + 0.35)),
            new THREE.Vector3(edgeX + dx, 0.095, edgeZ),
          ], 0.015),
        );
      }

      mList.push(buildMeanderTube(pos.x + (idx % 2 === 0 ? 0.36 : -0.36), pos.y, dirZ));
    });

    // 4 micro-coax jumper arches connecting HEMT/MUX ICs to sapphire die edge
    for (const xSign of [-1, 1]) {
      for (const zSign of [-1, 1]) {
        const start = new THREE.Vector3(xSign * 3.4, 0.15, zSign * 1.3);
        const mid = new THREE.Vector3(xSign * 3.22, 0.36, zSign * 1.15);
        const end = new THREE.Vector3(xSign * (DIE_W * 0.5 - 0.1), 0.175, zSign * 1.0);
        fList.push(buildTraceTube([start, mid, end], 0.022));
      }
    }

    // 44 fine gold wirebond arches + ball-bond pads along north/south and east/west die edges
    for (let i = -5; i <= 5; i++) {
      const wx = i * 0.52;
      for (const s of [-1, 1]) {
        const zIn = s * (DIE_D * 0.5 - 0.08);
        const zOut = s * (DIE_D * 0.5 + 0.22);
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(wx, 0.168, zIn),
          new THREE.Vector3(wx, 0.31, (zIn + zOut) * 0.5),
          new THREE.Vector3(wx, 0.085, zOut),
        );
        wList.push(new THREE.TubeGeometry(curve, 12, 0.01, 6, false));
        bList.push([wx, 0.168, zIn], [wx, 0.085, zOut]);
      }
    }

    return { feeds: fList, meanders: mList, wirebonds: wList, bondBallCoords: bList };
  }, [topology.positions]);

  // 12 vertical dilution-fridge thermal-loom coax bundles descending from 4K stage (y=3.55) to 50mK manifold (y=2.05)
  const cryoLoomGeometries = useMemo(() => {
    const looms: THREE.TubeGeometry[] = [];
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const rTop = 4.15;
      const rMid = 4.7;
      const rBot = 5.05;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ang) * rTop, 3.55, Math.sin(ang) * rTop),
        new THREE.Vector3(Math.cos(ang + 0.08) * rMid, 2.82, Math.sin(ang + 0.08) * rMid),
        new THREE.Vector3(Math.cos(ang + 0.15) * rBot, 2.08, Math.sin(ang + 0.15) * rBot),
        new THREE.Vector3(Math.cos(ang + 0.2) * 5.35, 1.35, Math.sin(ang + 0.2) * 5.35),
      ]);
      looms.push(new THREE.TubeGeometry(curve, 24, 0.032, 8, false));
    }
    return looms;
  }, []);

  // Twin Traveling-Wave Parametric Amplifier (TWPA) spiral waveguide coils flanking the die
  const twpaSpirals = useMemo(() => {
    const res: THREE.Vector3[][] = [];
    for (const xBase of [-2.55, 2.55]) {
      const pts: THREE.Vector3[] = [];
      for (let t = 0; t <= 48; t++) {
        const theta = (t / 48) * Math.PI * 5.2;
        const r = 0.04 + (t / 48) * 0.28;
        pts.push(new THREE.Vector3(xBase + Math.cos(theta) * r, 0.175, 1.48 + Math.sin(theta) * r));
      }
      res.push(pts);
    }
    return res;
  }, []);

  // Mutual Information I(Pi:Pj) 3D entanglement arcs directly from exact quantum entropy
  const entanglementArcs = useMemo(() => {
    if (!showEntanglementWeb || !agentResult?.optimizedSim) return [];
    const mi = agentResult.optimizedSim.mutualInformation;
    const arcs: Array<{
      id: string;
      pts: THREE.Vector3[];
      curve: THREE.QuadraticBezierCurve3;
      strength: number;
    }> = [];
    for (let i = 0; i < topology.nQubits; i++) {
      for (let j = i + 1; j < topology.nQubits; j++) {
        const val = mi[i]?.[j] ?? 0;
        if (val <= 0.15) continue;
        const a = topology.positions[i];
        const b = topology.positions[j];
        if (!a || !b) continue;
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(a.x, 0.36, a.y),
          new THREE.Vector3((a.x + b.x) * 0.5, 0.72 + val * 0.48, (a.y + b.y) * 0.5),
          new THREE.Vector3(b.x, 0.36, b.y),
        );
        arcs.push({ id: `mi-${i}-${j}`, pts: curve.getPoints(28), curve, strength: val });
      }
    }
    return arcs;
  }, [showEntanglementWeb, agentResult, topology.nQubits, topology.positions]);

  useEffect(() => {
    return () => {
      coaxGeometries.forEach((g) => g.dispose());
      feeds.forEach((g) => g.dispose());
      meanders.forEach((g) => g.dispose());
      wirebonds.forEach((g) => g.dispose());
      cryoLoomGeometries.forEach((g) => g.dispose());
    };
  }, [coaxGeometries, feeds, meanders, wirebonds, cryoLoomGeometries]);

  // Dense ground-plane stitching micro-vias (250+ pins)
  const viaCoords = useMemo(() => {
    const coords: Array<[number, number]> = [];
    for (let x = -4.4; x <= 4.4; x += 0.32) {
      for (let z = -2.8; z <= 2.8; z += 0.32) {
        if (Math.abs(x) < DIE_W / 2 + 0.28 && Math.abs(z) < DIE_D / 2 + 0.28) continue;
        if (Math.abs(x) > 3.25 && Math.abs(Math.abs(z) - 1.3) < 0.65) continue;
        coords.push([x, z]);
      }
    }
    return coords;
  }, []);

  const screwCoords = useMemo(() => {
    const list: Array<[number, number, number]> = [];
    for (let a = 0; a < 16; a++) {
      const theta = (a / 16) * Math.PI * 2;
      list.push([Math.cos(theta) * 5.75, -0.09, Math.sin(theta) * 5.75]);
    }
    return list;
  }, []);

  const azimuthTickCoords = useMemo(() => {
    const list: Array<{ x: number; z: number; rotY: number; major: boolean }> = [];
    for (let a = 0; a < 48; a++) {
      const theta = (a / 48) * Math.PI * 2;
      list.push({
        x: Math.cos(theta) * 6.55,
        z: Math.sin(theta) * 6.55,
        rotY: -theta,
        major: a % 4 === 0,
      });
    }
    return list;
  }, []);

  const smdCapCoords = useMemo(() => {
    const list: Array<[number, number, number]> = [];
    for (const xSign of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        list.push([xSign * 3.35, 0.085, -1.75 + i * 0.7]);
      }
    }
    for (const zSign of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        list.push([i * 0.9, 0.085, zSign * 2.15]);
      }
    }
    return list;
  }, []);

  const AMBIENT_COUNT = 48;

  useEffect(() => {
    if (viaMeshRef.current) {
      viaCoords.forEach(([vx, vz], idx) => {
        dummy.position.set(vx, 0.075, vz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        viaMeshRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      viaMeshRef.current.instanceMatrix.needsUpdate = true;
    }
    if (screwMeshRef.current) {
      screwCoords.forEach(([sx, sy, sz], idx) => {
        dummy.position.set(sx, sy, sz);
        dummy.rotation.set(0, idx * 0.4, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        screwMeshRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      screwMeshRef.current.instanceMatrix.needsUpdate = true;
    }
    if (bondPadMeshRef.current) {
      bondBallCoords.forEach(([bx, by, bz], idx) => {
        dummy.position.set(bx, by, bz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        bondPadMeshRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      bondPadMeshRef.current.instanceMatrix.needsUpdate = true;
    }
    if (azimuthTickRef.current) {
      azimuthTickCoords.forEach((tk, idx) => {
        dummy.position.set(tk.x, -0.44, tk.z);
        dummy.rotation.set(0, tk.rotY, 0);
        dummy.scale.set(tk.major ? 1.8 : 0.9, 1, 1);
        dummy.updateMatrix();
        azimuthTickRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      azimuthTickRef.current.instanceMatrix.needsUpdate = true;
    }
    if (smdCapRef.current) {
      smdCapCoords.forEach(([cx, cy, cz], idx) => {
        dummy.position.set(cx, cy, cz);
        dummy.rotation.set(0, Math.abs(cx) > 3 ? 0 : Math.PI / 2, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        smdCapRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      smdCapRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [viaCoords, screwCoords, bondBallCoords, azimuthTickCoords, smdCapCoords, dummy]);

  const smdModules: Array<{ x: number; z: number; label: string }> = [
    { x: -3.85, z: -1.3, label: 'HEMT-A' },
    { x: -3.85, z: 1.3, label: 'MUX-L' },
    { x: 3.85, z: -1.3, label: 'HEMT-B' },
    { x: 3.85, z: 1.3, label: 'MUX-R' },
  ];

  const violationArcs = useMemo(() => {
    if (!agentResult || circuitView !== 'logical') return [];
    return agentResult.violations.map((v) => {
      const a = topology.positions[v.p0];
      const b = topology.positions[v.p1];
      if (!a || !b) return null;
      const midX = (a.x + b.x) * 0.5;
      const midZ = (a.y + b.y) * 0.5;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(a.x, 0.42, a.y),
        new THREE.Vector3(midX, 1.55, midZ),
        new THREE.Vector3(b.x, 0.42, b.y),
      );
      return { id: v.gateId, pts: curve.getPoints(28) };
    });
  }, [agentResult, circuitView, topology.positions]);

  const totalSignalDots = topology.edges.length * 4;

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const tNow = clock.getElapsedTime();

    if (radarSweepRef.current) {
      radarSweepRef.current.rotation.y = tNow * 0.22;
    }

    if (cryoPistonRef.current) {
      // Smooth 1.4 Hz pulse-tube coldhead piston stroke
      cryoPistonRef.current.position.y = 0.25 + Math.sin(tNow * 8.8) * 0.14;
    }

    if (laserSweepRef.current) {
      // Slow sweeping spectroscopic readout beam across the sapphire die resonators
      laserSweepRef.current.position.z = Math.sin(tNow * 0.7) * 1.45;
    }

    // Stream correlation photons along active Mutual Information arcs
    if (entangleBeadsRef.current) {
      const arcCount = entanglementArcs.length;
      for (let idx = 0; idx < 30; idx++) {
        if (arcCount === 0) {
          dummy.position.set(0, -10, 0);
          dummy.scale.setScalar(0.001);
        } else {
          const arc = entanglementArcs[idx % arcCount];
          const phase = (tNow * (0.45 + arc.strength * 0.25) + idx * 0.31) % 1;
          const pt = arc.curve.getPointAt(idx % 2 === 0 ? phase : 1 - phase);
          dummy.position.copy(pt);
          dummy.scale.setScalar(0.65 + 0.55 * Math.sin(phase * Math.PI));
        }
        dummy.updateMatrix();
        entangleBeadsRef.current.setMatrixAt(idx, dummy.matrix);
      }
      entangleBeadsRef.current.instanceMatrix.needsUpdate = true;
    }

    // High-frequency RF readout wavepackets along North/South MUX busbars
    if (busSweepBeadsRef.current) {
      for (let idx = 0; idx < 16; idx++) {
        const lane = idx % 2 === 0 ? -1.48 : 1.48;
        const frac = (tNow * 0.85 + idx * 0.125) % 1;
        const x = THREE.MathUtils.lerp(-2.9, 2.9, frac);
        dummy.position.set(x, 0.185, lane);
        dummy.scale.setScalar(0.75 + 0.35 * Math.sin(frac * Math.PI));
        dummy.updateMatrix();
        busSweepBeadsRef.current.setMatrixAt(idx, dummy.matrix);
      }
      busSweepBeadsRef.current.instanceMatrix.needsUpdate = true;
    }

    // Floating ambient cryogenic flux-quanta particles orbiting the wafer
    if (ambientDotsRef.current) {
      for (let i = 0; i < AMBIENT_COUNT; i++) {
        const theta = tNow * (0.08 + (i % 5) * 0.015) + (i / AMBIENT_COUNT) * Math.PI * 2;
        const radius = 2.6 + (i % 7) * 0.65;
        const yBob = 0.35 + ((tNow * 0.28 + i * 0.37) % 2.4);
        const fade = Math.sin(((yBob - 0.35) / 2.4) * Math.PI);
        dummy.position.set(Math.cos(theta) * radius, yBob, Math.sin(theta) * radius);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(0.55 + fade * 0.65);
        dummy.updateMatrix();
        ambientDotsRef.current.setMatrixAt(i, dummy.matrix);
      }
      ambientDotsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (signalDotsRef.current && topology.edges.length > 0) {
      let idx = 0;
      for (let eIdx = 0; eIdx < topology.edges.length; eIdx++) {
        const edge = topology.edges[eIdx];
        const a = topology.positions[edge.u];
        const b = topology.positions[edge.v];
        const col = edgeColor(edge.errorRate, edge.broken);
        tmpColor.set(col);

        for (let k = 0; k < 4; k++) {
          if (!a || !b || edge.broken) {
            dummy.scale.setScalar(0.001);
            dummy.position.set(0, -5, 0);
          } else {
            // Bi-directional superconducting carrier beads
            const dir = k % 2 === 0 ? 1 : -1;
            const raw = (tNow * 0.65 + k * 0.25 + eIdx * 0.19) % 1;
            const frac = dir > 0 ? raw : 1 - raw;
            dummy.position.set(
              a.x + (b.x - a.x) * frac,
              0.27 + Math.sin(frac * Math.PI) * 0.035,
              a.y + (b.y - a.y) * frac,
            );
            dummy.scale.setScalar(0.85 + 0.35 * Math.sin(frac * Math.PI));
          }
          dummy.updateMatrix();
          signalDotsRef.current.setMatrixAt(idx, dummy.matrix);
          signalDotsRef.current.setColorAt(idx, tmpColor);
          idx++;
        }
      }
      signalDotsRef.current.instanceMatrix.needsUpdate = true;
      if (signalDotsRef.current.instanceColor) {
        signalDotsRef.current.instanceColor.needsUpdate = true;
      }
    }

    let activeGateIdx = scrubGateIndex ?? -1;
    let gateFrac = 0.5;

    if (executingOnQpu && qpuClock.executing && activeCircuit) {
      qpuClock.elapsed += dt;
      const totalDuration = Math.max(0.4, activeCircuit.gates.length * qpuClock.gateDuration);
      if (qpuClock.elapsed >= totalDuration) {
        finishQpuExecution();
      } else {
        const raw = qpuClock.elapsed / qpuClock.gateDuration;
        activeGateIdx = Math.min(activeCircuit.gates.length - 1, Math.floor(raw));
        gateFrac = raw - Math.floor(raw);
        qpuClock.activeGateIndex = activeGateIdx;
      }
    }

    const activeGate =
      activeCircuit && activeGateIdx >= 0 && activeGateIdx < activeCircuit.gates.length
        ? activeCircuit.gates[activeGateIdx]
        : null;

    const activePhysTargets = new Set<number>();
    if (activeGate) {
      for (const t of activeGate.targets) {
        const p = circuitView === 'logical' ? (initialMap[t] ?? t) : t;
        activePhysTargets.add(p);
      }
    }

    // Live gate-by-gate snapshot Bloch vectors when executing/scrubbing
    const liveSnapshots = agentResult?.optimizedSim?.snapshots;
    const snap =
      activeGateIdx >= 0 && liveSnapshots && liveSnapshots.length > 0
        ? liveSnapshots[Math.min(liveSnapshots.length - 1, activeGateIdx + 1)]
        : null;

    for (let i = 0; i < topology.nQubits; i++) {
      const ring = qubitRingRefs.current[i];
      if (ring) {
        const targetScale = activePhysTargets.has(i) ? 1.2 + 0.12 * Math.sin(tNow * 14) : 1.0;
        const currScale = ring.scale.x;
        ring.scale.setScalar(THREE.MathUtils.lerp(currScale, targetScale, 0.22));
        ring.rotation.z += dt * (activePhysTargets.has(i) ? 2.6 : 0.45);
      }

      const arrow = blochArrowRefs.current[i];
      const mappedL = physToLogicalIdx[i];
      const blochSrc =
        snap && mappedL !== null && snap.blochVectors[mappedL]
          ? snap.blochVectors[mappedL]
          : agentResult?.optimizedSim?.physicalPadStates[i]?.bloch;

      if (arrow && blochSrc) {
        const [bx, by, bz] = blochSrc;
        blochDir.set(bx, bz, -by);
        const len = blochDir.length();
        if (len > 0.05) {
          blochDir.normalize();
          targetQuat.setFromUnitVectors(upVec, blochDir);
          arrow.quaternion.slerp(targetQuat, 0.18);
          const nextS = 0.6 + 0.42 * Math.min(1, len);
          arrow.scale.setScalar(THREE.MathUtils.lerp(arrow.scale.x, nextS, 0.18));
        } else {
          arrow.scale.setScalar(THREE.MathUtils.lerp(arrow.scale.x, 0.45, 0.18));
          arrow.rotation.y += dt * 1.6;
        }
      }
    }

    if (rippleRef.current) {
      if (activeGate && activeGate.targets.length >= 2) {
        const tLast = activeGate.targets[1];
        const pLast = circuitView === 'logical' ? (initialMap[tLast] ?? tLast) : tLast;
        const pPos = topology.positions[pLast];
        if (pPos) {
          const eased = 0.5 - 0.5 * Math.cos(gateFrac * Math.PI);
          rippleRef.current.visible = true;
          rippleRef.current.position.set(pPos.x, 0.21, pPos.y);
          rippleRef.current.scale.setScalar(0.55 + eased * 2.1);
          const mat = rippleRef.current.material as THREE.MeshBasicMaterial;
          mat.opacity = Math.max(0, (1 - eased) * 0.78);
          mat.color.set(activeGate.type === 'SWAP' ? '#F59E0B' : '#38BDF8');
        }
      } else {
        rippleRef.current.visible = false;
      }
    }

    if (pulseRef.current && pulseHaloRef.current) {
      if (activeGate) {
        pulseRef.current.visible = true;
        pulseHaloRef.current.visible = true;
        const t0 = activeGate.targets[0];
        const p0Idx = circuitView === 'logical' ? (initialMap[t0] ?? t0) : t0;
        const pos0 = topology.positions[p0Idx];
        const eased = 0.5 - 0.5 * Math.cos(gateFrac * Math.PI);

        if (activeGate.targets.length >= 2 && pos0) {
          const t1 = activeGate.targets[1];
          const p1Idx = circuitView === 'logical' ? (initialMap[t1] ?? t1) : t1;
          const pos1 = topology.positions[p1Idx];
          if (pos1) {
            const x = THREE.MathUtils.lerp(pos0.x, pos1.x, eased);
            const z = THREE.MathUtils.lerp(pos0.y, pos1.y, eased);
            const y = 0.34 + Math.sin(eased * Math.PI) * 0.64;
            pulseRef.current.position.set(x, y, z);
            pulseHaloRef.current.position.set(x, y, z);
            pulseHaloRef.current.scale.setScalar(1 + 0.35 * Math.sin(eased * Math.PI));
            const mat = pulseRef.current.material as THREE.MeshStandardMaterial;
            const col = activeGate.type === 'SWAP' ? '#F59E0B' : '#38BDF8';
            mat.color.set(col);
            mat.emissive.set(col);
          }
        } else if (pos0) {
          const py = 0.62 + Math.sin(eased * Math.PI) * 0.32;
          pulseRef.current.position.set(pos0.x, py, pos0.y);
          pulseHaloRef.current.position.set(pos0.x, py, pos0.y);
          pulseHaloRef.current.scale.setScalar(1.0 + 0.28 * Math.sin(tNow * 10));
          const mat = pulseRef.current.material as THREE.MeshStandardMaterial;
          mat.color.set('#5EEAD4');
          mat.emissive.set('#5EEAD4');
        }
      } else {
        pulseRef.current.visible = false;
        pulseHaloRef.current.visible = false;
      }
    }
  });

  const handleEdgeClick = (e: ThreeEvent<MouseEvent>, idx: number) => {
    e.stopPropagation();
    toggleEdgeFault(idx);
  };

  return (
    <group position={[0, 0, 0]}>
      {/* Ground optical-bench plate + orbital telemetry rings */}
      <mesh position={[0, -0.48, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[12.5, 72]} />
        <meshStandardMaterial color="#040A08" metalness={0.55} roughness={0.46} />
      </mesh>
      <group position={[0, -0.45, 0]}>
        {[6.4, 7.8, 9.2].map((r, i) => (
          <mesh key={r} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[r - 0.025, r, 96]} />
            <meshBasicMaterial
              color="#10B981"
              transparent
              opacity={0.3 - i * 0.06}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}
        <instancedMesh ref={azimuthTickRef} args={[undefined, undefined, azimuthTickCoords.length]}>
          <boxGeometry args={[0.14, 0.015, 0.025]} />
          <meshBasicMaterial color="#67E8F9" transparent opacity={0.45} />
        </instancedMesh>
        <group ref={radarSweepRef}>
          <Line
            points={[new THREE.Vector3(0, 0.01, 0), new THREE.Vector3(9.2, 0.01, 0)]}
            color="#67E8F9"
            lineWidth={1.3}
            transparent
            opacity={0.32}
          />
          <Line
            points={[new THREE.Vector3(0, 0.01, 0), new THREE.Vector3(-7.8, 0.01, 0)]}
            color="#5EEAD4"
            lineWidth={1.0}
            transparent
            opacity={0.18}
          />
        </group>
      </group>

      {/* Ambient cryogenic flux-quanta motes */}
      <instancedMesh ref={ambientDotsRef} args={[undefined, undefined, AMBIENT_COUNT]}>
        <sphereGeometry args={[0.028, 6, 6]} />
        <meshBasicMaterial color="#67E8F9" transparent opacity={0.55} toneMapped={false} />
      </instancedMesh>

      {/* Circular Brushed Copper Mixing-Chamber Base Flange */}
      <mesh position={[0, -0.26, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[6.05, 6.25, 0.34, 72]} />
        <meshStandardMaterial
          color="#B87333"
          metalness={0.88}
          roughness={0.26}
          bumpMap={brushedMetalTex}
          bumpScale={0.012}
          roughnessMap={brushedMetalTex}
        />
      </mesh>
      {/* Brushed stainless top bezel ring */}
      <mesh position={[0, -0.08, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[5.45, 6.02, 72]} />
        <meshStandardMaterial
          color="#94A3B8"
          metalness={0.86}
          roughness={0.28}
          bumpMap={brushedMetalTex}
          bumpScale={0.01}
        />
      </mesh>

      {/* 16 Machined Socket-Cap Hex Screws */}
      <instancedMesh ref={screwMeshRef} args={[undefined, undefined, screwCoords.length]} castShadow>
        <cylinderGeometry args={[0.095, 0.095, 0.09, 6]} />
        <meshStandardMaterial color="#E2E8F0" metalness={0.92} roughness={0.18} />
      </instancedMesh>

      {/* Multi-Tier Gold/Copper Dilution Cryo Stack + 180-deg Mu-Metal Magnetic Shield */}
      {showCryoStack && (
        <group position={[0, 2.05, 0]}>
          {/* 50 mK Mixing Stage Ring */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[5.2, 0.15, 16, 72]} />
            <meshStandardMaterial
              color="#D4AF37"
              metalness={0.92}
              roughness={0.2}
              bumpMap={brushedMetalTex}
              bumpScale={0.01}
            />
          </mesh>
          <mesh position={[0, 0.14, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[4.85, 0.07, 12, 72]} />
            <meshStandardMaterial color="#B87333" metalness={0.88} roughness={0.24} />
          </mesh>

          {/* 100 mK Cold Plate Flange Tier */}
          <mesh position={[0, 0.76, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[4.6, 0.095, 14, 72]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.9} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.76, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <ringGeometry args={[4.38, 4.44, 72]} />
            <meshBasicMaterial color="#38BDF8" transparent opacity={0.42} side={THREE.DoubleSide} />
          </mesh>

          {/* 4K Still Stage Top Flange Tier */}
          <mesh position={[0, 1.5, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[4.15, 0.11, 16, 72]} />
            <meshStandardMaterial
              color="#B87333"
              metalness={0.9}
              roughness={0.24}
              bumpMap={brushedMetalTex}
              bumpScale={0.01}
            />
          </mesh>
          <mesh position={[0, 1.5, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <ringGeometry args={[3.85, 3.92, 72]} />
            <meshBasicMaterial color="#5EEAD4" transparent opacity={0.35} side={THREE.DoubleSide} />
          </mesh>

          {/* Rear 180-deg Cutaway Mu-Metal Cryoperm Magnetic Shield */}
          <mesh position={[0, 0.45, 0]}>
            <cylinderGeometry args={[5.55, 5.55, 2.8, 48, 1, true, Math.PI * 0.6, Math.PI * 0.8]} />
            <meshStandardMaterial
              color="#1E293B"
              metalness={0.84}
              roughness={0.3}
              side={THREE.DoubleSide}
              transparent
              opacity={0.72}
            />
          </mesh>

          {/* 12 Vertical Cryogenic Coaxial Loom Bundles */}
          {cryoLoomGeometries.map((geom, i) => (
            <mesh key={`loom-${i}`} geometry={geom} position={[0, -2.05, 0]}>
              <meshStandardMaterial color="#D4AF37" metalness={0.9} roughness={0.22} />
            </mesh>
          ))}

          {/* Mechanical Pulse-Tube Cryocooler Coldhead (Rear Right) */}
          <group position={[4.15, 0.55, -2.5]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.38, 0.42, 1.85, 24]} />
              <meshStandardMaterial color="#94A3B8" metalness={0.9} roughness={0.22} bumpMap={brushedMetalTex} bumpScale={0.01} />
            </mesh>
            <mesh position={[0, 1.0, 0]} castShadow>
              <cylinderGeometry args={[0.52, 0.44, 0.28, 24]} />
              <meshStandardMaterial color="#D4AF37" metalness={0.92} roughness={0.2} />
            </mesh>
            <mesh ref={cryoPistonRef} position={[0, 0.25, 0]}>
              <cylinderGeometry args={[0.2, 0.2, 0.95, 16]} />
              <meshStandardMaterial color="#38BDF8" emissive="#0284C7" emissiveIntensity={0.45} metalness={0.75} roughness={0.2} />
            </mesh>
          </group>

          {/* 3 Braided OFHC Copper Thermal Ground Straps + RuO2 Thermometry LEDs */}
          {[-1.5, 0, 1.5].map((xOff, idx) => (
            <group key={`strap-${idx}`} position={[xOff, 0.35, -4.75]}>
              <mesh castShadow>
                <boxGeometry args={[0.24, 2.2, 0.06]} />
                <meshStandardMaterial color="#C86D3B" metalness={0.85} roughness={0.32} bumpMap={brushedMetalTex} bumpScale={0.015} />
              </mesh>
              <mesh position={[0, -0.8 + idx * 0.72, 0.05]}>
                <boxGeometry args={[0.16, 0.14, 0.06]} />
                <meshStandardMaterial
                  color="#0F172A"
                  emissive={idx === 0 ? '#38BDF8' : idx === 1 ? '#5EEAD4' : '#F59E0B'}
                  emissiveIntensity={1.4}
                  toneMapped={false}
                />
              </mesh>
            </group>
          ))}

          {[
            [-3.7, -3.65],
            [3.7, -3.65],
            [-3.7, 3.65],
            [3.7, 3.65],
          ].map(([cx, cz], idx) => (
            <mesh key={idx} position={[cx, -0.32, cz]} castShadow>
              <cylinderGeometry args={[0.095, 0.115, 3.72, 16]} />
              <meshStandardMaterial
                color="#CBD5E1"
                metalness={0.88}
                roughness={0.2}
                bumpMap={brushedMetalTex}
                bumpScale={0.008}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* Semi-rigid Gold Cryogenic Coaxial Feed Cables + Crimp Ferrules */}
      {coaxGeometries.map((geom, i) => (
        <mesh key={i} geometry={geom} castShadow>
          <meshStandardMaterial
            color="#D4AF37"
            metalness={0.92}
            roughness={0.2}
            bumpMap={brushedMetalTex}
            bumpScale={0.006}
          />
        </mesh>
      ))}
      {ferrulePositions.map((f, i) => (
        <mesh key={i} position={f.pos} rotation={[0, f.rotY, 0]}>
          <cylinderGeometry args={[0.055, 0.055, 0.12, 10]} />
          <meshStandardMaterial color="#F59E0B" metalness={0.95} roughness={0.18} />
        </mesh>
      ))}

      {/* Gold-plated Thermal Carrier Block */}
      <mesh position={[0, -0.06, 0]} receiveShadow castShadow>
        <boxGeometry args={[PCB_W + 0.36, 0.1, PCB_D + 0.36]} />
        <meshStandardMaterial
          color="#C89B3C"
          metalness={0.88}
          roughness={0.24}
          bumpMap={brushedMetalTex}
          bumpScale={0.01}
        />
      </mesh>

      {/* Main High-Density Woven-Fiberglass RF PCB Motherboard */}
      <mesh position={[0, 0.01, 0]} receiveShadow castShadow>
        <boxGeometry args={[PCB_W, 0.12, PCB_D]} />
        <meshStandardMaterial
          color="#0B1618"
          roughness={0.44}
          metalness={0.32}
          bumpMap={pcbWeaveTex}
          bumpScale={0.015}
          roughnessMap={pcbWeaveTex}
        />
      </mesh>
      <Line points={pcbBorderPts} color="#10B981" lineWidth={2.3} />

      {/* 22 Instanced Ceramic SMD Decoupling Capacitors */}
      <instancedMesh ref={smdCapRef} args={[undefined, undefined, smdCapCoords.length]} castShadow>
        <boxGeometry args={[0.14, 0.055, 0.075]} />
        <meshStandardMaterial color="#B45309" metalness={0.55} roughness={0.32} />
      </instancedMesh>

      {/* 250+ Instanced Gold Stitching Micro-Vias */}
      <instancedMesh ref={viaMeshRef} args={[undefined, undefined, viaCoords.length]}>
        <cylinderGeometry args={[0.032, 0.032, 0.025, 8]} />
        <meshStandardMaterial color="#EAB308" metalness={0.92} roughness={0.2} />
      </instancedMesh>

      {/* 8 Cylindrical Brass RF Attenuator / Bandpass Cans */}
      {rfAttenuators.map((can, idx) => (
        <group key={idx} position={can.pos} rotation={[0, can.rotY, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.095, 0.095, 0.42, 16]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.92} roughness={0.22} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.11, 0.11, 0.12, 6]} />
            <meshStandardMaterial color="#94A3B8" metalness={0.88} roughness={0.24} />
          </mesh>
        </group>
      ))}

      {/* 4 Cryo HEMT Amplifier / Mux IC Modules */}
      {smdModules.map((mod) => (
        <group key={mod.label} position={[mod.x, 0.12, mod.z]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.88, 0.12, 0.88]} />
            <meshStandardMaterial color="#16212A" roughness={0.32} metalness={0.5} />
          </mesh>
          <mesh position={[0, 0.068, 0]}>
            <boxGeometry args={[0.62, 0.02, 0.62]} />
            <meshStandardMaterial color="#94A3B8" metalness={0.88} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.08, 0]}>
            <boxGeometry args={[0.24, 0.012, 0.24]} />
            <meshStandardMaterial color="#38BDF8" emissive="#38BDF8" emissiveIntensity={0.6} />
          </mesh>
          {[-0.3, -0.1, 0.1, 0.3].map((off) => (
            <group key={off}>
              <mesh position={[-0.48, -0.02, off]}>
                <boxGeometry args={[0.14, 0.03, 0.06]} />
                <meshStandardMaterial color="#D4AF37" metalness={0.9} roughness={0.2} />
              </mesh>
              <mesh position={[0.48, -0.02, off]}>
                <boxGeometry args={[0.14, 0.03, 0.06]} />
                <meshStandardMaterial color="#D4AF37" metalness={0.9} roughness={0.2} />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* 24 Multi-Part Brass/Gold SMA Edge Connectors */}
      {smaConnectors.map((conn, i) => (
        <group key={i} position={conn.pos} rotation={[0, conn.rotY, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.11, 0.11, 0.12, 6]} />
            <meshStandardMaterial color="#D4AF37" metalness={0.92} roughness={0.2} />
          </mesh>
          <mesh position={[0, 0, -0.1]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.075, 0.075, 0.12, 14]} />
            <meshStandardMaterial color="#EAB308" metalness={0.9} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0, -0.16]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.055, 0.055, 0.02, 12]} />
            <meshStandardMaterial color="#F8FAFC" roughness={0.3} />
          </mesh>
        </group>
      ))}

      {/* Elevated Mirror-Polished Sapphire-Silicon Quantum Die */}
      <mesh position={[0, 0.095, 0]} receiveShadow castShadow>
        <boxGeometry args={[DIE_W, 0.14, DIE_D]} />
        <meshPhysicalMaterial
          map={siliconDieTex}
          color="#0F1C28"
          metalness={0.3}
          roughness={0.08}
          clearcoat={1}
          clearcoatRoughness={0.05}
          reflectivity={1}
        />
      </mesh>
      <Line points={dieBorderPts} color="#34D399" lineWidth={2.0} />

      {/* Differential-Pair Gold Microstrips, Meander Resonators & Gold Wirebonds */}
      {feeds.map((geom, i) => (
        <mesh key={`f${i}`} geometry={geom} castShadow>
          <meshStandardMaterial color="#D4AF37" metalness={0.92} roughness={0.18} />
        </mesh>
      ))}
      {meanders.map((geom, i) => (
        <mesh key={`m${i}`} geometry={geom}>
          <meshStandardMaterial
            color="#38BDF8"
            emissive="#0284C7"
            emissiveIntensity={0.32}
            metalness={0.78}
            roughness={0.22}
          />
        </mesh>
      ))}
      {wirebonds.map((geom, i) => (
        <mesh key={`w${i}`} geometry={geom}>
          <meshStandardMaterial color="#FDE68A" metalness={0.96} roughness={0.14} />
        </mesh>
      ))}
      <instancedMesh ref={bondPadMeshRef} args={[undefined, undefined, bondBallCoords.length]}>
        <sphereGeometry args={[0.024, 6, 6]} />
        <meshStandardMaterial color="#D4AF37" metalness={0.95} roughness={0.15} />
      </instancedMesh>

      {/* Superconducting Coupler Waveguides + Tunable SQUID Junctions */}
      {topology.edges.map((edge, idx) => {
        const a = topology.positions[edge.u];
        const b = topology.positions[edge.v];
        if (!a || !b) return null;

        const dx = b.x - a.x;
        const dz = b.y - a.y;
        const len = Math.sqrt(dx * dx + dz * dz);
        const angle = Math.atan2(dx, dz);
        const midX = (a.x + b.x) * 0.5;
        const midZ = (a.y + b.y) * 0.5;
        const col = edgeColor(edge.errorRate, edge.broken);
        const isSel = selectedEdgeIndex === idx || hoveredEdge === idx;

        return (
          <group key={`${edge.u}-${edge.v}`} position={[midX, 0.23, midZ]} rotation={[0, angle, 0]}>
            {!edge.broken ? (
              <>
                {[-0.05, 0.05].map((rx) => (
                  <mesh key={rx} position={[rx, 0, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                    <cylinderGeometry args={[0.025, 0.025, Math.max(0.2, len - 0.56), 12]} />
                    <meshStandardMaterial
                      color={col}
                      emissive={col}
                      emissiveIntensity={isSel ? 1.0 : 0.45}
                      metalness={0.65}
                      roughness={0.22}
                    />
                  </mesh>
                ))}
                <mesh castShadow>
                  <boxGeometry args={[0.24, 0.1, 0.24]} />
                  <meshStandardMaterial
                    color="#D4AF37"
                    emissive={col}
                    emissiveIntensity={0.35}
                    metalness={0.9}
                    roughness={0.18}
                  />
                </mesh>
                <mesh position={[0, 0.058, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.065, 0.015, 8, 20]} />
                  <meshStandardMaterial color={col} emissive={col} emissiveIntensity={0.95} />
                </mesh>
              </>
            ) : (
              <>
                <mesh position={[0, 0, -len * 0.24]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.042, 0.042, len * 0.28, 12]} />
                  <meshStandardMaterial color="#F43F5E" emissive="#F43F5E" emissiveIntensity={0.9} />
                </mesh>
                <mesh position={[0, 0, len * 0.24]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.042, 0.042, len * 0.28, 12]} />
                  <meshStandardMaterial color="#F43F5E" emissive="#F43F5E" emissiveIntensity={0.9} />
                </mesh>
              </>
            )}

            <mesh
              rotation={[Math.PI / 2, 0, 0]}
              onClick={(e) => handleEdgeClick(e, idx)}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHoveredEdge(idx);
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                setHoveredEdge(null);
                document.body.style.cursor = 'auto';
              }}
            >
              <cylinderGeometry args={[0.24, 0.24, len, 8]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>

            {(edge.broken || isSel) && (
              <Html position={[0, 0.28, 0]} center zIndexRange={[1, 6]} style={{ pointerEvents: 'none' }}>
                <div
                  className={`whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                    edge.broken
                      ? 'border border-bad/80 bg-panel/95 text-bad shadow-lg'
                      : 'border border-accent/60 bg-panel/95 text-accent shadow-lg'
                  }`}
                >
                  {edge.broken
                    ? '✕ FAULTED (Click to repair)'
                    : `2Q Err: ${(edge.errorRate * 100).toFixed(1)}%`}
                </div>
              </Html>
            )}
          </group>
        );
      })}

      {/* Flowing signal beads */}
      {totalSignalDots > 0 && (
        <instancedMesh ref={signalDotsRef} args={[undefined, undefined, totalSignalDots]}>
          <sphereGeometry args={[0.048, 8, 8]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
      )}

      {/* Complex Multi-Part Xmon Transmon Qubit Assemblies */}
      {topology.positions.map((pos, pIdx) => {
        const mappedLogical = physToLogicalLabel[pIdx];
        const isMapped = mappedLogical !== null;
        const isSelected = selectedPhysicalQubit === pIdx;

        return (
          <group
            key={pos.label}
            position={[pos.x, 0.165, pos.y]}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedPhysicalQubit(isSelected ? null : pIdx);
            }}
            onPointerOver={() => {
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              document.body.style.cursor = 'auto';
            }}
          >
            {/* Niobium pocket substrate */}
            <mesh position={[0, 0.025, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.74, 0.05, 0.74]} />
              <meshStandardMaterial
                color={isSelected ? '#2EE59D' : '#182630'}
                metalness={0.62}
                roughness={0.28}
              />
            </mesh>

            {/* 4 Corner gold bond-pads + micro shield posts */}
            {[
              [-0.28, -0.28],
              [0.28, -0.28],
              [-0.28, 0.28],
              [0.28, 0.28],
            ].map(([bx, bz], bi) => (
              <mesh key={bi} position={[bx, 0.065, bz]}>
                <cylinderGeometry args={[0.04, 0.04, 0.05, 8]} />
                <meshStandardMaterial color="#D4AF37" metalness={0.94} roughness={0.16} />
              </mesh>
            ))}

            {/* Cross-shaped Xmon capacitor arms + interdigitated niobium ribs */}
            <mesh position={[0, 0.074, 0]} castShadow>
              <boxGeometry args={[0.54, 0.032, 0.13]} />
              <meshStandardMaterial
                color={isMapped ? '#38BDF8' : '#64748B'}
                emissive={isMapped ? '#0284C7' : '#000000'}
                emissiveIntensity={isMapped ? 0.42 : 0}
                metalness={0.86}
                roughness={0.18}
              />
            </mesh>
            <mesh position={[0, 0.074, 0]} castShadow>
              <boxGeometry args={[0.13, 0.032, 0.54]} />
              <meshStandardMaterial
                color={isMapped ? '#38BDF8' : '#64748B'}
                emissive={isMapped ? '#0284C7' : '#000000'}
                emissiveIntensity={isMapped ? 0.42 : 0}
                metalness={0.86}
                roughness={0.18}
              />
            </mesh>

            {/* Gold phase resonator ring */}
            <mesh
              ref={(el) => {
                qubitRingRefs.current[pIdx] = el;
              }}
              position={[0, 0.115, 0]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <torusGeometry args={[0.25, 0.024, 14, 36]} />
              <meshStandardMaterial
                color={isMapped ? '#D4AF37' : '#475569'}
                metalness={0.94}
                roughness={0.16}
              />
            </mesh>

            {/* Josephson junction core + sapphire optical lens cap */}
            <mesh position={[0, 0.17, 0]}>
              <sphereGeometry args={[0.095, 18, 18]} />
              <meshStandardMaterial
                color={isMapped ? '#67E8F9' : '#475569'}
                emissive={isMapped ? '#38BDF8' : '#1E293B'}
                emissiveIntensity={isMapped ? 1.35 : 0.15}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, 0.17, 0]}>
              <sphereGeometry args={[0.145, 22, 18]} />
              <meshPhysicalMaterial
                color="#E0F2FE"
                roughness={0.04}
                ior={1.77}
                thickness={0.25}
                clearcoat={1}
                transparent
                opacity={0.34}
              />
            </mesh>

            {/* Precision 3D Bloch Sphere Wireframe Cage + Equatorial Horizon */}
            {isMapped && (
              <group position={[0, 0.17, 0]}>
                <mesh>
                  <sphereGeometry args={[0.27, 14, 10]} />
                  <meshBasicMaterial
                    color={isSelected ? '#5EEAD4' : '#38BDF8'}
                    wireframe
                    transparent
                    opacity={isSelected ? 0.28 : 0.12}
                  />
                </mesh>
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                  <ringGeometry args={[0.265, 0.276, 36]} />
                  <meshBasicMaterial
                    color={isSelected ? '#5EEAD4' : '#67E8F9'}
                    transparent
                    opacity={isSelected ? 0.72 : 0.32}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              </group>
            )}

            {/* Live 3D Bloch vector arrow */}
            <group
              ref={(el) => {
                blochArrowRefs.current[pIdx] = el;
              }}
              position={[0, 0.17, 0]}
            >
              <mesh position={[0, 0.12, 0]}>
                <cylinderGeometry args={[0.015, 0.015, 0.24, 8]} />
                <meshBasicMaterial color="#FFFFFF" toneMapped={false} />
              </mesh>
              <mesh position={[0, 0.255, 0]}>
                <coneGeometry args={[0.048, 0.09, 8]} />
                <meshBasicMaterial color="#5EEAD4" toneMapped={false} />
              </mesh>
            </group>

            <Html position={[0, 0.5, 0]} center zIndexRange={[1, 6]} style={{ pointerEvents: 'none' }}>
              <div className="flex items-center gap-1 whitespace-nowrap rounded border border-sky-400/35 bg-[#060B14]/85 px-1.5 py-0.5 text-[10px] font-semibold text-slate-100 shadow-lg backdrop-blur-md">
                <span className="font-mono text-slate-400">{pos.label}</span>
                {mappedLogical && (
                  <span className="rounded bg-sky-400/20 px-1 font-mono text-sky-300">
                    {mappedLogical}
                  </span>
                )}
              </div>
            </Html>
          </group>
        );
      })}

      {/* Twin TWPA Spiral Parametric Amplifiers & Readout Multiplexer Feedlines */}
      {twpaSpirals.map((pts, i) => (
        <Line key={`twpa-${i}`} points={pts} color="#F59E0B" lineWidth={1.6} />
      ))}
      <Line
        points={[new THREE.Vector3(-2.9, 0.175, -1.48), new THREE.Vector3(2.9, 0.175, -1.48)]}
        color="#06B6D4"
        lineWidth={1.4}
        transparent
        opacity={0.55}
      />
      <Line
        points={[new THREE.Vector3(-2.9, 0.175, 1.48), new THREE.Vector3(2.9, 0.175, 1.48)]}
        color="#06B6D4"
        lineWidth={1.4}
        transparent
        opacity={0.55}
      />
      <instancedMesh ref={busSweepBeadsRef} args={[undefined, undefined, 16]}>
        <sphereGeometry args={[0.028, 8, 8]} />
        <meshBasicMaterial color="#67E8F9" toneMapped={false} />
      </instancedMesh>

      {/* Quantum Mutual Information I(Pi:Pj) 3D Entanglement Flux Arcs + Correlation Photons */}
      {entanglementArcs.map((arc) => (
        <Line
          key={arc.id}
          points={arc.pts}
          color={arc.strength > 1.0 ? '#5EEAD4' : '#38BDF8'}
          lineWidth={1.2 + arc.strength * 1.4}
          transparent
          opacity={Math.min(0.85, 0.32 + arc.strength * 0.35)}
        />
      ))}
      <instancedMesh ref={entangleBeadsRef} args={[undefined, undefined, 30]}>
        <sphereGeometry args={[0.038, 8, 8]} />
        <meshBasicMaterial color="#5EEAD4" toneMapped={false} />
      </instancedMesh>

      {/* Violation crimson arcs */}
      {violationArcs.map(
        (arc) =>
          arc && (
            <Line
              key={arc.id}
              points={arc.pts}
              color="#F43F5E"
              lineWidth={3}
              dashed
              dashSize={0.2}
              gapSize={0.14}
            />
          ),
      )}

      {/* Sweeping Spectroscopic Readout Calibration Laser */}
      <mesh ref={laserSweepRef} position={[0, 0.185, 0]}>
        <boxGeometry args={[DIE_W - 0.12, 0.004, 0.014]} />
        <meshBasicMaterial color="#38BDF8" transparent opacity={0.38} toneMapped={false} />
      </mesh>

      {/* Animated HDR microwave pulse */}
      <mesh ref={pulseRef} visible={false}>
        <sphereGeometry args={[0.12, 16, 16]} />
        <meshStandardMaterial
          color="#22D3EE"
          emissive="#2EE59D"
          emissiveIntensity={2.6}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={pulseHaloRef} visible={false}>
        <sphereGeometry args={[0.24, 16, 16]} />
        <meshBasicMaterial color="#2EE59D" transparent opacity={0.28} toneMapped={false} />
      </mesh>
      <mesh ref={rippleRef} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.32, 0.4, 32]} />
        <meshBasicMaterial color="#2EE59D" transparent opacity={0.6} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
