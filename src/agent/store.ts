import { create } from 'zustand';
import {
  analyzeCircuit,
  decomposeSwaps,
  getTopology,
  nextGateId,
  optimizeCircuit,
  routeCircuit,
  simulateHardwareCircuit,
  type Circuit,
  type CircuitMetrics,
  type GateType,
  type HardwareTopology,
  type SimulationReport,
} from '../quantum';
import { qpuClock } from '../scene/qpuClock';
import {
  compileLogicalCircuit,
  PROMPT_PRESETS,
  runAgentWorkflow,
  type AgentRunResult,
  type AgentStageId,
} from './agent';
import { generateCircuitWithLLM, type LlmConfig } from './llmPlanner';

export type CircuitViewMode = 'optimized' | 'naive' | 'logical';
export type CameraPreset = 'iso' | 'top' | 'side' | 'macro';

export interface ManualEvalResult {
  mapping: number[];
  circuit: Circuit;
  metrics: CircuitMetrics;
  sim: SimulationReport | null;
  disconnected: boolean;
}

interface QAgentState {
  prompt: string;
  topology: HardwareTopology;
  agentResult: AgentRunResult | null;
  activeStage: AgentStageId;
  playingStages: boolean;
  circuitView: CircuitViewMode;
  scrubGateIndex: number | null;
  executingOnQpu: boolean;
  selectedPhysicalQubit: number | null;
  selectedEdgeIndex: number | null;
  manualMapping: number[];
  manualEval: ManualEvalResult | null;
  showIntro: boolean;
  showLlmModal: boolean;
  llmConfig: LlmConfig | null;
  llmBusy: boolean;
  llmError: string | null;
  bloom: boolean;
  showCryoStack: boolean;
  showEntanglementWeb: boolean;
  cameraPreset: CameraPreset;
  cameraNonce: number;
  tourStep: number | null;
  editMode: boolean;

  setPrompt: (prompt: string) => void;
  selectPreset: (presetId: string) => void;
  selectTopology: (topologyId: string) => void;
  toggleEdgeFault: (edgeIndex: number) => void;
  repairAllEdges: () => void;
  runAgent: (instant?: boolean) => Promise<void>;
  setActiveStage: (stage: AgentStageId) => void;
  setCircuitView: (view: CircuitViewMode) => void;
  setScrubGateIndex: (idx: number | null) => void;
  executeOnQpu: () => void;
  finishQpuExecution: () => void;
  setSelectedPhysicalQubit: (p: number | null) => void;
  setSelectedEdgeIndex: (idx: number | null) => void;
  setManualMappingSlot: (logicalQ: number, physicalQ: number) => void;
  setShowIntro: (show: boolean) => void;
  setShowLlmModal: (show: boolean) => void;
  setLlmConfig: (cfg: LlmConfig | null) => void;
  setBloom: (bloom: boolean) => void;
  setShowCryoStack: (show: boolean) => void;
  setShowEntanglementWeb: (show: boolean) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  setTourStep: (step: number | null) => void;
  setEditMode: (on: boolean) => void;
  appendLogicalGate: (type: GateType, targets: number[], params?: number[]) => void;
  removeLogicalGate: (index: number) => void;
}

let stageTimer: ReturnType<typeof setInterval> | null = null;
const STAGE_ORDER: AgentStageId[] = ['plan', 'generate', 'audit', 'optimize', 'verify'];

function clearStageTimer() {
  if (stageTimer) {
    clearInterval(stageTimer);
    stageTimer = null;
  }
}

function evalManual(
  result: AgentRunResult | null,
  topology: HardwareTopology,
  manualMapping: number[],
): ManualEvalResult | null {
  if (!result) return null;
  const nL = result.logicalCircuit.nQubits;
  const sliced = manualMapping.slice(0, nL);
  const routed = routeCircuit(result.logicalCircuit, topology, sliced);
  const decomp = decomposeSwaps(routed.physicalCircuit);
  const opt = optimizeCircuit(decomp);
  const metrics = analyzeCircuit(opt.optimized, topology);
  const sim = routed.disconnected
    ? null
    : simulateHardwareCircuit(result.logicalCircuit, opt.optimized, topology, routed.finalMapping, 1);
  return {
    mapping: sliced,
    circuit: opt.optimized,
    metrics,
    sim,
    disconnected: routed.disconnected,
  };
}

const initialTopology = getTopology(PROMPT_PRESETS[0].defaultTopologyId);
const initialRun = runAgentWorkflow(PROMPT_PRESETS[0].prompt, initialTopology);

