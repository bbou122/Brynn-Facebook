import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteUpload } from '../lib/db';
import { formatDate } from '../lib/dates';
import { fmtCompact, fmtMoney, fmtPct, fmtSigned } from '../lib/format';
import { go } from '../App';
import { Button, Card, Empty, Section } from './ui';
import StorageNotice from './StorageNotice';

export default function HistoryPage() {
  // Only pull the fields the list needs; raw rows can be large.
  const uploads = useLiveQuery(async () => {
    const all = await db.uploads.orderBy('createdAt').reverse().toArray();
    return all.map((u) => ({ id: u.id!, createdAt: u.createdAt, fileNames: u.fileNames, report: { pageName: u.report.pageName, period: u.report.period, totals: u.report.totals, posts: u.report.ownPostTotals.count } }));
  }, []);
  const [selected, setSelected] = useState<number[]>([]);
  const [confirm, setConfirm] = useState<number | null>(null);

  const toggle = (id: number) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s.slice(-1), id]));

  return (
    <div className="space-y-6">
      <Section title="Upload history" subtitle="Every upload is saved automatically in this browser."
        actions={
          <>
            <Button variant="primary" disabled={selected.length !== 2} onClick={() => go({ name: 'compare', a: Math.min(...selected), b: Math.max(...selected) })}>
              Compare selected ({selected.length}/2)
            </Button>
            <Button disabled={!uploads || uploads.length < 2} onClick={() => go({ name: 'combined' })} title="Merge all uploads into one report, counting overlapping days and posts once">
              Combined view
            </Button>
            <Button onClick={() => go({ name: 'home' })}>New upload</Button>
          </>
        }>
        {uploads === undefined ? null : uploads.length === 0 ? (
          <Empty>No uploads yet. <button className="font-medium text-indigo-600" onClick={() => go({ name: 'home' })}>Upload your first exports</button>.</Empty>
        ) : (
          <div className="space-y-3">
            {uploads.map((u) => {
              const t = u.report.totals;
              const isSel = selected.includes(u.id);
              return (
                <Card key={u.id} className={`flex flex-wrap items-center gap-4 p-4 transition ${isSel ? 'ring-2 ring-indigo-400' : ''}`}>
                  <input type="checkbox" checked={isSel} onChange={() => toggle(u.id)} className="h-4 w-4 accent-indigo-600" aria-label="Select for comparison" />
                  <button className="min-w-48 flex-1 text-left" onClick={() => go({ name: 'report', id: u.id })}>
                    <div className="font-semibold text-slate-900 hover:text-indigo-600">{formatDate(u.report.period.start)} – {formatDate(u.report.period.end)}</div>
                    <div className="text-xs text-slate-500">{u.report.pageName} · {u.report.period.days} days · uploaded {new Date(u.createdAt).toLocaleString()}</div>
                  </button>
                  <dl className="grid grid-cols-3 gap-x-6 gap-y-1 text-sm sm:grid-cols-6">
                    {[
                      ['Views', fmtCompact(t.views)],
                      ['Impr.', fmtCompact(t.impressions)],
                      ['Interactions', fmtCompact(t.interactions)],
                      ['Follows', fmtSigned(t.netFollows)],
                      ['Earnings', fmtMoney(t.earnings)],
                      ['Eng.', fmtPct(t.engagementRate)],
                    ].map(([k, v]) => (
                      <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="font-medium tabular-nums text-slate-800">{v}</dd></div>
                    ))}
                  </dl>
                  <div className="flex gap-1">
                    <Button onClick={() => go({ name: 'report', id: u.id })}>Open</Button>
                    {confirm === u.id ? (
                      <>
                        <Button variant="danger" onClick={async () => { await deleteUpload(u.id); setConfirm(null); setSelected((s) => s.filter((x) => x !== u.id)); }}>Confirm delete</Button>
                        <Button variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button>
                      </>
                    ) : (
                      <Button variant="ghost" onClick={() => setConfirm(u.id)}>Delete</Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </Section>
      <StorageNotice />
    </div>
  );
}
