import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChevronDown, ChevronUp, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { AllData } from '../types';
import { SectionHeader } from './ParchmentUI';

interface EdaPageProps {
  data: AllData;
}

export const EdaPage: React.FC<EdaPageProps> = ({ data }) => {
  const { summary, eda } = data;
  const [showCatalog, setShowCatalog] = useState(true);

  return (
    <div className="space-y-8">
      <SectionHeader
        eyebrow="Exploratory Audit & Statistical Proof"
        title="Data Quality & Churn Drivers"
        subtitle="Preserving full billing history across 100,000 accounts while confirming four controllable retention pain points (all p < 1e-28)."
      />

      {/* Anomaly Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sheet-card p-4 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-terracotta shrink-0 mt-0.5" />
          <div>
            <div className="eyebrow">Negative eqpdays</div>
            <div className="text-2xl font-serif font-semibold text-ink tabular">
              {summary.anomalies.negativeEqpdays}
            </div>
            <div className="text-xs text-umber">Device swap glitches set to NaN (native HistGB handling).</div>
          </div>
        </div>
        <div className="sheet-card p-4 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-ochre shrink-0 mt-0.5" />
          <div>
            <div className="eyebrow">Negative rev_Mean</div>
            <div className="text-2xl font-serif font-semibold text-ink tabular">
              {summary.anomalies.negativeRevMean}
            </div>
            <div className="text-xs text-umber">Preserved as billing credits &amp; flagged via has_neg_billing.</div>
          </div>
        </div>
        <div className="sheet-card p-4 flex items-start gap-3">
          <CheckCircle2 className="w-4 h-4 text-sage shrink-0 mt-0.5" />
          <div>
            <div className="eyebrow">Negative totmrc_Mean</div>
            <div className="text-2xl font-serif font-semibold text-ink tabular">
              {summary.anomalies.negativeTotmrcMean}
            </div>
            <div className="text-xs text-umber">Zero rows dropped — full 100,000 cohort retained.</div>
          </div>
        </div>
      </div>

      {/* Dual-axis Revenue Concentration + Missingness */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="sheet-card p-5 sm:p-6 lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="eyebrow">ARPU Quintile Exposure</div>
              <h3 className="text-2xl font-medium text-ink">
                Top 20% Generate {eda.quintiles[4]?.revShare.toFixed(1)}% of Revenue
              </h3>
            </div>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-wash text-terracotta">
              Avg ${eda.quintiles[4]?.avgOvr.toFixed(0)}/mo overage
            </span>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={eda.quintiles} margin={{ top: 12, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis
                  dataKey="quintile"
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: 'var(--border-rule)' }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  unit="%"
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  unit="$"
                  tick={{ fill: 'var(--accent-terracotta)', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-sheet)',
                    borderColor: 'var(--border-rule)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontFamily: 'IBM Plex Mono',
                  }}
                />
                <Bar yAxisId="left" dataKey="revShare" name="Revenue Share (%)" radius={[4, 4, 0, 0]} maxBarSize={48}>
                  {eda.quintiles.map((_, i) => (
                    <Cell
                      key={i}
                      fill={i === 4 ? 'var(--accent-slate)' : i === 3 ? '#7B8A9E' : 'var(--border-rule)'}
                    />
                  ))}
                </Bar>
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="avgOvr"
                  name="Avg Overage Fee ($)"
                  stroke="var(--accent-terracotta)"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: 'var(--accent-terracotta)' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-umber font-mono">
            Highest-ARPU quintile carries disproportionate bill shock, creating acute risk in revenue-weighted churn.
          </p>
        </div>

        {/* Missingness Overview */}
        <div className="sheet-card p-5 sm:p-6 lg:col-span-5 space-y-3">
          <div>
            <div className="eyebrow">InfoBase Sparsity (&gt;5% Missing)</div>
            <h3 className="text-2xl font-medium text-ink">Missingness as a Signal</h3>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={summary.missingGt5}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 20, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                <XAxis
                  type="number"
                  unit="%"
                  domain={[0, 55]}
                  tick={{ fill: 'var(--chart-axis)', fontSize: 10, fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: 'var(--border-rule)' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="column"
                  width={98}
                  tick={{ fill: 'var(--chart-axis)', fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-sheet)',
                    borderColor: 'var(--border-rule)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontFamily: 'IBM Plex Mono',
                  }}
                />
                <Bar dataKey="missingPct" name="Missing %" fill="var(--accent-ochre)" radius={[0, 4, 4, 0]} maxBarSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-umber font-mono">
            Summarized into <code className="text-ink">demo_missing_cnt</code> (0–8) instead of blind median filling.
          </p>
        </div>
      </div>

      {/* Statistical Tests Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {eda.statTests.map((t) => (
          <div key={t.id} className="sheet-card p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="eyebrow">{t.test}</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-wash text-terracotta">
                p = {t.pValue}
              </span>
            </div>
            <div className="font-serif text-xl font-medium text-ink leading-tight">{t.label}</div>
            <div className="text-xs font-mono text-slatewater">{t.statistic}</div>
            <p className="text-xs text-umber leading-relaxed">{t.insight}</p>
          </div>
        ))}
      </div>

      {/* 3-Panel + Overage Driver Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Equipment Age */}
        <div className="sheet-card p-5 space-y-2">
          <div className="eyebrow">Driver A · Handset Lifecycle</div>
          <h3 className="text-2xl font-medium text-ink">Equipment Age vs Churn Rate</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={eda.eqpBins} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--chart-axis)', fontSize: 11, fontFamily: 'IBM Plex Mono' }} axisLine={{ stroke: 'var(--border-rule)' }} tickLine={false} />
                <YAxis domain={[0, 70]} unit="%" tick={{ fill: 'var(--chart-axis)', fontSize: 11, fontFamily: 'IBM Plex Mono' }} axisLine={false} tickLine={false} />
                <ReferenceLine y={eda.overallChurnPct} stroke="var(--ink-muted)" strokeDasharray="4 4" />
                <Tooltip contentStyle={{ backgroundColor: 'var(--bg-sheet)', borderColor: 'var(--border-rule)', borderRadius: '8px', fontSize: '12px', fontFamily: 'IBM Plex Mono' }} />
                <Bar dataKey="churnRate" name="Churn Rate (%)" radius={[4, 4, 0, 0]} maxBarSize={44}>
                  {eda.eqpBins.map((_, i) => (
                    <Cell key={i} fill={i >= 2 ? 'var(--accent-terracotta)' : 'var(--border-rule)'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Overage Share */}
        <div className="sheet-card p-5 space-y-2">
          <div className="eyebrow">Driver B · Bill Shock</div>
          <h3 className="text-2xl font-medium text-ink">Overage Share of Monthly Bill</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={eda.ovrChart} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--chart-axis)', fontSize: 11, fontFamily: 'IBM Plex Mono' }} axisLine={{ stroke: 'var(--border-rule)' }} tickLine={false} />
                <YAxis domain={[0, 70]} unit="%" tick={{ fill: 'var(--chart-axis)', fontSize: 11, fontFamily: 'IBM Plex Mono' }} axisLine={false} tickLine={false} />
                <ReferenceLine y={eda.overallChurnPct} stroke="var(--ink-muted)" strokeDasharray="4 4" />
                <Tooltip contentStyle={{ backgroundColor: 'var(--bg-sheet)', borderColor: 'var(--border-rule)', borderRadius: '8px', fontSize: '12px', fontFamily: 'IBM Plex Mono' }} />
                <Bar dataKey="churnRate" name="Churn Rate (%)" radius={[4, 4, 0, 0]} maxBarSize={44}>
                  {eda.ovrChart.map((_, i) => (
                    <Cell key={i} fill={i >= 3 ? 'var(--accent-terracotta)' : i >= 1 ? 'var(--accent-ochre)' : 'var(--border-rule)'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* ASL Flag */}
        <div className="sheet-card p-5 space-y-2">
          <div className="eyebrow">Driver C · Spending Guardrail (-10.0 pp)</div>
          <h3 className="text-2xl font-medium text-ink">Account Spending Limit (asl_flag)</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={eda.aslChart} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--chart-axis)', fontSize: 11, fontFamily: 'IBM Plex Mono' }} axisLine={{ stroke: 'var(--border-rule)' }} tickLine={false} />
                <YAxis domain={[0, 65]} unit="%" tick={{ fill: 'var(--chart-axis)', fontSize: 11, fontFamily: 'IBM Plex Mono' }} axisLine={false} tickLine={false} />
                <ReferenceLine y={eda.overallChurnPct} stroke="var(--ink-muted)" strokeDasharray="4 4" />
                <Tooltip contentStyle={{ backgroundColor: 'var(--bg-sheet)', borderColor: 'var(--border-rule)', borderRadius: '8px', fontSize: '12px', fontFamily: 'IBM Plex Mono' }} />
                <Bar dataKey="churnRate" name="Churn Rate (%)" radius={[4, 4, 0, 0]} maxBarSize={72}>
                  {eda.aslChart.map((item, i) => (
                    <Cell key={i} fill={item.key === 'Y' ? 'var(--accent-sage)' : 'var(--accent-terracotta)'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Household Contagion */}
        <div className="sheet-card p-5 space-y-2">
          <div className="eyebrow">Driver D · Household Contagion (+7.5 pp)</div>
          <h3 className="text-2xl font-medium text-ink">Inactive Line in Household</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={eda.hhChart} margin={{ top: 10, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--chart-axis)', fontSize: 11, fontFamily: 'IBM Plex Mono' }} axisLine={{ stroke: 'var(--border-rule)' }} tickLine={false} />
                <YAxis domain={[0, 65]} unit="%" tick={{ fill: 'var(--chart-axis)', fontSize: 11, fontFamily: 'IBM Plex Mono' }} axisLine={false} tickLine={false} />
                <ReferenceLine y={eda.overallChurnPct} stroke="var(--ink-muted)" strokeDasharray="4 4" />
                <Tooltip contentStyle={{ backgroundColor: 'var(--bg-sheet)', borderColor: 'var(--border-rule)', borderRadius: '8px', fontSize: '12px', fontFamily: 'IBM Plex Mono' }} />
                <Bar dataKey="churnRate" name="Churn Rate (%)" radius={[4, 4, 0, 0]} maxBarSize={72}>
                  {eda.hhChart.map((item, i) => (
                    <Cell key={i} fill={item.key === 0 ? 'var(--accent-slate)' : 'var(--accent-terracotta)'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Expandable Engineered Feature Catalog */}
      <div className="sheet-card overflow-hidden">
        <button
          onClick={() => setShowCatalog((v) => !v)}
          className="w-full px-5 sm:px-6 py-4 flex items-center justify-between text-left hover:bg-wash/40 transition"
        >
          <div>
            <div className="eyebrow">Feature Engineering Registry</div>
            <h3 className="text-2xl font-medium text-ink">
              {summary.engineeredCatalog.length} Domain-Engineered Features
            </h3>
          </div>
          {showCatalog ? <ChevronUp className="w-5 h-5 text-umber" /> : <ChevronDown className="w-5 h-5 text-umber" />}
        </button>

        {showCatalog && (
          <div className="px-5 sm:px-6 pb-5 pt-2 border-t border-rule/70 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {summary.engineeredCatalog.map((f) => (
              <div key={f.name} className="rounded-lg border border-rule/80 bg-linen/60 p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <code className="text-xs font-mono font-medium text-ink">{f.name}</code>
                  <span className="text-[10px] font-mono text-ochre whitespace-nowrap">{f.group}</span>
                </div>
                <p className="text-xs text-umber leading-snug">{f.description}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
