import { Sparkles } from 'lucide-react';
import { useEffect } from 'react';
import { useAgentStore } from '../agent/store';

export function GuideModal() {
  const showIntro = useAgentStore((s) => s.showIntro);
  const setShowIntro = useAgentStore((s) => s.setShowIntro);

  useEffect(() => {
    if (!showIntro) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIntro(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showIntro, setShowIntro]);

  if (!showIntro) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={() => setShowIntro(false)}
    >
      <div
        className="cmd-card animate-rise w-full max-w-2xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-white/[0.08] bg-[#0B1018] px-6 py-4">
          <div className="flex items-center gap-2 label text-accent">
            <Sparkles className="h-3.5 w-3.5" />
            <span>QAgent Studio v2.4 · Architecture &amp; Verification Docs</span>
          </div>
          <h2 className="mt-1 text-xl font-bold text-white">
            Autonomous Quantum Compiler &amp; 3D Dilution QPU
          </h2>
        </div>

        <div className="p-6 space-y-4 text-xs leading-relaxed text-dim">
          <p>
            Every metric displayed in QAgent Studio is computed by a pure-TypeScript complex statevector
            and exact sparse density-matrix engine (<span className="num text-slate-200">src/quantum/</span>),
            complete with Clifford algebraic fusion, SWAP routing, M⁻¹ readout matrix inversion,
            pairwise Quantum Mutual Information I(i:j), and 4096-shot multinomial sampling.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="cmd-inner p-3">
              <div className="font-semibold text-white">1. Command Palette &amp; DSL</div>
              <p className="mt-1">
                Press <span className="num text-accent">Ctrl+K</span> anytime to jump between presets
                (including 5Q Bit-Flip QEC &amp; 4Q VQE), chips, cameras, or enter custom semicolon QASM DSL.
              </p>
            </div>
            <div className="cmd-inner p-3">
              <div className="font-semibold text-white">2. Live Fault Injection &amp; Rerouting</div>
              <p className="mt-1">
                Click any superconducting coupler bridge on the 3D sapphire die or in the Couplers table
                to break it—the agent automatically detects partitioning or reroutes around the fault.
              </p>
            </div>
            <div className="cmd-inner p-3">
              <div className="font-semibold text-white">3. Transpiler Diff IDE &amp; Cross-Bench</div>
              <p className="mt-1">
                Inspect pass deltas, nanosecond ASAP Gantt pulse schedules, 3× ZNE folded QASM,
                and live Cross-Chip benchmarks across all 4 QPU architectures.
              </p>
            </div>
            <div className="cmd-inner p-3">
              <div className="font-semibold text-white">4. Security &amp; Client-Side Isolation</div>
              <p className="mt-1">
                100% static browser execution with strict Content-Security-Policy, payload size guards,
                and optional BYOK LLM keys kept strictly in RAM via{' '}
                <span className="num text-slate-300">no-referrer</span> headers.
              </p>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => setShowIntro(false)}
              className="rounded bg-accent px-4 py-1.5 text-xs font-bold text-bg hover:brightness-110"
            >
              Return to Studio
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
