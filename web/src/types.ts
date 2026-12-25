export interface SummaryData {
  rows: number;
  rawCols: number;
  engineeredCols: number;
  testRows: number;
  trainRows: number;
  churnRate: number;
  retainedRate: number;
  p0: number;
  piRealDefault: number;
  anomalies: {
    negativeEqpdays: number;
    negativeRevMean: number;
    negativeTotmrcMean: number;
  };
  missingGt5: { column: string; missingPct: number }[];
  engineeredCatalog: { name: string; group: string; description: string }[];
  headline: {
    winnerModel: string;
    rocAuc: number;
    cvMean: number;
    cvStd: number;
    targetSubs100k: number;
    targetSharePct: number;
    avgArpuTarget: number;
    avgArpuAll: number;
    avgPRealPct: number;
    riskLiftVsBase: number;
    expChurnersYr: number;
    ltvSaved: number;
    baseYr1Net: number;
    baseYr1Roi: number;
    baseYr2Net: number;
    baseYr2Roi: number;
  };
}

export interface EdaData {
  statTests: {
    id: string;
    label: string;
    test: string;
    statistic: string;
    pValue: string;
    delta: string;
    insight: string;
  }[];
  quintiles: {
    quintile: string;
    avgRev: number;
    revShare: number;
    avgOvr: number;
    churnRate: number;
    count: number;
  }[];
  eqpBins: { label: string; churnRate: number; count: number }[];
  aslChart: { label: string; key: string; churnRate: number; count: number }[];
  hhChart: { label: string; key: number; churnRate: number; count: number }[];
  ovrChart: { label: string; churnRate: number; count: number }[];
  overallChurnPct: number;
}

export interface ModelRow {
  model: string;
  rocAuc: number;
  prAuc: number;
  f1: number;
  accuracy: number;
  brier: number;
  top10Lift: number;
  top20Capture: number;
}

export interface ModelsData {
  comparison: ModelRow[];
  cv: { folds: number; mean: number; std: number; scores: number[] };
  rocCurves: Record<string, { fpr: number; tpr: number }[]>;
  deciles: {
    decile: number;
    customers: number;
    churnRate: number;
    lift: number;
    cumCapture: number;
    minProb: number;
    maxProb: number;
  }[];
  winner: string;
}

export interface GlobalFeature {
  feature: string;
  label: string;
  meanAbsShap: number;
  meanShap: number;
  direction: 'increases_risk' | 'reduces_risk';
  corr: number;
  isEngineered: boolean;
  category: string;
  lever: string;
}

export interface BeeswarmEntry {
  feature: string;
  label: string;
  dots: { s: number; v: number; raw: number | null }[];
}

export interface ExplainabilityData {
  method: 'shap' | 'permutation';
  baseValue: number;
  sampleSize: number;
  globalFeatures: GlobalFeature[];
  beeswarm: BeeswarmEntry[];
}

export interface LocalShapDriver {
  feature: string;
  label: string;
  impact: number;
  value?: number | null;
  lever?: string;
}

export interface SampleAccount {
  id: number;
  rev: number;
  ovr: number;
  mou: number;
  totmrc: number;
  eqp: number | null;
  months: number | null;
  asl: string;
  ovrShare: number;
  hhInactive: number;
  uniqsubs: number;
  actvsubs: number;
  dropBlk: number;
  attempt: number;
  dropRate: number;
  custcare: number;
  changeMou: number;
  avg3mou: number;
  avg6mou: number;
  mouTrend: number;
  hndPrice: number | null;
  actual: number;
  pSample: number;
  pReal: number;
  play: number;
  decile: number;
  topShap: LocalShapDriver[] | null;
}

export interface PlaySummary {
  id: number;
  name: string;
  rule: string;
  offer: string;
  subscribers: number;
  sharePct: number;
  avgArpu: number;
  sampleChurnPct: number;
}

export interface RoiScenario {
  scenario: string;
  saveRate: number;
  incentiveCost: number;
  fpMult: number;
  savedLines: number;
  grossSaved: number;
  yr1Cost: number;
  yr1Net: number;
  yr1Roi: number;
  yr2Cost: number;
  yr2Net: number;
  yr2Roi: number;
}

export interface TargetingData {
  totalAccounts: number;
  sampleSize: number;
  p0: number;
  piRealDefault: number;
  arpuCutDefault: number;
  riskCutDefault: number;
  decileEdges: number[];
  playsDefault: PlaySummary[];
  defaults: {
    grossMargin: number;
    retainedMonths: number;
    fixedBuildYr1: number;
    fixedMaintYr2: number;
    outreachCost: number;
    wavesPerYear: number;
    ltvSaved: number;
    expChurnersYr: number;
    nTarget100k: number;
    avgArpu: number;
  };
  scenarios: RoiScenario[];
  sample: SampleAccount[];
}

export interface AllData {
  summary: SummaryData;
  eda: EdaData;
  models: ModelsData;
  explainability: ExplainabilityData;
  targeting: TargetingData;
}
