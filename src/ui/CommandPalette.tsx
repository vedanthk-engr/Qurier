import { Command, Cpu, Play, Search, Sparkles, Swords, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PROMPT_PRESETS } from '../agent/agent';
import { useAgentStore } from '../agent/store';
import { TOPOLOGIES } from '../quantum';
import type { MainTab } from './TopBar';

interface PaletteAction {
  id: string;
  group: string;
  label: string;
  detail: string;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  setMainTab,
}: {
  open: boolean;
  onClose: () => void;
  setMainTab: (t: MainTab) => void;
}) {
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);

  const selectPreset = useAgentStore((s) => s.selectPreset);
  const selectTopology = useAgentStore((s) => s.selectTopology);
  const executeOnQpu = useAgentStore((s) => s.executeOnQpu);
  const repairAllEdges = useAgentStore((s) => s.repairAllEdges);
  const setCameraPreset = useAgentStore((s) => s.setCameraPreset);
  const setShowCryoStack = useAgentStore((s) => s.setShowCryoStack);
  const showCryoStack = useAgentStore((s) => s.showCryoStack);
  const setShowEntanglementWeb = useAgentStore((s) => s.setShowEntanglementWeb);
  const showEntanglementWeb = useAgentStore((s) => s.showEntanglementWeb);
  const setTourStep = useAgentStore((s) => s.setTourStep);
  const setShowLlmModal = useAgentStore((s) => s.setShowLlmModal);

  const actions = useMemo<PaletteAction[]>(() => {
    const list: PaletteAction[] = [
      {
        id: 'nav-cmd',
        group: 'Workspace',
        label: 'Open 3D Command Center',
        detail: 'Cryo QPU stage & live telemetry',
        run: () => setMainTab('command'),
      },
      {
        id: 'nav-diff',
        group: 'Workspace',
        label: 'Open Transpiler Diff & QASM IDE',
        detail: 'Pass deltas, Gantt pulse timing & Cross-Chip bench',
        run: () => setMainTab('diff'),
      },
      {
        id: 'nav-arena',
        group: 'Workspace',
        label: 'Open Beat Agent Routing Arena',
        detail: '6 hardware routing missions & SWAP solver',
        run: () => setMainTab('challenge'),
      },
      {
        id: 'act-exec',
        group: '3D QPU Actions',
        label: 'Execute Circuit on 3D QPU',
        detail: 'Animate microwave pulses & Bloch spheres',
        run: () => {
          setMainTab('command');
          executeOnQpu();
        },
      },
      {
        id: 'act-repair',
        group: '3D QPU Actions',
        label: 'Repair All Faulted Couplers',
        detail: 'Restore superconducting links',
        run: () => repairAllEdges(),
      },
      {
        id: 'act-shields',
        group: '3D QPU Actions',
        label: `${showCryoStack ? 'Hide' : 'Show'} Cryostat Shield Stack`,
        detail: 'Toggle 4K/100mK/50mK dilution plates & Mu-Metal shell',
        run: () => setShowCryoStack(!showCryoStack),
      },
      {
        id: 'act-mi',
        group: '3D QPU Actions',
        label: `${showEntanglementWeb ? 'Hide' : 'Show'} 3D Entanglement Web I(i:j)`,
        detail: 'Toggle mutual information catenary arcs',
        run: () => setShowEntanglementWeb(!showEntanglementWeb),
      },
      {
        id: 'cam-iso',
        group: 'Camera Views',
        label: 'Camera: Isometric View',
        detail: 'Balanced cryo overview',
        run: () => setCameraPreset('iso'),
      },
      {
        id: 'cam-top',
        group: 'Camera Views',
        label: 'Camera: Overhead Die View',
        detail: 'Top-down Xmon lattice',
        run: () => setCameraPreset('top'),
      },
      {
        id: 'cam-side',
        group: 'Camera Views',
        label: 'Camera: Side Cryo Elevation',
        detail: 'Dilution stack profile',
        run: () => setCameraPreset('side'),
      },
      {
        id: 'cam-macro',
        group: 'Camera Views',
        label: 'Camera: Macro Bond & Bloch View',
        detail: 'Close-up wirebonds & Bloch cages',
        run: () => setCameraPreset('macro'),
      },
      {
        id: 'act-tour',
        group: 'Tools',
        label: 'Start 4-Step Guided Tour',
        detail: 'Interactive walkthrough',
        run: () => {
          setMainTab('command');
          setTourStep(0);
        },
      },
      {
        id: 'act-llm',
        group: 'Tools',
        label: 'Configure AI Engine (Offline / BYOK)',
        detail: 'Optional Gemini / OpenAI key in RAM',
        run: () => setShowLlmModal(true),
      },
    ];

    for (const p of PROMPT_PRESETS) {
      list.push({
        id: `pre-${p.id}`,
        group: 'Quantum Presets',
        label: p.label,
        detail: `${p.badge} · ${p.prompt}`,
        run: () => selectPreset(p.id),
      });
    }

    for (const t of TOPOLOGIES) {
      list.push({
        id: `topo-${t.id}`,
        group: 'QPU Architectures',
        label: `Switch Chip → ${t.name}`,
        detail: `${t.subtitle} (${t.nQubits}Q, T₂ ${t.t2Us}µs)`,
        run: () => selectTopology(t.id),
      });
    }

    return list;
  }, [
    executeOnQpu,
    repairAllEdges,
    selectPreset,
    selectTopology,
    setCameraPreset,
    setMainTab,
    setShowCryoStack,
    setShowEntanglementWeb,
    setShowLlmModal,
    setTourStep,
    showCryoStack,
    showEntanglementWeb,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 14);
    return actions
      .filter(
        (a) =>
          a.label.toLowerCase().includes(q) ||
          a.group.toLowerCase().includes(q) ||
          a.detail.toLowerCase().includes(q),
      )
      .slice(0, 14);
  }, [actions, query]);

  useEffect(() => {
    setCursor(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setCursor((c) => (filtered.length > 0 ? (c + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setCursor((c) => (filtered.length > 0 ? (c - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === 'Enter' && filtered[cursor]) {
        e.preventDefault();
        filtered[cursor].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cursor, filtered, onClose, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 pt-[12vh] px-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="cmd-card w-full max-w-xl overflow-hidden bg-[#07110E] shadow-[0_0_40px_rgba(16,185,129,0.2)] animate-rise"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-emerald-500/20 px-4 py-3">
          <Search className="h-4 w-4 text-good" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to preset, chip architecture, camera, or QPU command…"
            className="flex-1 bg-transparent text-sm text-white placeholder:text-dim focus:outline-none"
          />
          <button type="button" onClick={onClose} className="text-dim hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[360px] divide-y divide-white/[0.04] overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-dim">No matching commands.</div>
          ) : (
            filtered.map((item, idx) => {
              const Icon =
                item.group === 'Quantum Presets'
                  ? Sparkles
                  : item.group === 'QPU Architectures'
                    ? Cpu
                    : item.group === 'Workspace'
                      ? Swords
                      : item.group === '3D QPU Actions'
                        ? Play
                        : Command;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setCursor(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded px-3 py-2 text-left transition ${
                    idx === cursor ? 'bg-good/15 text-white' : 'text-emerald-100/80 hover:bg-emerald-500/10'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${idx === cursor ? 'text-good' : 'text-dim'}`} />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium">{item.label}</div>
                      <div className="truncate text-[10.5px] text-dim">{item.detail}</div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded bg-white/[0.06] px-1.5 py-0.5 text-[9.5px] text-dim">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-emerald-500/20 bg-black/50 px-4 py-2 text-[10px] text-dim">
          <span>↑↓ Navigate · Enter Execute · Esc Close</span>
          <span className="num">Ctrl+K / ⌘K</span>
        </div>
      </div>
    </div>
  );
}
