import { useMemo, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ReferenceArea, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DailyRow, Report } from '../../lib/types';
import { formatDate, formatShortDate } from '../../lib/dates';
import { fmtCompact, fmtInt, fmtMoney } from '../../lib/format';
import { SPIKE_RULE } from '../../lib/metrics';
import { shortTitle } from '../../lib/insights';
import { Badge, COLORS, Card, Section, Tabs } from '../ui';

type MetricKey = 'views' | 'impressions' | 'interactions' | 'netFollows' | 'earnings';
const METRICS: { value: MetricKey; label: string }[] = [
  { value: 'views', label: 'Views' },
  { value: 'impressions', label: 'Impressions' },
  { value: 'interactions', label: 'Interactions' },
  { value: 'netFollows', label: 'Net follows' },
  { value: 'earnings', label: 'Earnings' },
];

export default function TrendsSection({ report }: { report: Report }) {
  const [metric, setMetric] = useState<MetricKey>('views');
  const [grain, setGrain] = useState<'daily' | 'weekly'>('daily');
  const fmt = metric === 'earnings' ? fmtMoney : fmtInt;
  const byId = useMemo(() => new Map(report.posts.map((p) => [p.id, p])), [report.posts]);
  const postDays = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of report.posts) if (p.isOwn) m.set(p.publishDate, (m.get(p.publishDate) ?? 0) + 1);
    return m;
  }, [report.posts]);

  type Point = { x: string; value: number | null; posts?: number; partial?: boolean; days?: number };
  const data = useMemo((): Point[] => {
    if (grain === 'weekly') {
      return report.weekly.map((w) => ({ x: w.weekStart, value: w[metric], partial: w.partial, days: w.daysWithData }));
    }
    // Fill gaps so missing days appear as breaks rather than being joined up.
    const have = new Map(report.daily.map((d) => [d.date, d]));
    const all = [...report.daily.map((d) => d.date), ...report.missingDays].sort();
    return all.map((date) => ({ x: date, value: (have.get(date) as DailyRow | undefined)?.[metric] ?? null, posts: postDays.get(date) ?? 0 }));
  }, [grain, metric, report, postDays]);

  const spikes = report.events.filter((e) => e.kind === 'spike').sort((a, b) => b.peakValue - b.baseline - (a.peakValue - a.baseline));
  const dips = report.events.filter((e) => e.kind === 'dip');
  const showEvents = grain === 'daily' && metric === 'views';

  return (
    <Section id="trends" title="Trends" subtitle="Daily or weekly (Monday-start) totals from the Page Activity export."
      actions={<><Tabs value={metric} options={METRICS} onChange={setMetric} /><Tabs value={grain} options={[{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }]} onChange={setGrain} /></>}>
      <Card>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            {grain === 'weekly' ? (
              <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={COLORS.grid} vertical={false} />
                <XAxis dataKey="x" tickFormatter={formatShortDate} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis tickFormatter={(v) => (metric === 'earnings' ? `$${v}` : fmtCompact(v))} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} width={48} />
                <Tooltip cursor={{ fill: '#f1f5f9' }} content={({ active, payload }) => active && payload?.length ? (
                  <TipBox title={`Week of ${formatDate(payload[0].payload.x)}`} value={fmt(payload[0].payload.value)} label={METRICS.find((m) => m.value === metric)!.label}
                    extra={payload[0].payload.partial ? `Partial week (${payload[0].payload.days} days)` : undefined} />
                ) : null} />
                <Bar dataKey="value" fill={COLORS.primary} radius={[4, 4, 0, 0]} />
              </BarChart>
            ) : (
              <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={COLORS.primary} stopOpacity={0.25} />
                    <stop offset="100%" stopColor={COLORS.primary} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={COLORS.grid} vertical={false} />
                <XAxis dataKey="x" tickFormatter={formatShortDate} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} minTickGap={32} />
                <YAxis tickFormatter={(v) => (metric === 'earnings' ? `$${v}` : fmtCompact(v))} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} width={48} />
                <Tooltip content={({ active, payload }) => active && payload?.length ? (
                  <TipBox title={formatDate(payload[0].payload.x)} value={payload[0].payload.value == null ? 'no data' : fmt(payload[0].payload.value)}
                    label={METRICS.find((m) => m.value === metric)!.label}
                    extra={payload[0].payload.posts ? `${payload[0].payload.posts} post(s) published` : undefined} />
                ) : null} />
                {showEvents && spikes.map((e) => e.start !== e.end && (
                  <ReferenceArea key={e.start} x1={e.start} x2={e.end} fill={COLORS.tertiary} fillOpacity={0.12} />
                ))}
                <Area type="monotone" dataKey="value" stroke={COLORS.primary} strokeWidth={1.75} fill="url(#fill)" connectNulls={false} isAnimationActive={false} />
                {showEvents && report.events.map((e) => (
                  <ReferenceDot key={e.peakDate} x={e.peakDate} y={e.peakValue} r={4} fill={e.kind === 'spike' ? COLORS.tertiary : COLORS.negative} stroke="white" strokeWidth={1.5} />
                ))}
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>
        {showEvents && report.events.length > 0 && (
          <p className="mt-2 text-xs text-slate-500"><span className="text-amber-500">●</span> spike · <span className="text-rose-500">●</span> dip</p>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h3 className="font-semibold text-slate-800">Spikes and the posts behind them</h3>
          <p className="mt-0.5 text-xs text-slate-500">Biggest first. Matched to your posts published from 3 days before each spike through its last day.</p>
          {spikes.length === 0 ? <p className="mt-4 text-sm text-slate-400">No spikes in daily views this period.</p> : (
            <ul className="mt-4 divide-y divide-slate-100">
              {spikes.slice(0, 8).map((e) => (
                <li key={e.start} className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-slate-800">{e.start === e.end ? formatDate(e.start) : `${formatShortDate(e.start)} – ${formatDate(e.end)}`}</span>
                    <Badge tone="amber">{e.ratio.toFixed(1)}× normal</Badge>
                    <span className="text-xs text-slate-500">peak {fmtInt(e.peakValue)} views vs ~{fmtInt(e.baseline)}/day</span>
                  </div>
                  {e.postIds.length ? (
                    <ul className="mt-2 space-y-1">
                      {e.postIds.slice(0, 3).map((id, i) => {
                        const p = byId.get(id)!;
                        return (
                          <li key={id} className="flex items-baseline gap-2 text-sm">
                            <span className={`shrink-0 text-xs ${i === 0 ? 'font-semibold text-amber-700' : 'text-slate-400'}`}>{i === 0 ? 'Likely driver' : 'Also posted'}</span>
                            <a href={p.permalink} target="_blank" rel="noreferrer" className="truncate text-slate-700 hover:text-indigo-600">{shortTitle(p.title, 80)}</a>
                            <span className="shrink-0 text-xs text-slate-400">{p.type} · {formatShortDate(p.publishDate)} · {fmtCompact(p.views)} views</span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : <p className="mt-1 text-sm text-slate-500">{e.note}</p>}
                </li>
              ))}
            </ul>
          )}
          {spikes.length > 8 && <p className="text-xs text-slate-400">Showing the 8 biggest of {spikes.length} spikes.</p>}
        </Card>
        <Card>
          <h3 className="font-semibold text-slate-800">Dips</h3>
          {dips.length === 0 ? <p className="mt-4 text-sm text-slate-400">No sharp drops.</p> : (
            <ul className="mt-3 space-y-2 text-sm">
              {dips.map((e) => (
                <li key={e.start} className="flex justify-between gap-2">
                  <span className="text-slate-700">{e.start === e.end ? formatShortDate(e.start) : `${formatShortDate(e.start)} – ${formatShortDate(e.end)}`}</span>
                  <span className="tabular-nums text-slate-500">{fmtInt(e.peakValue)} <span className="text-xs">vs ~{fmtInt(e.baseline)}</span></span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500"><span className="font-medium">How these are found:</span> {SPIKE_RULE}</p>
        </Card>
      </div>
    </Section>
  );
}

export function TipBox({ title, value, label, extra }: { title: string; value: string; label: string; extra?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <div className="font-medium text-slate-800">{title}</div>
      <div className="mt-0.5 text-slate-600">{label}: <span className="font-semibold tabular-nums text-slate-900">{value}</span></div>
      {extra && <div className="mt-0.5 text-slate-500">{extra}</div>}
    </div>
  );
}
