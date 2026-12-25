import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Sparkles, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { AllData } from '../types';
import { SectionHeader } from './ParchmentUI';

interface ExplainabilityPageProps {
  data: AllData;
}

function interpolateValueColor(v: number): string {
  // Warm Parchment beeswarm ramp: Watercolor Slate Blue (low) -> Ochre (mid) -> Terracotta (high)
  const clamped = Math.max(0, Math.min(1, v));
  if (clamped < 0.5) {
    const t = clamped * 2;
    const r = Math.round(74 + (191 - 74) * t);
    const g = Math.round(95 + (165 - 95) * t);
    const b = Math.round(125 + (117 - 125) * t);
    return `rgb(${r},${g},${b})`;
  }
  const t = (clamped - 0.5) * 2;
  const r = Math.round(191 + (166 - 191) * t);
  const g = Math.round(165 + (90 - 165) * t);
  const b = Math.round(117 + (62 - 117) * t);
  return `rgb(${r},${g},${b})`;
}

export const ExplainabilityPage: React.FC<ExplainabilityPageProps> = ({ data }) => {
  const { explainability } = data;
  const [filter, setFilter] = useState<'all' | 'engineered' | 'raw'>('all');

  const filtered = useMemo(() => {
    if (filter === 'engineered') return explainability.globalFeatures.filter((f) => f.isEngineered);
    if (filter === 'raw') return explainability.globalFeatures.filter((f) => !f.isEngineered);
    return explainability.globalFeatures;
  }, [explainability.globalFeatures, filter]);

  const barData = useMemo(() => [...filtered].slice(0, 14), [filtered]);

  // Compute global x range for beeswarm SVG
  const swarmBounds = useMemo(() => {
    let min = -0.3;
    let max = 0.3;
    explainability.beeswarm.forEach((entry) => {
      entry.dots.forEach((d) => {
        if (d.s < min) min = d.s;
        if (d.s > max) max = d.s;
      });
    });
    const pad = (max - min) * 0.05;
    return { min: Math.max(-1.6, min - pad), max: Math.min(1.6, max + pad) };
  }, [explainability.beeswarm]);

  const swarmToPct = (val: number) =>
    ((Math.max(swarmBounds.min, Math.min(swarmBounds.max, val)) - swarmBounds.min) /
      (swarmBounds.max - swarmBounds.min)) *
    100;

  return (
    <div className="space-y-8">
      <SectionHeader
        eyebrow={
          explainability.method === 'shap'
            ? `Exact SHAP TreeExplainer · n = ${explainability.sampleSize.toLocaleString()} Test Accounts`
            : 'Permutation Importance (ROC-AUC Drop)'
        }
        title="Explainability & Retention Levers"
        subtitle="Translating verified additive SHAP log-odds contributions into concrete, controllable retention playbooks."
        action={
          <div className="inline-flex rounded-md border border-rule bg-sheet p-0.5 text-xs font-mono">
            {(
              [
                ['all', 'All Features'],
                ['engineered', 'Engineered Only'],
                ['raw', 'Raw Only'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => setFilter(k)}
                className={`px-2.5 py-1 rounded transition ${
                  filter === k ? 'bg-slatewater text-sheet' : 'text-umber hover:text-ink'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        }
      />

      {/* Global Importance + Beeswarm */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Horizontal Mean |SHAP| */}
        <div className="sheet-card p-5 sm:p-6 lg:col-span-6 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="eyebrow">Global Impact</div>
              <h3 className="text-2xl font-medium text-ink">
                {explainability.method === 'shap' ? 'Mean |SHAP| Log-Odds Magnitude' : 'ROC-AUC Permutation Drop'}
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-terracotta">
              <Sparkles className="w-3.5 h-3.5" /> Terracotta = Engineered
            </span>
          </div>

          <div className="h-[420px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} layout="vertical" margin={{ top: 4, right: 18, left: 26, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fill: 'var(--chart-axis)', fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: 'var(--border-rule)' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="feature"
                  width={122}
                  tick={{ fill: 'var(--chart-axis)', fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v: number) => [v.toFixed(4), explainability.method === 'shap' ? 'Mean |SHAP|' : 'AUC Drop']}
                  contentStyle={{
                    backgroundColor: 'var(--bg-sheet)',
                    borderColor: 'var(--border-rule)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontFamily: 'IBM Plex Mono',
                  }}
                />
                <Bar dataKey="meanAbsShap" radius={[0, 4, 4, 0]} maxBarSize={19}>
                  {barData.map((entry) => (
                    <Cell
                      key={entry.feature}
                      fill={entry.isEngineered ? 'var(--accent-terracotta)' : 'var(--accent-slate)'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap gap-4 text-xs font-mono text-umber pt-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm inline-block" style={{ background: 'var(--accent-terracotta)' }} />
              Domain-Engineered
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm inline-block" style={{ background: 'var(--accent-slate)' }} />
              Raw Account / Usage
            </span>
          </div>
        </div>

        {/* Exact Beeswarm Plot */}
        <div className="sheet-card p-5 sm:p-6 lg:col-span-6 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="eyebrow">Direction & Spread</div>
              <h3 className="text-2xl font-medium text-ink">SHAP Summary Beeswarm</h3>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-umber">
              <span>Low</span>
              <span
                className="w-16 h-2 rounded-full inline-block"
                style={{
                  background: 'linear-gradient(90deg, rgb(74,95,125), rgb(191,165,117), rgb(166,90,62))',
                }}
              />
              <span>High value</span>
            </div>
          </div>

          {explainability.beeswarm.length > 0 ? (
            <div className="space-y-2.5 pt-2">
              {explainability.beeswarm.slice(0, 11).map((row) => (
                <div key={row.feature} className="grid grid-cols-12 items-center gap-2">
                  <div className="col-span-4 text-[11px] font-mono text-ink truncate" title={row.label}>
                    {row.feature}
                  </div>
                  <div className="col-span-8 relative h-7 bg-linen/70 rounded border border-rule/50 overflow-hidden">
                    <div
                      className="absolute top-0 bottom-0 w-px bg-umber/50"
                      style={{ left: `${swarmToPct(0)}%` }}
                    />
                    {row.dots.map((d, idx) => {
                      const jitter = ((idx * 37) % 100) / 100;
                      const topPct = 18 + jitter * 64;
                      return (
                        <span
                          key={idx}
                          title={`${row.feature}: value=${d.raw ?? 'NaN'}, SHAP=${d.s > 0 ? '+' : ''}${d.s}`}
                          className="absolute w-1.5 h-1.5 rounded-full opacity-75"
                          style={{
                            left: `${swarmToPct(d.s)}%`,
                            top: `${topPct}%`,
                            transform: 'translate(-50%, -50%)',
                            backgroundColor: interpolateValueColor(d.v),
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}

              <div className="grid grid-cols-12 gap-2 pt-1 text-[10px] font-mono text-umber">
                <div className="col-span-4" />
                <div className="col-span-8 flex justify-between">
                  <span>← Lower Churn Risk ({swarmBounds.min.toFixed(2)})</span>
                  <span>Higher Churn Risk (+{swarmBounds.max.toFixed(2)}) →</span>
                </div>
              </div>
              <p className="text-[11px] text-umber font-mono pt-1">
                Base log-odds margin: <span className="text-ink">{explainability.baseValue.toFixed(4)}</span> ·
                Verified machine-precision additivity against <code className="text-ink">decision_function</code>.
              </p>
            </div>
          ) : (
            <div className="h-80 flex items-center justify-center text-sm text-umber">
              Beeswarm data unavailable in permutation fallback mode.
            </div>
          )}
        </div>
      </div>

      {/* Business Lever Translation Table */}
      <div className="sheet-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-rule">
          <div className="eyebrow">Operational Playbook Translation</div>
          <h3 className="text-2xl font-medium text-ink">From Model Weights to Retention Action</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-wash/45 border-b border-rule text-[11px] font-mono uppercase tracking-wider text-umber">
                <th className="px-4 py-3">Feature</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Impact</th>
                <th className="px-4 py-3">Direction</th>
                <th className="px-4 py-3">Actionable Retention Lever</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule/60">
              {filtered.map((f) => (
                <tr key={f.feature} className="hover:bg-wash/20 transition">
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="font-mono text-xs font-medium text-ink">{f.feature}</div>
                    <div className="text-[11px] text-umber">{f.label}</div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                        f.isEngineered
                          ? 'border-terracotta/40 text-terracotta bg-wash/50'
                          : 'border-rule text-umber bg-linen'
                      }`}
                    >
                      {f.isEngineered ? f.category : 'Raw'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular text-ink">
                    {f.meanAbsShap.toFixed(4)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-xs font-mono">
                    {f.direction === 'increases_risk' ? (
                      <span className="inline-flex items-center gap-0.5 text-terracotta">
                        <ArrowUpRight className="w-3.5 h-3.5" /> Higher → Risk ↑
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 text-sage">
                        <ArrowDownRight className="w-3.5 h-3.5" /> Higher → Risk ↓
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-umber leading-relaxed">{f.lever}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
