import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Compass,
  Cpu,
  GitCompare,
  HelpCircle,
  Play,
  Swords,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAgentStore } from '../agent/store';

export type MainTab = 'command' | 'diff' | 'challenge';

function formatClock(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}  ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function TopBar({
  mainTab,
  setMainTab,
  onOpenPalette,
}: {
  mainTab: MainTab;
  setMainTab: (t: MainTab) => void;
  onOpenPalette?: () => void;
}) {
  const agentResult = useAgentStore((s) => s.agentResult);
  const topology = useAgentStore((s) => s.topology);
  const playingStages = useAgentStore((s) => s.playingStages);
  const bloom = useAgentStore((s) => s.bloom);
  const tourStep = useAgentStore((s) => s.tourStep);
  const llmConfig = useAgentStore((s) => s.llmConfig);
  const llmBusy = useAgentStore((s) => s.llmBusy);

  const runAgent = useAgentStore((s) => s.runAgent);
  const repairAllEdges = useAgentStore((s) => s.repairAllEdges);
  const setShowIntro = useAgentStore((s) => s.setShowIntro);
  const setShowLlmModal = useAgentStore((s) => s.setShowLlmModal);
  const setBloom = useAgentStore((s) => s.setBloom);
  const setTourStep = useAgentStore((s) => s.setTourStep);

  const [now, setNow] = useState(() => formatClock(new Date()));
  useEffect(() => {
    const id = setInterval(() => setNow(formatClock(new Date())), 1000);
    return () => clearInterval(id);
  }, []);

  const brokenCount = topology.edges.filter((e) => e.broken).length;
  const violationCount = agentResult?.violations.length ?? 0;
  const hasAlert = brokenCount > 0 || agentResult?.disconnected;

  return (
    <header className="flex h-[50px] shrink-0 items-center justify-between gap-3 border-b border-emerald-500/20 bg-[#050C0A]/95 px-4 backdrop-blur-xl">
      {/* Left: Glowing Tactical Emerald Crest + Platform Title */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded border border-emerald-400/40 bg-emerald-500/15 shadow-[0_0_12px_rgba(16,185,129,0.25)]">
            <Cpu className="h-4 w-4 text-good" />
          </div>
          <span className="text-[15px] font-bold tracking-wide text-good">
            QAgent Studio
          </span>
        </div>

        <span className="h-4 w-[1px] bg-emerald-500/20" />

        {/* Navigation Links matching reference top bar */}
        <nav className="flex h-full items-center gap-0.5" aria-label="Workspace Views">
          {(
            [
              ['command', 'Command Center', Cpu],
              ['diff', 'Circuit Diff IDE', GitCompare],
              ['challenge', 'Beat Agent Arena', Swords],
            ] as Array<[MainTab, string, typeof Cpu]>
          ).map(([id, label, Icon]) => {
            const active = mainTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setMainTab(id)}
                className={`relative flex h-[50px] items-center gap-1.5 whitespace-nowrap px-2.5 text-xs transition ${
                  active
                    ? 'font-semibold text-good'
                    : 'text-dim hover:text-emerald-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
                {active && (
                  <span className="absolute right-2 bottom-0 left-2 h-[2px] bg-good shadow-[0_0_8px_#34D399]" />
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setMainTab('command');
              setTourStep(tourStep === null ? 0 : null);
            }}
            className={`flex items-center gap-1 whitespace-nowrap rounded px-2 py-1 text-xs transition ${
              tourStep !== null ? 'text-agent font-semibold' : 'text-dim hover:text-emerald-100'
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Tour</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLlmModal(true)}
            className={`flex items-center gap-1 whitespace-nowrap rounded px-2 py-1 text-xs transition ${
              llmConfig ? 'text-agent font-semibold' : 'text-dim hover:text-emerald-100'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">
              {llmBusy ? 'LLM…' : llmConfig ? llmConfig.provider : 'AI Engine'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowIntro(true)}
            className="flex items-center gap-1 whitespace-nowrap rounded px-2 py-1 text-xs text-dim hover:text-emerald-100"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Docs</span>
          </button>

          {onOpenPalette && (
            <button
              type="button"
              onClick={onOpenPalette}
              className="hidden lg:inline-flex items-center rounded border border-emerald-500/25 bg-emerald-950/40 px-1.5 py-0.5 num text-[10px] text-good hover:border-good"
              title="Command Palette (Ctrl+K)"
            >
              ⌘K
            </button>
          )}
        </nav>
      </div>

      {/* Right: Crimson/Emerald Alert Ticker Bar + Clock + HDR */}
      <div className="flex items-center gap-3 shrink-0">
        <div
          className={`hidden md:flex items-center justify-between gap-3 rounded border px-3 py-1 text-xs ${
            hasAlert
              ? 'border-bad/55 bg-gradient-to-r from-rose-950/75 to-rose-900/35 text-rose-200'
              : 'border-emerald-500/35 bg-gradient-to-r from-emerald-950/70 to-emerald-900/25 text-emerald-100'
          }`}
        >
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            {hasAlert ? (
              <AlertTriangle className="h-3.5 w-3.5 text-bad" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 text-good" />
            )}
            <span className="text-[11px] font-medium">
              {agentResult?.disconnected
                ? 'Chip Partitioned — Couplers Interrupted'
                : brokenCount > 0
                  ? `${brokenCount} Coupler Fault Detected · Auto-Rerouted`
                  : violationCount > 0
                    ? `${violationCount} Violations Resolved (-${agentResult?.cnotSaved ?? 0} CNOTs)`
                    : 'Hardware Coupling Optimal'}
            </span>
          </div>

          {brokenCount > 0 ? (
            <button
              type="button"
              onClick={repairAllEdges}
              className="rounded bg-classical px-2 py-0.5 text-[10px] font-bold text-bg hover:brightness-110"
            >
              Repair
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void runAgent(false)}
              className="flex items-center gap-1 rounded bg-good px-2 py-0.5 text-[10px] font-bold text-bg hover:brightness-110"
            >
              <Play className="h-2.5 w-2.5 fill-current" />
              <span>{playingStages ? 'Running' : 'Compile'}</span>
            </button>
          )}
        </div>

        <span className="num hidden xl:inline text-[13px] font-semibold tracking-wider text-white">
          {now}
        </span>

        <button
          type="button"
          onClick={() => setBloom(!bloom)}
          className={`flex items-center gap-1 rounded border px-2 py-1 text-[10px] transition ${
            bloom
              ? 'border-good/40 bg-emerald-950/50 text-good'
              : 'border-white/15 bg-black/40 text-dim'
          }`}
          title="Toggle HDR Post-Processing"
        >
          <span className={`h-1.5 w-1.5 rounded-full ${bloom ? 'bg-good' : 'bg-slate-600'}`} />
          <span>HDR</span>
        </button>
      </div>
    </header>
  );
}
