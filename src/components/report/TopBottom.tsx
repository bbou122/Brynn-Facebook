import { useState } from 'react';
import type { Post } from '../../lib/types';
import type { View } from '../../lib/view';
import { categoryOf, formatOf, type MetaMap } from '../../lib/categories';
import { explainPost, shortTitle } from '../../lib/findings';
import { formatDate } from '../../lib/dates';
import { fmtInt, fmtPct, fmtSec } from '../../lib/format';
import { Card, Section, Tabs } from '../ui';
import { CategorySelect, PaidSelect, PostPreview } from './PostBits';

type Rank = 'views' | 'interactions' | 'shares' | 'pctWatched';
const RANKS: { value: Rank; label: string }[] = [
  { value: 'views', label: 'Views' },
  { value: 'interactions', label: 'Engagement' },
  { value: 'shares', label: 'Shares' },
  { value: 'pctWatched', label: 'Retention' },
];
type Fmt = 'all' | 'Reels' | 'Photos' | 'Other posts';

export default function TopBottom({ view, meta }: { view: View; meta: MetaMap }) {
  const [rank, setRank] = useState<Rank>('views');
  const [fmt, setFmt] = useState<Fmt>('all');
  const n = view.listSize;
  // Posts without the metric are left out rather than ranked as zero.
  const eligible = view.posts.filter((p) => p[rank] != null && (fmt === 'all' || formatOf(p) === fmt));
  const sorted = [...eligible].sort((a, b) => (b[rank] as number) - (a[rank] as number));
  const top = sorted.slice(0, n);
  const bottom = sorted.length > n ? sorted.slice(-Math.min(n, sorted.length - n)).reverse() : [];
  const formats = (['all', ...view.formats.map((f) => f.format)] as Fmt[]).map((f) => ({ value: f, label: f === 'all' ? 'All formats' : f }));

  return (
    <Section id="topbottom" title="03 · Top & bottom posts"
      subtitle={`${n} top and ${n} bottom ${view.range.kind === 'month' ? 'for the month' : 'for the full period'}. Hover a preview to add a screenshot. Lifetime totals from the Content export.`}
      actions={<><Tabs value={rank} options={RANKS} onChange={setRank} /><Tabs value={fmt} options={formats} onChange={setFmt} /></>}>
      <p className="-mt-2 text-xs text-slate-500">
        {eligible.length} post{eligible.length === 1 ? '' : 's'} ranked by {RANKS.find((r) => r.value === rank)!.label.toLowerCase()}
        {rank === 'pctWatched' && ' (average % of the video watched; videos only)'}.
        {fmt === 'all' && ' Pick a format to compare like with like.'}
      </p>
      <div className="grid gap-6 xl:grid-cols-2">
        <List title={`Top ${top.length}`} tone="top" posts={top} view={view} meta={meta} />
        <List title={`Bottom ${bottom.length}`} tone="bottom" posts={bottom} view={view} meta={meta} />
      </div>
    </Section>
  );
}

function List({ title, tone, posts, view, meta }: { title: string; tone: 'top' | 'bottom'; posts: Post[]; view: View; meta: MetaMap }) {
  return (
    <div className="space-y-3">
      <div className={`text-sm font-bold uppercase tracking-wide ${tone === 'top' ? 'text-emerald-700' : 'text-rose-700'}`}>{title}</div>
      {posts.length === 0 ? <Card><p className="text-sm text-slate-400">Not enough posts to fill this list.</p></Card> : posts.map((p, i) => (
        <PostCard key={p.id} post={p} rank={i + 1} tone={tone} view={view} meta={meta} />
      ))}
    </div>
  );
}

function PostCard({ post: p, rank, tone, view, meta }: { post: Post; rank: number; tone: 'top' | 'bottom'; view: View; meta: MetaMap }) {
  const cat = categoryOf(p, meta);
  const { why, rec } = explainPost(p, view, tone);
  const stats: [string, string][] = [
    ['Views', fmtInt(p.views)],
    ['Impressions', fmtInt(p.impressions)],
    ['Engagement', fmtInt(p.interactions)],
    ['Shares', fmtInt(p.shares)],
    ['Link clicks', 'N/A'],
    ['Length', fmtSec(p.durationSec)],
    ['Avg watch', fmtSec(p.avgSecondsViewed)],
    ['Retention', p.pctWatched == null ? '–' : fmtPct(p.pctWatched, 0)],
  ];
  return (
    <Card className="p-4">
      <div className="flex gap-3">
        <PostPreview post={p} meta={meta} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <span className={`text-sm font-bold ${tone === 'top' ? 'text-emerald-700' : 'text-rose-700'}`}>#{rank}</span>
            <a href={p.permalink} target="_blank" rel="noreferrer" className="line-clamp-2 text-sm font-medium text-slate-800 hover:text-brand-600" title={p.title}>
              {shortTitle(p.title, 110)} ↗
            </a>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span>{formatDate(p.publishDate)}</span>
            <span>Facebook · {p.type}</span>
            <CategorySelect post={p} value={cat.name} manual={cat.manual} />
            <PaidSelect post={p} meta={meta} />
          </div>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-4 gap-x-3 gap-y-1.5 rounded-lg bg-blush-50 p-2 text-xs">
        {stats.map(([k, v]) => (
          <div key={k}><dt className="text-slate-500">{k}</dt><dd className={`font-semibold tabular-nums ${v === 'N/A' ? 'text-slate-300' : 'text-slate-800'}`}>{v}</dd></div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-slate-600"><span className="font-semibold text-brand-600">Why: </span>{why}</p>
      <p className="mt-1 text-xs text-slate-600"><span className="font-semibold text-brand-600">Next: </span>{rec}</p>
    </Card>
  );
}
