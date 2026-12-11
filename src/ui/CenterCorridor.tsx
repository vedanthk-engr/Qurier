import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Edit3,
  Layers,
  MapPin,
  Play,
  Plus,
  RotateCcw,
  Wrench,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { PROMPT_PRESETS } from '../agent/agent';
import { useAgentStore, type CameraPreset } from '../agent/store';
import { TOPOLOGIES, formatBitstring, type GateType } from '../quantum';

const TOUR_STEPS = [
  {
    title: 'Step 1 of 4 · Coupling Violation',
    body: 'On Linear-4, qubit q0 cannot directly CNOT with q2—see the crimson arc in 3D! A naïve compiler wastes 3 extra CNOTs on a SWAP.',
    cta: 'Next: Watch Agent Optimize →',
  },
  {
    title: 'Step 2 of 4 · Autonomous Tree Synthesis',
    body: 'The Agent re-roots the GHZ circuit on center pad P1, eliminating all SWAPs and cutting CNOTs from 5 down to 2!',
    cta: 'Next: Inject a 3D Fault →',
  },
  {
    title: 'Step 3 of 4 · Hardware Fault Resilience',
    body: 'A coupler bridge on the 3D chip is faulted in crimson. Watch the Agent route around the dead link—or click any 3D bridge yourself.',
    cta: 'Next: ZNE Mitigation →',
  },
  {
    title: 'Step 4 of 4 · Zero-Noise & M⁻¹ Mitigation',
    body: 'Check the bottom Bento Strip: ZNE gate folding + M⁻¹ readout inversion restore lost fidelity. Explore Diff IDE or Beat Agent!',
    cta: 'Finish Tour ✓',
  },
];

const BUILDER_GATES: Array<{ type: GateType; params?: number[]; label: string }> = [
  { type: 'H', label: 'H' },
  { type: 'X', label: 'X' },
  { type: 'Z', label: 'Z' },
  { type: 'S', label: 'S' },
  { type: 'RZ', params: [Math.PI / 4], label: 'Rz(π/4)' },
  { type: 'CNOT', label: 'CNOT' },
];