export const useAgentStore = create<QAgentState>((set, get) => ({
  prompt: PROMPT_PRESETS[0].prompt,
  topology: initialTopology,
  agentResult: initialRun,
  activeStage: 'verify',
  playingStages: false,
  circuitView: 'optimized',
  scrubGateIndex: null,
  executingOnQpu: false,
  selectedPhysicalQubit: null,
  selectedEdgeIndex: null,
  manualMapping: Array.from({ length: initialTopology.nQubits }, (_, i) => i),
  manualEval: evalManual(
    initialRun,
    initialTopology,
    Array.from({ length: initialTopology.nQubits }, (_, i) => i),
  ),
  showIntro: false,
  showLlmModal: false,
  llmConfig: null,
  llmBusy: false,
  llmError: null,
  bloom: true,
  showCryoStack: true,
  showEntanglementWeb: true,
  cameraPreset: 'iso',
  cameraNonce: 0,
  tourStep: null,
  editMode: false,

  setPrompt: (prompt) => set({ prompt }),

  selectPreset: (presetId) => {
    const preset = PROMPT_PRESETS.find((p) => p.id === presetId) ?? PROMPT_PRESETS[0];
    const topo = getTopology(preset.defaultTopologyId);
    set({
      prompt: preset.prompt,
      topology: topo,
      selectedEdgeIndex: null,
      selectedPhysicalQubit: null,
      manualMapping: Array.from({ length: topo.nQubits }, (_, i) => i),
    });
    void get().runAgent(false);
  },

  selectTopology: (topologyId) => {
    const topo = getTopology(topologyId);
    set({
      topology: topo,
      selectedEdgeIndex: null,
      selectedPhysicalQubit: null,
      manualMapping: Array.from({ length: topo.nQubits }, (_, i) => i),
    });
    void get().runAgent(true);
  },

  toggleEdgeFault: (edgeIndex) => {
    const curr = get().topology;
    const edges = curr.edges.map((e, i) =>
      i === edgeIndex ? { ...e, broken: !e.broken } : { ...e },
    );
    const nextTopo: HardwareTopology = { ...curr, edges };
    const existingLogical = get().agentResult?.logicalCircuit;
    const nextRes = existingLogical
      ? compileLogicalCircuit(get().prompt, existingLogical, nextTopo)
      : runAgentWorkflow(get().prompt, nextTopo);
    set({
      topology: nextTopo,
      selectedEdgeIndex: edgeIndex,
      agentResult: nextRes,
      activeStage: nextRes.disconnected ? 'audit' : 'verify',
      manualEval: evalManual(nextRes, nextTopo, get().manualMapping),
    });
  },

  repairAllEdges: () => {
    const curr = get().topology;
    const edges = curr.edges.map((e) => ({ ...e, broken: false }));
    const nextTopo: HardwareTopology = { ...curr, edges };
    const existingLogical = get().agentResult?.logicalCircuit;
    const nextRes = existingLogical
      ? compileLogicalCircuit(get().prompt, existingLogical, nextTopo)
      : runAgentWorkflow(get().prompt, nextTopo);
    set({
      topology: nextTopo,
      agentResult: nextRes,
      activeStage: 'verify',
      manualEval: evalManual(nextRes, nextTopo, get().manualMapping),
    });
  },

  runAgent: async (instant = false) => {
    clearStageTimer();
    const { prompt, topology, manualMapping, llmConfig } = get();

    let res: AgentRunResult;
    if (llmConfig && llmConfig.apiKey.trim()) {
      set({ llmBusy: true, llmError: null });
      try {
        const llmOut = await generateCircuitWithLLM(prompt, topology.nQubits, llmConfig);
        res = compileLogicalCircuit(
          prompt,
          llmOut.circuit,
          topology,
          undefined,
          `[Live ${llmConfig.provider.toUpperCase()}] ${llmOut.rationale}`,
        );
        set({ llmBusy: false });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        res = runAgentWorkflow(prompt, topology);
        set({ llmBusy: false, llmError: `LLM fallback (${msg}) — used offline planner` });
      }
    } else {
      res = runAgentWorkflow(prompt, topology);
    }

    if (instant) {
      set({
        agentResult: res,
        activeStage: res.disconnected ? 'audit' : 'verify',
        playingStages: false,
        circuitView: res.disconnected ? 'logical' : 'optimized',
        scrubGateIndex: null,
        manualEval: evalManual(res, topology, manualMapping),
      });
      return;
    }

    set({
      agentResult: res,
      activeStage: 'plan',
      playingStages: true,
      circuitView: 'logical',
      scrubGateIndex: null,
      executingOnQpu: false,
      manualEval: evalManual(res, topology, manualMapping),
    });

    let stepIdx = 0;
    stageTimer = setInterval(() => {
      stepIdx++;
      if (stepIdx >= STAGE_ORDER.length) {
        clearStageTimer();
        set({ playingStages: false });
        if (!res.disconnected) {
          get().executeOnQpu();
        }
        return;
      }
      const nextStage = STAGE_ORDER[stepIdx];
      const nextView: CircuitViewMode =
        nextStage === 'plan' || nextStage === 'generate'
          ? 'logical'
          : nextStage === 'audit'
            ? 'naive'
            : 'optimized';
      set({
        activeStage: nextStage,
        circuitView: nextView,
      });
    }, 380);
  },

  setActiveStage: (stage) => {
    clearStageTimer();
    const view: CircuitViewMode =
      stage === 'plan' || stage === 'generate'
        ? 'logical'
        : stage === 'audit'
          ? 'naive'
          : 'optimized';
    set({ activeStage: stage, playingStages: false, circuitView: view, scrubGateIndex: null });
  },

  setCircuitView: (circuitView) => set({ circuitView, scrubGateIndex: null }),

  setScrubGateIndex: (scrubGateIndex) => {
    qpuClock.executing = false;
    qpuClock.activeGateIndex = scrubGateIndex ?? -1;
    set({ scrubGateIndex, executingOnQpu: false });
  },

  executeOnQpu: () => {
    const s = get();
    const res = s.agentResult;
    if (!res || res.disconnected) return;
    const activeCircuit =
      s.circuitView === 'logical'
        ? res.logicalCircuit
        : s.circuitView === 'naive'
          ? res.naiveRoutedCircuit
          : res.optimizedCircuit;

    qpuClock.executing = true;
    qpuClock.elapsed = 0;
    qpuClock.totalGates = activeCircuit.gates.length;
    qpuClock.activeGateIndex = 0;
    set({ executingOnQpu: true, scrubGateIndex: null });
  },

  finishQpuExecution: () => {
    qpuClock.executing = false;
    qpuClock.activeGateIndex = -1;
    set({ executingOnQpu: false });
  },

  setSelectedPhysicalQubit: (selectedPhysicalQubit) => set({ selectedPhysicalQubit }),
  setSelectedEdgeIndex: (selectedEdgeIndex) => set({ selectedEdgeIndex }),

  setManualMappingSlot: (logicalQ, physicalQ) => {
    const s = get();
    const next = [...s.manualMapping];
    const oldPhys = next[logicalQ];
    const swapIdx = next.indexOf(physicalQ);
    if (swapIdx !== -1) {
      next[swapIdx] = oldPhys;
    }
    next[logicalQ] = physicalQ;
    set({
      manualMapping: next,
      manualEval: evalManual(s.agentResult, s.topology, next),
    });
  },

  setShowIntro: (showIntro) => set({ showIntro }),
  setShowLlmModal: (showLlmModal) => set({ showLlmModal }),
  setLlmConfig: (llmConfig) => set({ llmConfig, llmError: null }),
  setBloom: (bloom) => set({ bloom }),
  setShowCryoStack: (showCryoStack) => set({ showCryoStack }),
  setShowEntanglementWeb: (showEntanglementWeb) => set({ showEntanglementWeb }),
  setCameraPreset: (cameraPreset) =>
    set((s) => ({ cameraPreset, cameraNonce: s.cameraNonce + 1 })),

  setTourStep: (tourStep) => {
    set({ tourStep });
    if (tourStep === 0) {
      get().selectPreset('ghz-3-linear');
      set({ activeStage: 'audit', circuitView: 'logical', editMode: false });
    } else if (tourStep === 1) {
      void get().runAgent(false);
    } else if (tourStep === 2) {
      const curr = get().topology;
      if (curr.edges.every((e) => !e.broken)) {
        get().toggleEdgeFault(1);
      }
    }
  },

  setEditMode: (editMode) =>
    set((s) => ({
      editMode,
      circuitView: editMode ? 'logical' : s.circuitView,
    })),

  appendLogicalGate: (type, targets, params) => {
    const s = get();
    const curr = s.agentResult?.logicalCircuit;
    if (!curr) return;
    const nextLogical: Circuit = {
      ...curr,
      name: `${curr.name.replace(' (Edited)', '')} (Edited)`,
      gates: [
        ...curr.gates,
        {
          id: nextGateId('usr'),
          type,
          targets,
          params,
          origin: 'user',
          note: `User added ${type}`,
        },
      ],
    };
    const nextRes = compileLogicalCircuit(
      s.prompt,
      nextLogical,
      s.topology,
      undefined,
      `Re-compiled user-edited ${nextLogical.gates.length}-gate circuit on ${s.topology.name}.`,
    );
    set({
      agentResult: nextRes,
      activeStage: nextRes.disconnected ? 'audit' : 'verify',
      manualEval: evalManual(nextRes, s.topology, s.manualMapping),
    });
  },

  removeLogicalGate: (index) => {
    const s = get();
    const curr = s.agentResult?.logicalCircuit;
    if (!curr || curr.gates.length <= 1) return;
    const nextLogical: Circuit = {
      ...curr,
      gates: curr.gates.filter((_, i) => i !== index),
    };
    const nextRes = compileLogicalCircuit(
      s.prompt,
      nextLogical,
      s.topology,
      undefined,
      `Re-compiled after removing gate #${index + 1}.`,
    );
    set({
      agentResult: nextRes,
      activeStage: nextRes.disconnected ? 'audit' : 'verify',
      scrubGateIndex: null,
      manualEval: evalManual(nextRes, s.topology, s.manualMapping),
    });
  },
}));
