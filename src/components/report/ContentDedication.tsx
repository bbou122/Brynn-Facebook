import type { View } from '../../lib/view';
import { CATEGORIES } from '../../lib/categories';
import { fmtCompact, fmtInt, fmtMoney, fmtPct, fmtSigned } from '../../lib/format';
import { Card, ChartPanel, Section } from '../ui';

export default function ContentDedication({ view }: { view: View }) {
  const used = view.dedication.filter((c) => c.posts > 0);
  return (
    <Section id="content" title="02 · Content dedication"
      subtitle="Each post has one primary category. Categories are suggested from caption keywords (shown in italics in the tracker); change any of them in the Top & bottom cards or the Content tracker.">
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-brand-600 text-xs uppercase tracking-wide text-white">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Category</th>
              <th className="px-3 py-2 text-right font-medium">Posts</th>
              <th className="px-3 py-2 text-right font-medium">% of content</th>
              <th className="px-3 py-2 text-right font-medium">Views</th>
              <th className="px-3 py-2 text-right font-medium">Engagement</th>
              <th className="px-3 py-2 text-right font-medium">Shares</th>
              <th className="px-3 py-2 text-right font-medium">Avg retention</th>
              <th className="px-4 py-2 text-right font-medium">Avg views / post</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-blush-100 tabular-nums">
            {used.map((c, i) => (
              <tr key={c.name} className={i % 2 ? 'bg-blush-50' : ''}>
                <td className="px-4 py-2 font-medium text-slate-800">
                  <span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: c.color }} />{c.name}
                </td>
                <td className="px-3 py-2 text-right">{c.posts}</td>
                <td className="px-3 py-2 text-right">{fmtPct(c.shareOfPosts, 0)}</td>
                <td className="px-3 py-2 text-right">{fmtInt(c.views)}</td>
                <td className="px-3 py-2 text-right">{fmtInt(c.interactions)}</td>
                <td className="px-3 py-2 text-right">{fmtInt(c.shares)}</td>
                <td className="px-3 py-2 text-right" title="Average % of each video watched (videos only)">{c.avgRetention == null ? '–' : fmtPct(c.avgRetention, 0)}</td>
                <td className="px-4 py-2 text-right font-medium">{fmtInt(c.avgViews)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {CATEGORIES.length > used.length && (
          <p className="border-t border-blush-100 px-4 py-2 text-xs text-slate-500">
            No posts: {CATEGORIES.filter((c) => !used.some((u) => u.name === c.name)).map((c) => c.name).join(', ')}.
          </p>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <h3 className="font-semibold text-brand-600">Investment vs results</h3>
          <p className="mt-0.5 text-xs text-slate-500">Share of posts (light bar) compared with share of views (solid bar).</p>
          <ChartPanel className="mt-3 space-y-3">
            {used.map((c) => (
              <div key={c.name} className="text-xs">
                <div className="mb-1 flex justify-between text-slate-700">
                  <span>{c.name}</span>
                  <span className="tabular-nums">{fmtPct(c.shareOfPosts, 0)} of posts → {fmtPct(c.shareOfViews, 0)} of views</span>
                </div>
                <div className="h-1.5 rounded-full bg-white"><div className="h-1.5 rounded-full opacity-35" style={{ width: `${c.shareOfPosts * 100}%`, background: c.color }} /></div>
                <div className="mt-0.5 h-1.5 rounded-full bg-white"><div className="h-1.5 rounded-full" style={{ width: `${c.shareOfViews * 100}%`, background: c.color }} /></div>
              </div>
            ))}
          </ChartPanel>
        </Card>
        <Card className="lg:col-span-2">
          <h3 className="font-semibold text-brand-600">Formats</h3>
          <p className="mt-0.5 text-xs text-slate-500">Tracked separately from topics.</p>
          <table className="mt-3 w-full text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-500">
              <tr className="border-b border-blush-100">
                <th className="py-2 text-left font-medium">Format</th>
                <th className="py-2 text-right font-medium">Posts</th>
                <th className="py-2 text-right font-medium">Median views</th>
                <th className="py-2 text-right font-medium">Eng. rate</th>
                <th className="py-2 text-right font-medium">Views</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blush-100 tabular-nums">
              {view.formats.map((f) => (
                <tr key={f.format}>
                  <td className="py-2">{f.format}</td>
                  <td className="py-2 text-right">{f.posts}</td>
                  <td className="py-2 text-right font-medium">{fmtInt(f.medianViews)}</td>
                  <td className="py-2 text-right">{fmtPct(f.engagementRate)}</td>
                  <td className="py-2 text-right">{fmtCompact(f.views)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-slate-500">Paid vs organic: mark posts in the Content tracker. Ad spend needs a separate Ads Manager export.</p>
        </Card>
      </div>

      <Card className="overflow-x-auto p-0">
        <div className="px-4 pt-4">
          <h3 className="font-semibold text-brand-600">Post types</h3>
          <p className="mt-0.5 text-xs text-slate-500">By Meta's post type. Engagement % is reactions, comments and shares ÷ impressions. Follows and earnings are lifetime totals for those posts.</p>
        </div>
        <table className="mt-3 w-full text-sm">
          <thead className="bg-brand-600 text-xs uppercase tracking-wide text-white">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Post type</th>
              <th className="px-3 py-2 text-right font-medium">Posts</th>
              <th className="px-3 py-2 text-right font-medium">Avg views</th>
              <th className="px-3 py-2 text-right font-medium">Engagement %</th>
              <th className="px-3 py-2 text-right font-medium">Follows</th>
              <th className="px-4 py-2 text-right font-medium">Earnings</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-blush-100 tabular-nums">
            {view.postTypes.map((t, i) => (
              <tr key={t.type} className={i % 2 ? 'bg-blush-50' : ''}>
                <td className="px-4 py-2 font-medium text-slate-800">{t.label}</td>
                <td className="px-3 py-2 text-right">{t.posts}</td>
                <td className="px-3 py-2 text-right font-medium">{fmtInt(t.avgViews)}</td>
                <td className="px-3 py-2 text-right">{fmtPct(t.engagementRate)}</td>
                <td className="px-3 py-2 text-right">{fmtSigned(t.netFollows)}</td>
                <td className="px-4 py-2 text-right">{fmtMoney(t.earnings)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {view.postTypes.length === 0 && <p className="px-4 py-3 text-sm text-slate-400">No posts in this period.</p>}
      </Card>
    </Section>
  );
}
