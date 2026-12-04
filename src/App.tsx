import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './lib/db';
import UploadPanel from './components/UploadPanel';
import ReportPage from './components/ReportPage';
import HistoryPage from './components/HistoryPage';
import ComparePage from './components/ComparePage';
import StorageNotice from './components/StorageNotice';

export type Route =
  | { name: 'home' }
  | { name: 'report'; id: number }
  | { name: 'combined' }
  | { name: 'history' }
  | { name: 'compare'; a?: number; b?: number };

function parseHash(): Route {
  const h = window.location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = h.split('?');
  const q = new URLSearchParams(query);
  const parts = path.split('/');
  if (parts[0] === 'report' && parts[1]) return { name: 'report', id: Number(parts[1]) };
  if (parts[0] === 'combined') return { name: 'combined' };
  if (parts[0] === 'history') return { name: 'history' };
  if (parts[0] === 'compare') {
    return { name: 'compare', a: q.get('a') ? Number(q.get('a')) : undefined, b: q.get('b') ? Number(q.get('b')) : undefined };
  }
  return { name: 'home' };
}

export function go(route: Route) {
  const hash =
    route.name === 'report' ? `#/report/${route.id}`
      : route.name === 'combined' ? '#/combined'
        : route.name === 'history' ? '#/history'
          : route.name === 'compare' ? `#/compare${route.a || route.b ? `?${new URLSearchParams({ ...(route.a ? { a: String(route.a) } : {}), ...(route.b ? { b: String(route.b) } : {}) })}` : ''}`
            : '#/';
  window.location.hash = hash;
}

export default function App() {
  const [route, setRoute] = useState<Route>(parseHash);
  useEffect(() => {
    const on = () => { setRoute(parseHash()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const count = useLiveQuery(() => db.uploads.count(), [], 0);

  const nav = [
    { label: 'Upload', active: route.name === 'home', to: { name: 'home' } as Route },
    { label: `History${count ? ` (${count})` : ''}`, active: route.name === 'history' || route.name === 'report' || route.name === 'combined', to: { name: 'history' } as Route },
    { label: 'Compare', active: route.name === 'compare', to: { name: 'compare' } as Route },
  ];

  return (
    <div className="min-h-screen">
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <a href="#/" className="flex items-center gap-2 font-semibold text-slate-900">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-indigo-600 text-white">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M5 19v-6M10 19V6M15 19v-8M20 19V9" /></svg>
            </span>
            <span className="hidden sm:inline">Page Analytics</span>
          </a>
          <nav className="flex gap-1">
            {nav.map((n) => (
              <button key={n.label} onClick={() => go(n.to)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${n.active ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`}>
                {n.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {route.name === 'home' && (
          <div className="mx-auto max-w-3xl space-y-6">
            <div className="text-center">
              <h1 className="text-3xl font-bold tracking-tight text-slate-900">Facebook Page analytics</h1>
              <p className="mt-2 text-slate-500">Upload your two Meta Business Suite exports. Everything is analyzed in your browser. Files are never uploaded anywhere.</p>
            </div>
            <UploadPanel onDone={(id) => go({ name: 'report', id })} />
            <StorageNotice />
          </div>
        )}
        {route.name === 'report' && <ReportPage id={route.id} />}
        {route.name === 'combined' && <ReportPage combined />}
        {route.name === 'history' && <HistoryPage />}
        {route.name === 'compare' && <ComparePage a={route.a} b={route.b} />}
      </main>
      <footer className="no-print py-8 text-center text-xs text-slate-400">
        Runs entirely in your browser. Data is stored locally in IndexedDB.
      </footer>
    </div>
  );
}
