import React, { useEffect, useState } from 'react';
import { BotanicalBackdrop } from './components/ParchmentUI';
import { Navbar, TabId } from './components/Navbar';
import { OverviewPage } from './components/OverviewPage';
import { EdaPage } from './components/EdaPage';
import { ModelsPage } from './components/ModelsPage';
import { ExplainabilityPage } from './components/ExplainabilityPage';
import { TargetingRoiPage } from './components/TargetingRoiPage';
import { SimulatorPage } from './components/SimulatorPage';
import { useAnalyticsData, useApiHealth } from './hooks/useAnalyticsData';

export function App() {
  const { data, error, loading } = useAnalyticsData();
  const { online: apiOnline, hasShap: apiHasShap } = useApiHealth();
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [dark, setDark] = useState(() => localStorage.getItem('tcr-theme') === 'dark');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('tcr-theme', dark ? 'dark' : 'light');
  }, [dark]);

  return (
    <div className="paper-grain min-h-screen flex flex-col relative">
      <BotanicalBackdrop />

      <div className="relative z-10 flex flex-col min-h-screen">
        <Navbar
          activeTab={activeTab}
          onSelect={(t) => {
            setActiveTab(t);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          dark={dark}
          onToggleDark={() => setDark((d) => !d)}
          apiOnline={apiOnline}
        />

        <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-8 sm:py-10">
          {loading && (
            <div className="sheet-card p-12 text-center space-y-2">
              <div className="eyebrow">Loading Sketchbook Artifacts</div>
              <p className="font-serif text-2xl text-ink">Preparing 100,000-account analytics…</p>
            </div>
          )}

          {error && (
            <div className="sheet-card p-8 text-center space-y-2 border-terracotta">
              <div className="eyebrow text-terracotta">Artifact Error</div>
              <p className="text-sm text-ink">Could not load <code>{error}</code>.</p>
              <p className="text-xs text-umber font-mono">
                Run <code>python ml/train_and_export.py</code> to generate public/data/*.json.
              </p>
            </div>
          )}

          {!loading && !error && data && (
            <>
              {activeTab === 'overview' && <OverviewPage data={data} onNavigate={setActiveTab} />}
              {activeTab === 'eda' && <EdaPage data={data} />}
              {activeTab === 'models' && <ModelsPage data={data} />}
              {activeTab === 'explain' && <ExplainabilityPage data={data} />}
              {activeTab === 'targeting' && <TargetingRoiPage data={data} />}
              {activeTab === 'simulator' && (
                <SimulatorPage data={data} apiOnline={apiOnline} apiHasShap={apiHasShap} />
              )}
            </>
          )}
        </main>

        <footer className="border-t border-rule/80 bg-linen/70 mt-8">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-umber">
            <div className="flex items-center gap-2">
              <span className="stamp-seal px-1.5 py-0.5 text-[9px] rounded-sm">GCI ’26</span>
              <span>Telecom Churn Prediction &amp; Retention Targeting</span>
            </div>
            <span>HistGradientBoosting · Exact SHAP · Saerens (2002) Recalibration</span>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default App;
