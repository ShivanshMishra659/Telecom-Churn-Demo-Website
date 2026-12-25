import React from 'react';
import { Moon, Sun, Activity, BookOpen, BarChart3, Sparkles, Crosshair, SlidersHorizontal } from 'lucide-react';

export type TabId = 'overview' | 'eda' | 'models' | 'explain' | 'targeting' | 'simulator';

export const TABS: { id: TabId; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Journal', shortLabel: 'Overview', icon: BookOpen },
  { id: 'eda', label: 'Audit & Drivers', shortLabel: 'EDA', icon: BarChart3 },
  { id: 'models', label: 'Models & Lift', shortLabel: 'Models', icon: Activity },
  { id: 'explain', label: 'SHAP Levers', shortLabel: 'SHAP', icon: Sparkles },
  { id: 'targeting', label: 'Matrix & ROI', shortLabel: 'ROI', icon: Crosshair },
  { id: 'simulator', label: 'Live Simulator', shortLabel: 'Simulator', icon: SlidersHorizontal },
];

interface NavbarProps {
  activeTab: TabId;
  onSelect: (tab: TabId) => void;
  dark: boolean;
  onToggleDark: () => void;
  apiOnline: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, onSelect, dark, onToggleDark, apiOnline }) => (
  <header className="sticky top-0 z-30 border-b border-rule/90 bg-linen/90 backdrop-blur-md">
    <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-3.5 pb-2.5">
      {/* Top editorial masthead row — echoing reference header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => onSelect('overview')}
            className="flex items-center gap-2.5 text-left group min-w-0"
          >
            <span className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-ink leading-none truncate">
              Telecom Churn & Retention
            </span>
            <span className="stamp-seal hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium rounded-sm leading-none shrink-0">
              GCI ’26
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-rule bg-sheet text-[11px] font-mono text-umber"
            title={
              apiOnline
                ? 'Flask HistGradientBoosting API connected on :5001'
                : 'Running from precomputed 100k-account artifacts (start api/app.py for live scoring)'
            }
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ background: apiOnline ? 'var(--accent-sage)' : 'var(--accent-ochre)' }}
            />
            {apiOnline ? 'Live ML API' : 'Static Artifacts'}
          </span>

          <button
            onClick={onToggleDark}
            aria-label="Toggle color theme"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-rule bg-sheet text-umber hover:text-ink hover:border-ochre transition"
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Centered horizontal rule + serene editorial nav links */}
      <nav className="mt-2.5 pt-2 border-t border-rule/60 flex flex-wrap items-center gap-1 sm:gap-1.5">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => onSelect(t.id)}
              className={`relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-mono tracking-wide whitespace-nowrap transition ${
                active
                  ? 'text-ink bg-wash/80 border border-ochre/60'
                  : 'text-umber hover:text-ink hover:bg-wash/40 border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5 opacity-80" />
              <span className="hidden md:inline">{t.label}</span>
              <span className="md:hidden">{t.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  </header>
);
