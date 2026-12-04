import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getUpload } from '../lib/db';
import type { Upload } from '../lib/types';
import { compareTotals, compareTypeMix } from '../lib/compare';
import { formatDate, formatShortDate } from '../lib/dates';
import { fmtByKind, fmtCompact, fmtInt, fmtPct } from '../lib/format';
import { shortTitle, typePlural } from '../lib/insights';
import { pctChange } from '../lib/stats';
import { go } from '../App';
import { Card, Delta, Empty, Section } from './ui';

const label = (u: Upload) => `${formatShortDate(u.report.period.start)} – ${formatDate(u.report.period.end)}`;

export default function ComparePage({ a, b }: { a?: number; b?: number }) {
  const options = useLiveQuery(async () => {
    const all = await db.uploads.orderBy('createdAt').reverse().toArray();
    return all.map((u) => ({ id: u.id!, text: `${formatShortDate(u.report.period.start)} – ${formatDate(u.report.period.end)} · uploaded ${new Date(u.createdAt).toLocaleDateString()}` }));
  }, []);
  const [ua, setUa] = useState<Upload | undefined>();
  const [ub, setUb] = useState<Upload | undefined>();
  useEffect(() => { if (a) getUpload(a).then(setUa); else setUa(undefined); }, [a]);
  useEffect(() => { if (b) getUpload(b).then(setUb); else setUb(undefined); }, [b]);

  if (options && options.length < 2) {
    return <Empty>Compare needs at least two uploads. You have {options.length}. <button className="font-medium text-indigo-600" onClick={() => go({ name: 'home' })}>Upload another export</button>.</Empty>;
  }

  const picker = (which: 'a' | 'b', value?: number) => (
    <label className="flex-1">
      <span className="text-xs font-medium uppercase tracking-wide text-slate-500">{which === 'a' ? 'Baseline (A)' : 'Compare to (B)'}</span>
      <select value={value ?? ''} onChange={(e) => go({ name: 'compare', a: which === 'a' ? Number(e.target.value) : a, b: which === 'b' ? Number(e.target.value) : b })}
        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
        <option value="" disabled>Choose an upload…</option>
        {options?.map((o) => <option key={o.id} value={o.id}>{o.text}</option>)}
      </select>
    </label>
  );

  return (
    <div className="space-y-8">
      <Section title="Compare uploads" subtitle="Changes are B relative to A. Per-day averages make periods of different lengths comparable.">
        <Card className="flex flex-col gap-4 sm:flex-row">{picker('a', a)}{picker('b', b)}</Card>
      </Section>
      {ua && ub ? <Comparison a={ua} b={ub} /> : <Empty>Pick two uploads to compare.</Empty>}
    </div>
  );
}

