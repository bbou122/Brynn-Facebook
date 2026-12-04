import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts';
import type { Report, SlotStat } from '../../lib/types';
import { formatShortDate } from '../../lib/dates';
import { fmtCompact, fmtInt, fmtMoney, fmtPct, fmtSigned } from '../../lib/format';
import { OUTLIER_RULE, shortTitle, typePlural } from '../../lib/insights';
import { COLORS, Card, SERIES, Section, Tabs } from '../ui';
import { TipBox } from './TrendsSection';

export default function InsightsSection({ report }: { report: Report }) {
  const { insights } = report;
  const own = useMemo(() => report.posts.filter((p) => p.isOwn), [report.posts]);
  const byId = useMemo(() => new Map(report.posts.map((p) => [p.id, p])), [report.posts]);

  return (
    <Section id="insights" title="Content insights" subtitle="Based on your own posts only (tagged posts by other Pages are excluded).">
      {insights.outliers.length > 0 && (
        <Card className="border-amber-200 bg-gradient-to-br from-amber-50 to-white">
          <h3 className="font-semibold text-amber-900">Outlier posts</h3>
          <p className="mt-0.5 text-xs text-amber-800/80">{OUTLIER_RULE} Your median post got {fmtInt(insights.medianPostViews)} views.</p>
          <ul className="mt-3 space-y-2">
            {insights.outliers.slice(0, 5).map((o) => {
              const p = byId.get(o.postId)!;
              return (
                <li key={o.postId} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                  <a href={p.permalink} target="_blank" rel="noreferrer" className="font-medium text-slate-800 hover:text-indigo-600">{shortTitle(p.title, 70)}</a>
                  <span className="text-xs text-slate-500">{p.type} · {formatShortDate(p.publishDate)}</span>
                  <span className="text-xs font-semibold text-amber-800">{fmtCompact(o.views)} views · {o.timesMedian.toFixed(0)}× median · {fmtPct(o.shareOfViews, 0)} of all post views</span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Card>
        <h3 className="font-semibold text-slate-800">Post types</h3>
        <div className="mt-4 grid gap-6 lg:grid-cols-5">
          <div className="overflow-x-auto lg:col-span-3">
            <table className="w-full text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr className="border-b border-slate-100">
                  <th className="py-2 text-left font-medium">Type</th>
                  <th className="py-2 text-right font-medium">Posts</th>
                  <th className="py-2 text-right font-medium">Median views</th>
                  <th className="py-2 text-right font-medium">Avg views</th>
                  <th className="py-2 text-right font-medium">Engagement</th>
                  <th className="py-2 text-right font-medium">Follows</th>
                  <th className="py-2 text-right font-medium">Earnings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {insights.byType.map((t, i) => (
                  <tr key={t.type}>
                    <td className="py-2"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: SERIES[i % SERIES.length] }} />{typePlural(t.type)}</td>
                    <td className="py-2 text-right text-slate-600">{t.count}</td>
                    <td className="py-2 text-right font-medium text-slate-900">{fmtInt(t.medianViews)}</td>
                    <td className="py-2 text-right text-slate-600">{fmtInt(t.avgViews)}</td>
                    <td className="py-2 text-right text-slate-600">{fmtPct(t.engagementRate)}</td>
                    <td className="py-2 text-right text-slate-600">{fmtSigned(t.netFollows)}</td>
                    <td className="py-2 text-right text-slate-600">{fmtMoney(t.earnings)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-slate-500">Median shows a typical post; average is pulled up by viral hits.</p>
          </div>
          <div className="lg:col-span-2">
            <div className="mb-2 text-xs font-medium text-slate-500">Share of posts vs share of views</div>
            <div className="space-y-3">
              {insights.byType.map((t, i) => (
                <div key={t.type} className="text-xs">
                  <div className="mb-1 flex justify-between text-slate-600"><span>{typePlural(t.type)}</span><span className="tabular-nums">{fmtPct(t.shareOfPosts, 0)} of posts → {fmtPct(t.shareOfViews, 0)} of views</span></div>
                  <div className="h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full opacity-40" style={{ width: `${t.shareOfPosts * 100}%`, background: SERIES[i % SERIES.length] }} /></div>
                  <div className="mt-0.5 h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full" style={{ width: `${t.shareOfViews * 100}%`, background: SERIES[i % SERIES.length] }} /></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <TimingChart title="Best day to post" slots={insights.byWeekday} />
        <TimingChart title="Best hour to post" slots={insights.byHour} hourly />
      </div>

      <Card>
        <h3 className="font-semibold text-slate-800">Video length vs watch time</h3>
        <p className="mt-0.5 text-xs text-slate-500">
          {insights.videoCount} videos with watch data.
          {insights.durationWatchCorrelation != null && <> Correlation between length and average seconds watched: <span className="font-medium text-slate-700">{insights.durationWatchCorrelation.toFixed(2)}</span> ({describeCorrelation(insights.durationWatchCorrelation)}).</>}
        </p>
        <div className="mt-4 grid gap-6 lg:grid-cols-5">
          <div className="h-64 lg:col-span-3">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 8, right: 12, left: 0, bottom: 12 }}>
                <CartesianGrid stroke={COLORS.grid} />
                <XAxis type="number" dataKey="durationSec" name="Length" unit="s" tick={{ fontSize: 11, fill: '#64748b' }} label={{ value: 'Video length (s)', position: 'insideBottom', offset: -6, fontSize: 11, fill: '#64748b' }} />
                <YAxis type="number" dataKey="avgSecondsViewed" name="Avg watched" unit="s" tick={{ fontSize: 11, fill: '#64748b' }} width={44} />
                <ZAxis type="number" dataKey="views" range={[30, 400]} />
                <Tooltip content={({ active, payload }) => active && payload?.length ? (
                  <TipBox title={shortTitle(payload[0].payload.title, 50)} label="Avg watched" value={`${payload[0].payload.avgSecondsViewed.toFixed(1)}s of ${payload[0].payload.durationSec}s`} extra={`${fmtInt(payload[0].payload.views)} views`} />
                ) : null} />
                <Scatter data={own.filter((p) => p.durationSec != null && p.avgSecondsViewed != null)} fill={COLORS.primary} fillOpacity={0.6} />
              </ScatterChart>
            </ResponsiveContainer>
            <p className="text-center text-xs text-slate-400">Bubble size = views</p>
          </div>
          <div className="lg:col-span-2">
            <table className="w-full text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr className="border-b border-slate-100">
                  <th className="py-2 text-left font-medium">Length</th>
                  <th className="py-2 text-right font-medium">Videos</th>
                  <th className="py-2 text-right font-medium">Avg watch</th>
                  <th className="py-2 text-right font-medium">% watched</th>
                  <th className="py-2 text-right font-medium">Avg views</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {insights.durationBuckets.map((b) => (
                  <tr key={b.label} className={b.count ? '' : 'text-slate-300'}>
                    <td className="py-2">{b.label}</td>
                    <td className="py-2 text-right">{b.count}</td>
                    <td className="py-2 text-right">{b.count ? `${b.avgWatch.toFixed(1)}s` : '–'}</td>
                    <td className="py-2 text-right">{b.count ? fmtPct(b.avgPctWatched, 0) : '–'}</td>
                    <td className="py-2 text-right">{b.count ? fmtInt(b.avgViews) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-slate-500">% watched = average seconds viewed ÷ length, capped at 100% (replays can push it higher).</p>
          </div>
        </div>
      </Card>
    </Section>
  );
}

function describeCorrelation(r: number) {
  const a = Math.abs(r);
  const s = a < 0.2 ? 'little or no relationship' : a < 0.5 ? 'a weak relationship' : a < 0.7 ? 'a moderate relationship' : 'a strong relationship';
  return a < 0.2 ? s : `${s}; longer videos tend to get ${r > 0 ? 'more' : 'fewer'} seconds watched`;
}

function TimingChart({ title, slots, hourly }: { title: string; slots: SlotStat[]; hourly?: boolean }) {
  const [measure, setMeasure] = useState<'medianViews' | 'count'>('medianViews');
  const data = hourly ? slots.filter((s) => s.count > 0) : slots;
  const eligible = slots.filter((s) => s.count >= 3);
  const best = eligible.length ? eligible.reduce((a, b) => (b.medianViews > a.medianViews ? b : a)) : null;
  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold text-slate-800">{title}</h3>
        <Tabs value={measure} options={[{ value: 'medianViews', label: 'Median views' }, { value: 'count', label: 'Posts' }]} onChange={setMeasure} />
      </div>
      <p className="mt-0.5 text-xs text-slate-500">
        {best ? <>Best: <span className="font-medium text-slate-700">{best.label}</span> ({fmtInt(best.medianViews)} median views, {best.count} posts). </> : 'Not enough posts per slot yet. '}
        Slots with fewer than 3 posts are greyed out. Times are as exported (Page time zone).
      </p>
      <div className="mt-3 h-52">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={COLORS.grid} vertical={false} />
            <XAxis dataKey="label" tickFormatter={(l: string) => (hourly ? l : l.slice(0, 3))} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} interval={hourly ? 'preserveStartEnd' : 0} />
            <YAxis tickFormatter={fmtCompact} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} width={40} />
            <Tooltip cursor={{ fill: '#f1f5f9' }} content={({ active, payload }) => active && payload?.length ? (
              <TipBox title={payload[0].payload.label} label="Median views" value={fmtInt(payload[0].payload.medianViews)}
                extra={`${payload[0].payload.count} posts · avg ${fmtInt(payload[0].payload.avgViews)} · eng. ${fmtPct(payload[0].payload.engagementRate)}`} />
            ) : null} />
            <Bar dataKey={measure} radius={[4, 4, 0, 0]}>
              {data.map((s) => (
                <Cell key={s.key} fill={s.count < 3 ? '#cbd5e1' : best && s.key === best.key ? COLORS.tertiary : COLORS.primary} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
