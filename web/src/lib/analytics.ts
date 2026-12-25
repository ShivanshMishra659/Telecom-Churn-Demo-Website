import { PlaySummary, SampleAccount } from '../types';

export const PLAY_META: Record<
  number,
  { id: number; name: string; shortName: string; rule: string; offer: string; colorVar: string; hexLight: string }
> = {
  1: {
    id: 1,
    name: 'Household Bundle Save',
    shortName: 'HH Bundle',
    rule: 'has_inactive_hh_line = 1',
    offer: 'Multi-line retention credit & shared data perk to halt family contagion.',
    colorVar: 'var(--accent-terracotta)',
    hexLight: '#A65A3E',
  },
  2: {
    id: 2,
    name: 'Early Device Upgrade',
    shortName: 'Device Upgrade',
    rule: 'eqpdays ≥ 365 days',
    offer: 'Subsidized handset trade-in & 24m loyalty lock-in before aging fatigue.',
    colorVar: 'var(--accent-ochre)',
    hexLight: '#9C7E46',
  },
  3: {
    id: 3,
    name: 'Plan Right-Sizing + ASL',
    shortName: 'Plan + ASL',
    rule: 'overage_rev_share > 20%',
    offer: 'Flat-rate bucket migration paired with Account Spending Limit guardrail.',
    colorVar: 'var(--accent-slate)',
    hexLight: '#4A5F7D',
  },
  4: {
    id: 4,
    name: 'Proactive Usage-Drop Care',
    shortName: 'Usage Care',
    rule: 'Remaining priority accounts',
    offer: 'Concierge outreach & RF/service diagnostics for silent disengagement.',
    colorVar: 'var(--accent-sage)',
    hexLight: '#546652',
  },
};

export function recalibrateProb(pSample: number, p0: number, piReal: number): number {
  const pClip = Math.min(1 - 1e-6, Math.max(1e-6, pSample));
  const oddsSample = pClip / (1 - pClip);
  const adj = (piReal / (1 - piReal)) / (p0 / (1 - p0));
  const oddsReal = oddsSample * adj;
  return oddsReal / (1 + oddsReal);
}

export function percentile(values: number[], pct: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = (pct / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function assignPlayId(acc: {
  hhInactive: number;
  eqp: number | null;
  ovrShare: number;
}): number {
  if (acc.hhInactive === 1) return 1;
  if (acc.eqp !== null && acc.eqp >= 365) return 2;
  if (acc.ovrShare > 0.2) return 3;
  return 4;
}

export function computeDecile(prob: number, decileEdges: number[]): number {
  let pos = 0;
  for (let i = 1; i < decileEdges.length - 1; i++) {
    if (prob > decileEdges[i]) pos = i;
  }
  return Math.max(1, Math.min(10, 10 - pos));
}

export function computeDynamicPlays(
  priority: SampleAccount[],
  scale: number
): PlaySummary[] {
  const total = priority.length || 1;
  return [1, 2, 3, 4].map((pid) => {
    const sub = priority.filter((a) => a.play === pid);
    const meta = PLAY_META[pid];
    const avgArpu = sub.length ? sub.reduce((s, a) => s + a.rev, 0) / sub.length : 0;
    const churnPct = sub.length ? (sub.reduce((s, a) => s + a.actual, 0) / sub.length) * 100 : 0;
    return {
      id: pid,
      name: meta.name,
      rule: meta.rule,
      offer: meta.offer,
      subscribers: Math.round(sub.length * scale),
      sharePct: (sub.length / total) * 100,
      avgArpu,
      sampleChurnPct: churnPct,
    };
  });
}

export interface RoiParams {
  nTarget100k: number;
  avgArpu: number;
  expChurnersYr: number;
  saveRate: number;
  incentiveCost: number;
  fpMult: number;
  grossMargin: number;
  retainedMonths: number;
  fixedBuildYr1: number;
  fixedMaintYr2: number;
  outreachCost: number;
  wavesPerYear: number;
}

export function computeRoi(p: RoiParams) {
  const ltvSaved = p.avgArpu * p.retainedMonths * p.grossMargin;
  const savedLines = p.expChurnersYr * p.saveRate;
  const grossSaved = savedLines * ltvSaved;
  const outreachTotal = p.nTarget100k * p.wavesPerYear * p.outreachCost;
  const incentiveTotal = savedLines * p.fpMult * p.incentiveCost;

  const yr1Cost = p.fixedBuildYr1 + outreachTotal + incentiveTotal;
  const yr1Net = grossSaved - yr1Cost;
  const yr1Roi = yr1Cost > 0 ? (yr1Net / yr1Cost) * 100 : 0;

  const yr2Cost = p.fixedMaintYr2 + outreachTotal + incentiveTotal;
  const yr2Net = grossSaved - yr2Cost;
  const yr2Roi = yr2Cost > 0 ? (yr2Net / yr2Cost) * 100 : 0;

  const denom = p.expChurnersYr * (ltvSaved - p.fpMult * p.incentiveCost);
  const breakevenYr1 = denom > 0 ? ((p.fixedBuildYr1 + outreachTotal) / denom) * 100 : null;
  const breakevenYr2 = denom > 0 ? ((p.fixedMaintYr2 + outreachTotal) / denom) * 100 : null;

  return {
    ltvSaved,
    savedLines,
    grossSaved,
    outreachTotal,
    incentiveTotal,
    yr1Cost,
    yr1Net,
    yr1Roi,
    yr2Cost,
    yr2Net,
    yr2Roi,
    breakevenYr1,
    breakevenYr2,
  };
}

/**
 * Deterministic fallback estimator used ONLY when the live Flask API is offline.
 * Mirrors the sign & magnitude of the strongest empirical drivers from EDA + HistGB.
 */
export function offlineEstimateRisk(input: {
  revMean: number;
  ovrrevMean: number;
  eqpdays: number;
  months: number;
  aslFlag: string;
  uniqsubs: number;
  actvsubs: number;
  dropBlkMean: number;
  attemptMean: number;
  custcareMean: number;
  mouTrend3v6: number;
}): number {
  let logit = -0.18;
  const ovrShare = input.revMean > 0 ? Math.min(1, input.ovrrevMean / input.revMean) : 0;
  const dropRate = input.attemptMean > 0 ? Math.min(1, input.dropBlkMean / input.attemptMean) : 0;
  const hhInactive = Math.max(0, input.uniqsubs - input.actvsubs);

  logit += ((input.eqpdays - 340) / 260) * 0.42;
  logit += input.aslFlag === 'Y' ? -0.44 : 0.08;
  logit += hhInactive > 0 ? 0.34 : -0.05;
  logit += (ovrShare - 0.12) * 0.95;
  logit += (dropRate - 0.05) * 1.4;
  logit += Math.max(-0.5, Math.min(0.6, -input.mouTrend3v6 * 0.52));
  logit += input.months < 12 ? 0.18 : input.months > 36 ? -0.14 : 0;
  logit += input.custcareMean > 2 ? 0.16 : 0;

  return Math.min(0.95, Math.max(0.05, 1 / (1 + Math.exp(-logit))));
}

export function fmtUsd(v: number, compact = false): string {
  const sign = v < 0 ? '-' : '';
  const abs = Math.abs(v);
  if (compact) {
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
    if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(0)}k`;
  }
  return `${sign}$${Math.round(abs).toLocaleString()}`;
}

export function fmtPct(v: number, digits = 1): string {
  return `${v.toFixed(digits)}%`;
}
