import { useEffect, useState } from 'react';
import { QpuCanvas } from './scene/QpuCanvas';
import { BottomAnalyticsDock } from './ui/BottomAnalyticsDock';
import { CenterCorridor } from './ui/CenterCorridor';
import { CommandPalette } from './ui/CommandPalette';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { ChallengeView, CircuitDiffView } from './ui/FullViews';
import { GuideModal } from './ui/GuideModal';
import { LlmModal } from './ui/LlmModal';
import { RightTelemetryColumn } from './ui/RightTelemetryColumn';
import { TopBar, type MainTab } from './ui/TopBar';

export function App() {
  const [mainTab, setMainTab] = useState<MainTab>('command');
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex h-screen min-w-[1180px] flex-col overflow-hidden bg-bg text-text">
      <TopBar mainTab={mainTab} setMainTab={setMainTab} onOpenPalette={() => setPaletteOpen(true)} />

      {mainTab === 'command' && (
        <main className="flex flex-1 min-h-0 flex-col gap-2.5 p-2.5 bg-bg overflow-hidden">
          {/* Upper Section: Framed 3D QPU Viewport + Right 3-Card Telemetry Stack */}
          <div className="flex flex-1 min-h-0 gap-2.5 overflow-hidden">
            <div className="cmd-card relative flex-1 min-w-0 overflow-hidden">
              <div
                className="pointer-events-none absolute inset-0 z-0"
                style={{
                  background:
                    'radial-gradient(circle at 50% 52%, rgba(16, 185, 129, 0.14) 0%, rgba(16, 185, 129, 0.03) 48%, transparent 74%)',
                }}
              />
              <div className="absolute inset-0 z-0">
                <ErrorBoundary fallbackLabel="3D Cryogenic WebGL Renderer Recovery">
                  <QpuCanvas />
                </ErrorBoundary>
              </div>
              <div className="pointer-events-none absolute inset-2.5 z-10">
                <CenterCorridor onOpenDiff={() => setMainTab('diff')} />
              </div>
            </div>

            <div className="flex h-full w-[318px] shrink-0 flex-col min-h-0 overflow-hidden">
              <RightTelemetryColumn />
            </div>
          </div>

          {/* Bottom 5-Card Complex Bento Telemetry Strip */}
          <BottomAnalyticsDock />
        </main>
      )}

      {mainTab === 'diff' && (
        <main className="flex flex-1 min-h-0 flex-col overflow-hidden bg-bg">
          <CircuitDiffView onBack={() => setMainTab('command')} />
        </main>
      )}

      {mainTab === 'challenge' && (
        <main className="flex flex-1 min-h-0 flex-col overflow-hidden bg-bg">
          <ChallengeView onBack={() => setMainTab('command')} />
        </main>
      )}

      <GuideModal />
      <LlmModal />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        setMainTab={setMainTab}
      />
    </div>
  );
}

export default App;
