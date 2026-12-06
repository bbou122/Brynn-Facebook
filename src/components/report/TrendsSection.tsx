import { useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Report } from '../../lib/types';
import type { View } from '../../lib/view';
import { SPIKE_METRICS, SPIKE_RULE, type SpikeMetric } from '../../lib/metrics';
import { categoryOf, type MetaMap } from '../../lib/categories';
import { shortTitle, spikeNote } from '../../lib/findings';
import { formatDate, formatShortDate } from '../../lib/dates';
import { fmtCompact, fmtInt } from '../../lib/format';
import { categoryColor } from '../../lib/view';
import { COLORS, Card, ChartPanel, Section, Tabs } from '../ui';
import { PostPreview } from './PostBits';

export default function TrendsSection({ report, view, meta }: { report: Report; view: View; meta: MetaMap }) {
  const [metric, setMetric] = useState<SpikeMetric>('views');
  const label = SPIKE_METRICS.find((m) => m.key === metric)!.label;
  const byId = useMemo(() => new Map(report.posts.map((p) => [p.id, p])), [report.posts]);
  const postDays = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of view.posts) m.set(p.publishDate, (m.get(p.publishDate) ?? 0) + 1);
    return m;
  }, [view.posts]);

  const data = useMemo(() => {
    const have = new Map(report.daily.map((d) => [d.date, d]));
    const dates = [...report.daily.map((d) => d.date), ...report.missingDays]
      .filter((d) => d >= view.range.start && d <= view.range.end)
      .sort();
    return dates.map((date) => ({ x: date, value: have.get(date)?.[metric] ?? null, posts: postDays.get(date) ?? 0 }));
  }, [report, view.range, metric, postDays]);

  const spikes = view.spikes[metric];

  return (
    <Section id="spikes" title="04 · Performance spikes"
      subtitle="Daily trend with numbered markers for big spikes. Each spike lists the posts published just before it."
      actions={<Tabs value={metric} options={SPIKE_METRICS.map((m) => ({ value: m.key, label: m.label }))} onChange={setMetric} />}>
      <Card>
        <ChartPanel>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 20, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={COLORS.primary} stopOpacity={0.3} />
                    <stop offset="100%" stopColor={COLORS.primary} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={COLORS.grid} vertical={false} />
                <XAxis dataKey="x" tickFormatter={formatShortDate} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} minTickGap={28} />
                <YAxis tickFormatter={fmtCompact} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} width={44} />
                <Tooltip content={({ active, payload }) => active && payload?.length ? (
                  <TipBox title={formatDate(payload[0].payload.x)} label={label}
                    value={payload[0].payload.value == null ? 'no data' : fmtInt(payload[0].payload.value)}
                    extra={payload[0].payload.posts ? `${payload[0].payload.posts} post(s) published` : undefined} />
                ) : null} />
                <Area type="monotone" dataKey="value" stroke={COLORS.primary} strokeWidth={1.75} fill="url(#fill)" connectNulls={false} isAnimationActive={false} />
                {spikes.map((s) => (
                  <ReferenceDot key={s.peakDate} x={s.peakDate} y={s.peakValue} r={9} fill={COLORS.pink} stroke="white" strokeWidth={2}
                    label={{ value: s.n, fill: 'white', fontSize: 10, fontWeight: 700 }} />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartPanel>
      </Card>

      {spikes.length === 0 ? (
        <Card><p className="text-sm text-slate-500">No big spikes in {label.toLowerCase()} in this period.</p></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {spikes.map((s) => (
            <Card key={s.start}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-hot text-sm font-bold text-white">{s.n}</span>
                <span className="font-semibold text-slate-800">{s.start === s.end ? formatDate(s.start) : `${formatShortDate(s.start)} – ${formatDate(s.end)}`}</span>
                <span className="text-xs text-slate-500">peak {fmtInt(s.peakValue)} {label.toLowerCase()} · {s.ratio.toFixed(1)}× the ~{fmtInt(s.baseline)}/day around it</span>
              </div>
              {s.postIds.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No posts of yours were published in the 3 days before. An older post may have resurfaced, or reach came from shares or tags.</p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {s.postIds.slice(0, 3).map((id) => {
                    const p = byId.get(id)!;
                    const cat = categoryOf(p, meta).name;
                    const note = spikeNote(p, view);
                    return (
                      <li key={id} className="flex gap-3">
                        <PostPreview post={p} meta={meta} size="sm" />
                        <div className="min-w-0 text-xs">
                          <a href={p.permalink} target="_blank" rel="noreferrer" className="line-clamp-1 text-sm font-medium text-slate-800 hover:text-brand-600">{shortTitle(p.title, 80)} ↗</a>
                          <div className="mt-0.5 text-slate-500">
                            {p.type} · {formatShortDate(p.publishDate)} · {fmtCompact(p.views)} views ·{' '}
                            <span style={{ color: categoryColor(cat) }} className="font-medium">{cat}</span>
                          </div>
                          <div className="mt-1 text-slate-600"><span className="font-semibold text-brand-600">Driver: </span>{note.driver}</div>
                          <div className="text-slate-600"><span className="font-semibold text-brand-600">Replicate: </span>{note.idea}</div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          ))}
        </div>
      )}
      <p className="text-xs text-slate-500"><span className="font-medium">How spikes are found:</span> {SPIKE_RULE}</p>
    </Section>
  );
}

export function TipBox({ title, value, label, extra }: { title: string; value: string; label: string; extra?: string }) {
  return (
    <div className="rounded-lg border border-blush-200 bg-white px-3 py-2 text-xs shadow-md">
      <div className="font-medium text-slate-800">{title}</div>
      <div className="mt-0.5 text-slate-600">{label}: <span className="font-semibold tabular-nums text-slate-900">{value}</span></div>
      {extra && <div className="mt-0.5 text-slate-500">{extra}</div>}
    </div>
  );
}
