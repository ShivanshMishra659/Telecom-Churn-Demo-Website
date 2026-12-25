import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { Download, RotateCcw } from 'lucide-react';
import { AllData } from '../types';
import {
  computeDynamicPlays,
  computeRoi,
  fmtUsd,
  percentile,
  PLAY_META,
  recalibrateProb,
} from '../lib/analytics';
import { KpiCard, SectionHeader } from './ParchmentUI';

interface TargetingRoiPageProps {
  data: AllData;
}

const PRESETS = {
  Conservative: { saveRate: 0.15, incentiveCost: 140, fpMult: 1.8 },
  'Base Case': { saveRate: 0.2, incentiveCost: 120, fpMult: 1.5 },
  Optimistic: { saveRate: 0.25, incentiveCost: 100, fpMult: 1.3 },
} as const;

export const TargetingRoiPage: React.FC<TargetingRoiPageProps> = ({ data }) => {
  const { targeting } = data;
  const d = targeting.defaults;

  const [arpuPct, setArpuPct] = useState(60);
  const [riskPct, setRiskPct] = useState(80);
  const [piRealPct, setPiRealPct] = useState(targeting.piRealDefault * 100);

  const [saveRatePct, setSaveRatePct] = useState(20);
  const [incentiveCost, setIncentiveCost] = useState(120);
  const [fpMult, setFpMult] = useState(1.5);
  const [grossMarginPct, setGrossMarginPct] = useState(Math.round(d.grossMargin * 100));
  const [retainedMonths, setRetainedMonths] = useState(d.retainedMonths);
  const [fixedBuildYr1, setFixedBuildYr1] = useState(d.fixedBuildYr1);
  const [wavesPerYear, setWavesPerYear] = useState(d.wavesPerYear);
  const [activePreset, setActivePreset] = useState<string>('Base Case');

  const piReal = piRealPct / 100;

  // Dynamic quadrant recomputation over the 3,000 real test accounts
  const matrix = useMemo(() => {
    const revs = targeting.sample.map((s) => s.rev);
    const probs = targeting.sample.map((s) => s.pSample);
    const arpuCut = percentile(revs, arpuPct);
    const riskCut = percentile(probs, riskPct);
    const riskRealCut = recalibrateProb(riskCut, targeting.p0, piReal) * 100;

    const scale = targeting.totalAccounts / targeting.sample.length;
    const priority = [];
    const standardDots: { x: number; y: number; id: number }[] = [];
    const priorityDots: { x: number; y: number; id: number; play: number }[] = [];

    for (const s of targeting.sample) {
      const pReal = recalibrateProb(s.pSample, targeting.p0, piReal);
      const isPrio = s.rev >= arpuCut && s.pSample >= riskCut;
      const dot = { x: Number((pReal * 100).toFixed(2)), y: Math.min(250, s.rev), id: s.id };
      if (isPrio) {
        priority.push({ ...s, pReal });
        priorityDots.push({ ...dot, play: s.play });
      } else {
        standardDots.push(dot);
      }
    }

    const nTarget100k = Math.round(priority.length * scale);
    const avgArpu = priority.length
      ? priority.reduce((acc, a) => acc + a.rev, 0) / priority.length
      : 0;
    const avgPReal = priority.length
      ? priority.reduce((acc, a) => acc + a.pReal, 0) / priority.length
      : 0;
    const expChurnersYr = nTarget100k * avgPReal * 12;
    const plays = computeDynamicPlays(priority, scale);

    return {
      arpuCut,
      riskCut,
      riskRealCut,
      nTarget100k,
      targetSharePct: (priority.length / targeting.sample.length) * 100,
      avgArpu,
      avgPReal,
      expChurnersYr,
      plays,
      standardDots: standardDots.slice(0, 1400),
      priorityDots,
    };
  }, [targeting, arpuPct, riskPct, piReal]);

  const customRoi = useMemo(
    () =>
      computeRoi({
        nTarget100k: matrix.nTarget100k,
        avgArpu: matrix.avgArpu,
        expChurnersYr: matrix.expChurnersYr,
        saveRate: saveRatePct / 100,
        incentiveCost,
        fpMult,
        grossMargin: grossMarginPct / 100,
        retainedMonths,
        fixedBuildYr1,
        fixedMaintYr2: d.fixedMaintYr2,
        outreachCost: d.outreachCost,
        wavesPerYear,
      }),
    [matrix, saveRatePct, incentiveCost, fpMult, grossMarginPct, retainedMonths, fixedBuildYr1, wavesPerYear, d]
  );

  // 3-scenario comparison using current quadrant & unit economics
  const scenarioBars = useMemo(
    () =>
      (Object.entries(PRESETS) as [string, { saveRate: number; incentiveCost: number; fpMult: number }][]).map(
        ([name, cfg]) => {
          const r = computeRoi({
            nTarget100k: matrix.nTarget100k,
            avgArpu: matrix.avgArpu,
            expChurnersYr: matrix.expChurnersYr,
            saveRate: cfg.saveRate,
            incentiveCost: cfg.incentiveCost,
            fpMult: cfg.fpMult,
            grossMargin: grossMarginPct / 100,
            retainedMonths,
            fixedBuildYr1,
            fixedMaintYr2: d.fixedMaintYr2,
            outreachCost: d.outreachCost,
            wavesPerYear,
          });
          return {
            scenario: `${name} (${Math.round(cfg.saveRate * 100)}%)`,
            yr1K: Math.round(r.yr1Net / 1000),
            yr2K: Math.round(r.yr2Net / 1000),
            yr1Roi: r.yr1Roi,
            yr2Roi: r.yr2Roi,
          };
        }
      ),
    [matrix, grossMarginPct, retainedMonths, fixedBuildYr1, wavesPerYear, d]
  );

  const applyPreset = (name: keyof typeof PRESETS) => {
    const p = PRESETS[name];
    setActivePreset(name);
    setSaveRatePct(Math.round(p.saveRate * 100));
    setIncentiveCost(p.incentiveCost);
    setFpMult(p.fpMult);
  };

  const resetAll = () => {
    setArpuPct(60);
    setRiskPct(80);
    setPiRealPct(targeting.piRealDefault * 100);
    setGrossMarginPct(Math.round(d.grossMargin * 100));
    setRetainedMonths(d.retainedMonths);
    setFixedBuildYr1(d.fixedBuildYr1);
    setWavesPerYear(d.wavesPerYear);
    applyPreset('Base Case');
  };

  const exportScenarioCsv = () => {
    const lines = [
      'metric,value',
      `arpu_percentile_cutoff,${arpuPct}`,
      `arpu_dollar_cutoff,${matrix.arpuCut.toFixed(2)}`,
      `risk_percentile_cutoff,${riskPct}`,
      `risk_score_cutoff,${matrix.riskCut.toFixed(4)}`,
      `recalibrated_base_churn_pct,${piRealPct.toFixed(2)}`,
      `priority_targets_100k,${matrix.nTarget100k}`,
      `avg_arpu_target,${matrix.avgArpu.toFixed(2)}`,
      `expected_annual_churners,${Math.round(matrix.expChurnersYr)}`,
      `save_rate_pct,${saveRatePct}`,
      `incentive_cost_usd,${incentiveCost}`,
      `fp_multiplier,${fpMult}`,
      `ltv_saved_usd,${customRoi.ltvSaved.toFixed(2)}`,
      `saved_lines_yr,${Math.round(customRoi.savedLines)}`,
      `gross_margin_saved_usd,${Math.round(customRoi.grossSaved)}`,
      `yr1_cost_usd,${Math.round(customRoi.yr1Cost)}`,
      `yr1_net_usd,${Math.round(customRoi.yr1Net)}`,
      `yr1_roi_pct,${customRoi.yr1Roi.toFixed(1)}`,
      `yr2_net_usd,${Math.round(customRoi.yr2Net)}`,
      `yr2_roi_pct,${customRoi.yr2Roi.toFixed(1)}`,
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'telecom-churn-roi-scenario.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxX = Math.max(8, Math.ceil(matrix.riskRealCut * 2.6));

  return (
    <div className="space-y-8">
      <SectionHeader
        eyebrow="Saerens (2002) Recalibration & CFO Unit Economics"
        title="Priority Matrix & ROI Simulator"
        subtitle="Tune ARPU/risk thresholds, real-world monthly churn prior (π_real), and offer economics to watch targeting volume, 4 retention plays, and net profit update live."
        action={
          <div className="flex items-center gap-2">
            <button
              onClick={resetAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-rule bg-sheet text-xs font-mono text-umber hover:text-ink transition"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
            <button
              onClick={exportScenarioCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slatewater text-sheet text-xs font-mono hover:opacity-90 transition"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
        }
      />

      {/* Live KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard
          label="Priority Targets"
          value={matrix.nTarget100k.toLocaleString()}
          sub={`${matrix.targetSharePct.toFixed(1)}% of 100k base`}
          accent="terracotta"
        />
        <KpiCard
          label="Avg Target ARPU"
          value={`$${matrix.avgArpu.toFixed(2)}`}
          sub={`LTV saved: $${customRoi.ltvSaved.toFixed(0)}`}
          accent="ochre"
        />
        <KpiCard
          label="Saved Lines / Yr"
          value={Math.round(customRoi.savedLines).toLocaleString()}
          sub={`of ${Math.round(matrix.expChurnersYr).toLocaleString()} expected`}
          accent="ink"
        />
        <KpiCard
          label="Year-1 Net Profit"
          value={fmtUsd(customRoi.yr1Net, true)}
          sub={`ROI: ${customRoi.yr1Roi.toFixed(1)}%`}
          accent={customRoi.yr1Net >= 0 ? 'slate' : 'terracotta'}
        />
        <KpiCard
          label="Year-2+ Steady"
          value={fmtUsd(customRoi.yr2Net, true)}
          sub={`ROI: ${customRoi.yr2Roi.toFixed(1)}%`}
          accent={customRoi.yr2Net >= 0 ? 'sage' : 'terracotta'}
          highlight
        />
      </div>

      {/* 2x2 Matrix + Scenario Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 2x2 Risk-Value Scatter */}
        <div className="sheet-card p-5 sm:p-6 lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="eyebrow">Panel A · 2×2 Targeting Quadrant</div>
              <h3 className="text-2xl font-medium text-ink">
                Recalibrated Risk vs ARPU ({matrix.nTarget100k.toLocaleString()} Targets)
              </h3>
            </div>
            <span className="text-xs font-mono text-umber">
              ARPU ≥ ${matrix.arpuCut.toFixed(0)} · Score ≥ {matrix.riskCut.toFixed(3)}
            </span>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 12, left: -8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis
                  type="number"
                  dataKey="x"
                  name="Monthly Churn Risk"
                  unit="%"
                  domain={[0, maxX]}
                  tick={{ fill: 'var(--chart-axis)', fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: 'var(--border-rule)' }}
                  tickLine={false}
                />
                <YAxis
                  type="number"
                  dataKey="y"
                  name="ARPU"
                  unit="$"
                  domain={[0, 260]}
                  tick={{ fill: 'var(--chart-axis)', fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <ZAxis range={[16, 16]} />
                <ReferenceLine y={matrix.arpuCut} stroke="var(--accent-slate)" strokeDasharray="5 4" strokeWidth={1.4} />
                <ReferenceLine x={matrix.riskRealCut} stroke="var(--accent-slate)" strokeDasharray="5 4" strokeWidth={1.4} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  formatter={(v: number, n: string) => (n === 'ARPU' ? `$${v.toFixed(2)}` : `${v.toFixed(2)}%`)}
                  contentStyle={{
                    backgroundColor: 'var(--bg-sheet)',
                    borderColor: 'var(--border-rule)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontFamily: 'IBM Plex Mono',
                  }}
                />
                <Scatter name="Standard Base" data={matrix.standardDots} fill="#B8AA96" fillOpacity={0.35} />
                <Scatter name="Priority Quadrant" data={matrix.priorityDots} fill="var(--accent-terracotta)" fillOpacity={0.68} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>

          {/* Matrix Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-rule/70 text-xs font-mono">
            <label className="space-y-1.5">
              <div className="flex justify-between text-umber">
                <span>ARPU Cutoff</span>
                <span className="text-ink tabular">{arpuPct}th pct</span>
              </div>
              <input
                type="range"
                min={30}
                max={90}
                step={5}
                value={arpuPct}
                onChange={(e) => setArpuPct(Number(e.target.value))}
                className="parchment-slider slatewater w-full"
              />
            </label>
            <label className="space-y-1.5">
              <div className="flex justify-between text-umber">
                <span>Risk Cutoff</span>
                <span className="text-ink tabular">{riskPct}th pct</span>
              </div>
              <input
                type="range"
                min={50}
                max={95}
                step={5}
                value={riskPct}
                onChange={(e) => setRiskPct(Number(e.target.value))}
                className="parchment-slider terracotta w-full"
              />
            </label>
            <label className="space-y-1.5">
              <div className="flex justify-between text-umber">
                <span>Base Churn (π)</span>
                <span className="text-ink tabular">{piRealPct.toFixed(2)}%/mo</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={4.0}
                step={0.1}
                value={piRealPct}
                onChange={(e) => setPiRealPct(Number(e.target.value))}
                className="parchment-slider sage w-full"
              />
            </label>
          </div>
        </div>

        {/* 3-Scenario Net Profit Bar */}
        <div className="sheet-card p-5 sm:p-6 lg:col-span-5 space-y-4">
          <div>
            <div className="eyebrow">Panel B · Scenario Comparison</div>
            <h3 className="text-2xl font-medium text-ink">Net Annual Impact ($k / 100k)</h3>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={scenarioBars} margin={{ top: 10, right: 8, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis
                  dataKey="scenario"
                  tick={{ fill: 'var(--chart-axis)', fontSize: 10, fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: 'var(--border-rule)' }}
                  tickLine={false}
                />
                <YAxis
                  unit="k"
                  tickFormatter={(v) => `$${v}`}
                  tick={{ fill: 'var(--chart-axis)', fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceLine y={0} stroke="var(--ink-muted)" />
                <Tooltip
                  formatter={(v: number) => `$${v}k`}
                  contentStyle={{
                    backgroundColor: 'var(--bg-sheet)',
                    borderColor: 'var(--border-rule)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontFamily: 'IBM Plex Mono',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', fontFamily: 'IBM Plex Mono' }} />
                <Bar dataKey="yr1K" name="Year-1 Net" fill="var(--accent-slate)" radius={[4, 4, 0, 0]} maxBarSize={32} />
                <Bar dataKey="yr2K" name="Year-2+ Net" fill="var(--accent-sage)" radius={[4, 4, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="pt-2 border-t border-rule/70 text-xs font-mono space-y-1 text-umber">
            <div className="flex justify-between">
              <span>Year-1 Breakeven Save Rate</span>
              <span className="text-ink tabular">
                {customRoi.breakevenYr1 !== null ? `${customRoi.breakevenYr1.toFixed(1)}%` : 'N/A'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Year-2+ Breakeven Save Rate</span>
              <span className="text-sage tabular font-medium">
                {customRoi.breakevenYr2 !== null ? `${customRoi.breakevenYr2.toFixed(1)}%` : 'N/A'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Custom CFO Economics Control Deck */}
      <div className="sheet-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule/80 pb-4">
          <div>
            <div className="eyebrow">Custom Unit Economics Lab</div>
            <h3 className="text-2xl font-medium text-ink">Stress-Test Offer Leakage &amp; Build Cost</h3>
          </div>
          <div className="inline-flex rounded-md border border-rule bg-linen p-0.5 text-xs font-mono">
            {(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((name) => (
              <button
                key={name}
                onClick={() => applyPreset(name)}
                className={`px-3 py-1 rounded transition ${
                  activePreset === name ? 'bg-slatewater text-sheet' : 'text-umber hover:text-ink'
                }`}
              >
                {name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 text-xs font-mono">
          <label className="space-y-1.5">
            <div className="flex justify-between text-umber">
              <span>Save Rate</span>
              <span className="text-ink tabular">{saveRatePct}%</span>
            </div>
            <input type="range" min={5} max={40} step={1} value={saveRatePct}
              onChange={(e) => { setActivePreset('Custom'); setSaveRatePct(Number(e.target.value)); }}
              className="parchment-slider sage w-full" />
          </label>
          <label className="space-y-1.5">
            <div className="flex justify-between text-umber">
              <span>Incentive / Redemption</span>
              <span className="text-ink tabular">${incentiveCost}</span>
            </div>
            <input type="range" min={40} max={240} step={10} value={incentiveCost}
              onChange={(e) => { setActivePreset('Custom'); setIncentiveCost(Number(e.target.value)); }}
              className="parchment-slider terracotta w-full" />
          </label>
          <label className="space-y-1.5">
            <div className="flex justify-between text-umber">
              <span>FP Leakage Mult</span>
              <span className="text-ink tabular">{fpMult.toFixed(1)}×</span>
            </div>
            <input type="range" min={1.0} max={2.5} step={0.1} value={fpMult}
              onChange={(e) => { setActivePreset('Custom'); setFpMult(Number(e.target.value)); }}
              className="parchment-slider terracotta w-full" />
          </label>
          <label className="space-y-1.5">
            <div className="flex justify-between text-umber">
              <span>Gross Margin</span>
              <span className="text-ink tabular">{grossMarginPct}%</span>
            </div>
            <input type="range" min={40} max={85} step={1} value={grossMarginPct}
              onChange={(e) => setGrossMarginPct(Number(e.target.value))}
              className="parchment-slider slatewater w-full" />
          </label>
          <label className="space-y-1.5">
            <div className="flex justify-between text-umber">
              <span>Retained Tenure</span>
              <span className="text-ink tabular">{retainedMonths} mo</span>
            </div>
            <input type="range" min={6} max={24} step={1} value={retainedMonths}
              onChange={(e) => setRetainedMonths(Number(e.target.value))}
              className="parchment-slider sage w-full" />
          </label>
          <label className="space-y-1.5">
            <div className="flex justify-between text-umber">
              <span>Yr-1 Fixed Build</span>
              <span className="text-ink tabular">{fmtUsd(fixedBuildYr1, true)}</span>
            </div>
            <input type="range" min={50000} max={300000} step={10000} value={fixedBuildYr1}
              onChange={(e) => setFixedBuildYr1(Number(e.target.value))}
              className="parchment-slider w-full" />
          </label>
          <label className="space-y-1.5">
            <div className="flex justify-between text-umber">
              <span>Scoring Waves / Yr</span>
              <span className="text-ink tabular">{wavesPerYear}×</span>
            </div>
            <input type="range" min={1} max={12} step={1} value={wavesPerYear}
              onChange={(e) => setWavesPerYear(Number(e.target.value))}
              className="parchment-slider w-full" />
          </label>
          <div className="rounded-lg bg-wash/60 border border-rule p-3 flex flex-col justify-center">
            <div className="text-umber text-[10px] uppercase tracking-wider">Incentive + Outreach</div>
            <div className="text-ink text-sm font-medium tabular mt-0.5">
              {fmtUsd(customRoi.incentiveTotal + customRoi.outreachTotal)}
            </div>
            <div className="text-[10px] text-umber mt-0.5">
              Gross Saved: {fmtUsd(customRoi.grossSaved)}
            </div>
          </div>
        </div>
      </div>

      {/* Live 4 Retention Plays Breakdown */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {matrix.plays.map((play) => {
          const meta = PLAY_META[play.id];
          return (
            <div
              key={play.id}
              className="sheet-card p-4 space-y-2 border-t-4"
              style={{ borderTopColor: meta.colorVar }}
            >
              <div className="flex items-center justify-between">
                <span className="eyebrow">Play {play.id}</span>
                <span className="text-xs font-mono text-ink tabular">{play.sharePct.toFixed(1)}%</span>
              </div>
              <div className="font-serif text-xl font-medium text-ink leading-tight">{play.name}</div>
              <div className="text-xs font-mono space-y-1 pt-2 border-t border-rule/60 text-umber">
                <div className="flex justify-between">
                  <span>Subscribers</span>
                  <span className="text-ink tabular">{play.subscribers.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span>Avg ARPU</span>
                  <span className="text-ink tabular">${play.avgArpu.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Sample Churn</span>
                  <span className="text-terracotta tabular">{play.sampleChurnPct.toFixed(1)}%</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
