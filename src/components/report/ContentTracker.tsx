import { useMemo, useState } from 'react';
import type { Post, Report } from '../../lib/types';
import type { View } from '../../lib/view';
import { CATEGORY_NAMES, categoryOf, formatOf, type MetaMap } from '../../lib/categories';
import { shortTitle } from '../../lib/findings';
import { formatShortDate } from '../../lib/dates';
import { fmtInt, fmtPct, fmtSec } from '../../lib/format';
import { Badge, Card, Section } from '../ui';
import { CategorySelect, PaidSelect } from './PostBits';

type SortKey = 'publishTime' | 'views' | 'impressions' | 'interactions' | 'engagementRate' | 'shares' | 'durationSec' | 'avgSecondsViewed' | 'pctWatched';
const COLUMNS: { key: SortKey; label: string; render: (p: Post) => string }[] = [
  { key: 'views', label: 'Views', render: (p) => fmtInt(p.views) },
  { key: 'impressions', label: 'Impr.', render: (p) => fmtInt(p.impressions) },
  { key: 'interactions', label: 'Eng.', render: (p) => fmtInt(p.interactions) },
  { key: 'engagementRate', label: 'Eng. rate', render: (p) => fmtPct(p.engagementRate) },
  { key: 'shares', label: 'Shares', render: (p) => fmtInt(p.shares) },
  { key: 'durationSec', label: 'Length', render: (p) => fmtSec(p.durationSec) },
  { key: 'avgSecondsViewed', label: 'Avg watch', render: (p) => fmtSec(p.avgSecondsViewed) },
  { key: 'pctWatched', label: '% watched', render: (p) => (p.pctWatched == null ? '–' : fmtPct(p.pctWatched, 0)) },
];

export default function ContentTracker({ report, view, meta }: { report: Report; view: View; meta: MetaMap }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'publishTime', dir: -1 });
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [fmt, setFmt] = useState('all');
  const [showTagged, setShowTagged] = useState(false);
  const [limit, setLimit] = useState(25);
  const tagged = report.posts.filter((p) => !p.isOwn && p.publishDate >= view.range.start && p.publishDate <= view.range.end);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return [...view.posts, ...(showTagged ? tagged : [])]
      .filter((p) => (cat === 'all' || categoryOf(p, meta).name === cat) && (fmt === 'all' || formatOf(p) === fmt) && (!needle || p.title.toLowerCase().includes(needle)))
      .sort((a, b) => {
        const x = a[sort.key];
        const y = b[sort.key];
        if (x == null && y == null) return 0;
        if (x == null) return 1; // no data always sinks to the bottom
        if (y == null) return -1;
        return (typeof x === 'string' ? x.localeCompare(y as string) : (x as number) - (y as number)) * sort.dir;
      });
  }, [view.posts, tagged, showTagged, q, cat, fmt, sort, meta]);

  const header = (key: SortKey, label: string, left = false) => (
    <th key={key} className={`whitespace-nowrap px-3 py-2 font-medium ${left ? 'text-left' : 'text-right'}`}>
      <button className="hover:text-white/80" onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : -1 }))}>
        {label}{sort.key === key ? (sort.dir === -1 ? ' ↓' : ' ↑') : ''}
      </button>
    </th>
  );

  return (
    <Section id="tracker" title="Content tracker" subtitle="Every post in the period. Set the category and paid/organic status here; changes are saved in this browser and used everywhere.">
      <Card className="p-0">
        <div className="no-print flex flex-wrap items-center gap-3 border-b border-blush-100 p-4">
          <span className="mr-auto text-sm text-slate-500">{rows.length} posts</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search captions…"
            className="w-44 rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100" />
          <select value={cat} onChange={(e) => setCat(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
            <option value="all">All categories</option>
            {CATEGORY_NAMES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select value={fmt} onChange={(e) => setFmt(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
            <option value="all">All formats</option>
            <option>Reels</option><option>Photos</option><option>Other posts</option>
          </select>
          {tagged.length > 0 && (
            <label className="flex items-center gap-1.5 text-sm text-slate-600">
              <input type="checkbox" checked={showTagged} onChange={(e) => setShowTagged(e.target.checked)} className="accent-brand-600" />
              Show {tagged.length} post{tagged.length > 1 ? 's' : ''} by Pages that tagged you
            </label>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-brand-600 text-xs uppercase tracking-wide text-white">
              <tr>
                <th className="px-4 py-2 text-left font-medium">Post</th>
                {header('publishTime', 'Published', true)}
                <th className="px-3 py-2 text-left font-medium">Category</th>
                <th className="px-3 py-2 text-left font-medium">Paid</th>
                {COLUMNS.map((c) => header(c.key, c.label))}
              </tr>
            </thead>
            <tbody className="divide-y divide-blush-100">
              {rows.slice(0, limit).map((p) => {
                const c = categoryOf(p, meta);
                return (
                  <tr key={p.id} className={p.isOwn ? 'hover:bg-blush-50' : 'bg-amber-50/50'}>
                    <td className="max-w-xs px-4 py-2">
                      <a href={p.permalink} target="_blank" rel="noreferrer" className="block truncate text-slate-800 hover:text-brand-600" title={p.title}>{shortTitle(p.title, 55)}</a>
                      <span className="text-xs text-slate-400">{p.type}</span>
                      {!p.isOwn && <> <Badge tone="amber">Tagged you · {p.pageName}</Badge></>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-600">{formatShortDate(p.publishDate)} {p.publishTime.slice(11)}</td>
                    <td className="px-3 py-2">{p.isOwn ? <CategorySelect post={p} value={c.name} manual={c.manual} /> : '–'}</td>
                    <td className="px-3 py-2">{p.isOwn ? <PaidSelect post={p} meta={meta} /> : '–'}</td>
                    {COLUMNS.map((col) => <td key={col.key} className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-600">{col.render(p)}</td>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {rows.length > limit && (
          <div className="no-print border-t border-blush-100 p-3 text-center">
            <button className="text-sm font-medium text-brand-600 hover:text-brand-500" onClick={() => setLimit((l) => l + 50)}>Show more ({rows.length - limit} left)</button>
          </div>
        )}
      </Card>
    </Section>
  );
}