function Comparison({ a, b }: { a: Upload; b: Upload }) {
  const ra = a.report;
  const rb = b.report;
  const deltas = compareTotals(ra, rb);
  const mix = compareTypeMix(ra, rb);
  const top = (r: typeof ra) => r.posts.filter((p) => p.isOwn).sort((x, y) => (y.views ?? 0) - (x.views ?? 0)).slice(0, 5);
  const differentLength = ra.period.days !== rb.period.days;

  return (
    <>
      <Section title="Overview metrics" subtitle={differentLength ? `The periods differ in length (${ra.period.days} vs ${rb.period.days} days), so per-day change is the fairer comparison.` : `Both periods are ${ra.period.days} days.`}>
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Metric</th>
                <th className="px-3 py-2 text-right font-medium">A · {label(a)}</th>
                <th className="px-3 py-2 text-right font-medium">B · {label(b)}</th>
                <th className="px-3 py-2 text-right font-medium">Total change</th>
                <th className="px-3 py-2 text-right font-medium">A per day</th>
                <th className="px-3 py-2 text-right font-medium">B per day</th>
                <th className="px-4 py-2 text-right font-medium">Per-day change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {deltas.map((d) => (
                <tr key={d.key}>
                  <td className="px-4 py-2.5 font-medium text-slate-700">{d.label}</td>
                  <td className="px-3 py-2.5 text-right text-slate-600">{fmtByKind(d.a, d.kind)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-900">{fmtByKind(d.b, d.kind)}</td>
                  <td className="px-3 py-2.5 text-right"><Delta value={d.change} kind={d.kind === 'pct' ? 'pts' : 'pct'} /></td>
                  <td className="px-3 py-2.5 text-right text-slate-600">{d.kind === 'pct' ? '' : d.kind === 'money' ? `$${(d.aPerDay ?? 0).toFixed(3)}` : (d.aPerDay ?? 0).toFixed(1)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-900">{d.kind === 'pct' ? '' : d.kind === 'money' ? `$${(d.bPerDay ?? 0).toFixed(3)}` : (d.bPerDay ?? 0).toFixed(1)}</td>
                  <td className="px-4 py-2.5 text-right">{d.kind === 'pct' ? <span className="text-xs text-slate-400">rate</span> : <Delta value={d.perDayChange} />}</td>
                </tr>
              ))}
              <tr>
                <td className="px-4 py-2.5 font-medium text-slate-700">Posts published</td>
                <td className="px-3 py-2.5 text-right text-slate-600">{ra.ownPostTotals.count}</td>
                <td className="px-3 py-2.5 text-right text-slate-900">{rb.ownPostTotals.count}</td>
                <td className="px-3 py-2.5 text-right"><Delta value={pctChange(ra.ownPostTotals.count, rb.ownPostTotals.count)} /></td>
                <td className="px-3 py-2.5 text-right text-slate-600">{(ra.ownPostTotals.count / ra.period.days * 7).toFixed(1)}/wk</td>
                <td className="px-3 py-2.5 text-right text-slate-900">{(rb.ownPostTotals.count / rb.period.days * 7).toFixed(1)}/wk</td>
                <td className="px-4 py-2.5 text-right"><Delta value={pctChange(ra.ownPostTotals.count / ra.period.days, rb.ownPostTotals.count / rb.period.days)} /></td>
              </tr>
            </tbody>
          </table>
        </Card>
      </Section>

      <Section title="Post-type mix">
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Type</th>
                <th className="px-3 py-2 text-right font-medium">Share of posts A → B</th>
                <th className="px-3 py-2 text-right font-medium">Share of views A → B</th>
                <th className="px-3 py-2 text-right font-medium">Median views A → B</th>
                <th className="px-4 py-2 text-right font-medium">Median change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {mix.map((m) => (
                <tr key={m.type}>
                  <td className="px-4 py-2.5 font-medium text-slate-700">{typePlural(m.type)}</td>
                  <td className="px-3 py-2.5 text-right">{fmtPct(m.aShare, 0)} → {fmtPct(m.bShare, 0)}</td>
                  <td className="px-3 py-2.5 text-right">{fmtPct(m.aViewsShare, 0)} → {fmtPct(m.bViewsShare, 0)}</td>
                  <td className="px-3 py-2.5 text-right">{fmtInt(m.aMedian)} → {fmtInt(m.bMedian)}</td>
                  <td className="px-4 py-2.5 text-right"><Delta value={pctChange(m.aMedian, m.bMedian)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </Section>

      <Section title="Top posts by views" subtitle="Posts that appear in both uploads are marked; their lifetime numbers may have grown between exports.">
        <div className="grid gap-4 md:grid-cols-2">
          {[[a, top(ra), rb], [b, top(rb), ra]].map(([u, posts, other]) => {
            const otherIds = new Set((other as typeof ra).posts.map((p) => p.id));
            return (
              <Card key={(u as Upload).id}>
                <h3 className="font-semibold text-slate-800">{u === a ? 'A' : 'B'} · {label(u as Upload)}</h3>
                <ol className="mt-3 space-y-2">
                  {(posts as ReturnType<typeof top>).map((p, i) => (
                    <li key={p.id} className="flex items-center gap-3 text-sm">
                      <span className="w-4 text-xs text-slate-400">{i + 1}</span>
                      <div className="min-w-0 flex-1">
                        <a href={p.permalink} target="_blank" rel="noreferrer" className="block truncate text-slate-800 hover:text-indigo-600">{shortTitle(p.title, 60)}</a>
                        <div className="text-xs text-slate-500">{p.type} · {formatShortDate(p.publishDate)}{otherIds.has(p.id) && <span className="ml-1 text-indigo-600">· in both</span>}</div>
                      </div>
                      <span className="font-semibold tabular-nums">{fmtCompact(p.views)}</span>
                    </li>
                  ))}
                </ol>
              </Card>
            );
          })}
        </div>
      </Section>
    </>
  );
}
