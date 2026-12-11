import { AlertTriangle, CheckCircle2, MoreVertical, XCircle } from 'lucide-react';
import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAgentStore } from '../agent/store';

export function RightTelemetryColumn() {
  const agentResult = useAgentStore((s) => s.agentResult);
  const topology = useAgentStore((s) => s.topology);
  const activeStage = useAgentStore((s) => s.activeStage);
  const selectedEdgeIndex = useAgentStore((s) => s.selectedEdgeIndex);
  const toggleEdgeFault = useAgentStore((s) => s.toggleEdgeFault);
  const setActiveStage = useAgentStore((s) => s.setActiveStage);

  const [midTab, setMidTab] = useState<'couplers' | 'trace'>('couplers');
  const [trendTab, setTrendTab] = useState<'zne' | 'stress' | 'awg'>('zne');

  if (!agentResult) return null;

  const optSim = agentResult.optimizedSim;
  const naiveSim = agentResult.naiveSim;
  const zne = agentResult.zne;

  const fidPct = optSim ? (optSim.stateFidelity * 100).toFixed(1) : '—';
  const deltaFid =
    optSim && naiveSim ? Number(((optSim.stateFidelity - naiveSim.stateFidelity) * 100).toFixed(1)) : 0;

  // Sort couplers descending by error rate so TOP 1 mirrors crimson high-priority alert bar in reference
  const rankedCouplers = topology.edges
    .map((e, idx) => ({
      ...e,
      idx,
      traffic: optSim?.couplerTraffic[idx] ?? 0,
      sortScore: e.broken ? 10 : e.errorRate,
    }))
    .sort((a, b) => b.sortScore - a.sortScore);

  const zneData = zne
    ? [
        {
          scale: '0×',
          zne: Number((zne.mitigatedFidelity * 100).toFixed(1)),
          baseline: Number(((naiveSim?.stateFidelity ?? zne.mitigatedFidelity) * 100).toFixed(1)),
        },
        ...zne.points.map((p) => ({
          scale: p.label,
          zne: Number((p.fidelity * 100).toFixed(1)),
          baseline: Number(((naiveSim?.stateFidelity ?? p.fidelity) * 100).toFixed(1)),
        })),
      ]
    : [];

  const sweepData = agentResult.noiseSweep.map((pt) => ({
    label: pt.noiseMultiplier,
    optimized: pt.optimized,
    naive: pt.naive,
    zne: pt.zne,
  }));

  const awgSamples: Array<{ tNs: string; iqDrive: number; crCoupler: number }> = [];
  let cursorNs = 0;
  for (const g of agentResult.optimizedCircuit.gates.slice(0, 8)) {
    const is2Q = g.targets.length >= 2;
    const dur = is2Q ? 260 : 35;
    awgSamples.push({ tNs: `${cursorNs}`, iqDrive: 0, crCoupler: 0 });
    awgSamples.push({
      tNs: `${Math.round(cursorNs + dur * 0.5)}`,
      iqDrive: is2Q ? 0.25 : g.type === 'H' ? 0.72 : 0.95,
      crCoupler: is2Q ? 0.88 : 0,
    });
    cursorNs += dur;
    awgSamples.push({ tNs: `${cursorNs}`, iqDrive: 0, crCoupler: 0 });
  }

  const tooltipStyle = {
    backgroundColor: 'rgba(6, 14, 12, 0.96)',
    borderColor: 'rgba(52, 211, 153, 0.35)',
    borderRadius: '4px',
    fontSize: '10px',
    color: '#ECFDF5',
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      {/* R1: Top Emerald Fidelity Summary Card (Mirrors '612' top-right card in reference) */}
      <section className="cmd-card shrink-0 p-3">
        <div className="flex items-center justify-between">
          <h2 className="hud-bracket-title">QPU State Fidelity</h2>
          <MoreVertical className="h-3.5 w-3.5 text-dim" />
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div>
            <div className="flex items-baseline gap-1">
              <span className="num text-[32px] font-bold leading-none text-good">{fidPct}</span>
              <span className="text-xs font-semibold text-dim">%</span>
            </div>
            <div className="mt-1 text-[10px] text-dim">
              Purity <span className="num text-white">{optSim ? optSim.statePurity.toFixed(3) : '—'}</span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1.5">
            {/* Qubit Pad Occupancy Micro Icons (mirrors vehicle icon strip) */}
            <div className="flex items-center gap-1">
              {topology.positions.map((pos, idx) => {
                const active = agentResult.optimizedInitialMapping.includes(idx);
                return (
                  <span
                    key={pos.label}
                    className={`num rounded border px-1 py-0.5 text-[9px] font-bold ${
                      active
                        ? 'border-good/50 bg-good/15 text-good'
                        : 'border-white/10 bg-black/40 text-dim'
                    }`}
                  >
                    {pos.label}
                  </span>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-[10.5px]">
              <span className="text-dim">vs Naïve</span>
              <span
                className={`num font-bold ${deltaFid >= 0 ? 'text-good' : 'text-bad'}`}
              >
                {deltaFid >= 0 ? `▲ +${deltaFid}%` : `▼ ${deltaFid}%`}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* R2: Coupler Bottlenecks & Agent Trace Rankings (Mirrors TOP 1 + NO.02..05 list) */}
      <section className="cmd-card flex min-h-0 flex-1 flex-col overflow-hidden p-3">
        <div className="mb-2 flex items-center justify-between gap-2 shrink-0">
          <h2 className="hud-bracket-title">
            {midTab === 'couplers' ? 'Coupler Risk Rankings' : 'Autonomous Trace (5)'}
          </h2>
          <div className="flex items-center gap-1">
            <div className="flex rounded border border-emerald-500/20 bg-black/45 p-0.5 text-[9.5px]">
              <button
                type="button"
                onClick={() => setMidTab('couplers')}
                className={`rounded px-1.5 py-0.5 transition ${
                  midTab === 'couplers' ? 'bg-good/20 font-semibold text-good' : 'text-dim'
                }`}
              >
                Bus
              </button>
              <button
                type="button"
                onClick={() => setMidTab('trace')}
                className={`rounded px-1.5 py-0.5 transition ${
                  midTab === 'trace' ? 'bg-good/20 font-semibold text-good' : 'text-dim'
                }`}
              >
                Trace
              </button>
            </div>
            <MoreVertical className="h-3.5 w-3.5 text-dim" />
          </div>
        </div>

        {midTab === 'couplers' ? (
          <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {rankedCouplers.map((c, rank) => {
              const isTop = rank === 0;
              const isSel = selectedEdgeIndex === c.idx;
              return (
                <button
                  key={`${c.u}-${c.v}`}
                  type="button"
                  onClick={() => toggleEdgeFault(c.idx)}
                  title="Click to fault or repair this superconducting coupler"
                  className={`flex w-full items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left text-[11px] transition ${
                    isTop
                      ? 'border border-bad/55 bg-gradient-to-r from-rose-950/75 to-rose-950/25 text-white'
                      : isSel
                        ? 'border border-good/50 bg-good/10 text-white'
                        : 'border border-white/[0.06] bg-black/35 text-slate-200 hover:border-good/30'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`num rounded px-1.5 py-0.5 text-[9px] font-bold ${
                        isTop ? 'bg-bad text-white' : 'text-good'
                      }`}
                    >
                      {isTop ? 'TOP 1' : `NO.0${rank + 1}`}
                    </span>
                    <span className="num font-medium truncate">
                      Link P{c.u}↔P{c.v}
                    </span>
                    {c.traffic > 0 && (
                      <span className="num rounded bg-agent/15 px-1 text-[9px] text-agent">
                        {c.traffic}×CX
                      </span>
                    )}
                  </div>
                  <div className="num shrink-0 font-semibold text-right">
                    <span className={c.broken || isTop ? 'text-rose-300' : 'text-good'}>
                      {c.broken ? 'FAULTED' : `${(c.errorRate * 100).toFixed(2)}%`}
                    </span>
                    <span className="ml-1.5 text-[9.5px] text-dim">{c.durationNs}ns</span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {agentResult.steps.map((step) => {
              const isCurr = step.id === activeStage;
              const Icon =
                step.status === 'error'
                  ? XCircle
                  : step.status === 'warn'
                    ? AlertTriangle
                    : CheckCircle2;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setActiveStage(step.id)}
                  className={`w-full rounded border px-2.5 py-1.5 text-left transition ${
                    isCurr
                      ? 'border-good/55 bg-good/10'
                      : 'border-white/[0.06] bg-black/35 hover:border-good/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-white">
                      <span className="num text-good mr-1.5">0{step.index}</span>
                      {step.title}
                    </span>
                    <Icon
                      className={`h-3.5 w-3.5 ${
                        step.status === 'error'
                          ? 'text-bad'
                          : step.status === 'warn'
                            ? 'text-classical'
                            : 'text-good'
                      }`}
                    />
                  </div>
                  <p className="mt-0.5 text-[10px] text-dim line-clamp-2">{step.summary}</p>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* R3: Glowing Emerald Area Progression Card (Mirrors bottom-right area chart) */}
      <section className="cmd-card flex h-[206px] shrink-0 flex-col p-3">
        <div className="mb-1.5 flex items-center justify-between gap-1 shrink-0">
          <h2 className="hud-bracket-title">Noise &amp; Mitigation</h2>
          <div className="flex items-center gap-1">
            <div className="flex rounded border border-emerald-500/20 bg-black/45 p-0.5 text-[9px]">
              {(
                [
                  ['zne', 'ZNE'],
                  ['stress', 'Stress'],
                  ['awg', 'AWG'],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTrendTab(id)}
                  className={`rounded px-1.5 py-0.5 transition ${
                    trendTab === id ? 'bg-good/20 font-semibold text-good' : 'text-dim'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <MoreVertical className="h-3.5 w-3.5 text-dim" />
          </div>
        </div>

        {/* Highlight readout bar matching reference '今日出现车辆 5917' */}
        <div className="mb-1.5 flex items-center justify-between rounded border border-emerald-500/15 bg-black/40 px-2.5 py-1 text-[10.5px] shrink-0">
          <span className="text-dim">ZNE Zero-Noise Target (0×)</span>
          <span className="num font-bold text-good">
            {zne ? `${(zne.mitigatedFidelity * 100).toFixed(1)}%` : 'Faulted'}
          </span>
        </div>

        <div className="min-h-0 flex-1">
          {trendTab === 'zne' &&
            (zneData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={zneData} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
                  <defs>
                    <linearGradient id="emeraldTrendGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(52,211,153,0.08)" vertical={false} />
                  <XAxis dataKey="scale" stroke="#64748B" tick={{ fontSize: 9, fill: '#7A9990' }} tickLine={false} axisLine={false} />
                  <YAxis domain={['auto', 100]} stroke="#64748B" tick={{ fontSize: 9, fill: '#7A9990' }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v}%`]} />
                  <Area type="monotone" dataKey="baseline" name="Naïve %" stroke="#F43F5E" strokeWidth={1.3} fill="none" isAnimationActive={false} />
                  <Area type="monotone" dataKey="zne" name="ZNE %" stroke="#34D399" strokeWidth={2} fill="url(#emeraldTrendGrad)" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-[10px] text-dim">
                Repair broken coupler links to compute ZNE.
              </div>
            ))}

          {trendTab === 'stress' && (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={sweepData} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
                <CartesianGrid stroke="rgba(52,211,153,0.08)" vertical={false} />
                <XAxis dataKey="label" stroke="#64748B" tick={{ fontSize: 9, fill: '#7A9990' }} tickLine={false} axisLine={false} />
                <YAxis domain={[0, 100]} stroke="#64748B" tick={{ fontSize: 9, fill: '#7A9990' }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v}%`]} />
                <Line type="monotone" dataKey="naive" name="Naïve %" stroke="#F43F5E" strokeDasharray="3 3" strokeWidth={1.4} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="optimized" name="Agent %" stroke="#22D3EE" strokeWidth={1.8} dot={{ r: 2 }} isAnimationActive={false} />
                <Line type="monotone" dataKey="zne" name="ZNE %" stroke="#34D399" strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          )}

          {trendTab === 'awg' && (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={awgSamples} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
                <CartesianGrid stroke="rgba(52,211,153,0.08)" vertical={false} />
                <XAxis dataKey="tNs" stroke="#64748B" tick={{ fontSize: 8.5, fill: '#7A9990' }} tickLine={false} axisLine={false} />
                <YAxis domain={[0, 1]} stroke="#64748B" tick={{ fontSize: 8.5, fill: '#7A9990' }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area type="monotone" dataKey="iqDrive" name="DRAG 1Q" stroke="#22D3EE" strokeWidth={1.6} fill="none" isAnimationActive={false} />
                <Area type="monotone" dataKey="crCoupler" name="CR 2Q" stroke="#34D399" strokeWidth={1.8} fill="rgba(16,185,129,0.22)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>
    </div>
  );
}
