import { useEffect, useState } from 'react';
import { AllData } from '../types';

const BASE = import.meta.env.BASE_URL;
const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

function shouldCheckApi(): boolean {
  if (API_BASE) return true;
  if (typeof window === 'undefined') return false;
  return window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
}

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export function useAnalyticsData() {
  const [data, setData] = useState<AllData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [summary, eda, models, explainability, targeting] = await Promise.all([
          fetch(`${BASE}data/summary.json`).then((r) => { if (!r.ok) throw new Error('summary.json'); return r.json(); }),
          fetch(`${BASE}data/eda.json`).then((r) => { if (!r.ok) throw new Error('eda.json'); return r.json(); }),
          fetch(`${BASE}data/models.json`).then((r) => { if (!r.ok) throw new Error('models.json'); return r.json(); }),
          fetch(`${BASE}data/explainability.json`).then((r) => { if (!r.ok) throw new Error('explainability.json'); return r.json(); }),
          fetch(`${BASE}data/targeting.json`).then((r) => { if (!r.ok) throw new Error('targeting.json'); return r.json(); }),
        ]);
        if (active) {
          setData({ summary, eda, models, explainability, targeting });
          setLoading(false);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load analytics artifacts.');
          setLoading(false);
        }
      }
    }
    load();
    return () => { active = false; };
  }, []);

  return { data, error, loading };
}

export function useApiHealth() {
  const [online, setOnline] = useState(false);
  const [hasShap, setHasShap] = useState(false);

  useEffect(() => {
    if (!shouldCheckApi()) return;

    let active = true;
    const check = async () => {
      try {
        const res = await fetch(apiUrl('/api/health'), { signal: AbortSignal.timeout(1800) });
        if (!res.ok) throw new Error('offline');
        const json = await res.json();
        if (active) {
          setOnline(json.status === 'ok');
          setHasShap(Boolean(json.hasShap));
        }
      } catch {
        if (active) {
          setOnline(false);
          setHasShap(false);
        }
      }
    };
    check();
    const id = setInterval(check, 15000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  return { online, hasShap };
}
