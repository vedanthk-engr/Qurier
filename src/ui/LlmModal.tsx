import { Bot, KeyRound, Shield } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { LlmProvider } from '../agent/llmPlanner';
import { useAgentStore } from '../agent/store';

export function LlmModal() {
  const showLlmModal = useAgentStore((s) => s.showLlmModal);
  const llmConfig = useAgentStore((s) => s.llmConfig);
  const llmError = useAgentStore((s) => s.llmError);
  const setShowLlmModal = useAgentStore((s) => s.setShowLlmModal);
  const setLlmConfig = useAgentStore((s) => s.setLlmConfig);

  const [provider, setProvider] = useState<LlmProvider>(llmConfig?.provider ?? 'gemini');
  const [apiKey, setApiKey] = useState(llmConfig?.apiKey ?? '');

  useEffect(() => {
    if (!showLlmModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowLlmModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showLlmModal, setShowLlmModal]);

  if (!showLlmModal) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
      onClick={() => setShowLlmModal(false)}
    >
      <div
        className="cmd-card animate-rise w-full max-w-lg overflow-hidden p-6 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-agent" />
            <div>
              <div className="label text-agent">AI Planner Engine</div>
              <h2 className="text-lg font-bold text-text">Offline Agent vs. Live LLM (BYOK)</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowLlmModal(false)}
            className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-dim hover:text-text"
          >
            Close
          </button>
        </div>

        <p className="text-xs leading-relaxed text-dim">
          By default, QAgent Studio runs a deterministic offline quantum compiler &amp; natural-language
          parser (zero API keys required). Optionally provide your own Gemini or OpenAI key in
          session memory to synthesize custom circuits via live LLM before passing them through our
          verified router and density-matrix simulator.
        </p>

        {llmError && (
          <div className="rounded-lg border border-classical/40 bg-amber-950/50 px-3 py-2 text-xs text-ok">
            {llmError}
          </div>
        )}

        <div className="space-y-3">
          <div>
            <span className="label mb-1 block">Provider</span>
            <div className="grid grid-cols-2 gap-2">
              {(['gemini', 'openai'] as LlmProvider[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setProvider(p)}
                  className={`rounded-lg border py-2 text-xs font-semibold uppercase transition ${
                    provider === p
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-white/10 bg-black/30 text-dim hover:text-text'
                  }`}
                >
                  {p === 'gemini' ? 'Google Gemini 2.0' : 'OpenAI GPT-4o-mini'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="llm-key-input" className="label mb-1 block">
              API Key (kept in browser RAM only)
            </label>
            <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-black/40 px-3 py-2">
              <KeyRound className="h-4 w-4 text-dim" />
              <input
                id="llm-key-input"
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={`Paste ${provider} API key (leave empty for offline mode)`}
                className="w-full bg-transparent text-xs text-text placeholder:text-muted focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className="flex items-center gap-1.5 text-[11px] text-dim">
            <Shield className="h-3.5 w-3.5 text-accent" /> Never saved to disk
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setApiKey('');
                setLlmConfig(null);
                setShowLlmModal(false);
              }}
              className="rounded-lg border border-white/15 bg-black/30 px-3 py-1.5 text-xs font-medium text-dim hover:text-text"
            >
              Use Offline Agent
            </button>
            <button
              type="button"
              onClick={() => {
                setLlmConfig(apiKey.trim() ? { provider, apiKey: apiKey.trim() } : null);
                setShowLlmModal(false);
              }}
              className="rounded-lg bg-accent px-4 py-1.5 text-xs font-bold text-bg hover:brightness-110"
            >
              Save Mode
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
