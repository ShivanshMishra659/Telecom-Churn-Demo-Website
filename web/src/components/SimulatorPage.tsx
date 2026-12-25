import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Search, Upload, Sparkles, Wifi, WifiOff, Download } from 'lucide-react';
import { AllData, LocalShapDriver, SampleAccount } from '../types';
import {
  assignPlayId,
  computeDecile,
  offlineEstimateRisk,
  PLAY_META,
  recalibrateProb,
} from '../lib/analytics';
import { apiUrl } from '../hooks/useAnalyticsData';
import { SectionHeader } from './ParchmentUI';

interface SimulatorPageProps {
  data: AllData;
  apiOnline: boolean;
  apiHasShap: boolean;
}

interface FormState {
  rev_Mean: number;
  ovrrev_Mean: number;
  mou_Mean: number;
  eqpdays: number;
  months: number;
  asl_flag: 'Y' | 'N';
  uniqsubs: number;
  actvsubs: number;
  drop_blk_Mean: number;
  attempt_Mean: number;
  custcare_Mean: number;
  mou_trend_3v6: number;
  change_mou: number;
}

interface BatchRow {
  Customer_ID: number | string;
  rev_Mean: number;
  pSample: number;
  pReal: number;
  decile: number;
  inPriority: boolean;
  playId: number;
  playName: string;
}

const DEFAULT_FORM: FormState = {
  rev_Mean: 95,
  ovrrev_Mean: 24,
  mou_Mean: 480,
  eqpdays: 430,
  months: 18,
  asl_flag: 'N',
  uniqsubs: 2,
  actvsubs: 1,
  drop_blk_Mean: 9,
  attempt_Mean: 120,
  custcare_Mean: 2.5,
  mou_trend_3v6: -0.22,
  change_mou: -95,
};

