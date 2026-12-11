import {
  CheckCircle2,
  Play,
  RefreshCw,
  Shuffle,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Wrench,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAgentStore } from '../agent/store';
import {
  TOPOLOGIES,
  analyzeCircuit,
  decomposeSwaps,
  formatBitstring,
  optimizeCircuit,
  routeCircuit,
  simulateHardwareCircuit,
  trySynthesizeTreeGHZ,
  type Circuit,
  type HardwareTopology,
} from '../quantum';

interface ArenaMission {
  id: string;
  title: string;
  presetId: string;
  topoId: string;
  faultEdgeIdx?: number;
  hint: string;
}

const ARENA_MISSIONS: ArenaMission[] = [
  {
    id: 'm1-linear',
    title: '01 Linear Bridge',
    presetId: 'ghz-3-linear',
    topoId: 'linear-4',
    hint: 'Cluster q0..q2 around adjacent low-error couplers—or enable Tree Synthesis.',
  },
  {
    id: 'm2-ring',
    title: '02 Noisy Bus Bypass',
    presetId: 'ghz-4-ring',
    topoId: 'ring-5',
    hint: 'Avoid the 3.6% noisy P2↔P3 link on Cryo-Ring!',
  },
  {
    id: 'm3-teleport',
    title: '03 Teleport Hop',
    presetId: 'teleport-3',
    topoId: 'linear-4',
    hint: 'Keep payload q0 near target q2 to minimize SWAP overhead.',
  },
  {
    id: 'm4-qft',
    title: '04 QFT T-Grid',
    presetId: 'qft-3',
    topoId: 't-grid-5',
    hint: 'Anchor the busiest control qubit on hub pad P1.',
  },
  {
    id: 'm5-fault',
    title: '05 Broken Coupler',
    presetId: 'cluster-5',
    topoId: 'heavy-hex-6',
    faultEdgeIdx: 5,
    hint: 'Center coupler P1↔P4 is faulted—route around the outer perimeter!',
  },
  {
    id: 'm6-grover',
    title: '06 Grover Search',
    presetId: 'grover-2',
    topoId: 't-grid-5',
    hint: 'Select the single highest-fidelity 2Q pair on T-Grid 5Q.',
  },
];

const ARENA_STORAGE_KEY = 'qagent.arena.stars.v1';

function loadArenaStars(): Record<string, number> {
  try {
    const raw = localStorage.getItem(ARENA_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const safe: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (/^[a-z0-9-]+$/i.test(k) && typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 3) {
        safe[k] = v;
      }
    }
    return safe;
  } catch {
    return {};
  }
}

