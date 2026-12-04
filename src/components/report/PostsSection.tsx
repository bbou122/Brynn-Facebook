import { useMemo, useState } from 'react';
import type { Post, Report } from '../../lib/types';
import { formatShortDate } from '../../lib/dates';
import { fmtCompact, fmtDist, fmtInt, fmtMoney, fmtPct, fmtSigned } from '../../lib/format';
import { shortTitle } from '../../lib/insights';
import { Badge, Card, Section, Tabs } from '../ui';

type RankKey = 'views' | 'engagementRate' | 'distribution' | 'saves' | 'shares' | 'netFollows' | 'earnings';
const RANKS: { value: RankKey; label: string; fmt: (n: number | null) => string }[] = [
  { value: 'views', label: 'Views', fmt: fmtCompact },
  { value: 'engagementRate', label: 'Engagement', fmt: (n) => fmtPct(n) },
  { value: 'distribution', label: 'Distribution', fmt: fmtDist },
  { value: 'saves', label: 'Saves', fmt: fmtInt },
  { value: 'shares', label: 'Shares', fmt: fmtInt },
  { value: 'netFollows', label: 'Follows', fmt: fmtSigned },
  { value: 'earnings', label: 'Earnings', fmt: fmtMoney },
];
const MIN_IMPRESSIONS_FOR_RATE = 100;

type SortKey = 'publishTime' | 'type' | 'views' | 'impressions' | 'engagementRate' | 'distribution' | 'avgSecondsViewed' | 'shares' | 'saves' | 'netFollows' | 'earnings';
const COLUMNS: { key: SortKey; label: string; render: (p: Post) => string; align?: 'right' }[] = [
  { key: 'publishTime', label: 'Published', render: (p) => `${formatShortDate(p.publishDate)} ${p.publishTime.slice(11)}` },
  { key: 'type', label: 'Type', render: (p) => p.type },
  { key: 'views', label: 'Views', render: (p) => fmtInt(p.views), align: 'right' },
  { key: 'impressions', label: 'Impr.', render: (p) => fmtInt(p.impressions), align: 'right' },
  { key: 'engagementRate', label: 'Eng.', render: (p) => fmtPct(p.engagementRate), align: 'right' },
  { key: 'distribution', label: 'Dist.', render: (p) => fmtDist(p.distribution), align: 'right' },
  { key: 'avgSecondsViewed', label: 'Avg watch', render: (p) => (p.avgSecondsViewed == null ? '–' : `${p.avgSecondsViewed.toFixed(1)}s${p.durationSec ? ` / ${p.durationSec}s` : ''}`), align: 'right' },
  { key: 'shares', label: 'Shares', render: (p) => fmtInt(p.shares), align: 'right' },
  { key: 'saves', label: 'Saves', render: (p) => fmtInt(p.saves), align: 'right' },
  { key: 'netFollows', label: 'Follows', render: (p) => fmtSigned(p.netFollows), align: 'right' },
  { key: 'earnings', label: 'Earn.', render: (p) => fmtMoney(p.earnings), align: 'right' },
];

export default function PostsSection({ report }: { report: Report }) {
  const own = useMemo(() => report.posts.filter((p) => p.isOwn), [report.posts]);
  return (
    <Section id="posts" title="Post performance" subtitle="Lifetime totals per post from the Content export.">
      <TopBottom posts={own} />
      <PostTable posts={report.posts} />
    </Section>
  );
}

function TopBottom({ posts }: { posts: Post[] }) {
  const [rank, setRank] = useState<RankKey>('views');
  const def = RANKS.find((r) => r.value === rank)!;
  const eligible = posts.filter((p) => p[rank] != null && (rank !== 'engagementRate' || (p.impressions ?? 0) >= MIN_IMPRESSIONS_FOR_RATE));
  const sorted = [...eligible].sort((a, b) => (b[rank] as number) - (a[rank] as number));
  const top = sorted.slice(0, 5);
  const bottom = sorted.length > 5 ? sorted.slice(-5).reverse() : [];
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold text-slate-800">Top and bottom posts</h3>
        <Tabs value={rank} options={RANKS} onChange={setRank} />
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {eligible.length} of your posts have this metric.
        {rank === 'engagementRate' && ` Only posts with ${MIN_IMPRESSIONS_FOR_RATE}+ impressions count, so tiny posts don't top the list by chance.`}
        {rank === 'distribution' && " Meta's score compares each post with your Page's typical post (+1x = above typical)."}
      </p>
      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <RankList title="Top 5" tone="emerald" posts={top} value={(p) => def.fmt(p[rank] as number)} />
        <RankList title="Bottom 5" tone="rose" posts={bottom} value={(p) => def.fmt(p[rank] as number)} />
      </div>
    </Card>
  );
}

