import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, latestFacebookUpload } from '../../lib/db';
import type { Report } from '../../lib/types';
import { buildIgView, defaultIgRange, igRanges, mergeIgFiles } from '../../lib/ig/model';
import { formatDate } from '../../lib/dates';
import { Button } from '../ui';
import StorageNotice from '../StorageNotice';
import IgUpload, { IgGlyph } from './IgUpload';
import { IgData, IgFindings, IgFunnel, IgMonthsTable, IgOverview, IgRhythm, IgTrends, IgVsFacebook } from './IgSections';

// PDF code (jsPDF) is loaded only when a download is requested.
const exporter = () => import('../../lib/ig/pdf');

const SECTIONS = [
  ['ig-overview', 'Overview'],
  ['ig-funnel', 'Funnel'],
  ['ig-trends', 'Trends & spikes'],
  ['ig-months', 'Months'],
  ['ig-rhythm', 'Rhythm'],
  ['ig-findings', 'Findings'],
  ['ig-data', 'Data'],
];

export default function InstagramPage() {
  const files = useLiveQuery(() => db.igFiles.toArray(), [], undefined);
  const uploads = useLiveQuery(() => db.uploads.count(), [], 0);
  const [fb, setFb] = useState<Report | null>(null);
  const [rangeKey, setRangeKey] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    latestFacebookUpload().then((u) => { if (live) setFb(u?.report ?? null); });
    return () => { live = false; };
  }, [uploads]);

  const series = useMemo(() => (files ? mergeIgFiles(files) : null), [files]);
  const ranges = useMemo(() => (series ? igRanges(series) : []), [series]);
  const range = ranges.find((r) => r.key === rangeKey) ?? (ranges.length ? defaultIgRange(ranges) : undefined);
  const view = useMemo(() => (series && range ? buildIgView(series, range, fb) : null), [series, range, fb]);

  if (files === undefined) return <div className="py-20 text-center text-slate-400">Loading…</div>;

  if (!series || !view || !range) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="text-center">
          <IgGlyph className="mx-auto h-16 w-16" />
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-brand-600">Instagram Dashboard</h1>
          <p className="mt-2 text-slate-500">
            In Meta Business Suite, open Insights for Instagram and export each chart (Views, Viewers, Content interactions, Follows, Profile visits, Link clicks) as CSV.
            Drop them all here. Add each new export as it comes; they stack into one history.
          </p>
        </div>
        <IgUpload />
        <StorageNotice />
      </div>
    );
  }

  const pick = (key: string) => { setRangeKey(key); document.getElementById('ig-overview')?.scrollIntoView(); };

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          <IgGlyph className="h-14 w-14 shrink-0" />
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-hot">Instagram · Marketing dashboard</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-brand-600">{fb?.pageName ?? "Jessie's HuckABucks"}</h1>
            <p className="mt-1 text-sm text-slate-500">History covers {formatDate(series.start)} – {formatDate(series.end)} · {files.length} files</p>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Report for
            <select value={range.key} onChange={(e) => setRangeKey(e.target.value)}
              className="mt-1 block rounded-lg border border-brand-200 bg-white px-3 py-2 text-sm font-medium normal-case tracking-normal text-slate-800 focus:border-brand-400 focus:ring-2 focus:ring-brand-100">
              {ranges.map((r) => <option key={r.key} value={r.key}>{r.label}{r.partial ? ' (partial)' : ''}</option>)}
            </select>
          </label>
          <div className="no-print">
            <Button variant="primary" disabled={busy} onClick={async () => { setBusy(true); try { await (await exporter()).downloadIgPdf(series, view); } finally { setBusy(false); } }}>
              {busy ? 'Building PDF…' : 'Download PDF report'}
            </Button>
          </div>
        </div>
      </div>

      <nav className="no-print sticky top-16 z-20 -mx-4 overflow-x-auto border-b border-blush-200 bg-blush-50/90 px-4 backdrop-blur sm:mx-0 sm:px-0">
        <div className="flex gap-1 py-2">
          {SECTIONS.map(([sid, label]) => (
            <a key={sid} href={`#${sid}`} onClick={(e) => { e.preventDefault(); document.getElementById(sid)?.scrollIntoView(); }}
              className="whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium text-slate-600 hover:bg-white hover:text-brand-600">{label}</a>
          ))}
        </div>
      </nav>

      <IgOverview series={series} view={view} />
      <IgVsFacebook view={view} pageName={fb?.pageName} />
      <IgFunnel view={view} />
      <IgTrends view={view} />
      <IgMonthsTable series={series} view={view} onPick={pick} />
      <IgRhythm series={series} view={view} />
      <IgFindings view={view} />
      <IgData series={series} files={files} />
    </div>
  );
}