export const SimulatorPage: React.FC<SimulatorPageProps> = ({ data, apiOnline, apiHasShap }) => {
  const { targeting } = data;
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [piRealPct, setPiRealPct] = useState(targeting.piRealDefault * 100);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [liveResult, setLiveResult] = useState<{
    pSample: number;
    pReal: number;
    decile: number;
    playId: number;
    inPriority: boolean;
    shapDrivers: LocalShapDriver[];
    source: 'live_api' | 'offline';
  } | null>(null);
  const [predicting, setPredicting] = useState(false);

  // Explorer filters
  const [search, setSearch] = useState('');
  const [playFilter, setPlayFilter] = useState<number | 0>(0);
  const [decileFilter, setDecileFilter] = useState<number | 0>(0);
  const [sortBy, setSortBy] = useState<'pSample' | 'rev' | 'eqp'>('pSample');

  // Batch upload
  const [batchRows, setBatchRows] = useState<BatchRow[] | null>(null);
  const [batchErr, setBatchErr] = useState<string | null>(null);

  // Run live prediction whenever inputs change (debounced) when API is online
  useEffect(() => {
    const piReal = piRealPct / 100;
    const ovrShare = form.rev_Mean > 0 ? Math.min(1, form.ovrrev_Mean / form.rev_Mean) : 0;
    const hhInactive = form.uniqsubs - form.actvsubs > 0 ? 1 : 0;

    if (!apiOnline) {
      const pSample = offlineEstimateRisk({
        revMean: form.rev_Mean,
        ovrrevMean: form.ovrrev_Mean,
        eqpdays: form.eqpdays,
        months: form.months,
        aslFlag: form.asl_flag,
        uniqsubs: form.uniqsubs,
        actvsubs: form.actvsubs,
        dropBlkMean: form.drop_blk_Mean,
        attemptMean: form.attempt_Mean,
        custcareMean: form.custcare_Mean,
        mouTrend3v6: form.mou_trend_3v6,
      });
      const pReal = recalibrateProb(pSample, targeting.p0, piReal);
      const decile = computeDecile(pSample, targeting.decileEdges);
      const playId = assignPlayId({ hhInactive, eqp: form.eqpdays, ovrShare });
      setLiveResult({
        pSample,
        pReal,
        decile,
        playId,
        inPriority: form.rev_Mean >= targeting.arpuCutDefault && pSample >= targeting.riskCutDefault,
        shapDrivers: selectedId
          ? targeting.sample.find((s) => s.id === selectedId)?.topShap || []
          : [],
        source: 'offline',
      });
      return;
    }

    const timer = setTimeout(async () => {
      setPredicting(true);
      try {
        const selectedAcc = selectedId
          ? targeting.sample.find((s) => s.id === selectedId)
          : undefined;
        const extra = selectedAcc
          ? {
              totmrc_Mean: selectedAcc.totmrc,
              avg3mou: selectedAcc.avg3mou,
              avg6mou: selectedAcc.avg6mou,
              hnd_price: selectedAcc.hndPrice,
            }
          : {};
        const res = await fetch(apiUrl('/api/predict'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...extra, ...form, piReal }),
        });
        if (!res.ok) throw new Error('Prediction failed');
        const json = await res.json();
        setLiveResult({
          pSample: json.pSample,
          pReal: json.pReal,
          decile: json.decile,
          playId: json.play.id,
          inPriority: json.inPriorityQuadrant,
          shapDrivers: json.shapDrivers || [],
          source: 'live_api',
        });
      } catch {
        // Fallback silently
      } finally {
        setPredicting(false);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [form, piRealPct, apiOnline, targeting, selectedId]);

  const loadAccount = (acc: SampleAccount) => {
    setSelectedId(acc.id);
    setForm({
      rev_Mean: Math.max(0, Math.round(acc.rev)),
      ovrrev_Mean: Math.max(0, Math.round(acc.ovr)),
      mou_Mean: Math.max(0, Math.round(acc.mou)),
      eqpdays: acc.eqp !== null ? Math.round(acc.eqp) : 340,
      months: acc.months !== null ? Math.round(acc.months) : 18,
      asl_flag: acc.asl === 'Y' ? 'Y' : 'N',
      uniqsubs: Math.max(1, acc.uniqsubs || 1),
      actvsubs: Math.max(1, Math.min(acc.uniqsubs || 1, acc.actvsubs || 1)),
      drop_blk_Mean: Math.round(acc.dropBlk),
      attempt_Mean: Math.max(1, Math.round(acc.attempt)),
      custcare_Mean: Number(acc.custcare.toFixed(1)),
      mou_trend_3v6: Number(acc.mouTrend.toFixed(2)),
      change_mou: Math.round(acc.changeMou),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const filteredAccounts = useMemo(() => {
    const q = search.trim();
    return targeting.sample
      .filter((a) => {
        if (q && !String(a.id).includes(q)) return false;
        if (playFilter && a.play !== playFilter) return false;
        if (decileFilter && a.decile !== decileFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'rev') return b.rev - a.rev;
        if (sortBy === 'eqp') return (b.eqp ?? 0) - (a.eqp ?? 0);
        return b.pSample - a.pSample;
      })
      .slice(0, 25);
  }, [targeting.sample, search, playFilter, decileFilter, sortBy]);

  const handleBatchUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBatchErr(null);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('piReal', String(piRealPct / 100));
    try {
      const res = await fetch(apiUrl('/api/score-batch'), { method: 'POST', body: fd });
      if (!res.ok) throw new Error('Start api/app.py to enable live CSV batch scoring.');
      const json = await res.json();
      setBatchRows(json.results);
    } catch (err) {
      setBatchErr(err instanceof Error ? err.message : 'Batch scoring failed');
    }
  };

  const escapeCsvCell = (val: unknown) => {
    const s = String(val ?? '');
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const downloadBatchCsv = () => {
    if (!batchRows) return;
    const header = 'Customer_ID,rev_Mean,pSample,pReal,decile,inPriority,playId,playName';
    const body = batchRows.map(
      (r) =>
        `${escapeCsvCell(r.Customer_ID)},${r.rev_Mean},${r.pSample},${r.pReal},${r.decile},${r.inPriority},${r.playId},${escapeCsvCell(r.playName)}`
    );
    const blob = new Blob([[header, ...body].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'scored-retention-list.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const playMeta = liveResult ? PLAY_META[liveResult.playId] : PLAY_META[1];
  const ovrShareLive = form.rev_Mean > 0 ? Math.min(100, (form.ovrrev_Mean / form.rev_Mean) * 100) : 0;
  const ltvAtRisk = form.rev_Mean * 12 * 0.65;

  return (
    <div className="space-y-8">
      <SectionHeader
        eyebrow="Interactive What-If Lens & Real Account Explorer"
        title="Live Account Risk Simulator"
        subtitle="Inspect any held-out test account or tweak billing, handset, network, and household parameters to trigger live HistGradientBoosting + SHAP explanations."
        action={
          <div className="sheet-card px-3 py-1.5 inline-flex items-center gap-2 text-xs font-mono">
            {apiOnline ? (
              <>
                <Wifi className="w-3.5 h-3.5 text-sage" />
                <span className="text-ink">
                  Flask Live API {apiHasShap ? '· Exact SHAP' : ''}
                </span>
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5 text-ochre" />
                <span className="text-umber">Offline Estimator Mode</span>
              </>
            )}
          </div>
        }
      />

      {/* Main Magnifying Simulator Spread */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Controls Column */}
        <div className="sheet-card p-5 sm:p-6 lg:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule/80 pb-3">
            <div>
              <div className="eyebrow">Subscriber Profile</div>
              <h3 className="text-2xl font-medium text-ink">
                {selectedId ? `Account #${selectedId}` : 'Custom What-If Scenario'}
              </h3>
            </div>
            {selectedId && (
              <button
                onClick={() => { setSelectedId(null); setForm(DEFAULT_FORM); }}
                className="text-xs font-mono text-umber hover:text-ink underline"
              >
                Clear account
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-xs font-mono">
            <label className="space-y-1.5">
              <div className="flex justify-between text-umber">
                <span>Monthly ARPU (rev_Mean)</span>
                <span className="text-ink tabular">${form.rev_Mean}/mo</span>
              </div>
              <input type="range" min={10} max={250} step={1} value={form.rev_Mean}
                onChange={(e) => setForm({ ...form, rev_Mean: Number(e.target.value) })}
                className="parchment-slider slatewater w-full" />
            </label>

            <label className="space-y-1.5">
              <div className="flex justify-between text-umber">
                <span>Overage Fee ({ovrShareLive.toFixed(0)}% of bill)</span>
                <span className="text-ink tabular">${form.ovrrev_Mean}/mo</span>
              </div>
              <input type="range" min={0} max={120} step={1} value={form.ovrrev_Mean}
                onChange={(e) => setForm({ ...form, ovrrev_Mean: Number(e.target.value) })}
                className="parchment-slider terracotta w-full" />
            </label>

            <label className="space-y-1.5">
              <div className="flex justify-between text-umber">
                <span>Equipment Age (eqpdays)</span>
                <span className="text-ink tabular">{form.eqpdays} days</span>
              </div>
              <input type="range" min={30} max={1200} step={10} value={form.eqpdays}
                onChange={(e) => setForm({ ...form, eqpdays: Number(e.target.value) })}
                className="parchment-slider w-full" />
            </label>

            <label className="space-y-1.5">
              <div className="flex justify-between text-umber">
                <span>Account Tenure (months)</span>
                <span className="text-ink tabular">{form.months} mo</span>
              </div>
              <input type="range" min={6} max={60} step={1} value={form.months}
                onChange={(e) => setForm({ ...form, months: Number(e.target.value) })}
                className="parchment-slider sage w-full" />
            </label>

            <label className="space-y-1.5">
              <div className="flex justify-between text-umber">
                <span>Dropped + Blocked Calls</span>
                <span className="text-ink tabular">{form.drop_blk_Mean} / mo</span>
              </div>
              <input type="range" min={0} max={40} step={1} value={form.drop_blk_Mean}
                onChange={(e) => setForm({ ...form, drop_blk_Mean: Number(e.target.value) })}
                className="parchment-slider terracotta w-full" />
            </label>

            <label className="space-y-1.5">
              <div className="flex justify-between text-umber">
                <span>3m vs 6m Usage Trend</span>
                <span className="text-ink tabular">{(form.mou_trend_3v6 * 100).toFixed(0)}%</span>
              </div>
              <input type="range" min={-0.8} max={0.8} step={0.05} value={form.mou_trend_3v6}
                onChange={(e) => setForm({ ...form, mou_trend_3v6: Number(e.target.value) })}
                className="parchment-slider slatewater w-full" />
            </label>

            <label className="space-y-1.5">
              <div className="flex justify-between text-umber">
                <span>Customer Care Calls</span>
                <span className="text-ink tabular">{form.custcare_Mean.toFixed(1)} / mo</span>
              </div>
              <input type="range" min={0} max={15} step={0.5} value={form.custcare_Mean}
                onChange={(e) => setForm({ ...form, custcare_Mean: Number(e.target.value) })}
                className="parchment-slider w-full" />
            </label>

            <label className="space-y-1.5">
              <div className="flex justify-between text-umber">
                <span>Base Churn Prior (π)</span>
                <span className="text-ink tabular">{piRealPct.toFixed(2)}%/mo</span>
              </div>
              <input type="range" min={0.5} max={4.0} step={0.1} value={piRealPct}
                onChange={(e) => setPiRealPct(Number(e.target.value))}
                className="parchment-slider sage w-full" />
            </label>
          </div>

          {/* Toggles */}
          <div className="pt-3 border-t border-rule/70 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
            <div className="flex items-center justify-between p-3 rounded-lg bg-linen/70 border border-rule">
              <span className="text-umber">Spending Limit (asl_flag)</span>
              <div className="inline-flex rounded border border-rule overflow-hidden">
                {(['Y', 'N'] as const).map((val) => (
                  <button
                    key={val}
                    onClick={() => setForm({ ...form, asl_flag: val })}
                    className={`px-3 py-1 transition ${
                      form.asl_flag === val
                        ? val === 'Y'
                          ? 'bg-sage text-sheet'
                          : 'bg-terracotta text-sheet'
                        : 'bg-sheet text-umber'
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg bg-linen/70 border border-rule">
              <span className="text-umber">Household Lines (Active / Total)</span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() =>
                    setForm({ ...form, actvsubs: Math.max(1, form.actvsubs - 1) })
                  }
                  className="w-6 h-6 rounded border border-rule bg-sheet hover:bg-wash"
                >
                  −
                </button>
                <span className="text-ink tabular w-10 text-center">
                  {form.actvsubs} / {form.uniqsubs}
                </span>
                <button
                  onClick={() =>
                    setForm({
                      ...form,
                      uniqsubs: Math.min(6, form.uniqsubs + 1),
                    })
                  }
                  className="w-6 h-6 rounded border border-rule bg-sheet hover:bg-wash"
                  title="Add inactive household line"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Live Brass-Ring Assessment Card */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="brass-ring rounded-2xl bg-sheet p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-rule/70 pb-3">
              <span className="eyebrow">
                {predicting ? 'Scoring…' : liveResult?.source === 'live_api' ? 'Live Model Verdict' : 'Instant Assessment'}
              </span>
              {liveResult && (
                <span
                  className={`stamp-seal px-2 py-0.5 text-[10px] rounded-sm ${
                    liveResult.decile <= 2 ? '' : '!border-sage !text-sage'
                  }`}
                >
                  DECILE {liveResult.decile}
                </span>
              )}
            </div>

            {liveResult && (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs font-mono text-umber">Sample Risk</div>
                    <div className="text-4xl font-serif font-semibold text-terracotta tabular mt-0.5">
                      {(liveResult.pSample * 100).toFixed(1)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-mono text-umber">Recalibrated / Mo</div>
                    <div className="text-4xl font-serif font-semibold text-slatewater tabular mt-0.5">
                      {(liveResult.pReal * 100).toFixed(2)}%
                    </div>
                  </div>
                </div>

                {/* Recommended Play */}
                <div
                  className="rounded-lg border border-rule bg-linen/70 p-3.5 border-l-4 space-y-1"
                  style={{ borderLeftColor: playMeta.colorVar }}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-umber">Play {liveResult.playId}</span>
                    <span className={liveResult.inPriority ? 'text-terracotta' : 'text-sage'}>
                      {liveResult.inPriority ? 'Priority Quadrant' : 'Standard Base'}
                    </span>
                  </div>
                  <div className="font-serif text-xl font-medium text-ink">{playMeta.name}</div>
                  <p className="text-xs text-umber leading-relaxed">{playMeta.offer}</p>
                </div>

                <div className="flex items-center justify-between text-xs font-mono text-umber pt-1 border-t border-rule/70">
                  <span>12-mo GM LTV at Risk</span>
                  <span className="text-ink font-medium tabular">${ltvAtRisk.toFixed(0)}</span>
                </div>
              </>
            )}
          </div>

          {/* Local SHAP Waterfall */}
          <div className="sheet-card p-4 sm:p-5 space-y-2 flex-1">
            <div className="flex items-center justify-between">
              <div className="eyebrow inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-ochre" /> Local SHAP Drivers
              </div>
              <span className="text-[10px] font-mono text-umber">log-odds impact</span>
            </div>

            {liveResult && liveResult.shapDrivers.length > 0 ? (
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={liveResult.shapDrivers.slice(0, 6)}
                    layout="vertical"
                    margin={{ top: 4, right: 12, left: 10, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fill: 'var(--chart-axis)', fontSize: 10, fontFamily: 'IBM Plex Mono' }}
                      axisLine={{ stroke: 'var(--border-rule)' }}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="feature"
                      width={106}
                      tick={{ fill: 'var(--chart-axis)', fontSize: 10, fontFamily: 'IBM Plex Mono' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <ReferenceLine x={0} stroke="var(--ink-muted)" />
                    <Tooltip
                      formatter={(v: number) => [v > 0 ? `+${v.toFixed(4)}` : v.toFixed(4), 'SHAP']}
                      contentStyle={{
                        backgroundColor: 'var(--bg-sheet)',
                        borderColor: 'var(--border-rule)',
                        borderRadius: '8px',
                        fontSize: '11px',
                        fontFamily: 'IBM Plex Mono',
                      }}
                    />
                    <Bar dataKey="impact" radius={[3, 3, 3, 3]} maxBarSize={14} isAnimationActive={false}>
                      {liveResult.shapDrivers.slice(0, 6).map((d, i) => (
                        <Cell key={i} fill={d.impact >= 0 ? 'var(--accent-terracotta)' : 'var(--accent-sage)'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-umber py-6 text-center">
                Click any account row below or start <code className="text-ink">python api/app.py</code> to view live per-account SHAP waterfalls.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Real Held-Out Account Explorer */}
      <div className="sheet-card overflow-hidden">
        <div className="px-5 py-4 border-b border-rule flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="eyebrow">3,000 Held-Out Test Accounts</div>
            <h3 className="text-2xl font-medium text-ink">Click Any Subscriber to Inspect</h3>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-umber absolute left-2.5 top-2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Customer ID…"
                className="pl-8 pr-3 py-1.5 rounded-md border border-rule bg-linen text-ink focus:outline-none focus:border-ochre w-36"
              />
            </div>
            <select
              value={playFilter}
              onChange={(e) => setPlayFilter(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-md border border-rule bg-linen text-ink"
            >
              <option value={0}>All Plays</option>
              <option value={1}>Play 1: HH Bundle</option>
              <option value={2}>Play 2: Device Upgrade</option>
              <option value={3}>Play 3: Plan + ASL</option>
              <option value={4}>Play 4: Usage Care</option>
            </select>
            <select
              value={decileFilter}
              onChange={(e) => setDecileFilter(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-md border border-rule bg-linen text-ink"
            >
              <option value={0}>All Deciles</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((d) => (
                <option key={d} value={d}>Decile {d}</option>
              ))}
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'pSample' | 'rev' | 'eqp')}
              className="px-2.5 py-1.5 rounded-md border border-rule bg-linen text-ink"
            >
              <option value="pSample">Sort: Highest Risk</option>
              <option value="rev">Sort: Highest ARPU</option>
              <option value="eqp">Sort: Oldest Device</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="bg-wash/45 border-b border-rule text-umber">
                <th className="px-4 py-2.5">Customer ID</th>
                <th className="px-4 py-2.5 text-right">ARPU</th>
                <th className="px-4 py-2.5 text-right">Device Age</th>
                <th className="px-4 py-2.5 text-center">ASL</th>
                <th className="px-4 py-2.5 text-right">Risk Score</th>
                <th className="px-4 py-2.5 text-center">Decile</th>
                <th className="px-4 py-2.5">Assigned Play</th>
                <th className="px-4 py-2.5 text-center">Actual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule/60">
              {filteredAccounts.map((acc) => (
                <tr
                  key={acc.id}
                  onClick={() => loadAccount(acc)}
                  className={`cursor-pointer transition ${
                    selectedId === acc.id ? 'bg-wash/70' : 'hover:bg-wash/35'
                  }`}
                >
                  <td className="px-4 py-2.5 font-medium text-ink tabular">#{acc.id}</td>
                  <td className="px-4 py-2.5 text-right tabular text-ink">${acc.rev.toFixed(2)}</td>
                  <td className="px-4 py-2.5 text-right tabular text-umber">
                    {acc.eqp !== null ? `${acc.eqp}d` : '—'}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <span className={acc.asl === 'Y' ? 'text-sage' : 'text-umber'}>{acc.asl}</span>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular font-medium text-terracotta">
                    {(acc.pSample * 100).toFixed(1)}%
                  </td>
                  <td className="px-4 py-2.5 text-center tabular text-ink">D{acc.decile}</td>
                  <td className="px-4 py-2.5 text-umber whitespace-nowrap">
                    {PLAY_META[acc.play]?.shortName}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] ${
                        acc.actual === 1
                          ? 'bg-terracotta/15 text-terracotta'
                          : 'bg-sage/15 text-sage'
                      }`}
                    >
                      {acc.actual === 1 ? 'Churned' : 'Stayed'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Batch CSV Scoring Card */}
      <div className="sheet-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="eyebrow">Flask Live Endpoint · /api/score-batch</div>
            <h3 className="text-2xl font-medium text-ink">Batch Score Custom CSV</h3>
          </div>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-ochre/70 bg-sheet text-xs font-mono text-ink hover:bg-wash cursor-pointer transition">
              <Upload className="w-3.5 h-3.5" />
              Upload CSV (≤500 rows)
              <input type="file" accept=".csv" onChange={handleBatchUpload} className="hidden" />
            </label>
            {batchRows && (
              <button
                onClick={downloadBatchCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-sage text-sheet text-xs font-mono"
              >
                <Download className="w-3.5 h-3.5" /> Download
              </button>
            )}
          </div>
        </div>
        {batchErr && <p className="text-xs font-mono text-terracotta">{batchErr}</p>}
        {batchRows && (
          <div className="text-xs font-mono text-sage">
            Scored {batchRows.length} accounts — top risk: #{batchRows[0]?.Customer_ID} (
            {(batchRows[0]?.pSample * 100).toFixed(1)}%, {batchRows[0]?.playName}).
          </div>
        )}
      </div>
    </div>
  );
};
