import React from 'react';
import { ArrowRight, BookOpen, Database, Layers, LineChart, ShieldCheck, Sparkles } from 'lucide-react';
import { AllData } from '../types';
import { fmtUsd, PLAY_META } from '../lib/analytics';
import { KpiCard } from './ParchmentUI';
import { TabId } from './Navbar';

interface OverviewPageProps {
  data: AllData;
  onNavigate: (tab: TabId) => void;
}

const PIPELINE_STEPS = [
  { icon: Database, label: '01 · Ingest', detail: '100k × 100 raw cols' },
  { icon: Layers, label: '02 · Engineer', detail: '15 domain features' },
  { icon: LineChart, label: '03 · Model', detail: 'HistGradientBoosting' },
  { icon: Sparkles, label: '04 · Explain', detail: 'SHAP TreeExplainer' },
  { icon: ShieldCheck, label: '05 · Recalibrate', detail: '49.6% → 1.50%/mo' },
  { icon: BookOpen, label: '06 · CFO ROI', detail: '4 plays · 3 scenarios' },
];

export const OverviewPage: React.FC<OverviewPageProps> = ({ data, onNavigate }) => {
  const { summary, targeting } = data;
  const h = summary.headline;

  return (
    <div className="space-y-8">
      {/* Sketchbook Hero Spread */}
      <section className="sheet-card overflow-hidden relative">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left "page" */}
          <div className="lg:col-span-7 p-6 sm:p-10 space-y-5 lg:border-r border-rule/80">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="eyebrow">GCI World 2026 · Final Assignment</span>
              <span className="stamp-seal px-2 py-0.5 text-[10px] rounded-sm">100K BASE</span>
            </div>

            <h1 className="text-4xl sm:text-5xl font-medium text-ink leading-[1.06]">
              From raw call records to{' '}
              <span className="italic text-terracotta">profitable</span> retention targeting.
            </h1>

            <p className="text-sm sm:text-base text-umber leading-relaxed max-w-xl">
              An end-to-end churn prediction and retention studio trained on{' '}
              <strong className="text-ink font-medium">{summary.rows.toLocaleString()}</strong> telecom accounts.
              Combines histogram gradient boosting, exact SHAP attribution, Saerens prior-odds recalibration, and
              CFO-grade unit economics with false-positive offer leakage.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={() => onNavigate('targeting')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md text-sm font-mono bg-slatewater text-sheet hover:opacity-90 transition shadow-sheet-sm"
              >
                Explore ROI Matrix
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => onNavigate('simulator')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md text-sm font-mono border border-ochre/70 bg-sheet text-ink hover:bg-wash transition"
              >
                Open Live Simulator
              </button>
            </div>
          </div>

          {/* Right "page" — Magnifying lens editorial highlight */}
          <div className="lg:col-span-5 bg-wash/35 p-6 sm:p-8 flex flex-col justify-center gap-5 border-t lg:border-t-0 border-rule/80">
            <div className="brass-ring rounded-2xl bg-sheet p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-rule/70 pb-3">
                <span className="eyebrow">Base Case Projection</span>
                <span className="text-xs font-mono text-sage">20% Save Rate</span>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-mono text-umber">Year-1 Net Profit</div>
                  <div className="text-3xl font-serif font-semibold text-slatewater tabular mt-0.5">
                    {fmtUsd(h.baseYr1Net, true)}
                  </div>
                  <div className="text-xs font-mono text-umber mt-0.5">
                    {h.baseYr1Roi.toFixed(1)}% ROI incl. $150k build
                  </div>
                </div>
                <div>
                  <div className="text-xs font-mono text-umber">Year-2+ Steady State</div>
                  <div className="text-3xl font-serif font-semibold text-sage tabular mt-0.5">
                    {fmtUsd(h.baseYr2Net, true)}
                  </div>
                  <div className="text-xs font-mono text-umber mt-0.5">
                    {h.baseYr2Roi.toFixed(1)}% ROI ($30k maint.)
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-rule/70 flex items-center justify-between text-xs font-mono text-umber">
                <span>12-mo GM LTV / save</span>
                <span className="text-ink font-medium tabular">${h.ltvSaved.toFixed(2)}</span>
              </div>
            </div>

            <div className="flex items-center justify-between px-1 text-[11px] font-mono text-umber">
              <span>{summary.rawCols} raw → {summary.engineeredCols} engineered cols</span>
              <span className="italic font-serif text-sm text-umber/90">Client + Record Merge</span>
            </div>
          </div>
        </div>
      </section>

      {/* 5 Headline KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <KpiCard
          label="Subscribers"
          value={summary.rows.toLocaleString()}
          sub={`${(summary.churnRate * 100).toFixed(2)}% sample churn`}
          accent="ink"
        />
        <KpiCard
          label="HistGB ROC-AUC"
          value={h.rocAuc.toFixed(4)}
          sub={`CV ${h.cvMean.toFixed(4)} ± ${h.cvStd.toFixed(4)}`}
          accent="slate"
        />
        <KpiCard
          label="Priority Targets"
          value={h.targetSubs100k.toLocaleString()}
          sub={`${h.targetSharePct.toFixed(1)}% of 100k base`}
          accent="terracotta"
          highlight
        />
        <KpiCard
          label="Target Avg ARPU"
          value={`$${h.avgArpuTarget.toFixed(2)}`}
          sub={`vs $${h.avgArpuAll.toFixed(2)} overall`}
          accent="ochre"
        />
        <KpiCard
          label="Risk Lift vs Base"
          value={`${h.riskLiftVsBase.toFixed(2)}×`}
          sub={`${h.avgPRealPct.toFixed(2)}%/mo recalibrated`}
          accent="sage"
        />
      </section>

      {/* Pipeline Strip */}
      <section className="sheet-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="eyebrow">Methodology Flow</div>
          <span className="text-xs font-mono text-umber">Stratified 80/20 split · Random seed 42</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {PIPELINE_STEPS.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.label}
                className="rounded-lg border border-rule/80 bg-linen/70 p-3 flex flex-col gap-1.5"
              >
                <Icon className="w-4 h-4 text-ochre" />
                <div className="text-xs font-mono font-medium text-ink">{s.label}</div>
                <div className="text-[11px] text-umber leading-snug">{s.detail}</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4 Retention Playbooks Preview */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="eyebrow">Mutually Exclusive Action Rules</div>
            <h2 className="text-3xl font-medium text-ink">Four Retention Playbooks</h2>
          </div>
          <button
            onClick={() => onNavigate('targeting')}
            className="text-xs font-mono text-slatewater hover:underline inline-flex items-center gap-1"
          >
            Adjust thresholds <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {targeting.playsDefault.map((play) => {
            const meta = PLAY_META[play.id];
            return (
              <div
                key={play.id}
                className="sheet-card p-5 flex flex-col gap-3 border-l-4"
                style={{ borderLeftColor: meta.colorVar }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="eyebrow">Play {play.id} · {play.rule}</div>
                    <h3 className="text-2xl font-medium text-ink mt-0.5">{play.name}</h3>
                  </div>
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-wash text-ink tabular shrink-0">
                    {play.sharePct.toFixed(1)}%
                  </span>
                </div>
                <p className="text-sm text-umber leading-relaxed">{play.offer}</p>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-rule/70 text-xs font-mono">
                  <div>
                    <div className="text-umber">Subs / 100k</div>
                    <div className="text-ink font-medium tabular mt-0.5">{play.subscribers.toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-umber">Avg ARPU</div>
                    <div className="text-ink font-medium tabular mt-0.5">${play.avgArpu.toFixed(2)}</div>
                  </div>
                  <div>
                    <div className="text-umber">Sample Churn</div>
                    <div className="text-terracotta font-medium tabular mt-0.5">{play.sampleChurnPct.toFixed(1)}%</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
