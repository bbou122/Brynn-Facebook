import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getUpload } from '../lib/db';
import type { Report } from '../lib/types';
import { formatDate } from '../lib/dates';
import { buildView, defaultRange, monthRanges, periodRange, type Range } from '../lib/view';
import type { MetaMap } from '../lib/categories';
import { go } from '../App';
import { Button, Empty } from './ui';
import ExecutiveOverview from './report/ExecutiveOverview';
import ContentDedication from './report/ContentDedication';
import TopBottom from './report/TopBottom';
import TrendsSection from './report/TrendsSection';
import Strategy from './report/Strategy';
import Retention from './report/Retention';
import Timing from './report/Timing';
import ContentTracker from './report/ContentTracker';

// PDF code (jsPDF) is loaded only when a download is requested.
const exporter = () => import('../lib/export');

const SECTIONS = [
  ['overview', 'Overview'],
  ['content', 'Content'],
  ['topbottom', 'Top & bottom'],
  ['spikes', 'Spikes'],
  ['strategy', 'Findings'],
  ['retention', 'Retention'],
  ['timing', 'Best time'],
  ['tracker', 'Tracker'],
];

export default function ReportPage({ id }: { id: number }) {
  const [report, setReport] = useState<Report | null | undefined>(undefined);
  const [createdAt, setCreatedAt] = useState<string>();
  const [rangeKey, setRangeKey] = useState<string>();
  const [busy, setBusy] = useState(false);
  const metaRows = useLiveQuery(() => db.postMeta.toArray(), [], []);
  const meta: MetaMap = useMemo(() => new Map(metaRows.map((m) => [m.postId, m])), [metaRows]);

  useEffect(() => {
    let live = true;
    getUpload(id).then((u) => {
      if (!live) return;
      setReport(u?.report ?? null);
      setCreatedAt(u?.createdAt);
      if (u) setRangeKey(defaultRange(u.report).key);
    });
    return () => { live = false; };
  }, [id]);

  const ranges = useMemo<Range[]>(() => (report ? [periodRange(report), ...monthRanges(report)] : []), [report]);
  const range = ranges.find((r) => r.key === rangeKey) ?? ranges[0];
  const view = useMemo(() => (report && range ? buildView(report, range, meta) : null), [report, range, meta]);

  if (report === undefined) return <div className="py-20 text-center text-slate-400">Loading…</div>;
  if (report === null || !view) {
    return <Empty>That report isn't in this browser anymore. <button className="font-medium text-brand-600" onClick={() => go({ name: 'home' })}>Upload files</button></Empty>;
  }

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-hot">Facebook · Marketing dashboard</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-brand-600">{report.pageName}</h1>
          <p className="mt-1 text-sm text-slate-500">
            Export covers {formatDate(report.period.start)} – {formatDate(report.period.end)}
            {createdAt && <> · uploaded {new Date(createdAt).toLocaleDateString()}</>}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Report for
            <select value={range.key} onChange={(e) => setRangeKey(e.target.value)}
              className="mt-1 block rounded-lg border border-brand-200 bg-white px-3 py-2 text-sm font-medium normal-case tracking-normal text-slate-800 focus:border-brand-400 focus:ring-2 focus:ring-brand-100">
              {ranges.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.kind === 'period' ? `Full period (${formatDate(r.start)} – ${formatDate(r.end)})` : `${r.label}${r.partial ? ' (partial)' : ''}`}
                </option>
              ))}
            </select>
          </label>
          <div className="no-print">
            <Button variant="primary" disabled={busy} onClick={async () => { setBusy(true); try { await (await exporter()).downloadPdf(report, view, meta); } finally { setBusy(false); } }}>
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

      {report.warnings.length > 0 && (
        <details className="no-print rounded-xl border border-blush-200 bg-white px-4 py-3 text-sm text-slate-600">
          <summary className="cursor-pointer font-medium text-slate-700">Data notes ({report.warnings.length})</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">{report.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </details>
      )}

      <ExecutiveOverview view={view} />
      <ContentDedication view={view} />
      <TopBottom view={view} meta={meta} />
      <TrendsSection report={report} view={view} meta={meta} />
      <Strategy view={view} />
      <Retention view={view} />
      <Timing view={view} />
      <ContentTracker report={report} view={view} meta={meta} />
    </div>
  );
}