function MiniRibbon({
  title,
  badge,
  circuit,
}: {
  title: string;
  badge: string;
  circuit: Circuit;
}) {
  return (
    <div className="cmd-card p-3 space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="hud-bracket-title">{title}</span>
        <span className="num text-[10px] text-good">{badge}</span>
      </div>
      <div className="overflow-x-auto rounded border border-emerald-500/15 bg-black/55 p-2">
        <div
          className="relative min-w-max"
          style={{
            width: `${Math.max(360, circuit.gates.length * 36 + 46)}px`,
            height: `${Math.max(66, circuit.nQubits * 22)}px`,
          }}
        >
          {Array.from({ length: circuit.nQubits }, (_, w) => (
            <div
              key={w}
              className="absolute left-0 right-0 flex items-center"
              style={{ top: `${w * 22 + 2}px`, height: '18px' }}
            >
              <span className="num w-7 text-[10px] font-semibold text-dim">P{w}</span>
              <div className="h-[1px] flex-1 bg-white/15" />
            </div>
          ))}
          {circuit.gates.map((g, idx) => {
            const x = 30 + idx * 34;
            const cls =
              g.origin === 'router' || g.origin === 'decomposer' || g.type === 'SWAP'
                ? 'border-classical/70 bg-classical/20 text-classical'
                : g.origin === 'optimizer'
                  ? 'border-good/70 bg-good/20 text-good'
                  : 'border-accent/70 bg-accent/15 text-accent';

            if (g.targets.length >= 2) {
              const minT = Math.min(g.targets[0], g.targets[1]);
              const maxT = Math.max(g.targets[0], g.targets[1]);
              return (
                <div key={g.id} className="absolute top-0 bottom-0 w-7" style={{ left: `${x}px` }}>
                  <div
                    className="absolute left-1/2 w-[1.5px] -translate-x-1/2 bg-accent"
                    style={{ top: `${minT * 22 + 11}px`, height: `${(maxT - minT) * 22}px` }}
                  />
                  <div
                    className="absolute left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent"
                    style={{ top: `${g.targets[0] * 22 + 11}px` }}
                  />
                  <div
                    className={`num absolute left-1/2 flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border text-[9px] font-bold ${cls}`}
                    style={{ top: `${g.targets[1] * 22 + 11}px` }}
                  >
                    {g.type === 'SWAP' ? '×' : '+'}
                  </div>
                </div>
              );
            }
            return (
              <div key={g.id} className="absolute top-0 bottom-0 w-7" style={{ left: `${x}px` }}>
                <div
                  className={`num absolute left-1/2 flex h-4 min-w-[20px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded border px-1 text-[9px] font-bold ${cls}`}
                  style={{ top: `${g.targets[0] * 22 + 11}px` }}
                >
                  {g.type}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ChallengeView({ onBack }: { onBack: () => void }) {
  const agentResult = useAgentStore((s) => s.agentResult);
  const topology = useAgentStore((s) => s.topology);
  const manualMapping = useAgentStore((s) => s.manualMapping);
  const selectPreset = useAgentStore((s) => s.selectPreset);
  const selectTopology = useAgentStore((s) => s.selectTopology);
  const toggleEdgeFault = useAgentStore((s) => s.toggleEdgeFault);
  const repairAllEdges = useAgentStore((s) => s.repairAllEdges);
  const setManualMappingSlot = useAgentStore((s) => s.setManualMappingSlot);
  const runAgent = useAgentStore((s) => s.runAgent);

  const [activeMissionId, setActiveMissionId] = useState<string>('m1-linear');
  const [starsMap, setStarsMap] = useState<Record<string, number>>(() => loadArenaStars());
  const [swapFromLogical, setSwapFromLogical] = useState<number | null>(null);
  const [enablePeephole, setEnablePeephole] = useState(true);
  const [enableTreeOpt, setEnableTreeOpt] = useState(false);
  const [rightChartTab, setRightChartTab] = useState<'spectrum' | 'radar'>('spectrum');
  const [solverMsg, setSolverMsg] = useState<string | null>(null);

  const nL = agentResult?.logicalCircuit.nQubits ?? 3;

  // Player's live evaluation including optional compiler pass toggles
  const playerEval = useMemo(() => {
    if (!agentResult) return null;
    const sliced = manualMapping.slice(0, nL);

    // Optional GHZ tree re-synthesis pass unlocked as a player compiler tool
    if (enableTreeOpt && agentResult.intent.family === 'ghz') {
      const tree = trySynthesizeTreeGHZ(agentResult.logicalCircuit, topology);
      if (tree) {
        const compiled = enablePeephole ? optimizeCircuit(tree.circuit).optimized : tree.circuit;
        const metrics = analyzeCircuit(compiled, topology);
        const sim = simulateHardwareCircuit(
          agentResult.logicalCircuit,
          compiled,
          topology,
          tree.mapping,
          1,
        );
        return { circuit: compiled, metrics, sim, disconnected: false, treeApplied: true };
      }
    }

    const routed = routeCircuit(agentResult.logicalCircuit, topology, sliced);
    const decomp = decomposeSwaps(routed.physicalCircuit);
    const compiled = enablePeephole ? optimizeCircuit(decomp).optimized : decomp;
    const metrics = analyzeCircuit(compiled, topology);
    const sim = routed.disconnected
      ? null
      : simulateHardwareCircuit(
          agentResult.logicalCircuit,
          compiled,
          topology,
          routed.finalMapping,
          1,
        );
    return {
      circuit: compiled,
      metrics,
      sim,
      disconnected: routed.disconnected,
      treeApplied: false,
    };
  }, [agentResult, manualMapping, nL, topology, enablePeephole, enableTreeOpt]);

  const myFid = playerEval?.sim?.stateFidelity ?? 0;
  const agFid = agentResult?.optimizedSim?.stateFidelity ?? 1;
  const beat =
    Boolean(playerEval?.sim) &&
    Boolean(agentResult?.optimizedSim) &&
    (playerEval?.metrics.cnotCount ?? 999) <= (agentResult?.optimizedMetrics.cnotCount ?? 0) &&
    myFid >= agFid - 0.001;

  const fidScore = Math.round((myFid / Math.max(0.01, agFid)) * 600);
  const cnotScore =
    playerEval && !playerEval.disconnected && agentResult
      ? Math.round(
          (agentResult.optimizedMetrics.cnotCount /
            Math.max(1, playerEval.metrics.cnotCount)) *
            400,
        )
      : 0;
  const totalScore = Math.min(1000, Math.max(0, fidScore + cnotScore));
  const rank =
    totalScore >= 960 ? 'S' : totalScore >= 860 ? 'A' : totalScore >= 700 ? 'B' : 'C';
  const earnedStars = beat ? 3 : totalScore >= 850 ? 2 : totalScore >= 650 ? 1 : 0;

  useEffect(() => {
    if (earnedStars <= 0) return;
    setStarsMap((prev) => {
      if ((prev[activeMissionId] ?? 0) >= earnedStars) return prev;
      const next = { ...prev, [activeMissionId]: earnedStars };
      try {
        localStorage.setItem(ARENA_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, [activeMissionId, earnedStars]);

  const physToLogical = useMemo(() => {
    const map = new Map<number, number>();
    manualMapping.slice(0, nL).forEach((p, l) => map.set(p, l));
    return map;
  }, [manualMapping, nL]);

  const logicalPairs = useMemo(() => {
    if (!agentResult) return [];
    const seen = new Set<string>();
    const pairs: Array<[number, number]> = [];
    for (const g of agentResult.logicalCircuit.gates) {
      if (g.targets.length >= 2) {
        const a = Math.min(g.targets[0], g.targets[1]);
        const b = Math.max(g.targets[0], g.targets[1]);
        const k = `${a}-${b}`;
        if (!seen.has(k)) {
          seen.add(k);
          pairs.push([a, b]);
        }
      }
    }
    return pairs;
  }, [agentResult]);

  if (!agentResult) return null;

  const startMission = (m: ArenaMission) => {
    setActiveMissionId(m.id);
    setSwapFromLogical(null);
    setSolverMsg(null);
    setEnableTreeOpt(false);
    selectPreset(m.presetId);
    selectTopology(m.topoId);
    if (m.faultEdgeIdx !== undefined) {
      setTimeout(() => {
        const curr = useAgentStore.getState().topology;
        if (curr.edges[m.faultEdgeIdx!] && !curr.edges[m.faultEdgeIdx!].broken) {
          useAgentStore.getState().toggleEdgeFault(m.faultEdgeIdx!);
        }
      }, 20);
    }
  };

  const handlePadClick = (pIdx: number) => {
    const existingL = physToLogical.get(pIdx);
    if (swapFromLogical === null) {
      if (existingL !== undefined) setSwapFromLogical(existingL);
      return;
    }
    setManualMappingSlot(swapFromLogical, pIdx);
    setSwapFromLogical(null);
    setSolverMsg(null);
  };

  const shuffleLayout = () => {
    const pool = Array.from({ length: topology.nQubits }, (_, i) => i);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    pool.slice(0, nL).forEach((p, l) => setManualMappingSlot(l, p));
    setSwapFromLogical(null);
    setSolverMsg(null);
  };

  const applyOptimalSolver = () => {
    const pads = Array.from({ length: topology.nQubits }, (_, i) => i);
    let bestMap = manualMapping.slice(0, nL);
    let bestCnot = Infinity;
    let bestErr = Infinity;

    const permute = (curr: number[], used: boolean[]) => {
      if (curr.length === nL) {
        const routed = routeCircuit(agentResult.logicalCircuit, topology, curr);
        if (routed.disconnected) return;
        const opt = optimizeCircuit(decomposeSwaps(routed.physicalCircuit));
        const m = analyzeCircuit(opt.optimized, topology);
        if (m.cnotCount < bestCnot || (m.cnotCount === bestCnot && m.estimatedError < bestErr)) {
          bestCnot = m.cnotCount;
          bestErr = m.estimatedError;
          bestMap = [...curr];
        }
        return;
      }
      for (let i = 0; i < pads.length; i++) {
        if (used[i]) continue;
        used[i] = true;
        curr.push(pads[i]);
        permute(curr, used);
        curr.pop();
        used[i] = false;
      }
    };
    permute([], new Array(pads.length).fill(false));
    bestMap.forEach((p, l) => setManualMappingSlot(l, p));
    setSolverMsg(`Best permutation found: [${bestMap.map((p) => `P${p}`).join(', ')}] (${bestCnot} CNOTs).`);
  };

  const activeMission = ARENA_MISSIONS.find((m) => m.id === activeMissionId) ?? ARENA_MISSIONS[0];
  const brokenCount = topology.edges.filter((e) => e.broken).length;

  const xs = topology.positions.map((p) => p.x);
  const ys = topology.positions.map((p) => p.y);
  const minX = Math.min(...xs) - 0.9;
  const maxX = Math.max(...xs) + 0.9;
  const minY = Math.min(...ys) - 0.95;
  const maxY = Math.max(...ys) + 0.95;
  const mapSvgX = (x: number) => ((x - minX) / Math.max(0.1, maxX - minX)) * 420 + 20;
  const mapSvgY = (y: number) => ((y - minY) / Math.max(0.1, maxY - minY)) * 200 + 20;

  const dimL = 1 << nL;
  const compChartData = Array.from({ length: dimL }, (_, idx) => ({
    state: `|${formatBitstring(idx, nL)}⟩`,
    ideal: Number(((agentResult.optimizedSim?.idealProbs[idx] ?? 0) * 100).toFixed(1)),
    yours: Number(((playerEval?.sim?.noisyProbs[idx] ?? 0) * 100).toFixed(1)),
    agent: Number(((agentResult.optimizedSim?.noisyProbs[idx] ?? 0) * 100).toFixed(1)),
  }))
    .sort((a, b) => Math.max(b.ideal, b.agent, b.yours) - Math.max(a.ideal, a.agent, a.yours))
    .slice(0, 6);

  const radarCompData = [
    {
      axis: 'Fidelity',
      yours: Number((myFid * 100).toFixed(1)),
      agent: Number((agFid * 100).toFixed(1)),
    },
    {
      axis: 'Purity',
      yours: playerEval?.sim ? Number((playerEval.sim.statePurity * 100).toFixed(1)) : 0,
      agent: agentResult.optimizedSim ? Number((agentResult.optimizedSim.statePurity * 100).toFixed(1)) : 0,
    },
    {
      axis: 'Hellinger',
      yours: playerEval?.sim ? Number((playerEval.sim.hellingerFidelity * 100).toFixed(1)) : 0,
      agent: agentResult.optimizedSim ? Number((agentResult.optimizedSim.hellingerFidelity * 100).toFixed(1)) : 0,
    },
    {
      axis: 'CNOT Eff',
      yours: playerEval && !playerEval.disconnected ? Math.min(100, Math.round((agentResult.optimizedMetrics.cnotCount / Math.max(1, playerEval.metrics.cnotCount)) * 100)) : 0,
      agent: 100,
    },
    {
      axis: 'Latency Eff',
      yours: playerEval?.sim && agentResult.optimizedSim ? Math.min(100, Math.round((agentResult.optimizedSim.scheduleDurationNs / Math.max(1, playerEval.sim.scheduleDurationNs)) * 100)) : 0,
      agent: 100,
    },
  ];

  const totalEarnedStars = Object.values(starsMap).reduce((s, v) => s + v, 0);

  return (
    <div className="flex flex-1 min-h-0 flex-col bg-bg">
      {/* Arena Mission Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-500/20 bg-[#050C0A]/90 px-4 py-2 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Swords className="h-4 w-4 text-classical" />
            <span className="hud-bracket-title text-xs">Beat Agent Routing Arena</span>
          </div>
          <span className="h-4 w-[1px] bg-emerald-500/20" />
          <span className="num flex items-center gap-1 rounded border border-classical/40 bg-amber-950/40 px-2 py-0.5 text-[11px] font-semibold text-classical">
            <Star className="h-3 w-3 fill-current" />
            {totalEarnedStars} / {ARENA_MISSIONS.length * 3} Stars
          </span>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Arena topology override"
            value={topology.id}
            onChange={(e) => selectTopology(e.target.value)}
            className="rounded border border-emerald-500/25 bg-panel px-2.5 py-1 text-xs text-emerald-50 focus:outline-none"
          >
            {TOPOLOGIES.map((t: HardwareTopology) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          {brokenCount > 0 && (
            <button
              type="button"
              onClick={repairAllEdges}
              className="flex items-center gap-1 rounded border border-bad/45 bg-bad/15 px-2.5 py-1 text-xs font-medium text-bad"
            >
              <Wrench className="h-3.5 w-3.5" />
              Repair ({brokenCount})
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            className="rounded border border-good/35 bg-emerald-950/60 px-3 py-1 text-xs font-semibold text-good hover:bg-emerald-900/60"
          >
            ← 3D Command Center
          </button>
        </div>
      </div>

      {/* 6 Selectable Campaign Missions */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 border-b border-emerald-500/15 bg-[#040908] px-4 py-2 shrink-0">
        {ARENA_MISSIONS.map((m) => {
          const isCurr = m.id === activeMissionId;
          const mStars = starsMap[m.id] ?? 0;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => startMission(m)}
              className={`flex flex-col justify-between rounded border px-2.5 py-1.5 text-left transition ${
                isCurr
                  ? 'border-good/60 bg-good/15 text-white shadow-[0_0_12px_rgba(16,185,129,0.2)]'
                  : 'border-emerald-500/15 bg-black/40 text-dim hover:border-good/35 hover:text-emerald-100'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-[11px] font-semibold">{m.title}</span>
                {mStars === 3 && <CheckCircle2 className="h-3 w-3 shrink-0 text-good" />}
              </div>
              <div className="mt-1 flex items-center gap-0.5 text-classical">
                {[1, 2, 3].map((s) => (
                  <Star
                    key={s}
                    className={`h-2.5 w-2.5 ${s <= mStars ? 'fill-current' : 'opacity-25'}`}
                  />
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Split Workspace */}
      <div className="grid flex-1 min-h-0 grid-cols-1 xl:grid-cols-12 gap-2.5 p-2.5 overflow-hidden">
        {/* Left 6 Cols: Interactive SVG Chip Mapper & Manual Compiler Passes */}
        <div className="xl:col-span-6 overflow-y-auto pr-0.5 space-y-2.5">
          <div className="cmd-card p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-white">{activeMission.title} · Chip Mapper</div>
                <div className="text-[11px] text-dim">{activeMission.hint}</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={shuffleLayout}
                  className="flex items-center gap-1 rounded border border-white/15 bg-black/45 px-2 py-1 text-[10.5px] text-slate-200 hover:border-accent"
                >
                  <Shuffle className="h-3 w-3" />
                  Shuffle
                </button>
                <button
                  type="button"
                  onClick={() => {
                    Array.from({ length: nL }, (_, i) => i).forEach((l) => setManualMappingSlot(l, l));
                    setSwapFromLogical(null);
                  }}
                  className="flex items-center gap-1 rounded border border-white/15 bg-black/45 px-2 py-1 text-[10.5px] text-slate-200 hover:border-accent"
                >
                  <RefreshCw className="h-3 w-3" />
                  Reset
                </button>
                <button
                  type="button"
                  onClick={applyOptimalSolver}
                  className="flex items-center gap-1 rounded border border-agent/45 bg-agent/15 px-2 py-1 text-[10.5px] font-semibold text-agent hover:bg-agent/25"
                >
                  <Sparkles className="h-3 w-3" />
                  Auto-Solve
                </button>
              </div>
            </div>

            {/* Interactive SVG QPU Map */}
            <div className="rounded border border-emerald-500/20 bg-[#040908] p-2">
              <svg viewBox="0 0 460 240" className="h-[220px] w-full select-none">
                {topology.edges.map((e, idx) => {
                  const pA = topology.positions[e.u];
                  const pB = topology.positions[e.v];
                  if (!pA || !pB) return null;
                  const x1 = mapSvgX(pA.x);
                  const y1 = mapSvgY(pA.y);
                  const x2 = mapSvgX(pB.x);
                  const y2 = mapSvgY(pB.y);
                  const col = e.broken
                    ? '#EF4444'
                    : e.errorRate < 0.012
                      ? '#10B981'
                      : e.errorRate < 0.025
                        ? '#F59E0B'
                        : '#FB7185';
                  return (
                    <g
                      key={`edge-${e.u}-${e.v}`}
                      className="cursor-pointer"
                      onClick={() => toggleEdgeFault(idx)}
                    >
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={col}
                        strokeWidth={e.broken ? 2.5 : 3.5}
                        strokeDasharray={e.broken ? '5 4' : undefined}
                        opacity={0.78}
                      />
                      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={18} />
                      <rect
                        x={(x1 + x2) / 2 - 20}
                        y={(y1 + y2) / 2 - 9}
                        width={40}
                        height={16}
                        rx={3}
                        fill="#07110E"
                        stroke={col}
                        strokeWidth={0.8}
                      />
                      <text
                        x={(x1 + x2) / 2}
                        y={(y1 + y2) / 2 + 2.5}
                        textAnchor="middle"
                        fill={col}
                        fontSize="9"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {e.broken ? 'FAULT' : `${(e.errorRate * 100).toFixed(1)}%`}
                      </text>
                    </g>
                  );
                })}

                {logicalPairs.map(([la, lb]) => {
                  const pa = manualMapping[la];
                  const pb = manualMapping[lb];
                  const posA = topology.positions[pa];
                  const posB = topology.positions[pb];
                  if (!posA || !posB) return null;
                  const adj = topology.edges.some(
                    (e) =>
                      !e.broken && ((e.u === pa && e.v === pb) || (e.v === pa && e.u === pb)),
                  );
                  if (adj) return null;
                  return (
                    <path
                      key={`dem-${la}-${lb}`}
                      d={`M ${mapSvgX(posA.x)} ${mapSvgY(posA.y)} Q ${(mapSvgX(posA.x) + mapSvgX(posB.x)) / 2} ${Math.min(mapSvgY(posA.y), mapSvgY(posB.y)) - 32} ${mapSvgX(posB.x)} ${mapSvgY(posB.y)}`}
                      fill="none"
                      stroke="#F43F5E"
                      strokeWidth={1.6}
                      strokeDasharray="4 3"
                    />
                  );
                })}

                {topology.positions.map((pos, pIdx) => {
                  const cx = mapSvgX(pos.x);
                  const cy = mapSvgY(pos.y);
                  const assignedL = physToLogical.get(pIdx);
                  const isSource = swapFromLogical !== null && swapFromLogical === assignedL;
                  const canDrop = swapFromLogical !== null;
                  return (
                    <g
                      key={pos.label}
                      className="cursor-pointer"
                      onClick={() => handlePadClick(pIdx)}
                    >
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isSource ? 24 : 21}
                        fill={assignedL !== undefined ? '#101A28' : '#0B0F16'}
                        stroke={
                          isSource
                            ? '#5EEAD4'
                            : canDrop || assignedL !== undefined
                              ? '#38BDF8'
                              : '#334155'
                        }
                        strokeWidth={isSource ? 2.8 : 1.8}
                      />
                      <text
                        x={cx}
                        y={assignedL !== undefined ? cy - 2 : cy + 3}
                        textAnchor="middle"
                        fill="#E2E8F0"
                        fontSize="10"
                        fontWeight="600"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {pos.label}
                      </text>
                      {assignedL !== undefined && (
                        <text
                          x={cx}
                          y={cy + 12}
                          textAnchor="middle"
                          fill="#38BDF8"
                          fontSize="11"
                          fontWeight="700"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          q{assignedL}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>

            {solverMsg && (
              <div className="rounded border border-agent/40 bg-agent/10 px-3 py-1.5 text-[11px] text-agent">
                {solverMsg}
              </div>
            )}

            {/* Player Compiler Pass Toggles */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-white/[0.07] bg-black/40 px-3 py-2 text-[11px]">
              <span className="font-medium text-slate-300">Player Compiler Passes:</span>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer text-slate-200">
                  <input
                    type="checkbox"
                    checked={enablePeephole}
                    onChange={(e) => setEnablePeephole(e.target.checked)}
                    className="accent-sky-400"
                  />
                  <span>Peephole CX+CX Cancel</span>
                </label>
                {agentResult.intent.family === 'ghz' && (
                  <label className="flex items-center gap-1.5 cursor-pointer text-agent font-medium">
                    <input
                      type="checkbox"
                      checked={enableTreeOpt}
                      onChange={(e) => setEnableTreeOpt(e.target.checked)}
                      className="accent-teal-300"
                    />
                    <span>GHZ Tree Re-Rooting</span>
                  </label>
                )}
              </div>
            </div>
          </div>

          {playerEval && !playerEval.disconnected && (
            <MiniRibbon
              title="Your Compiled Circuit"
              badge={`${playerEval.metrics.cnotCount} CNOTs · ${playerEval.metrics.swapCount} SWAPs`}
              circuit={playerEval.circuit}
            />
          )}
        </div>

        {/* Right 6 Cols: Scoreboard + Visual Analytics + Reference */}
        <div className="xl:col-span-6 overflow-y-auto pr-0.5 space-y-2.5">
          {/* Scoreboard */}
          <div className="cmd-card p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Trophy className={`h-5 w-5 ${beat ? 'text-good' : 'text-classical'}`} />
                <div>
                  <div className="label">Head-to-Head Verdict</div>
                  <div className="text-base font-bold text-white">
                    {playerEval?.disconnected
                      ? 'Chip Partitioned — Remap or Repair Fault'
                      : beat
                        ? 'Mission Cleared — Matched or Beat AI Agent!'
                        : 'AI Agent Currently Leads'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="label">Score</div>
                  <div className="num text-xl font-bold text-white">{totalScore} / 1000</div>
                </div>
                <div
                  className={`num flex h-11 w-11 items-center justify-center rounded border text-xl font-bold ${
                    rank === 'S'
                      ? 'border-good/60 bg-good/20 text-good'
                      : rank === 'A'
                        ? 'border-accent/60 bg-accent/20 text-accent'
                        : 'border-classical/60 bg-classical/20 text-classical'
                  }`}
                >
                  {rank}
                </div>
              </div>
            </div>

            {playerEval && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="cmd-inner p-2.5">
                  <div className="text-[10px] text-dim">Your CNOTs</div>
                  <div className="num mt-0.5 text-lg font-bold text-white">
                    {playerEval.disconnected ? 'ERR' : playerEval.metrics.cnotCount}
                    <span className="ml-1 text-[10.5px] font-normal text-good">
                      (AI {agentResult.optimizedMetrics.cnotCount})
                    </span>
                  </div>
                </div>
                <div className="cmd-inner p-2.5">
                  <div className="text-[10px] text-dim">Depth</div>
                  <div className="num mt-0.5 text-lg font-bold text-white">
                    {playerEval.metrics.depth}
                    <span className="ml-1 text-[10.5px] font-normal text-good">
                      (AI {agentResult.optimizedMetrics.depth})
                    </span>
                  </div>
                </div>
                <div className="cmd-inner p-2.5">
                  <div className="text-[10px] text-dim">Latency</div>
                  <div className="num mt-0.5 text-lg font-bold text-white">
                    {playerEval.sim ? `${playerEval.sim.scheduleDurationNs}ns` : '—'}
                    <span className="ml-1 text-[10.5px] font-normal text-good">
                      ({agentResult.optimizedSim?.scheduleDurationNs ?? '—'})
                    </span>
                  </div>
                </div>
                <div className="cmd-inner p-2.5">
                  <div className="text-[10px] text-dim">Fidelity</div>
                  <div className="num mt-0.5 text-lg font-bold text-white">
                    {(myFid * 100).toFixed(1)}%
                    <span className="ml-1 text-[10.5px] font-normal text-good">
                      (AI {(agFid * 100).toFixed(1)}%)
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  void runAgent(false);
                  onBack();
                }}
                className="flex items-center gap-1.5 rounded bg-good px-3.5 py-1.5 text-xs font-bold text-bg hover:brightness-110"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>Visualize in 3D QPU</span>
              </button>
            </div>
          </div>

          {/* Analytics Tabs */}
          <div className="cmd-card p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="hud-bracket-title text-xs">Performance Comparison</span>
              <div className="flex rounded border border-emerald-500/20 bg-black/45 p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => setRightChartTab('spectrum')}
                  className={`rounded px-2 py-0.5 font-medium ${
                    rightChartTab === 'spectrum' ? 'bg-good/20 text-good' : 'text-dim'
                  }`}
                >
                  Output Spectrum
                </button>
                <button
                  type="button"
                  onClick={() => setRightChartTab('radar')}
                  className={`rounded px-2 py-0.5 font-medium ${
                    rightChartTab === 'radar' ? 'bg-good/20 text-good' : 'text-dim'
                  }`}
                >
                  5-Axis Radar
                </button>
              </div>
            </div>

            <div className="h-[195px]">
              {rightChartTab === 'spectrum' ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={compChartData} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid stroke="rgba(52,211,153,0.08)" vertical={false} />
                    <XAxis dataKey="state" tick={{ fontSize: 10, fill: '#7A9990' }} />
                    <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10, fill: '#7A9990' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'rgba(6,14,12,0.96)',
                        borderColor: 'rgba(52,211,153,0.35)',
                        fontSize: '11px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '10px' }} />
                    <Bar dataKey="ideal" name="Ideal %" fill="#475569" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="yours" name="Your Layout %" fill="#F59E0B" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="agent" name="Agent Layout %" fill="#10B981" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarCompData} cx="50%" cy="52%" outerRadius="70%">
                    <PolarGrid stroke="rgba(52, 211, 153, 0.16)" />
                    <PolarAngleAxis dataKey="axis" tick={{ fill: '#7A9990', fontSize: 10 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'rgba(6,14,12,0.96)',
                        borderColor: 'rgba(52,211,153,0.35)',
                        fontSize: '11px',
                      }}
                    />
                    <Radar name="Yours" dataKey="yours" stroke="#F59E0B" strokeWidth={1.8} fill="#F59E0B" fillOpacity={0.22} isAnimationActive={false} />
                    <Radar name="Agent" dataKey="agent" stroke="#10B981" strokeWidth={2} fill="#10B981" fillOpacity={0.28} isAnimationActive={false} />
                  </RadarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <MiniRibbon
            title="AI Agent Reference Circuit"
            badge={`${agentResult.optimizedMetrics.cnotCount} CNOTs · ${agentResult.optimizedMetrics.swapCount} SWAPs`}
            circuit={agentResult.optimizedCircuit}
          />
        </div>
      </div>

      {/* 4-Card Tactical Bento Arena Strip */}
      <div className="grid shrink-0 grid-cols-2 lg:grid-cols-4 gap-2.5 px-3.5 pb-2.5">
        <div className="cmd-card px-3 py-2 flex items-center justify-between gap-2">
          <div>
            <div className="hud-bracket-title">Campaign Mastery</div>
            <div className="num mt-1 text-base font-bold text-classical">
              {totalEarnedStars} / {ARENA_MISSIONS.length * 3} Stars
            </div>
            <div className="text-[10px] text-dim">6 Hardware Routing Missions</div>
          </div>
          <div className="w-16 h-1.5 rounded-full bg-black/60 overflow-hidden border border-emerald-500/20">
            <div
              className="h-full bg-classical"
              style={{ width: `${Math.round((totalEarnedStars / (ARENA_MISSIONS.length * 3)) * 100)}%` }}
            />
          </div>
        </div>

        <div className="cmd-card px-3 py-2 flex items-center justify-between gap-2">
          <div>
            <div className="hud-bracket-title">Arena Combat Score</div>
            <div className="num mt-1 text-base font-bold text-good">
              {totalScore} / 1000
            </div>
            <div className="text-[10px] text-dim">
              {beat ? 'Matches or Beats AI Agent' : 'Optimize layout to overtake'}
            </div>
          </div>
          <span className="num rounded border border-emerald-500/35 bg-emerald-950/60 px-2 py-0.5 text-xs font-bold text-good">
            Rank {rank}
          </span>
        </div>

        <div className="cmd-card px-3 py-2 flex items-center justify-between gap-2">
          <div>
            <div className="hud-bracket-title">CNOT &amp; SWAP Delta</div>
            <div className="num mt-1 text-base font-bold text-agent">
              {playerEval && !playerEval.disconnected ? playerEval.metrics.cnotCount : 'ERR'} vs{' '}
              {agentResult.optimizedMetrics.cnotCount}
            </div>
            <div className="text-[10px] text-dim">
              SWAPs: {playerEval?.metrics.swapCount ?? 0} vs AI {agentResult.optimizedMetrics.swapCount}
            </div>
          </div>
          <span className="num rounded border border-cyan-500/30 bg-cyan-950/40 px-1.5 py-0.5 text-[10px] text-agent">
            {playerEval?.sim ? `${playerEval.sim.scheduleDurationNs}ns` : 'Fault'}
          </span>
        </div>

        <div className="cmd-card px-3 py-2 flex items-center justify-between gap-2">
          <div>
            <div className="hud-bracket-title">Hardware Fidelity Delta</div>
            <div className="num mt-1 text-base font-bold text-emerald-300">
              {(myFid * 100).toFixed(1)}% vs {(agFid * 100).toFixed(1)}%
            </div>
            <div className="text-[10px] text-dim">
              {brokenCount > 0 ? `${brokenCount} broken coupler(s)` : `${topology.nQubits}Q All Links Nominal`}
            </div>
          </div>
          <span
            className={`num rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
              myFid >= agFid - 0.002
                ? 'border-good/40 bg-emerald-950/60 text-good'
                : 'border-classical/40 bg-amber-950/50 text-classical'
            }`}
          >
            {myFid >= agFid - 0.002 ? 'EQUAL+' : `${((myFid - agFid) * 100).toFixed(1)}%`}
          </span>
        </div>
      </div>
    </div>
  );
}
