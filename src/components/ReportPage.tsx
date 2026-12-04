import { useEffect, useState } from 'react';
import { db, getUpload } from '../lib/db';
import { buildMergedReport } from '../lib/report';
import type { Report } from '../lib/types';
import { formatDate } from '../lib/dates';
import { go } from '../App';
import { Badge, Button, Empty } from './ui';
import OverviewCards from './report/OverviewCards';
import TrendsSection from './report/TrendsSection';
import PostsSection from './report/PostsSection';
import InsightsSection from './report/InsightsSection';
import SummarySection from './report/SummarySection';

// Export code (jsPDF) is loaded only when a download is requested.
const exporter = () => import('../lib/export');

const SECTIONS = [
  ['overview', 'Overview'],
  ['summary', 'Summary'],
  ['trends', 'Trends'],
  ['posts', 'Posts'],
  ['insights', 'Content insights'],
];

export default function ReportPage({ id, combined }: { id?: number; combined?: boolean }) {
  const [report, setReport] = useState<Report | null | undefined>(undefined);
  const [meta, setMeta] = useState<{ createdAt?: string; count?: number }>({});

  useEffect(() => {
    let live = true;
    (async () => {
      if (combined) {
        const all = await db.uploads.toArray();
        if (!live) return;
        setReport(all.length ? buildMergedReport(all) : null);
        setMeta({ count: all.length });
      } else if (id != null) {
        const u = await getUpload(id);
        if (!live) return;
        setReport(u?.report ?? null);
        setMeta({ createdAt: u?.createdAt });
      }
    })();
    return () => { live = false; };
  }, [id, combined]);

  if (report === undefined) return <div className="py-20 text-center text-slate-400">Loading…</div>;
  if (report === null) {
    return <Empty>That report isn't in this browser anymore. <button className="font-medium text-indigo-600" onClick={() => go({ name: 'home' })}>Upload files</button></Empty>;
  }

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{report.pageName}</h1>
            {combined && <Badge tone="indigo">Combined · {meta.count} uploads</Badge>}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {formatDate(report.period.start)} – {formatDate(report.period.end)} · {report.period.days} days
            {report.period.source === 'data' && !combined && ' (period taken from the data; filename had no dates)'}
            {meta.createdAt && <> · uploaded {new Date(meta.createdAt).toLocaleString()}</>}
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <Button onClick={async () => (await exporter()).downloadPdf(report)}>PDF report</Button>
          <Button onClick={async () => (await exporter()).downloadDailyCsv(report)}>Daily CSV</Button>
          <Button onClick={async () => (await exporter()).downloadPostsCsv(report)}>Posts CSV</Button>
          <Button onClick={() => window.print()}>Print</Button>
        </div>
      </div>

      <nav className="no-print sticky top-14 z-20 -mx-4 overflow-x-auto border-b border-slate-200 bg-slate-50/90 px-4 backdrop-blur sm:mx-0 sm:px-0">
        <div className="flex gap-1 py-2">
          {SECTIONS.map(([sid, label]) => (
            <a key={sid} href={`#${sid}`} onClick={(e) => { e.preventDefault(); document.getElementById(sid)?.scrollIntoView(); }}
              className="whitespace-nowrap rounded-md px-3 py-1 text-sm font-medium text-slate-600 hover:bg-white hover:text-slate-900">{label}</a>
          ))}
        </div>
      </nav>

      {report.warnings.length > 0 && (
        <details className="no-print rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
          <summary className="cursor-pointer font-medium text-slate-700">Data notes ({report.warnings.length})</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">{report.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </details>
      )}

      <OverviewCards report={report} />
      <SummarySection report={report} />
      <TrendsSection report={report} />
      <PostsSection report={report} />
      <InsightsSection report={report} />
    </div>
  );
}
