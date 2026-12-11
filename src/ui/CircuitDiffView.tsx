import katex from 'katex';
import {
  Check,
  Code2,
  Copy,
  Download,
  Play,
  Plus,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PROMPT_PRESETS, benchmarkAcrossTopologies } from '../agent/agent';
import { useAgentStore } from '../agent/store';
import {
  TOPOLOGIES,
  analyzeCircuit,
  foldCircuitForZne,
  toOpenQASM3,
  toQiskitPython,
  type Circuit,
  type GateType,
  type QuantumGate,
} from '../quantum';

type DiffCenterTab = 'ribbons' | 'gantt' | 'znefold' | 'bench' | 'math';
type CodeExportMode = 'qasm' | 'qiskit' | 'zne3';

const MATH_CARDS = [
  {
    title: 'SWAP Decomposition',
    latex: '\\text{SWAP}(a,b) = \\text{CNOT}_{a\\to b}\\cdot\\text{CNOT}_{b\\to a}\\cdot\\text{CNOT}_{a\\to b}',
    caption: 'Every SWAP adds 3 noisy CNOTs—avoiding them via tree synthesis preserves state purity.',
  },
  {
    title: 'Richardson Zero-Noise Extrapolation',
    latex: '\\langle O \\rangle_{\\text{ZNE}} = \\tfrac{15}{8}E(1) - \\tfrac{5}{4}E(3) + \\tfrac{3}{8}E(5)',
    caption: 'Unitary gate folding (G → G·G†·G) amplifies noise by known integer factors to extrapolate λ → 0.',
  },
  {
    title: 'Noisy State Fidelity',
    latex: 'F(\\psi, \\rho) = \\langle \\psi_{\\text{ideal}} | \\rho_{\\text{QPU}} | \\psi_{\\text{ideal}} \\rangle',
    caption: 'Exact density-matrix fidelity computed across all coupled physical transmon pads.',
  },
];

function gateMatrixPreview(type: GateType): string {
  switch (type) {
    case 'H':
      return '1/√2 · [[1, 1], [1, -1]]';
    case 'X':
      return '[[0, 1], [1, 0]]';
    case 'Y':
      return '[[0, -i], [i, 0]]';
    case 'Z':
      return '[[1, 0], [0, -1]]';
    case 'S':
      return '[[1, 0], [0, i]]';
    case 'T':
      return '[[1, 0], [0, e^(iπ/4)]]';
    case 'CNOT':
      return '4×4 CNOT (|0⟩⟨0|⊗I + |1⟩⟨1|⊗X)';
    case 'SWAP':
      return '4×4 SWAP (3× CNOT cascade)';
    default:
      return `${type}(θ) SU(2) Rotation`;
  }
}

function circuitToDslText(c: Circuit): string {
  return c.gates
    .map((g) => {
      const name = g.type === 'CNOT' ? 'cx' : g.type.toLowerCase();
      const paramStr = g.params && g.params.length > 0 ? `(${g.params[0].toFixed(3)})` : '';
      return `${name}${paramStr} ${g.targets.join(' ')}`;
    })
    .join('; ');
}