export function CenterCorridor({ onOpenDiff }: { onOpenDiff: () => void }) {
  const prompt = useAgentStore((s) => s.prompt);
  const topology = useAgentStore((s) => s.topology);
  const agentResult = useAgentStore((s) => s.agentResult);
  const circuitView = useAgentStore((s) => s.circuitView);
  const scrubGateIndex = useAgentStore((s) => s.scrubGateIndex);
  const executingOnQpu = useAgentStore((s) => s.executingOnQpu);
  const selectedPhysicalQubit = useAgentStore((s) => s.selectedPhysicalQubit);
  const cameraPreset = useAgentStore((s) => s.cameraPreset);
  const tourStep = useAgentStore((s) => s.tourStep);
  const editMode = useAgentStore((s) => s.editMode);
  const showCryoStack = useAgentStore((s) => s.showCryoStack);
  const showEntanglementWeb = useAgentStore((s) => s.showEntanglementWeb);

  const setPrompt = useAgentStore((s) => s.setPrompt);
  const selectPreset = useAgentStore((s) => s.selectPreset);
  const selectTopology = useAgentStore((s) => s.selectTopology);
  const runAgent = useAgentStore((s) => s.runAgent);
  const setCircuitView = useAgentStore((s) => s.setCircuitView);
  const setScrubGateIndex = useAgentStore((s) => s.setScrubGateIndex);
  const executeOnQpu = useAgentStore((s) => s.executeOnQpu);
  const repairAllEdges = useAgentStore((s) => s.repairAllEdges);
  const setCameraPreset = useAgentStore((s) => s.setCameraPreset);
  const setShowCryoStack = useAgentStore((s) => s.setShowCryoStack);
  const setShowEntanglementWeb = useAgentStore((s) => s.setShowEntanglementWeb);
  const setTourStep = useAgentStore((s) => s.setTourStep);
  const setEditMode = useAgentStore((s) => s.setEditMode);
  const appendLogicalGate = useAgentStore((s) => s.appendLogicalGate);
  const removeLogicalGate = useAgentStore((s) => s.removeLogicalGate);

  const [ribbonOpen, setRibbonOpen] = useState(false);
  const [builderQ0, setBuilderQ0] = useState(0);
  const [builderQ1, setBuilderQ1] = useState(1);

  if (!agentResult) return null;

  const brokenCount = topology.edges.filter((e) => e.broken).length;
  const nL = agentResult.logicalCircuit.nQubits;
  const activeCircuit =
    circuitView === 'logical'
      ? agentResult.logicalCircuit
      : circuitView === 'naive'
        ? agentResult.naiveRoutedCircuit
        : agentResult.optimizedCircuit;

  const selectedPadState =
    selectedPhysicalQubit !== null
      ? agentResult.optimizedSim?.physicalPadStates[selectedPhysicalQubit]
      : undefined;

  const safeQ0 = Math.min(builderQ0, nL - 1);
  const safeQ1 = builderQ1 === safeQ0 ? (safeQ0 + 1) % nL : Math.min(builderQ1, nL - 1);

  const gateCount = activeCircuit.gates.length;
  const currentGate = scrubGateIndex !== null ? activeCircuit.gates[scrubGateIndex] : null;
  const sliderPct =
    gateCount > 1 && scrubGateIndex !== null ? (scrubGateIndex / (gateCount - 1)) * 100 : 100;

  const snapIdx =
    scrubGateIndex !== null && agentResult.optimizedSim?.snapshots.length
      ? Math.min(agentResult.optimizedSim.snapshots.length - 1, scrubGateIndex + 1)
      : -1;
  const liveSnapSummary =
    snapIdx >= 0 && agentResult.optimizedSim?.snapshots[snapIdx]
      ? agentResult.optimizedSim.snapshots[snapIdx].probs
          .map((p, idx) => ({ bit: formatBitstring(idx, nL), p }))
          .filter((x) => x.p >= 0.04)
          .sort((a, b) => b.p - a.p)
          .slice(0, 3)
          .map((x) => `|${x.bit}⟩ ${(x.p * 100).toFixed(0)}%`)
          .join(' · ')
      : null;

  return (
    <div className="pointer-events-none relative flex h-full flex-col justify-between">
      {/* Top Overlay Row inside 3D Viewport (Mirrors top-left filter + top-right location pill) */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Top-Left Prompt / Preset Filter Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAgent(false);
            }}
            className="cmd-inner pointer-events-auto flex items-center gap-1.5 px-2 py-1"
          >
            <select
              aria-label="Prompt preset"
              value={PROMPT_PRESETS.find((p) => p.prompt === prompt)?.id ?? ''}
              onChange={(e) => {
                if (e.target.value) selectPreset(e.target.value);
              }}
              className="rounded border border-emerald-500/20 bg-black/50 px-2 py-1 text-[11px] font-semibold text-good focus:outline-none"
            >
              <option value="" disabled>
                Custom DSL
              </option>
              {PROMPT_PRESETS.map((p) => (
                <option key={p.id} value={p.id} className="bg-panel text-text">
                  {p.label}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder='Prompt or DSL e.g. "h 0; cx 0 2"'
              className="w-[210px] xl:w-[270px] rounded border border-emerald-500/20 bg-black/50 px-2.5 py-1 text-xs text-white placeholder:text-muted focus:border-good focus:outline-none"
            />

            <button
              type="submit"
              className="flex items-center gap-1 rounded bg-good px-2.5 py-1 text-[11px] font-bold text-bg hover:brightness-110"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>Run</span>
            </button>
          </form>

          {/* Top-Right Chip Location Pill + Camera View Switch */}
          <div className="flex flex-wrap items-center gap-1.5">
            {brokenCount > 0 && (
              <button
                type="button"
                onClick={repairAllEdges}
                className="pointer-events-auto flex items-center gap-1 rounded border border-bad/55 bg-rose-950/80 px-2.5 py-1 text-[11px] font-semibold text-bad backdrop-blur-md hover:brightness-110"
              >
                <Wrench className="h-3 w-3" />
                <span>Repair {brokenCount} Fault{brokenCount > 1 ? 's' : ''}</span>
              </button>
            )}

            <div className="cmd-inner pointer-events-auto flex items-center gap-1 px-2 py-1 text-[10px]">
              <Camera className="h-3 w-3 text-good mr-0.5" />
              {(
                [
                  ['iso', 'Iso'],
                  ['top', 'Top'],
                  ['side', 'Cryo'],
                  ['macro', 'Macro'],
                ] as Array<[CameraPreset, string]>
              ).map(([preset, lbl]) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCameraPreset(preset)}
                  className={`rounded px-1.5 py-0.5 font-medium transition ${
                    cameraPreset === preset
                      ? 'bg-good/20 text-good font-semibold'
                      : 'text-dim hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
              <span className="h-3 w-[1px] bg-white/15 mx-0.5" />
              <button
                type="button"
                onClick={() => setShowCryoStack(!showCryoStack)}
                className={`rounded px-1.5 py-0.5 font-medium ${
                  showCryoStack ? 'bg-good/15 text-good' : 'text-dim hover:text-white'
                }`}
              >
                Shields
              </button>
              <button
                type="button"
                onClick={() => setShowEntanglementWeb(!showEntanglementWeb)}
                className={`rounded px-1.5 py-0.5 font-medium ${
                  showEntanglementWeb ? 'bg-agent/15 text-agent' : 'text-dim hover:text-white'
                }`}
              >
                I(i:j)
              </button>
            </div>

            <div className="cmd-inner pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 text-[11px]">
              <MapPin className="h-3.5 w-3.5 text-good" />
              <select
                aria-label="Hardware Topology"
                value={topology.id}
                onChange={(e) => selectTopology(e.target.value)}
                className="bg-transparent font-semibold text-white focus:outline-none cursor-pointer"
              >
                {TOPOLOGIES.map((t) => (
                  <option key={t.id} value={t.id} className="bg-panel text-text">
                    {t.name} ({t.nQubits}Q)
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Floating Tour / Pad Bloch Popovers */}
        {tourStep !== null && TOUR_STEPS[tourStep] && (
          <div className="cmd-card pointer-events-auto mx-auto w-full max-w-xl animate-rise px-4 py-2.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-agent">
                  <Compass className="h-3.5 w-3.5" />
                  <span>{TOUR_STEPS[tourStep].title}</span>
                </div>
                <p className="mt-1 text-xs leading-snug text-emerald-50">
                  {TOUR_STEPS[tourStep].body}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (tourStep >= TOUR_STEPS.length - 1) {
                      setTourStep(null);
                      repairAllEdges();
                    } else {
                      setTourStep(tourStep + 1);
                    }
                  }}
                  className="rounded bg-good px-2.5 py-1 text-[11px] font-bold text-bg hover:brightness-110"
                >
                  {TOUR_STEPS[tourStep].cta}
                </button>
                <button
                  type="button"
                  onClick={() => setTourStep(null)}
                  className="rounded p-1 text-dim hover:text-white"
                  title="Close tour"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {selectedPhysicalQubit !== null && (
          <div className="cmd-inner pointer-events-auto animate-rise mx-auto flex items-center gap-4 px-3.5 py-1.5 text-[11px]">
            <div>
              <span className="label text-good mr-1.5">Transmon Pad P{selectedPhysicalQubit}</span>
              <span className="num font-semibold text-white">
                T₁ {topology.t1Us}µs · T₂ {topology.t2Us}µs
              </span>
            </div>
            {selectedPadState && (
              <>
                <div className="h-4 w-[1px] bg-white/15" />
                <div className="num text-agent">
                  Bloch ({selectedPadState.bloch.map((v) => v.toFixed(2)).join(', ')})
                </div>
                <div className="num text-white">
                  Tr(ρ²) {selectedPadState.purity.toFixed(3)} · S₁ {selectedPadState.entropy.toFixed(2)}b
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Bottom Area inside 3D Viewport: Bottom-Left Legend + Bottom-Center/Right Gate Scrubber & Ribbon */}
      <div className="flex flex-col gap-2">
        <div className="flex items-end justify-between gap-4">
          {/* Bottom-Left Tactical Vertical Legend Box (Mirrors reference screenshot bottom-left overlay) */}
          <div className="cmd-inner pointer-events-none hidden sm:flex flex-col gap-1.5 px-3 py-2 text-[10.5px] text-emerald-50">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-good" />
              <span>Ideal Coupler (&lt;1.2%)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-classical" />
              <span>SWAP Decomposition</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-agent" />
              <span>Microwave Pulse / I(i:j)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-bad" />
              <span>Faulted Link (Click 3D)</span>
            </div>
          </div>

          {/* Bottom-Center / Right Gate Playback & Timeline Scrubber */}
          <div className="pointer-events-auto flex flex-col items-end gap-1.5 ml-auto">
            {liveSnapSummary && (
              <div className="num rounded border border-good/40 bg-[#06100D]/92 px-2.5 py-0.5 text-[10px] text-good backdrop-blur-md">
                State @ Step {(scrubGateIndex ?? 0) + 1}:{' '}
                <span className="text-white">{liveSnapSummary}</span>
              </div>
            )}

            <div className="cmd-inner flex flex-wrap items-center gap-1.5 px-2.5 py-1.5">
              <div className="flex items-center rounded border border-emerald-500/25 bg-black/50">
                <button
                  type="button"
                  onClick={() => {
                    const curr = scrubGateIndex ?? gateCount;
                    setScrubGateIndex(Math.max(0, curr - 1));
                  }}
                  className="px-1.5 py-0.5 text-dim hover:text-white"
                  title="Previous gate"
                >
                  <ChevronLeft className="h-3 w-3" />
                </button>
                <span className="num px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {currentGate
                    ? `G${String((scrubGateIndex ?? 0) + 1).padStart(2, '0')}/${String(gateCount).padStart(2, '0')} · ${currentGate.type}`
                    : `${gateCount} GATES`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const curr = scrubGateIndex ?? -1;
                    setScrubGateIndex(Math.min(Math.max(0, gateCount - 1), curr + 1));
                  }}
                  className="px-1.5 py-0.5 text-dim hover:text-white"
                  title="Next gate"
                >
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>

              <input
                type="range"
                aria-label="Scrub quantum gate timeline"
                min={0}
                max={Math.max(0, gateCount - 1)}
                value={scrubGateIndex ?? Math.max(0, gateCount - 1)}
                onChange={(e) => setScrubGateIndex(Number(e.target.value))}
                style={{ width: '90px', accentColor: '#10B981' }}
                className="cursor-pointer"
                title={`Timeline ${Math.round(sliderPct)}%`}
              />

              <button
                type="button"
                onClick={executeOnQpu}
                className="flex items-center gap-1 rounded bg-good px-2.5 py-1 text-[10px] font-bold text-bg hover:brightness-110"
              >
                <Play className="h-2.5 w-2.5 fill-current" />
                <span>{executingOnQpu ? 'Pulsing…' : 'Execute 3D'}</span>
              </button>

              <button
                type="button"
                onClick={() => setRibbonOpen(!ribbonOpen)}
                className={`flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-medium transition ${
                  ribbonOpen
                    ? 'border-good/50 bg-good/15 text-good'
                    : 'border-white/15 bg-black/45 text-slate-200 hover:text-white'
                }`}
              >
                <Layers className="h-3 w-3" />
                <span>Ribbon</span>
                {ribbonOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !editMode;
                  setEditMode(next);
                  if (next) {
                    setRibbonOpen(true);
                    setCircuitView('logical');
                  }
                }}
                className={`flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-medium transition ${
                  editMode
                    ? 'border-agent/50 bg-agent/15 text-agent'
                    : 'border-white/15 bg-black/45 text-slate-200 hover:text-white'
                }`}
              >
                <Edit3 className="h-3 w-3" />
                <span>Edit</span>
              </button>

              <button
                type="button"
                onClick={onOpenDiff}
                className="rounded border border-emerald-500/30 bg-emerald-950/60 px-2 py-1 text-[10px] font-semibold text-good hover:bg-emerald-900/60"
              >
                Diff →
              </button>

              {scrubGateIndex !== null && (
                <button
                  type="button"
                  onClick={() => setScrubGateIndex(null)}
                  className="rounded border border-white/15 bg-black/45 p-1 text-dim hover:text-white"
                  title="Reset gate scrubber"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Collapsible Multi-Wire Circuit Ribbon + Interactive Gate Builder */}
        {ribbonOpen && (
          <section className="cmd-card pointer-events-auto animate-rise flex h-[170px] w-full flex-col overflow-hidden p-3">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded border border-emerald-500/20 bg-black/50 p-0.5 text-[10px]">
                {(
                  [
                    ['optimized', 'Agent Optimized'],
                    ['naive', 'Naïve Routed'],
                    ['logical', 'Logical'],
                  ] as const
                ).map(([m, lbl]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setCircuitView(m)}
                    className={`rounded px-2 py-0.5 font-medium transition ${
                      circuitView === m ? 'bg-good/20 text-good' : 'text-dim hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {editMode && (
                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span className="text-dim">Target:</span>
                  <select
                    aria-label="Gate primary qubit"
                    value={safeQ0}
                    onChange={(e) => setBuilderQ0(Number(e.target.value))}
                    className="num rounded border border-white/15 bg-panel px-1.5 py-0.5 text-good focus:outline-none"
                  >
                    {Array.from({ length: nL }, (_, i) => (
                      <option key={i} value={i}>
                        q{i}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Gate second qubit"
                    value={safeQ1}
                    onChange={(e) => setBuilderQ1(Number(e.target.value))}
                    className="num rounded border border-white/15 bg-panel px-1.5 py-0.5 text-agent focus:outline-none"
                  >
                    {Array.from({ length: nL }, (_, i) => (
                      <option key={i} value={i} disabled={i === safeQ0}>
                        q{i}
                      </option>
                    ))}
                  </select>

                  {BUILDER_GATES.map((bg) => (
                    <button
                      key={bg.label}
                      type="button"
                      onClick={() => {
                        if (bg.type === 'CNOT') {
                          appendLogicalGate('CNOT', [safeQ0, safeQ1]);
                        } else {
                          appendLogicalGate(bg.type, [safeQ0], bg.params);
                        }
                      }}
                      className="num inline-flex items-center gap-0.5 rounded border border-emerald-500/25 bg-black/50 px-1.5 py-0.5 font-semibold text-white hover:border-good hover:text-good"
                    >
                      <Plus className="h-2.5 w-2.5" />
                      <span>{bg.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative flex-1 overflow-x-auto overflow-y-auto rounded border border-white/[0.08] bg-black/55 px-3 py-1.5">
              <div
                className="relative min-w-max"
                style={{
                  width: `${Math.max(360, activeCircuit.gates.length * 38 + 48)}px`,
                  height: `${Math.max(76, (circuitView === 'logical' ? nL : topology.nQubits) * 20)}px`,
                }}
              >
                {Array.from(
                  { length: circuitView === 'logical' ? nL : topology.nQubits },
                  (_, w) => (
                    <div
                      key={w}
                      className="absolute left-0 right-0 flex items-center"
                      style={{ top: `${w * 20 + 2}px`, height: '18px' }}
                    >
                      <span className="num w-7 text-[10px] font-semibold text-dim">
                        {circuitView === 'logical' ? `q${w}` : `P${w}`}
                      </span>
                      <div className="h-[1px] flex-1 bg-white/15" />
                    </div>
                  ),
                )}

                {activeCircuit.gates.map((g, colIdx) => {
                  const x = 34 + colIdx * 36;
                  const isScrub = scrubGateIndex === colIdx;
                  const colorClass =
                    g.origin === 'router' || g.origin === 'decomposer' || g.type === 'SWAP'
                      ? 'border-classical/60 bg-classical/20 text-classical'
                      : g.origin === 'optimizer'
                        ? 'border-good/60 bg-good/20 text-good'
                        : 'border-agent/60 bg-agent/20 text-agent';

                  const canDelete =
                    editMode && circuitView === 'logical' && activeCircuit.gates.length > 1;

                  if (g.targets.length >= 2) {
                    const minT = Math.min(g.targets[0], g.targets[1]);
                    const maxT = Math.max(g.targets[0], g.targets[1]);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() =>
                          canDelete
                            ? removeLogicalGate(colIdx)
                            : setScrubGateIndex(isScrub ? null : colIdx)
                        }
                        title={
                          canDelete
                            ? 'Click to remove gate'
                            : g.note || `${g.type}(${g.targets.join(',')})`
                        }
                        className={`group absolute top-0 bottom-0 w-7 rounded ${
                          isScrub ? 'bg-good/20 ring-1 ring-good' : 'hover:bg-white/[0.06]'
                        }`}
                        style={{ left: `${x}px` }}
                      >
                        <div
                          className="absolute left-1/2 w-[1.5px] -translate-x-1/2 bg-good"
                          style={{ top: `${minT * 20 + 11}px`, height: `${(maxT - minT) * 20}px` }}
                        />
                        <div
                          className="absolute left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-good"
                          style={{ top: `${g.targets[0] * 20 + 11}px` }}
                        />
                        <div
                          className={`num absolute left-1/2 flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border text-[9px] font-bold ${colorClass}`}
                          style={{ top: `${g.targets[1] * 20 + 11}px` }}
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
                      onClick={() =>
                        canDelete
                          ? removeLogicalGate(colIdx)
                          : setScrubGateIndex(isScrub ? null : colIdx)
                      }
                      title={canDelete ? 'Click to remove gate' : g.note || g.type}
                      className={`group absolute top-0 bottom-0 w-7 rounded ${
                        isScrub ? 'bg-good/20 ring-1 ring-good' : 'hover:bg-white/[0.06]'
                      }`}
                      style={{ left: `${x}px` }}
                    >
                      <div
                        className={`num absolute left-1/2 flex h-4 min-w-[20px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded border px-1 text-[9px] font-bold ${colorClass}`}
                        style={{ top: `${g.targets[0] * 20 + 11}px` }}
                      >
                        {g.type}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
