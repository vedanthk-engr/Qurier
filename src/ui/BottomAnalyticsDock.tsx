import { Cpu, Layers, MoreVertical, ShieldCheck, Waves, Zap } from 'lucide-react';
import { Fragment, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAgentStore } from '../agent/store';
import { formatBitstring } from '../quantum';

export function BottomAnalyticsDock() {
  const agentResult = useAgentStore((s) => s.agentResult);
  const topology = useAgentStore((s) => s.topology);
  const selectedPhysicalQubit = useAgentStore((s) => s.selectedPhysicalQubit);
  const setSelectedPhysicalQubit = useAgentStore((s) => s.setSelectedPhysicalQubit);

  const [barMode, setBarMode] = useState<'spectrum' | 'layers'>('spectrum');
  const [rightCardMode, setRightCardMode] = useState<'bars' | 'rho' | 'mi'>('bars');

  if (!agentResult) return null;

  const optM = agentResult.optimizedMetrics;
  const optSim = agentResult.optimizedSim;
  const zne = agentResult.zne;

  const latencyNs = optSim?.scheduleDurationNs ?? 0;
  const ringPct = optSim ? Math.round(optSim.stateFidelity * 100) : 0;

  const nL = agentResult.logicalCircuit.nQubits;
  const dimL = 1 << nL;
  const barData =
    barMode === 'spectrum'
      ? Array.from({ length: dimL }, (_, idx) => ({
          name: `|${formatBitstring(idx, nL)}⟩`,
          val: Number(((optSim?.mitigatedProbs[idx] ?? 0) * 100).toFixed(1)),
          raw: Number(((optSim?.sampledShotsProbs[idx] ?? 0) * 100).toFixed(1)),
        }))
          .sort((a, b) => Math.max(b.val, b.raw) - Math.max(a.val, a.raw))
          .slice(0, 4)
      : (optSim?.layerProfile ?? []).slice(0, 5).map((l) => ({
          name: `L${l.layer}`,
          val: l.survivalPct,
          raw: l.activeGates * 15,
        }));

  const eb = optSim?.errorBudget ?? {
    singleQPct: 15,
    twoQPct: 45,
    readoutPct: 25,
    decoherencePct: 15,
  };

  const singleQCount = Math.max(0, optM.gateCount - optM.cnotCount);

  return (
    <div className="grid h-[182px] shrink-0 grid-cols-5 gap-2.5">
      {/* B1: Quantum Telemetry Donut & 4 Stacked Metrics (Mirrors '4528' card) */}
      <section className="cmd-card flex flex-col justify-between p-3 min-w-0">
        <div className="flex items-center justify-between">
          <h3 className="hud-bracket-title">QPU Metrics</h3>
          <MoreVertical className="h-3.5 w-3.5 text-dim" />
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex h-[86px] w-[86px] shrink-0 items-center justify-center">
            <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
              <circle cx="40" cy="40" r="31" fill="none" stroke="rgba(16,185,129,0.14)" strokeWidth="6" />
              <circle
                cx="40"
                cy="40"
                r="31"
                fill="none"
                stroke="#10B981"
                strokeWidth="6"
                strokeDasharray={`${(ringPct / 100) * 194.8} 194.8`}
                strokeLinecap="round"
              />
              <circle
                cx="40"
                cy="40"
                r="24"
                fill="none"
                stroke="#22D3EE"
                strokeWidth="2"
                strokeDasharray="4 4"
                opacity="0.55"
              />
            </svg>
            <div className="absolute text-center">
              <div className="num text-base font-bold text-white leading-none">{latencyNs}</div>
              <div className="text-[9px] text-dim mt-0.5">ns path</div>
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-1 text-[10.5px]">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-dim">
                <span className="h-1.5 w-1.5 rounded-full bg-good" /> Fidelity
              </span>
              <span className="num font-semibold text-white">
                {optSim ? `${(optSim.stateFidelity * 100).toFixed(1)}%` : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-dim">
                <span className="h-1.5 w-1.5 rounded-full bg-agent" /> Purity
              </span>
              <span className="num font-semibold text-white">
                {optSim ? optSim.statePurity.toFixed(3) : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-dim">
                <span className="h-1.5 w-1.5 rounded-full bg-classical" /> Hellinger
              </span>
              <span className="num font-semibold text-white">
                {optSim ? `${(optSim.hellingerFidelity * 100).toFixed(1)}%` : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-dim">
                <span className="h-1.5 w-1.5 rounded-full bg-bad" /> Ent S̄₁
              </span>
              <span className="num font-semibold text-agent">
                {optSim ? `${optSim.avgEntanglementEntropy.toFixed(2)}b` : '—'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* B2: M^-1 Spectrum / ASAP Layer Bars (Mirrors vertical glowing green/amber bar chart) */}
      <section className="cmd-card flex flex-col p-3 min-w-0">
        <div className="mb-1 flex items-center justify-between gap-1">
          <h3 className="hud-bracket-title truncate">
            {barMode === 'spectrum' ? 'M⁻¹ Mitigated %' : 'Layer Survival'}
          </h3>
          <div className="flex rounded border border-emerald-500/20 bg-black/45 p-0.5 text-[8.5px]">
            <button
              type="button"
              onClick={() => setBarMode('spectrum')}
              className={`rounded px-1.5 py-0.5 ${barMode === 'spectrum' ? 'bg-good/20 text-good' : 'text-dim'}`}
            >
              States
            </button>
            <button
              type="button"
              onClick={() => setBarMode('layers')}
              className={`rounded px-1.5 py-0.5 ${barMode === 'layers' ? 'bg-good/20 text-good' : 'text-dim'}`}
            >
              Layers
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={barData} margin={{ top: 8, right: 4, left: -28, bottom: 0 }}>
              <CartesianGrid stroke="rgba(52,211,153,0.07)" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 8.5, fill: '#7A9990' }} tickLine={false} axisLine={false} />
              <YAxis
                domain={[0, (dataMax: number) => (dataMax <= 35 ? Math.max(10, Math.ceil(dataMax * 1.3)) : 100)]}
                tick={{ fontSize: 8.5, fill: '#7A9990' }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'rgba(6,14,12,0.96)',
                  borderColor: 'rgba(52,211,153,0.35)',
                  fontSize: '10px',
                }}
              />
              <Bar dataKey="val" name={barMode === 'spectrum' ? 'M⁻¹ %' : 'Survival %'} fill="#10B981" radius={[3, 3, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="raw" name={barMode === 'spectrum' ? '4096-Shot %' : 'Load'} fill="#F59E0B" radius={[3, 3, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* B3: 5 Isometric Subsystem Micro-Badges (Mirrors 5 miniature icons in center bottom!) */}
      <section className="cmd-card flex flex-col justify-between p-3 min-w-0">
        <div className="flex items-center justify-between">
          <h3 className="hud-bracket-title">Subsystem Overview</h3>
          <MoreVertical className="h-3.5 w-3.5 text-dim" />
        </div>

        <div className="grid grid-cols-5 gap-1.5 pt-1">
          {[
            { label: '1Q Gates', val: singleQCount, Icon: Waves, color: 'text-agent' },
            { label: '2Q CNOT', val: optM.cnotCount, Icon: Zap, color: 'text-good' },
            { label: 'SWAP Cut', val: agentResult.swapSaved, Icon: Layers, color: 'text-classical' },
            { label: 'Depth', val: optM.depth, Icon: Cpu, color: 'text-good' },
            {
              label: 'Equiv %',
              val: optSim ? Math.round(optSim.equivalenceFidelity * 100) : 0,
              Icon: ShieldCheck,
              color: 'text-agent',
            },
          ].map(({ label, val, Icon, color }) => (
            <div
              key={label}
              className="flex flex-col items-center justify-between rounded border border-emerald-500/15 bg-black/40 px-1 py-2 text-center"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded border border-emerald-400/25 bg-emerald-950/60 shadow-[0_0_12px_rgba(16,185,129,0.2)]">
                <Icon className={`h-4 w-4 ${color}`} />
              </div>
              <div className="mt-1.5 text-[8.5px] text-dim leading-tight truncate w-full">{label}</div>
              <div className="num mt-0.5 text-xs font-bold text-white">{val}</div>
            </div>
          ))}
        </div>
      </section>

      {/* B4: Central Radial Infidelity Ring + 4 Quadrant Counters (Mirrors bottom-center-right radar donut!) */}
      <section className="cmd-card flex flex-col justify-between p-3 min-w-0">
        <div className="flex items-center justify-between">
          <h3 className="hud-bracket-title">Error Attribution</h3>
          <MoreVertical className="h-3.5 w-3.5 text-dim" />
        </div>

        <div className="grid grid-cols-[1fr_76px_1fr] items-center gap-1">
          <div className="space-y-3 text-left">
            <div>
              <div className="num text-xs font-bold text-white">{eb.twoQPct}%</div>
              <div className="flex items-center gap-1 text-[9px] text-dim">
                <span className="h-1.5 w-1.5 rounded-full bg-bad" /> 2Q Gate
              </div>
            </div>
            <div>
              <div className="num text-xs font-bold text-white">{eb.singleQPct}%</div>
              <div className="flex items-center gap-1 text-[9px] text-dim">
                <span className="h-1.5 w-1.5 rounded-full bg-agent" /> 1Q Pulse
              </div>
            </div>
          </div>

          <div className="relative flex h-[74px] w-[74px] mx-auto items-center justify-center">
            <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90">
              <circle cx="38" cy="38" r="29" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="7" />
              <circle
                cx="38"
                cy="38"
                r="29"
                fill="none"
                stroke="#F43F5E"
                strokeWidth="7"
                strokeDasharray={`${(eb.twoQPct / 100) * 182.2} 182.2`}
              />
              <circle
                cx="38"
                cy="38"
                r="29"
                fill="none"
                stroke="#F59E0B"
                strokeWidth="7"
                strokeDasharray={`${(eb.readoutPct / 100) * 182.2} 182.2`}
                strokeDashoffset={-((eb.twoQPct / 100) * 182.2)}
              />
              <circle
                cx="38"
                cy="38"
                r="29"
                fill="none"
                stroke="#22D3EE"
                strokeWidth="7"
                strokeDasharray={`${((eb.singleQPct + eb.decoherencePct) / 100) * 182.2} 182.2`}
                strokeDashoffset={-(((eb.twoQPct + eb.readoutPct) / 100) * 182.2)}
              />
            </svg>
            <div className="absolute text-center">
              <div className="num text-[11px] font-bold text-good">
                {zne ? `${(zne.mitigatedFidelity * 100).toFixed(0)}%` : '—'}
              </div>
              <div className="text-[8px] text-dim">ZNE</div>
            </div>
          </div>

          <div className="space-y-3 text-right">
            <div>
              <div className="num text-xs font-bold text-white">{eb.readoutPct}%</div>
              <div className="flex items-center justify-end gap-1 text-[9px] text-dim">
                RO Err <span className="h-1.5 w-1.5 rounded-full bg-classical" />
              </div>
            </div>
            <div>
              <div className="num text-xs font-bold text-white">{eb.decoherencePct}%</div>
              <div className="flex items-center justify-end gap-1 text-[9px] text-dim">
                T₂ <span className="h-1.5 w-1.5 rounded-full bg-good" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* B5: Pad Purity Progress Bars + |ρ| / I(i:j) Quick Switch (Mirrors bottom-right horizontal bars!) */}
      <section className="cmd-card flex flex-col p-3 min-w-0">
        <div className="mb-1.5 flex items-center justify-between gap-1 shrink-0">
          <h3 className="hud-bracket-title truncate">
            {rightCardMode === 'bars'
              ? 'Pad Integrity'
              : rightCardMode === 'rho'
                ? 'Density |ρ|'
                : 'Mutual I(i:j)'}
          </h3>
          <div className="flex rounded border border-emerald-500/20 bg-black/45 p-0.5 text-[8.5px]">
            {(
              [
                ['bars', 'Bars'],
                ['rho', '|ρ|'],
                ['mi', 'I(i:j)'],
              ] as const
            ).map(([m, l]) => (
              <button
                key={m}
                type="button"
                onClick={() => setRightCardMode(m)}
                className={`rounded px-1.5 py-0.5 ${rightCardMode === m ? 'bg-good/20 text-good' : 'text-dim'}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        {rightCardMode === 'bars' && (
          <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {topology.positions.map((pos, idx) => {
              const pad = optSim?.physicalPadStates[idx];
              const pct = pad ? Math.round(pad.purity * 100) : 100;
              const isSel = selectedPhysicalQubit === idx;
              return (
                <button
                  key={pos.label}
                  type="button"
                  onClick={() => setSelectedPhysicalQubit(isSel ? null : idx)}
                  className={`w-full text-left rounded px-1 py-0.5 transition ${
                    isSel ? 'bg-good/15' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[9.5px] mb-0.5">
                    <span className="num font-semibold text-white">{pos.label}</span>
                    <span className="num text-dim">
                      Tr(ρ²) <strong className="text-good">{pad ? pad.purity.toFixed(3) : '1.000'}</strong>
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-good to-agent"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {rightCardMode === 'rho' && optSim && (
          <div className="flex-1 overflow-auto flex items-center justify-center">
            <div
              className="grid gap-0.5 w-full"
              style={{
                gridTemplateColumns: `repeat(${optSim.densitySample.labels.length}, minmax(0, 1fr))`,
              }}
            >
              {optSim.densitySample.magnitudes.map((row, ri) => (
                <Fragment key={`b5r-${ri}`}>
                  {row.map((mag, ci) => (
                    <div
                      key={`${ri}-${ci}`}
                      title={`|ρ[${optSim.densitySample.labels[ri]},${optSim.densitySample.labels[ci]}]| = ${mag.toFixed(3)}`}
                      className="h-3.5 rounded-[2px] border border-white/[0.05]"
                      style={{
                        backgroundColor:
                          ri === ci
                            ? `rgba(16, 185, 129, ${0.15 + Math.min(1, mag * 2) * 0.75})`
                            : `rgba(34, 211, 238, ${0.06 + Math.min(1, mag * 2) * 0.75})`,
                      }}
                    />
                  ))}
                </Fragment>
              ))}
            </div>
          </div>
        )}

        {rightCardMode === 'mi' && optSim && (
          <div className="flex-1 overflow-auto flex items-center justify-center">
            <div
              className="grid gap-0.5 w-full"
              style={{
                gridTemplateColumns: `repeat(${topology.nQubits}, minmax(0, 1fr))`,
              }}
            >
              {optSim.mutualInformation.map((row, ri) => (
                <Fragment key={`b5mi-${ri}`}>
                  {row.map((val, ci) => (
                    <div
                      key={`${ri}-${ci}`}
                      title={`I(P${ri}:P${ci}) = ${val.toFixed(3)} bits`}
                      className="flex h-4 items-center justify-center rounded-[2px] border border-white/[0.05] num text-[7.5px]"
                      style={{
                        backgroundColor: `rgba(16, 185, 129, ${0.08 + Math.min(1, val / 2) * 0.75})`,
                        color: val > 0.25 ? '#fff' : '#64748b',
                      }}
                    >
                      {val >= 0.1 ? val.toFixed(1) : '·'}
                    </div>
                  ))}
                </Fragment>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
