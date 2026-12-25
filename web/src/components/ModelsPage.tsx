import React, { useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award } from 'lucide-react';
import { AllData } from '../types';
import { SectionHeader } from './ParchmentUI';

interface ModelsPageProps {
  data: AllData;
}

export const ModelsPage: React.FC<ModelsPageProps> = ({ data }) => {
  const { models } = data;
  const [chartMode, setChartMode] = useState<'lift' | 'capture'>('lift');
  const [topPct, setTopPct] = useState(20);

  // Merge ROC points for multi-line chart
  const rocData = useMemo(() => {
    const names = Object.keys(models.rocCurves);
    const len = models.rocCurves[names[0]]?.length || 0;
    const rows = [];
    for (let i = 0; i < len; i++) {
      const base = models.rocCurves[names[0]][i];
      const row: Record<string, number> = { fpr: base.fpr, random: base.fpr };
      for (const n of names) {
        row[n] = models.rocCurves[n][i].tpr;
      }
      rows.push(row);
    }
    return rows;
  }, [models.rocCurves]);

  const activeDecileIdx = Math.max(1, Math.min(10, Math.round(topPct / 10)));
  const selectedDecile = models.deciles[activeDecileIdx - 1];

  return (
    <div className="space-y-8">
      <SectionHeader
        eyebrow="Held-Out Evaluation · n = 20,000"
        title="Model Benchmark & Decile Lift"
        subtitle="Comparing linear, bagging, and histogram gradient boosting under identical stratified 80/20 splits and strict fold-only preprocessing."
        action={
          <div className="sheet-card px-3.5 py-2 flex items-center gap-2 text-xs font-mono">
            <Award className="w-4 h-4 text-ochre" />
            <span className="text-umber">3-Fold CV:</span>
            <span className="text-ink font-medium tabular">
              {models.cv.mean.toFixed(4)} ± {models.cv.std.toFixed(4)}
            </span>
          </div>
        }
      />

      {/* Comparison Table */}
      <div className="sheet-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-rule bg-wash/45">
                {['Model', 'ROC-AUC', 'PR-AUC', 'F1-Score', 'Accuracy', 'Brier', 'Top-10% Lift', 'Top-20% Capture'].map(
                  (h, i) => (
                    <th
                      key={h}
                      className={`px-4 py-3 text-[11px] font-mono uppercase tracking-wider text-umber whitespace-nowrap ${
                        i === 0 ? '' : 'text-right'
                      }`}
                    >
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-rule/70 text-sm">
              {models.comparison.map((row) => {
                const isWinner = row.model === models.winner;
                return (
                  <tr
                    key={row.model}
                    className={isWinner ? 'bg-wash/30' : 'hover:bg-wash/20 transition'}
                  >
                    <td className="px-4 py-3.5 font-medium text-ink whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span>{row.model}</span>
                        {isWinner && (
                          <span className="stamp-seal px-1.5 py-0.5 text-[9px] rounded-sm">WINNER</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular text-ink font-semibold">
                      {row.rocAuc.toFixed(4)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular text-umber">{row.prAuc.toFixed(4)}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular text-umber">{row.f1.toFixed(4)}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular text-umber">{row.accuracy.toFixed(4)}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular text-umber">{row.brier.toFixed(4)}</td>
                    <td className="px-4 py-3.5 text-right font-mono tabular text-terracotta font-medium">
                      {row.top10Lift.toFixed(2)}×
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular text-sage font-medium">
                      {(row.top20Capture * 100).toFixed(1)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ROC + Decile Lift Side-by-Side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Panel A: ROC Curve */}
        <div className="sheet-card p-5 sm:p-6 space-y-3">
          <div>
            <div className="eyebrow">Panel A · Discrimination Curve</div>
            <h3 className="text-2xl font-medium text-ink">ROC Curve Comparison</h3>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rocData} margin={{ top: 10, right: 12, left: -16, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis
                  dataKey="fpr"
                  type="number"
                  domain={[0, 1]}
                  tickFormatter={(v) => v.toFixed(1)}
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: 'var(--border-rule)' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 1]}
                  tickFormatter={(v) => v.toFixed(1)}
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v: number) => v.toFixed(3)}
                  labelFormatter={(l) => `FPR: ${Number(l).toFixed(3)}`}
                  contentStyle={{
                    backgroundColor: 'var(--bg-sheet)',
                    borderColor: 'var(--border-rule)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontFamily: 'IBM Plex Mono',
                  }}
                />
                <Line dataKey="random" name="Random (0.500)" stroke="var(--ink-muted)" strokeDasharray="5 5" dot={false} strokeWidth={1.2} />
                <Line dataKey="Logistic Regression" stroke="#9E9382" dot={false} strokeWidth={2} />
                <Line dataKey="Random Forest" stroke="var(--accent-sage)" dot={false} strokeWidth={2.2} />
                <Line dataKey="HistGradientBoosting" stroke="var(--accent-slate)" dot={false} strokeWidth={2.8} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap gap-3 text-xs font-mono text-umber pt-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 inline-block" style={{ background: 'var(--accent-slate)' }} /> HistGB
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 inline-block" style={{ background: 'var(--accent-sage)' }} /> Random Forest
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 inline-block bg-[#9E9382]" /> Logistic Reg
            </span>
          </div>
        </div>

        {/* Panel B: Decile Lift & Capture */}
        <div className="sheet-card p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="eyebrow">Panel B · Targeting Efficiency</div>
              <h3 className="text-2xl font-medium text-ink">
                {chartMode === 'lift' ? 'Decile Lift vs Random' : 'Cumulative Churn Capture'}
              </h3>
            </div>
            <div className="inline-flex rounded-md border border-rule bg-linen p-0.5 text-xs font-mono">
              <button
                onClick={() => setChartMode('lift')}
                className={`px-2.5 py-1 rounded ${chartMode === 'lift' ? 'bg-sheet text-ink shadow-sm' : 'text-umber'}`}
              >
                Lift
              </button>
              <button
                onClick={() => setChartMode('capture')}
                className={`px-2.5 py-1 rounded ${chartMode === 'capture' ? 'bg-sheet text-ink shadow-sm' : 'text-umber'}`}
              >
                Gain %
              </button>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={models.deciles} margin={{ top: 10, right: 10, left: -14, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis
                  dataKey="decile"
                  tickFormatter={(v) => `D${v}`}
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: 'var(--border-rule)' }}
                  tickLine={false}
                />
                <YAxis
                  domain={chartMode === 'lift' ? [0, 1.85] : [0, 100]}
                  unit={chartMode === 'lift' ? '×' : '%'}
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                {chartMode === 'lift' && (
                  <ReferenceLine y={1.0} stroke="var(--ink-muted)" strokeDasharray="4 4" />
                )}
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-sheet)',
                    borderColor: 'var(--border-rule)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontFamily: 'IBM Plex Mono',
                  }}
                />
                {chartMode === 'lift' ? (
                  <Bar dataKey="lift" name="Churn Lift (x)" radius={[4, 4, 0, 0]} maxBarSize={36}>
                    {models.deciles.map((d) => (
                      <Cell
                        key={d.decile}
                        fill={
                          d.decile <= activeDecileIdx
                            ? d.decile <= 2
                              ? 'var(--accent-terracotta)'
                              : 'var(--accent-slate)'
                            : 'var(--border-rule)'
                        }
                      />
                    ))}
                  </Bar>
                ) : (
                  <Line
                    type="monotone"
                    dataKey="cumCapture"
                    name="Cumulative Capture (%)"
                    stroke="var(--accent-sage)"
                    strokeWidth={2.6}
                    dot={{ r: 4, fill: 'var(--accent-sage)' }}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* Interactive Outreach Depth Slider */}
          <div className="pt-2 border-t border-rule/70 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="text-umber">Outreach Depth: Top {activeDecileIdx * 10}% (D1–D{activeDecileIdx})</span>
              <span className="text-ink tabular">
                Captures <strong className="text-terracotta">{selectedDecile?.cumCapture.toFixed(1)}%</strong> of churners · Lift{' '}
                <strong className="text-slatewater">{selectedDecile?.lift.toFixed(2)}×</strong>
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={10}
              value={activeDecileIdx * 10}
              onChange={(e) => setTopPct(Number(e.target.value))}
              className="parchment-slider terracotta w-full"
            />
          </div>
        </div>
      </div>

      {/* Decile Table */}
      <div className="sheet-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-rule flex items-center justify-between">
          <div className="eyebrow">Exact Decile Lift Breakdown (D1 = Highest Predicted Risk)</div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="bg-wash/40 border-b border-rule text-umber">
                <th className="px-4 py-2.5">Decile</th>
                <th className="px-4 py-2.5 text-right">Accounts</th>
                <th className="px-4 py-2.5 text-right">Score Range</th>
                <th className="px-4 py-2.5 text-right">Sample Churn</th>
                <th className="px-4 py-2.5 text-right">Lift vs Avg</th>
                <th className="px-4 py-2.5 text-right">Cum. Capture</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule/60">
              {models.deciles.map((d) => (
                <tr key={d.decile} className={d.decile <= activeDecileIdx ? 'bg-wash/25' : ''}>
                  <td className="px-4 py-2 font-medium text-ink">Decile {d.decile}</td>
                  <td className="px-4 py-2 text-right tabular text-umber">{d.customers.toLocaleString()}</td>
                  <td className="px-4 py-2 text-right tabular text-umber">
                    {d.minProb.toFixed(3)}–{d.maxProb.toFixed(3)}
                  </td>
                  <td className="px-4 py-2 text-right tabular text-ink">{d.churnRate.toFixed(2)}%</td>
                  <td className="px-4 py-2 text-right tabular text-terracotta">{d.lift.toFixed(4)}×</td>
                  <td className="px-4 py-2 text-right tabular text-sage">{d.cumCapture.toFixed(2)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