function RankList({ title, posts, value, tone }: { title: string; posts: Post[]; value: (p: Post) => string; tone: 'emerald' | 'rose' }) {
  return (
    <div>
      <div className={`mb-2 text-xs font-semibold uppercase tracking-wide ${tone === 'emerald' ? 'text-emerald-700' : 'text-rose-700'}`}>{title}</div>
      {posts.length === 0 ? <p className="text-sm text-slate-400">Not enough posts.</p> : (
        <ol className="space-y-2">
          {posts.map((p, i) => (
            <li key={p.id} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-slate-50">
              <span className="w-4 text-xs text-slate-400">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <a href={p.permalink} target="_blank" rel="noreferrer" className="block truncate text-sm text-slate-800 hover:text-indigo-600" title={p.title}>{shortTitle(p.title, 70)}</a>
                <div className="text-xs text-slate-500">{p.type} · {formatShortDate(p.publishDate)}</div>
              </div>
              <span className="text-sm font-semibold tabular-nums text-slate-900">{value(p)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function PostTable({ posts }: { posts: Post[] }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'views', dir: -1 });
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [showTagged, setShowTagged] = useState(false);
  const [limit, setLimit] = useState(25);
  const types = useMemo(() => [...new Set(posts.map((p) => p.type))].sort(), [posts]);
  const taggedCount = posts.filter((p) => !p.isOwn).length;

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return posts
      .filter((p) => (showTagged || p.isOwn) && (type === 'all' || p.type === type) && (!needle || p.title.toLowerCase().includes(needle)))
      .sort((a, b) => {
        const x = a[sort.key];
        const y = b[sort.key];
        if (x == null && y == null) return 0;
        if (x == null) return 1; // no-data always sinks to the bottom
        if (y == null) return -1;
        return (typeof x === 'string' ? x.localeCompare(y as string) : (x as number) - (y as number)) * sort.dir;
      });
  }, [posts, q, type, showTagged, sort]);

  return (
    <Card className="p-0">
      <div className="no-print flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
        <h3 className="mr-auto font-semibold text-slate-800">All posts <span className="font-normal text-slate-400">({rows.length})</span></h3>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search captions…"
          className="w-48 rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
        <select value={type} onChange={(e) => setType(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
          <option value="all">All types</option>
          {types.map((t) => <option key={t}>{t}</option>)}
        </select>
        {taggedCount > 0 && (
          <label className="flex items-center gap-1.5 text-sm text-slate-600">
            <input type="checkbox" checked={showTagged} onChange={(e) => setShowTagged(e.target.checked)} className="accent-indigo-600" />
            Show {taggedCount} tagged post{taggedCount > 1 ? 's' : ''} by other Pages
          </label>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Post</th>
              {COLUMNS.map((c) => (
                <th key={c.key} className={`whitespace-nowrap px-3 py-2 font-medium ${c.align === 'right' ? 'text-right' : 'text-left'}`}>
                  <button className="hover:text-slate-900" onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? (s.dir === 1 ? -1 : 1) : -1 }))}>
                    {c.label}{sort.key === c.key ? (sort.dir === -1 ? ' ↓' : ' ↑') : ''}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.slice(0, limit).map((p) => (
              <tr key={p.id} className={p.isOwn ? 'hover:bg-slate-50' : 'bg-amber-50/40'}>
                <td className="max-w-xs px-4 py-2">
                  <a href={p.permalink} target="_blank" rel="noreferrer" className="block truncate text-slate-800 hover:text-indigo-600" title={p.title}>{shortTitle(p.title, 60)}</a>
                  {!p.isOwn && <Badge tone="amber">Tagged you · {p.pageName}</Badge>}
                </td>
                {COLUMNS.map((c) => (
                  <td key={c.key} className={`whitespace-nowrap px-3 py-2 tabular-nums text-slate-600 ${c.align === 'right' ? 'text-right' : ''}`}>{c.render(p)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <div className="no-print border-t border-slate-100 p-3 text-center">
          <button className="text-sm font-medium text-indigo-600 hover:text-indigo-500" onClick={() => setLimit((l) => l + 50)}>Show more ({rows.length - limit} left)</button>
        </div>
      )}
    </Card>
  );
}