function InteractiveRibbon({
  title,
  badge,
  circuit,
  isPhysical,
  violations,
  selectedGateId,
  onSelectGate,
}: {
  title: string;
  badge: string;
  circuit: Circuit;
  isPhysical: boolean;
  violations?: Set<number>;
  selectedGateId: string | null;
  onSelectGate: (g: QuantumGate, idx: number) => void;
}) {
  return (
    <div className="cmd-card p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="hud-bracket-title">{title}</span>
        <span className="num rounded border border-emerald-500/20 bg-black/50 px-2 py-0.5 text-[10px] text-good">
          {badge}
        </span>
      </div>

      <div className="overflow-x-auto rounded border border-emerald-500/15 bg-black/55 p-2.5">
        <div
          className="relative min-w-max"
          style={{
            width: `${Math.max(420, circuit.gates.length * 40 + 52)}px`,
            height: `${Math.max(78, circuit.nQubits * 26)}px`,
          }}
        >
          {Array.from({ length: circuit.nQubits }, (_, w) => (
            <div
              key={w}
              className="absolute left-0 right-0 flex items-center"
              style={{ top: `${w * 26 + 4}px`, height: '20px' }}
            >
              <span className="num w-8 text-[11px] font-semibold text-dim">
                {isPhysical ? `P${w}` : `q${w}`}
              </span>
              <div className="h-[1px] flex-1 bg-white/15" />
            </div>
          ))}

          {circuit.gates.map((g, idx) => {
            const x = 36 + idx * 38;
            const isViol = violations?.has(idx) ?? false;
            const isSel = selectedGateId === g.id;
            const cls = isViol
              ? 'border-bad bg-bad/25 text-bad'
              : g.origin === 'router' || g.origin === 'decomposer' || g.type === 'SWAP'
                ? 'border-classical/70 bg-classical/20 text-classical'
                : g.origin === 'mitigator'
                  ? 'border-purple-400/70 bg-purple-500/20 text-purple-300'
                  : g.origin === 'optimizer'
                    ? 'border-good/70 bg-good/20 text-good'
                    : 'border-accent/70 bg-accent/15 text-accent';

            if (g.targets.length >= 2) {
              const minT = Math.min(g.targets[0], g.targets[1]);
              const maxT = Math.max(g.targets[0], g.targets[1]);
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onSelectGate(g, idx)}
                  className={`absolute top-0 bottom-0 w-8 rounded transition ${
                    isSel ? 'bg-accent/20 ring-1 ring-accent' : 'hover:bg-white/[0.06]'
                  }`}
                  style={{ left: `${x}px` }}
                >
                  <div
                    className={`absolute left-1/2 w-[1.5px] -translate-x-1/2 ${
                      isViol ? 'bg-bad' : 'bg-accent'
                    }`}
                    style={{ top: `${minT * 26 + 14}px`, height: `${(maxT - minT) * 26}px` }}
                  />
                  <div
                    className={`absolute left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                      isViol ? 'bg-bad' : 'bg-accent'
                    }`}
                    style={{ top: `${g.targets[0] * 26 + 14}px` }}
                  />
                  <div
                    className={`num absolute left-1/2 flex h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border text-[10px] font-bold ${cls}`}
                    style={{ top: `${g.targets[1] * 26 + 14}px` }}
                  >
                    {g.type === 'SWAP' ? '×' : '+'}
                  </div>
                </button>
              );
            }

            return (
              <button
                key={g.id}
                type="button"
                onClick={() => onSelectGate(g, idx)}
                className={`absolute top-0 bottom-0 w-8 rounded transition ${
                  isSel ? 'bg-accent/20 ring-1 ring-accent' : 'hover:bg-white/[0.06]'
                }`}
                style={{ left: `${x}px` }}
              >
                <div
                  className={`num absolute left-1/2 flex h-5 min-w-[24px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded border px-1 text-[10px] font-bold ${cls}`}
                  style={{ top: `${g.targets[0] * 26 + 14}px` }}
                >
                  {g.type}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function CircuitDiffView({ onBack }: { onBack: () => void }) {
  const agentResult = useAgentStore((s) => s.agentResult);
  const topology = useAgentStore((s) => s.topology);
  const prompt = useAgentStore((s) => s.prompt);
  const selectPreset = useAgentStore((s) => s.selectPreset);
  const selectTopology = useAgentStore((s) => s.selectTopology);
  const setPrompt = useAgentStore((s) => s.setPrompt);
  const runAgent = useAgentStore((s) => s.runAgent);

  const [centerTab, setCenterTab] = useState<DiffCenterTab>('ribbons');
  const [codeTab, setCodeTab] = useState<CodeExportMode>('qasm');
  const [copied, setCopied] = useState(false);
  const [selectedGate, setSelectedGate] = useState<{ gate: QuantumGate; idx: number; pass: string } | null>(
    null,
  );
  const [customDsl, setCustomDsl] = useState<string>('');
  const [dslDirty, setDslDirty] = useState(false);

  const folded3xCircuit = useMemo(() => {
    if (!agentResult) return null;
    return foldCircuitForZne(agentResult.optimizedCircuit, 3);
  }, [agentResult]);

  const crossChipBench = useMemo(() => {
    if (!agentResult) return [];
    return benchmarkAcrossTopologies(agentResult.logicalCircuit, TOPOLOGIES);
  }, [agentResult]);

  // Compute exact nanosecond ASAP Gantt pulse blocks per physical wire
  const ganttBlocks = useMemo(() => {
    if (!agentResult) return { blocks: [], totalNs: 0 };
    const wireNs = new Array<number>(topology.nQubits).fill(0);
    const blocks: Array<{
      id: string;
      wire: number;
      startNs: number;
      durNs: number;
      label: string;
      is2Q: boolean;
      gate: QuantumGate;
      idx: number;
    }> = [];

    agentResult.optimizedCircuit.gates.forEach((g, idx) => {
      const is2Q = g.targets.length >= 2;
      const q0 = g.targets[0];
      const q1 = is2Q ? g.targets[1] : q0;
      const startNs = Math.max(wireNs[q0] ?? 0, wireNs[q1] ?? 0);
      const edge = is2Q
        ? topology.edges.find(
            (e) => !e.broken && ((e.u === q0 && e.v === q1) || (e.v === q0 && e.u === q1)),
          )
        : undefined;
      const durNs = is2Q ? (edge?.durationNs ?? 300) : 35;

      blocks.push({
        id: `${g.id}-${q0}`,
        wire: q0,
        startNs,
        durNs,
        label: is2Q ? `${g.type} → P${q1}` : g.type,
        is2Q,
        gate: g,
        idx,
      });
      if (is2Q) {
        blocks.push({
          id: `${g.id}-${q1}`,
          wire: q1,
          startNs,
          durNs,
          label: `TGT P${q0}`,
          is2Q: true,
          gate: g,
          idx,
        });
      }
      wireNs[q0] = startNs + durNs;
      if (is2Q) wireNs[q1] = startNs + durNs;
    });

    const totalNs = Math.max(100, ...wireNs);
    return { blocks, totalNs };
  }, [agentResult, topology.edges, topology.nQubits]);

  if (!agentResult) return null;

  const violSet = new Set(agentResult.violations.map((v) => v.gateIndex));
  const codeText =
    codeTab === 'qasm'
      ? toOpenQASM3(agentResult.optimizedCircuit)
      : codeTab === 'zne3' && folded3xCircuit
        ? toOpenQASM3(folded3xCircuit)
        : toQiskitPython(
            agentResult.optimizedCircuit,
            topology,
            agentResult.optimizedInitialMapping,
          );

  const liveDslValue = dslDirty ? customDsl : circuitToDslText(agentResult.logicalCircuit);

  const applyDslCompile = (overrideText?: string) => {
    const src = (overrideText ?? liveDslValue).trim();
    if (!src) return;
    setPrompt(src);
    setDslDirty(false);
    void runAgent(true);
  };

  const appendDslSnippet = (snippet: string) => {
    const base = liveDslValue.trim();
    const next = base ? `${base}; ${snippet}` : snippet;
    setCustomDsl(next);
    setDslDirty(true);
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const downloadCode = () => {
    const ext = codeTab === 'qiskit' ? 'py' : 'qasm';
    const blob = new Blob([codeText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qagent_${topology.id}_${codeTab}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const logMetrics = analyzeCircuit(agentResult.logicalCircuit, topology);
  const diffTableRows = [
    {
      label: 'Total Gates',
      log: String(agentResult.logicalCircuit.gates.length),
      naive: String(agentResult.naiveMetrics.gateCount),
      agent: String(agentResult.optimizedMetrics.gateCount),
    },
    {
      label: '2Q CNOTs',
      log: String(logMetrics.cnotCount),
      naive: String(agentResult.naiveMetrics.cnotCount),
      agent: String(agentResult.optimizedMetrics.cnotCount),
    },
    {
      label: 'SWAPs Added',
      log: String(logMetrics.swapCount),
      naive: String(agentResult.naiveMetrics.swapCount),
      agent: String(agentResult.optimizedMetrics.swapCount),
    },
    {
      label: 'Circuit Depth',
      log: String(logMetrics.depth),
      naive: String(agentResult.naiveMetrics.depth),
      agent: String(agentResult.optimizedMetrics.depth),
    },
    {
      label: 'ASAP Latency',
      log: '—',
      naive: agentResult.naiveSim ? `${agentResult.naiveSim.scheduleDurationNs}ns` : '—',
      agent: agentResult.optimizedSim ? `${agentResult.optimizedSim.scheduleDurationNs}ns` : '—',
    },
    {
      label: 'State Fidelity',
      log: '100.0%',
      naive: agentResult.naiveSim ? `${(agentResult.naiveSim.stateFidelity * 100).toFixed(1)}%` : '—',
      agent: agentResult.optimizedSim
        ? `${(agentResult.optimizedSim.stateFidelity * 100).toFixed(1)}%`
        : '—',
    },
    {
      label: 'Purity Tr(ρ²)',
      log: '1.000',
      naive: agentResult.naiveSim ? agentResult.naiveSim.statePurity.toFixed(3) : '—',
      agent: agentResult.optimizedSim ? agentResult.optimizedSim.statePurity.toFixed(3) : '—',
    },
    {
      label: 'ZNE 0× Target',
      log: '100.0%',
      naive: '—',
      agent: agentResult.zne ? `${(agentResult.zne.mitigatedFidelity * 100).toFixed(1)}%` : '—',
    },
  ];

  const resourceChartData = [
    {
      metric: 'Gates',
      logical: logMetrics.gateCount,
      naive: agentResult.naiveMetrics.gateCount,
      agent: agentResult.optimizedMetrics.gateCount,
    },
    {
      metric: 'CNOTs',
      logical: logMetrics.cnotCount,
      naive: agentResult.naiveMetrics.cnotCount,
      agent: agentResult.optimizedMetrics.cnotCount,
    },
    {
      metric: 'Depth',
      logical: logMetrics.depth,
      naive: agentResult.naiveMetrics.depth,
      agent: agentResult.optimizedMetrics.depth,
    },
  ];

  const selectedEdgeErr =
    selectedGate && selectedGate.gate.targets.length >= 2
      ? topology.edges.find(
          (e) =>
            (e.u === selectedGate.gate.targets[0] && e.v === selectedGate.gate.targets[1]) ||
            (e.v === selectedGate.gate.targets[0] && e.u === selectedGate.gate.targets[1]),
        )
      : undefined;

  return (
    <div className="flex flex-1 min-h-0 flex-col bg-bg">
      {/* Top IDE Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-500/20 bg-[#050C0A]/90 px-4 py-2 shrink-0">
        <div className="flex items-center gap-3">
          <span className="hud-bracket-title text-xs">Transpiler Diff IDE</span>
          <span className="h-4 w-[1px] bg-emerald-500/20" />
          <div className="flex items-center gap-1 rounded border border-emerald-500/20 bg-black/45 p-0.5 text-[11px]">
            {(
              [
                ['ribbons', 'Visual IR Diff'],
                ['gantt', 'Pulse Schedule Gantt'],
                ['znefold', '3× ZNE Folded IR'],
                ['bench', 'Cross-Chip Bench'],
                ['math', 'Formal Proofs'],
              ] as const
            ).map(([tId, lbl]) => (
              <button
                key={tId}
                type="button"
                onClick={() => setCenterTab(tId)}
                className={`rounded px-2.5 py-1 transition ${
                  centerTab === tId
                    ? 'bg-good/20 font-semibold text-good'
                    : 'text-dim hover:text-emerald-100'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <span className="hidden xl:inline-flex items-center gap-1 rounded border border-good/35 bg-emerald-950/60 px-2 py-0.5 text-[10.5px] font-medium text-good num">
            <ShieldCheck className="h-3.5 w-3.5" />
            Equiv{' '}
            {agentResult.optimizedSim
              ? `${(agentResult.optimizedSim.equivalenceFidelity * 100).toFixed(2)}%`
              : '—'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Diff preset"
            value={PROMPT_PRESETS.find((p) => p.prompt === prompt)?.id ?? ''}
            onChange={(e) => {
              if (e.target.value) {
                setDslDirty(false);
                selectPreset(e.target.value);
              }
            }}
            className="rounded border border-emerald-500/25 bg-panel px-2.5 py-1 text-xs text-good focus:outline-none"
          >
            <option value="" disabled>
              Custom DSL
            </option>
            {PROMPT_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Diff topology"
            value={topology.id}
            onChange={(e) => selectTopology(e.target.value)}
            className="rounded border border-emerald-500/25 bg-panel px-2.5 py-1 text-xs text-emerald-50 focus:outline-none"
          >
            {TOPOLOGIES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onBack}
            className="rounded border border-good/35 bg-emerald-950/60 px-3 py-1 text-xs font-semibold text-good hover:bg-emerald-900/60"
          >
            ← 3D Command Center
          </button>
        </div>
      </div>

      {/* 3-Pane Split IDE Body */}
      <div className="grid flex-1 min-h-0 grid-cols-1 lg:grid-cols-12 gap-2.5 p-2.5 overflow-hidden">
        {/* Left Pane (3 cols): Diff Comparison Table & Compiler Passes */}
        <div className="lg:col-span-3 overflow-y-auto pr-0.5 space-y-2.5">
          <div className="cmd-card p-3">
            <div className="hud-bracket-title mb-2">Pass Delta Comparison</div>
            <div className="rounded border border-emerald-500/15 bg-black/50 overflow-hidden">
              <div className="grid grid-cols-[1fr_44px_48px_54px] border-b border-emerald-500/15 bg-emerald-950/35 px-2.5 py-1.5 text-[10px] font-semibold text-dim">
                <span>Metric</span>
                <span className="text-right">Log</span>
                <span className="text-right">Naïve</span>
                <span className="text-right text-good">Agent</span>
              </div>
              <div className="divide-y divide-white/[0.05]">
                {diffTableRows.map((r) => (
                  <div
                    key={r.label}
                    className="grid grid-cols-[1fr_44px_48px_54px] items-center px-2.5 py-1.5 text-[10.5px]"
                  >
                    <span className="text-emerald-50/85">{r.label}</span>
                    <span className="num text-right text-dim">{r.log}</span>
                    <span className="num text-right text-rose-300">{r.naive}</span>
                    <span className="num text-right font-semibold text-good">{r.agent}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="cmd-card p-3">
            <div className="hud-bracket-title mb-2">Transpiler Passes Applied</div>
            <div className="space-y-1.5">
              {agentResult.steps.map((s) => (
                <div
                  key={s.id}
                  className="cmd-inner p-2 text-[10.5px]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">
                      0{s.index}. {s.title}
                    </span>
                    <span className="num text-[9px] text-good">{s.status.toUpperCase()}</span>
                  </div>
                  <p className="mt-0.5 text-dim leading-snug">{s.summary}</p>
                  <div className="mt-1 font-mono text-[9px] text-agent truncate">
                    {s.toolCall}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Center Pane (5 cols): Visual Diff / Gantt / ZNE 3x Folded / Proofs */}
        <div className="lg:col-span-5 overflow-y-auto p-4 space-y-4">
          {centerTab === 'ribbons' && (
            <>
              <InteractiveRibbon
                title="1. Ideal Logical IR (Pre-Transpilation)"
                badge={`${agentResult.violations.length} violations · q0..q${agentResult.logicalCircuit.nQubits - 1}`}
                circuit={agentResult.logicalCircuit}
                isPhysical={false}
                violations={violSet}
                selectedGateId={selectedGate?.gate.id ?? null}
                onSelectGate={(gate, idx) => setSelectedGate({ gate, idx, pass: 'Logical IR' })}
              />

              <InteractiveRibbon
                title="2. Naïve Routed Baseline (Trivial Mapping)"
                badge={`${agentResult.naiveMetrics.cnotCount} CNOTs · ${agentResult.naiveMetrics.swapCount} SWAPs`}
                circuit={agentResult.naiveRoutedCircuit}
                isPhysical={true}
                selectedGateId={selectedGate?.gate.id ?? null}
                onSelectGate={(gate, idx) => setSelectedGate({ gate, idx, pass: 'Naïve Baseline' })}
              />

              <InteractiveRibbon
                title="3. Agent-Compiled Hardware IR"
                badge={`${agentResult.optimizedMetrics.cnotCount} CNOTs · Layout [${agentResult.optimizedInitialMapping.map((p) => `P${p}`).join(', ')}]`}
                circuit={agentResult.optimizedCircuit}
                isPhysical={true}
                selectedGateId={selectedGate?.gate.id ?? null}
                onSelectGate={(gate, idx) => setSelectedGate({ gate, idx, pass: 'Agent Compiled' })}
              />

              {selectedGate ? (
                <div className="cmd-card border-good/50 p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="num font-bold text-good">
                      Gate #{selectedGate.idx + 1}: {selectedGate.gate.type} ({selectedGate.pass})
                    </span>
                    <span className="num text-[11px] text-dim">
                      Origin: {selectedGate.gate.origin ?? 'logical'}
                    </span>
                  </div>
                  <div className="num text-[11px] text-emerald-50">
                    Unitary: {gateMatrixPreview(selectedGate.gate.type)}
                  </div>
                  <div className="flex gap-4 num text-[11px] text-dim">
                    <span>Targets: [{selectedGate.gate.targets.join(', ')}]</span>
                    <span>
                      Duration: {selectedEdgeErr ? `${selectedEdgeErr.durationNs} ns` : '35 ns'}
                    </span>
                    <span>
                      Error:{' '}
                      {selectedEdgeErr
                        ? `${(selectedEdgeErr.errorRate * 100).toFixed(2)}%`
                        : `${(topology.singleQubitError * 100).toFixed(3)}%`}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="cmd-inner px-3 py-2 text-[11px] text-dim">
                  Click any gate in any pass above to inspect its SU(2)/SU(4) matrix, latency, and error rate.
                </div>
              )}

              <div className="cmd-card p-3">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="hud-bracket-title">Resource Footprint Comparison</span>
                  <span className="num text-[10.5px] text-good">
                    -{agentResult.cnotSaved} CNOTs Saved
                  </span>
                </div>
                <div className="h-[155px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={resourceChartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid stroke="rgba(52,211,153,0.08)" vertical={false} />
                      <XAxis dataKey="metric" tick={{ fontSize: 10, fill: '#7A9990' }} />
                      <YAxis tick={{ fontSize: 10, fill: '#7A9990' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'rgba(6,14,12,0.96)',
                          borderColor: 'rgba(52,211,153,0.35)',
                          fontSize: '11px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '10px' }} />
                      <Bar dataKey="logical" name="Logical" fill="#475569" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                      <Bar dataKey="naive" name="Naïve" fill="#F43F5E" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                      <Bar dataKey="agent" name="Agent" fill="#10B981" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}

          {centerTab === 'gantt' && (
            <div className="space-y-4">
              <div className="cmd-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sliders className="h-4 w-4 text-good" />
                    <span className="hud-bracket-title text-xs">
                      Hardware ASAP Pulse Timeline
                    </span>
                  </div>
                  <span className="num text-xs font-semibold text-good">
                    Critical Path: {ganttBlocks.totalNs} ns
                  </span>
                </div>

                <div className="space-y-2 rounded border border-emerald-500/15 bg-black/55 p-3">
                  {Array.from({ length: topology.nQubits }, (_, wire) => {
                    const wireBlocks = ganttBlocks.blocks.filter((b) => b.wire === wire);
                    return (
                      <div key={wire} className="flex items-center gap-2">
                        <span className="num w-7 text-[11px] font-semibold text-dim">P{wire}</span>
                        <div className="relative h-7 flex-1 rounded border border-emerald-500/15 bg-black/50">
                          {wireBlocks.map((blk) => {
                            const leftPct = (blk.startNs / ganttBlocks.totalNs) * 100;
                            const widthPct = Math.max(4, (blk.durNs / ganttBlocks.totalNs) * 100);
                            return (
                              <button
                                key={blk.id}
                                type="button"
                                onClick={() =>
                                  setSelectedGate({
                                    gate: blk.gate,
                                    idx: blk.idx,
                                    pass: 'ASAP Schedule',
                                  })
                                }
                                title={`${blk.label} (${blk.startNs}–${blk.startNs + blk.durNs} ns)`}
                                className={`absolute top-1 bottom-1 truncate rounded px-1 num text-[9px] font-semibold ${
                                  blk.is2Q
                                    ? 'bg-accent/25 border border-accent/60 text-accent'
                                    : 'bg-agent/25 border border-agent/60 text-agent'
                                }`}
                                style={{
                                  left: `${leftPct}%`,
                                  width: `${widthPct}%`,
                                }}
                              >
                                {blk.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex justify-between num text-[10px] text-dim">
                  <span>0 ns</span>
                  <span>{Math.round(ganttBlocks.totalNs * 0.5)} ns</span>
                  <span>{ganttBlocks.totalNs} ns (Readout Trigger)</span>
                </div>
              </div>
            </div>
          )}

          {centerTab === 'znefold' && folded3xCircuit && (
            <div className="space-y-4">
              <InteractiveRibbon
                title="Unitary-Folded Circuit (Scale λ = 3× · G → G · G† · G)"
                badge={`${folded3xCircuit.gates.length} Folded Gates · Measured E(3×)`}
                circuit={folded3xCircuit}
                isPhysical={true}
                selectedGateId={selectedGate?.gate.id ?? null}
                onSelectGate={(gate, idx) => setSelectedGate({ gate, idx, pass: '3× ZNE Folded' })}
              />
              <div className="cmd-card p-4 text-xs text-dim space-y-2">
                <div className="hud-bracket-title">How Richardson Gate Folding Works</div>
                <p>
                  Every unitary gate <span className="num text-good">G</span> in the compiled physical circuit is replaced with an identity-equivalent noisy sequence{' '}
                  <span className="num text-emerald-100">G · G† · G</span> (preserving ideal quantum state evolution while amplifying physical gate noise by exact factor λ = 3× and 5×).
                </p>
              </div>
            </div>
          )}

          {centerTab === 'bench' && (
            <div className="space-y-4">
              <div className="cmd-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="hud-bracket-title text-xs">
                      Cross-Architecture QPU Hardware Benchmark
                    </div>
                    <div className="text-[11px] text-dim mt-0.5">
                      Live agent compilation of {agentResult.logicalCircuit.name} across all superconducting topologies
                    </div>
                  </div>
                </div>

                <div className="rounded border border-emerald-500/20 overflow-hidden bg-black/45">
                  <div className="grid grid-cols-[1.4fr_60px_64px_76px_76px_76px] border-b border-emerald-500/20 bg-emerald-950/35 px-3 py-2 text-[10px] font-semibold text-dim">
                    <span>QPU Chip</span>
                    <span className="text-right">CNOTs</span>
                    <span className="text-right">Depth</span>
                    <span className="text-right">Latency</span>
                    <span className="text-right">Fidelity</span>
                    <span className="text-right">ZNE 0×</span>
                  </div>
                  <div className="divide-y divide-white/[0.06]">
                    {crossChipBench.map((row) => (
                      <button
                        key={row.topologyId}
                        type="button"
                        onClick={() => row.supported && selectTopology(row.topologyId)}
                        disabled={!row.supported}
                        className={`grid w-full grid-cols-[1.4fr_60px_64px_76px_76px_76px] items-center px-3 py-2.5 text-left text-xs transition ${
                          row.topologyId === topology.id
                            ? 'bg-accent/15 text-white'
                            : row.supported
                              ? 'text-slate-200 hover:bg-white/[0.04]'
                              : 'opacity-40 cursor-not-allowed'
                        }`}
                      >
                        <span className="font-semibold">
                          {row.topologyName}{' '}
                          <span className="num text-[10px] font-normal text-dim">
                            ({row.nQubits}Q)
                          </span>
                        </span>
                        <span className="num text-right">{row.supported ? row.cnotCount : '—'}</span>
                        <span className="num text-right">{row.supported ? row.depth : '—'}</span>
                        <span className="num text-right text-dim">
                          {row.supported ? `${row.latencyNs}ns` : 'Too small'}
                        </span>
                        <span className="num text-right font-semibold text-accent">
                          {row.supported ? `${row.fidelityPct}%` : '—'}
                        </span>
                        <span className="num text-right font-semibold text-good">
                          {row.supported ? `${row.znePct}%` : '—'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="h-[180px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={crossChipBench.filter((r) => r.supported)}
                      margin={{ top: 6, right: 8, left: -18, bottom: 0 }}
                    >
                      <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                      <XAxis dataKey="topologyName" tick={{ fontSize: 10, fill: '#94A3B8' }} />
                      <YAxis domain={[40, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10, fill: '#94A3B8' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'rgba(8,11,16,0.96)',
                          borderColor: 'rgba(56,189,248,0.3)',
                          fontSize: '11px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '10px' }} />
                      <Bar dataKey="fidelityPct" name="Compiled Fidelity %" fill="#38BDF8" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                      <Bar dataKey="znePct" name="ZNE 0× Fidelity %" fill="#34D399" radius={[2, 2, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {centerTab === 'math' && (
            <div className="space-y-3">
              {MATH_CARDS.map((m) => {
                const html = katex.renderToString(m.latex, { displayMode: true, throwOnError: false });
                return (
                  <div key={m.title} className="cmd-card p-4 space-y-1">
                    <div className="hud-bracket-title text-xs">{m.title}</div>
                    <div dangerouslySetInnerHTML={{ __html: html }} />
                    <p className="text-[11px] text-dim">{m.caption}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Pane (4 cols): Live QASM Studio + Code Export + Noise Stress Chart */}
        <div className="lg:col-span-4 flex min-h-0 flex-col overflow-y-auto pr-0.5 space-y-2.5">
          {/* Interactive QASM-DSL Sandbox */}
          <div className="cmd-card p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="hud-bracket-title text-xs">
                Live Inline QASM-DSL Studio
              </div>
              <button
                type="button"
                onClick={() => applyDslCompile()}
                className="flex items-center gap-1 rounded bg-good px-2.5 py-1 text-[11px] font-bold text-bg hover:brightness-110"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>Compile</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1">
              {[
                ['+ H q0', 'h 0'],
                ['+ CX 0→2', 'cx 0 2'],
                ['+ Rz(π/4)', 'rz(pi/4) 1'],
                ['Bell', 'h 0; cx 0 1'],
                ['GHZ-4', 'h 0; cx 0 1; cx 1 2; cx 2 3'],
              ].map(([lbl, code]) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => {
                    if (lbl === 'Bell' || lbl === 'GHZ-4') {
                      setCustomDsl(code);
                      setDslDirty(true);
                      applyDslCompile(code);
                    } else {
                      appendDslSnippet(code);
                    }
                  }}
                  className="num inline-flex items-center gap-0.5 rounded border border-emerald-500/20 bg-black/45 px-2 py-0.5 text-[10px] text-emerald-50 hover:border-good hover:text-good"
                >
                  {!['Bell', 'GHZ-4'].includes(lbl) && <Plus className="h-2.5 w-2.5" />}
                  <span>{lbl}</span>
                </button>
              ))}
            </div>

            <textarea
              aria-label="Inline QASM DSL circuit"
              rows={2}
              value={liveDslValue}
              onChange={(e) => {
                setCustomDsl(e.target.value);
                setDslDirty(true);
              }}
              className="num w-full rounded border border-emerald-500/20 bg-black/60 p-2 text-xs text-emerald-50 focus:border-good focus:outline-none"
            />
          </div>

          {/* Code Export Viewer */}
          <div className="cmd-card p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Code2 className="h-3.5 w-3.5 text-good" />
                <span className="hud-bracket-title text-xs">Target Code Export</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="flex rounded border border-emerald-500/20 bg-black/50 p-0.5 text-[10px]">
                  {(
                    [
                      ['qasm', 'QASM 3.0'],
                      ['qiskit', 'Qiskit'],
                      ['zne3', '3× ZNE'],
                    ] as const
                  ).map(([m, l]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCodeTab(m)}
                      className={`rounded px-2 py-0.5 font-medium ${
                        codeTab === m ? 'bg-good/20 text-good' : 'text-dim'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void copyCode()}
                  className="rounded border border-emerald-500/20 bg-black/45 p-1 text-emerald-50 hover:border-good"
                  title="Copy to clipboard"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-good" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={downloadCode}
                  className="rounded border border-emerald-500/20 bg-black/45 p-1 text-good hover:border-good"
                  title="Download file"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <pre className="num max-h-[190px] overflow-auto rounded border border-emerald-500/15 bg-black/65 p-2.5 text-[10.5px] leading-relaxed text-emerald-200">
              {codeText}
            </pre>
          </div>

          {/* Hardware Noise Sensitivity Stress-Test */}
          <div className="cmd-card p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="hud-bracket-title text-xs">Noise Sensitivity Sweep</span>
              <span className="num text-[10px] text-dim">0.5× – 2.5×</span>
            </div>
            <div className="h-[155px]">
              {agentResult.noiseSweep.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={agentResult.noiseSweep} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid stroke="rgba(52,211,153,0.08)" strokeDasharray="3 3" />
                    <XAxis dataKey="noiseMultiplier" tick={{ fontSize: 10, fill: '#7A9990' }} />
                    <YAxis domain={[30, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 10, fill: '#7A9990' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'rgba(6,14,12,0.96)',
                        borderColor: 'rgba(52,211,153,0.35)',
                        fontSize: '11px',
                      }}
                    />
                    <Line type="monotone" dataKey="zne" name="Agent + ZNE %" stroke="#34D399" strokeWidth={2.2} isAnimationActive={false} />
                    <Line type="monotone" dataKey="optimized" name="Agent %" stroke="#22D3EE" strokeWidth={2} isAnimationActive={false} />
                    <Line type="monotone" dataKey="naive" name="Naïve %" stroke="#F43F5E" strokeWidth={1.6} strokeDasharray="4 3" isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-dim">
                  Repair broken couplers to run stress sweep.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 4-Card Tactical Bento Metrics Strip */}
      <div className="grid shrink-0 grid-cols-2 lg:grid-cols-4 gap-2.5 px-2.5 pb-2.5">
        <div className="cmd-card px-3 py-2 flex items-center justify-between gap-2">
          <div>
            <div className="hud-bracket-title">CNOT Compression</div>
            <div className="num mt-1 text-base font-bold text-good">
              {agentResult.naiveMetrics.cnotCount} → {agentResult.optimizedMetrics.cnotCount}
            </div>
            <div className="text-[10px] text-dim">
              {agentResult.naiveMetrics.swapCount} SWAPs eliminated
            </div>
          </div>
          <div className="text-right">
            <span className="num rounded border border-emerald-500/30 bg-emerald-950/60 px-1.5 py-0.5 text-[10px] font-semibold text-good">
              -{Math.max(
                0,
                Math.round(
                  ((agentResult.naiveMetrics.cnotCount - agentResult.optimizedMetrics.cnotCount) /
                    Math.max(1, agentResult.naiveMetrics.cnotCount)) *
                    100,
                ),
              )}
              %
            </span>
          </div>
        </div>

        <div className="cmd-card px-3 py-2 flex items-center justify-between gap-2">
          <div>
            <div className="hud-bracket-title">ASAP Schedule Span</div>
            <div className="num mt-1 text-base font-bold text-agent">
              {ganttBlocks.totalNs} ns
            </div>
            <div className="text-[10px] text-dim">
              Depth {agentResult.naiveMetrics.depth} → {agentResult.optimizedMetrics.depth}
            </div>
          </div>
          <span className="num rounded border border-cyan-500/30 bg-cyan-950/40 px-1.5 py-0.5 text-[10px] text-agent">
            {ganttBlocks.blocks.length} pulses
          </span>
        </div>

        <div className="cmd-card px-3 py-2 flex items-center justify-between gap-2">
          <div>
            <div className="hud-bracket-title">ZNE Extrapolated F</div>
            <div className="num mt-1 text-base font-bold text-emerald-300">
              {agentResult.zne ? `${(agentResult.zne.mitigatedFidelity * 100).toFixed(2)}%` : '—'}
            </div>
            <div className="text-[10px] text-dim">
              Naïve {agentResult.naiveSim ? `${(agentResult.naiveSim.stateFidelity * 100).toFixed(1)}%` : 'ERR'}
            </div>
          </div>
          <span className="num rounded border border-emerald-500/30 bg-emerald-950/60 px-1.5 py-0.5 text-[10px] text-good">
            λ = 1,3,5×
          </span>
        </div>

        <div className="cmd-card px-3 py-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="hud-bracket-title">Folded &amp; Target Chip</div>
            <div className="num mt-1 truncate text-sm font-bold text-white">
              {selectedGate ? `${selectedGate.gate.type} (${selectedGate.pass})` : topology.name}
            </div>
            <div className="text-[10px] text-dim">
              {folded3xCircuit ? `${folded3xCircuit.gates.length} gates @ 3× ZNE` : 'Fault-isolated'}
            </div>
          </div>
          <span className="num shrink-0 rounded border border-emerald-500/25 bg-black/50 px-1.5 py-0.5 text-[10px] text-emerald-300">
            {topology.nQubits}Q
          </span>
        </div>
      </div>
    </div>
  );
}
