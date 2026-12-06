import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './lib/db';
import UploadPanel from './components/UploadPanel';
import ReportPage from './components/ReportPage';
import HistoryPage from './components/HistoryPage';
import ResearchPage from './components/ResearchPage';
import InstagramPage from './components/instagram/InstagramPage';
import { IgGlyph } from './components/instagram/IgUpload';
import StorageNotice from './components/StorageNotice';

export type Route =
  | { name: 'home' }
  | { name: 'report'; id: number }
  | { name: 'history' }
  | { name: 'research' }
  | { name: 'instagram' };

function parseHash(): Route {
  const parts = window.location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
  if (parts[0] === 'report' && parts[1]) return { name: 'report', id: Number(parts[1]) };
  if (parts[0] === 'history') return { name: 'history' };
  if (parts[0] === 'research') return { name: 'research' };
  if (parts[0] === 'instagram') return { name: 'instagram' };
  return { name: 'home' };
}

export function go(route: Route) {
  window.location.hash = route.name === 'report' ? `#/report/${route.id}` : route.name === 'home' ? '#/' : `#/${route.name}`;
}

const LOGO = `${import.meta.env.BASE_URL}logo.png`;

export default function App() {
  const [route, setRoute] = useState<Route>(parseHash);
  useEffect(() => {
    const on = () => { setRoute(parseHash()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const count = useLiveQuery(() => db.uploads.count(), [], 0);
  const igCount = useLiveQuery(() => db.igFiles.count(), [], 0);

  const nav = [
    { label: 'Upload', active: route.name === 'home', to: { name: 'home' } as Route },
    { label: `Reports${count ? ` (${count})` : ''}`, active: route.name === 'history' || route.name === 'report', to: { name: 'history' } as Route },
    { label: 'Instagram', active: route.name === 'instagram', to: { name: 'instagram' } as Route },
    { label: 'Research', active: route.name === 'research', to: { name: 'research' } as Route },
  ];

  return (
    <div className="min-h-screen">
      <div className="h-1 bg-gradient-to-r from-hot via-brand-600 to-teal" />
      <header className="no-print sticky top-0 z-30 border-b border-blush-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <a href="#/" className="flex items-center gap-3">
            <img src={LOGO} alt="Jessie's HuckABucks" className="h-10 w-auto sm:h-11" />
            <span className="hidden border-l border-blush-200 pl-3 text-sm font-semibold text-brand-600 md:inline">Marketing Dashboard</span>
          </a>
          <nav className="flex gap-1">
            {nav.map((n) => (
              <button key={n.label} onClick={() => go(n.to)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${n.active ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-blush-100'}`}>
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
              <img src={LOGO} alt="Jessie's HuckABucks" className="mx-auto h-24 w-auto sm:h-28" />
              <h1 className="mt-4 text-3xl font-bold tracking-tight text-brand-600">Marketing Dashboard</h1>
              <p className="mt-2 text-slate-500">Upload the two Facebook exports from Meta Business Suite, or open the Instagram dashboard below. Everything is analyzed in your browser; files are never uploaded anywhere.</p>
            </div>
            <UploadPanel onDone={(id) => go({ name: 'report', id })} />
            <button onClick={() => go({ name: 'instagram' })}
              className="flex w-full items-center gap-4 rounded-2xl border border-blush-200 bg-gradient-to-r from-white to-blush-100 p-5 text-left shadow-sm transition hover:border-hot/50 hover:shadow">
              <IgGlyph className="h-12 w-12 shrink-0" />
              <div className="flex-1">
                <div className="font-semibold text-brand-600">Instagram dashboard</div>
                <div className="text-sm text-slate-500">{igCount ? `${igCount} Instagram files loaded. Open the dashboard or add a new export.` : 'Drop your Instagram CSV exports (Views, Viewers, Follows…) to build the Instagram report.'}</div>
              </div>
              <span className="text-xl text-hot">→</span>
            </button>
            <StorageNotice />
          </div>
        )}
        {route.name === 'report' && <ReportPage key={route.id} id={route.id} />}
        {route.name === 'history' && <HistoryPage />}
        {route.name === 'research' && <ResearchPage />}
        {route.name === 'instagram' && <InstagramPage />}
      </main>
      <footer className="no-print py-8 text-center text-xs text-slate-400">
        Runs entirely in your browser. Data is stored locally in this browser.
      </footer>
    </div>
  );
}
