import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteUpload } from '../lib/db';
import { formatDate } from '../lib/dates';
import { totalsOf } from '../lib/metrics';
import { fmtCompact, fmtPct, fmtSigned } from '../lib/format';
import { go } from '../App';
import { Button, Card, Empty, Section } from './ui';
import StorageNotice from './StorageNotice';

export default function HistoryPage() {
  const uploads = useLiveQuery(async () => {
    const all = await db.uploads.orderBy('createdAt').reverse().toArray();
    return all.map((u) => ({
      id: u.id!,
      createdAt: u.createdAt,
      pageName: u.report.pageName,
      period: u.report.period,
      // Older saved reports may predate the current shape; daily rows are always there.
      totals: totalsOf(u.report.daily),
      posts: u.report.posts.filter((p) => p.isOwn).length,
    }));
  }, []);
  const [confirm, setConfirm] = useState<number | null>(null);

  return (
    <div className="space-y-6">
      <Section title="Saved reports" subtitle="Every upload is saved automatically in this browser. Open one to pick a month."
        actions={<Button variant="primary" onClick={() => go({ name: 'home' })}>New upload</Button>}>
        {uploads === undefined ? null : uploads.length === 0 ? (
          <Empty>No uploads yet. <button className="font-medium text-brand-600" onClick={() => go({ name: 'home' })}>Upload your first exports</button>.</Empty>
        ) : (
          <div className="space-y-3">
            {uploads.map((u) => (
              <Card key={u.id} className="flex flex-wrap items-center gap-4 p-4">
                <button className="min-w-48 flex-1 text-left" onClick={() => go({ name: 'report', id: u.id })}>
                  <div className="font-semibold text-slate-900 hover:text-brand-600">{formatDate(u.period.start)} – {formatDate(u.period.end)}</div>
                  <div className="text-xs text-slate-500">{u.pageName} · {u.period.days} days · uploaded {new Date(u.createdAt).toLocaleString()}</div>
                </button>
                <dl className="grid grid-cols-3 gap-x-6 gap-y-1 text-sm sm:grid-cols-6">
                  {[
                    ['Views', fmtCompact(u.totals.views)],
                    ['Impr.', fmtCompact(u.totals.impressions)],
                    ['Engagement', fmtCompact(u.totals.interactions)],
                    ['Eng. rate', fmtPct(u.totals.engagementRate)],
                    ['Follows', fmtSigned(u.totals.netFollows)],
                    ['Posts', String(u.posts)],
                  ].map(([k, v]) => (
                    <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="font-medium tabular-nums text-slate-800">{v}</dd></div>
                  ))}
                </dl>
                <div className="flex gap-1">
                  <Button onClick={() => go({ name: 'report', id: u.id })}>Open</Button>
                  {confirm === u.id ? (
                    <>
                      <Button variant="danger" onClick={async () => { await deleteUpload(u.id); setConfirm(null); }}>Confirm delete</Button>
                      <Button variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button>
                    </>
                  ) : (
                    <Button variant="ghost" onClick={() => setConfirm(u.id)}>Delete</Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </Section>
      <StorageNotice />
    </div>
  );
}
