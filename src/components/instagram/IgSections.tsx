import { useMemo, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { IG_METRICS, igMetric, type IgMetric } from '../../lib/ig/parse';
import { igMonths, type IgFile, type IgRates, type IgSeries, type IgView } from '../../lib/ig/model';
import { addDays, daysBetween, formatDate, formatShortDate, weekday } from '../../lib/dates';
import { fmtCompact, fmtInt, fmtPct } from '../../lib/format';
import { pctChange, quantile } from '../../lib/stats';
import { shortTitle } from '../../lib/findings';
import { deleteIgBatch } from '../../lib/db';
import { Badge, Button, COLORS, Card, ChartPanel, Delta, Section, Tabs } from '../ui';
import { TipBox } from '../report/TrendsSection';
import IgUpload from './IgUpload';

// ---------------------------------------------------------------- 01 overview

function Sparkline({ values, color }: { values: (number | null)[]; color: string }) {
  const pts = values.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] != null);
  if (pts.length < 2) return <div className="h-8" />;
  const max = Math.max(...pts.map((p) => p[1]), 1);
  const w = 100;
  const h = 28;
  const x = (i: number) => (i / Math.max(values.length - 1, 1)) * w;
  const y = (v: number) => h - 2 - (v / max) * (h - 4);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-8 w-full">
      <path d={`${d} L${x(pts[pts.length - 1][0])},${h} L${x(pts[0][0])},${h} Z`} fill={color} opacity={0.12} />
      <path d={d} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const RATE_CARDS: { key: keyof IgRates; label: string; definition: string; color: string }[] = [
  { key: 'engagement', label: 'Interactions per view', definition: 'Interactions ÷ views. How often a view turns into a like, comment, save or share.', color: '#F5A400' },
  { key: 'followRate', label: 'Follow rate', definition: 'Follows ÷ profile visits. How convincing the profile is.', color: '#61BB46' },
];

export function IgOverview({ series, view }: { series: IgSeries; view: IgView }) {
  const t = view.totals;
  const p = view.prevTotals;
  const notTracked = series.coverage.reach.notTracked;
  return (
    <Section id="ig-overview" title="01 · Overview"
      subtitle={view.range.prev ? <>{view.range.label} compared with {view.range.prev.label}.</> : 'Totals for everything uploaded. Pick a month or "Last 30/90 days" to compare with the period before.'}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {IG_METRICS.map((m) => {
          const v = t[m.key];
          const untracked = m.key === 'reach' && notTracked && v == null;
          return (
            <Card key={m.key} className="flex flex-col p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-600">
                <span className="h-2 w-2 rounded-full" style={{ background: m.color }} />{m.label}
              </div>
              <div className={`mt-1.5 text-2xl font-semibold tabular-nums ${v == null ? 'text-slate-300' : 'text-slate-900'}`} title={fmtInt(v)}>
                {v == null ? 'N/A' : fmtCompact(v)}
              </div>
              {view.range.prev && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                  <Delta value={v == null || p?.[m.key] == null ? null : pctChange(p[m.key], v)} />
                  <span>vs {fmtCompact(p?.[m.key] ?? null)}</span>
                </div>
              )}
              <div className="mt-2"><Sparkline values={view.daily.map((d) => d.values[m.key])} color={m.color} /></div>
              <p className="mt-auto pt-1 text-[11px] leading-snug text-slate-400">
                {untracked ? `Not tracked in the export before ${formatShortDate(addDays(notTracked.end, 1))}.` : m.definition}
              </p>
            </Card>
          );
        })}
        {RATE_CARDS.map((r) => {
          const v = view.rates[r.key];
          const pv = view.prevRates?.[r.key] ?? null;
          return (
            <Card key={r.key} className="flex flex-col p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-600">
                <span className="h-2 w-2 rounded-sm" style={{ background: r.color }} />{r.label}
              </div>
              <div className={`mt-1.5 text-2xl font-semibold tabular-nums ${v == null ? 'text-slate-300' : 'text-slate-900'}`}>{v == null ? 'N/A' : fmtPct(v, 1)}</div>
              {view.range.prev && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                  <Delta value={v == null || pv == null ? null : v - pv} kind="pts" />
                  <span>vs {fmtPct(pv, 1)}</span>
                </div>
              )}
              <p className="mt-auto pt-3 text-[11px] leading-snug text-slate-400">{r.definition}</p>
            </Card>
          );
        })}
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------- 02 funnel

export function IgFunnel({ view }: { view: IgView }) {
  const t = view.totals;
  const r = view.rates;
  const steps: { label: string; value: number | null; color: string; rate?: string; rateNote?: string }[] = [
    { label: 'Views', value: t.views, color: igMetric('views').color },
    { label: 'Accounts reached', value: t.reach, color: igMetric('reach').color, rate: r.viewsPerAccount ? `${r.viewsPerAccount.toFixed(1)} views each` : undefined, rateNote: 'Views ÷ accounts reached' },
    { label: 'Profile visits', value: t.visits, color: igMetric('visits').color, rate: r.visitRate != null ? `${fmtPct(r.visitRate, 1)} visited` : undefined, rateNote: 'Profile visits ÷ accounts reached' },
    { label: 'Follows', value: t.follows, color: igMetric('follows').color, rate: r.followRate != null ? `${fmtPct(r.followRate, 1)} followed` : undefined, rateNote: 'Follows ÷ profile visits' },
    { label: 'Link clicks', value: t.linkClicks, color: igMetric('linkClicks').color, rate: r.clickRate != null ? `${fmtPct(r.clickRate, 2)} clicked` : undefined, rateNote: 'Link clicks ÷ profile visits' },
  ];
  const max = Math.log10(Math.max(...steps.map((s) => s.value ?? 0), 10) + 1);
  return (
    <Section id="ig-funnel" title="02 · Growth funnel"
      subtitle="How attention turns into followers and clicks. Bars use a log scale so the small steps stay visible.">
      <Card>
        <div className="space-y-2.5">
          {steps.map((s, i) => {
            const w = s.value == null ? 0 : Math.max(4, (Math.log10(s.value + 1) / max) * 100);
            return (
              <div key={s.label}>
                {i > 0 && (
                  <div className="mb-1 flex items-center gap-2 pl-2 text-xs text-slate-500" title={s.rateNote}>
                    <span className="text-slate-300">↓</span>{s.rate ?? <span className="text-slate-400">rate not available</span>}
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <div className="w-32 shrink-0 text-sm font-medium text-slate-700">{s.label}</div>
                  <div className="relative h-9 flex-1 rounded-lg bg-blush-50">
                    {s.value != null && (
                      <div className="flex h-9 items-center justify-end rounded-lg pr-2 text-sm font-semibold text-white shadow-sm"
                        style={{ width: `${w}%`, background: `linear-gradient(90deg, ${s.color}cc, ${s.color})` }}>
                        {w > 14 && fmtInt(s.value)}
                      </div>
                    )}
                    {(s.value == null || w <= 14) && (
                      <span className="absolute top-2 text-sm font-semibold text-slate-700" style={{ left: `calc(${w}% + 8px)` }}>{s.value == null ? 'N/A' : fmtInt(s.value)}</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-xs text-slate-500">Rates only count days where both numbers exist, so a metric that started being tracked mid-period can't distort them.</p>
      </Card>
    </Section>
  );
}

// ---------------------------------------------------------------- Instagram vs Facebook

export function IgVsFacebook({ view, pageName }: { view: IgView; pageName?: string }) {
  const c = view.cross;
  if (!c?.overlap || !(c.igViews + c.fbViews)) return null;
  const share = c.igViews / (c.igViews + c.fbViews);
  return (
    <Card className="bg-gradient-to-r from-white to-blush-50">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-brand-600">Instagram vs Facebook</h3>
          <p className="text-xs text-slate-500">
            Daily views on overlapping days ({formatShortDate(c.overlap.start)} – {formatDate(c.overlap.end)}), using your latest Facebook upload{pageName ? ` for ${pageName}` : ''}.
          </p>
        </div>
        {c.correlation != null && (
          <Badge tone="indigo">Daily views move together: r = {c.correlation.toFixed(2)}{Math.abs(c.correlation) < 0.3 ? ' (weak, the platforms behave independently)' : ''}</Badge>
        )}
      </div>
      <div className="mt-3 flex h-8 overflow-hidden rounded-lg text-xs font-semibold text-white">
        <div className="flex items-center justify-center bg-hot" style={{ width: `${share * 100}%` }}>{share > 0.12 && `Instagram ${fmtPct(share, 0)}`}</div>
        <div className="flex items-center justify-center bg-brand-600" style={{ width: `${(1 - share) * 100}%` }}>{share < 0.88 && `Facebook ${fmtPct(1 - share, 0)}`}</div>
      </div>
      <div className="mt-2 flex justify-between text-xs text-slate-600">
        <span><span className="font-semibold text-slate-900">{fmtInt(c.igViews)}</span> Instagram views</span>
        <span><span className="font-semibold text-slate-900">{fmtInt(c.fbViews)}</span> Facebook views</span>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- 03 trends + spikes

export function IgTrends({ view }: { view: IgView }) {
  const [metric, setMetric] = useState<IgMetric>('views');
  const [overlay, setOverlay] = useState(false);
  const m = igMetric(metric);
  const fbByDate = useMemo(() => new Map(view.cross?.daily.map((d) => [d.date, d.fb]) ?? []), [view.cross]);
  const canOverlay = metric === 'views' && !!view.cross?.overlap;
  const data = view.daily.map((d) => ({ x: d.date, value: d.values[metric], avg: d.avg7[metric], fb: fbByDate.get(d.date) ?? null }));
  const spikes = view.spikes[metric];
  const many = data.length > 120;

  return (
    <Section id="ig-trends" title="03 · Trends & spikes"
      subtitle="Daily totals with a 7-day average. Numbered markers are spikes: days at least 3× the two weeks around them."
      actions={<Tabs value={metric} options={IG_METRICS.map((x) => ({ value: x.key, label: x.label }))} onChange={setMetric} />}>
      <Card>
        {canOverlay && (
          <label className="no-print mb-3 flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={overlay} onChange={(e) => setOverlay(e.target.checked)} className="accent-brand-600" />
            Overlay Facebook daily views (right axis)
          </label>
        )}
        <ChartPanel>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ top: 22, right: overlay && canOverlay ? 4 : 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={COLORS.grid} vertical={false} />
                <XAxis dataKey="x" tickFormatter={formatShortDate} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} minTickGap={28} />
                <YAxis yAxisId="ig" tickFormatter={fmtCompact} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} width={44} />
                {overlay && canOverlay && <YAxis yAxisId="fb" orientation="right" tickFormatter={fmtCompact} tick={{ fontSize: 11, fill: COLORS.primary }} tickLine={false} axisLine={false} width={40} />}
                <Tooltip content={({ active, payload }) => active && payload?.length ? (
                  <TipBox title={formatDate(payload[0].payload.x)} label={m.label}
                    value={payload[0].payload.value == null ? 'no data' : fmtInt(payload[0].payload.value)}
                    extra={[
                      payload[0].payload.avg != null ? `7-day avg ${fmtInt(payload[0].payload.avg)}` : '',
                      overlay && canOverlay && payload[0].payload.fb != null ? `Facebook views ${fmtInt(payload[0].payload.fb)}` : '',
                    ].filter(Boolean).join(' · ') || undefined} />
                ) : null} />
                <Bar yAxisId="ig" dataKey="value" fill={m.color} opacity={0.35} radius={many ? 0 : [2, 2, 0, 0]} isAnimationActive={false} />
                <Line yAxisId="ig" dataKey="avg" stroke={m.color} strokeWidth={2.25} dot={false} connectNulls isAnimationActive={false} />
                {overlay && canOverlay && <Line yAxisId="fb" dataKey="fb" stroke={COLORS.primary} strokeWidth={1.5} strokeDasharray="4 3" dot={false} isAnimationActive={false} />}
                {spikes.filter((s) => s.peakDate >= view.range.start && s.peakDate <= view.range.end).map((s) => (
                  <ReferenceDot key={s.peakDate} yAxisId="ig" x={s.peakDate} y={s.peakValue} r={9} fill={COLORS.pink} stroke="white" strokeWidth={2}
                    label={{ value: s.n, fill: 'white', fontSize: 10, fontWeight: 700 }} />
                ))}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </ChartPanel>
      </Card>

      {spikes.length === 0 ? (
        <Card><p className="text-sm text-slate-500">No spikes in {m.label.toLowerCase()} in this period: no day reached 3× the two weeks around it.</p></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {spikes.map((s) => (
            <Card key={s.start} className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-hot text-sm font-bold text-white">{s.n}</span>
                <span className="font-semibold text-slate-800">{s.start === s.end ? formatDate(s.start) : `${formatShortDate(s.start)} – ${formatDate(s.end)}`}</span>
              </div>
              <p className="mt-2 text-sm text-slate-600">
                Peak <span className="font-semibold text-slate-900">{fmtInt(s.peakValue)}</span> {m.label.toLowerCase()},{' '}
                <span className="font-semibold text-hot">{s.ratio >= 10 ? Math.round(s.ratio) : s.ratio.toFixed(1)}×</span> the ~{fmtInt(s.baseline)}/day around it.
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-blush-50 p-2 text-center text-xs">
                {(['follows', 'visits', 'interactions'] as const).map((k) => (
                  <div key={k}>
                    <div className="font-semibold tabular-nums text-slate-900">{fmtInt(s.brought[k])}</div>
                    <div className="text-slate-500">{igMetric(k).label.toLowerCase()}</div>
                  </div>
                ))}
              </div>
              {s.fbPosts.length > 0 ? (
                <div className="mt-3 text-xs">
                  <div className="font-semibold text-brand-600">Same week on Facebook</div>
                  <ul className="mt-1 space-y-1">
                    {s.fbPosts.map((p) => (
                      <li key={p.id} className="text-slate-600">
                        <a href={p.permalink} target="_blank" rel="noreferrer" className="hover:text-brand-600">{shortTitle(p.title, 70)} ↗</a>
                        <span className="text-slate-400"> · {p.type} · {formatShortDate(p.publishDate)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1 text-[11px] text-slate-400">Likely cross-posted content. Instagram exports are account totals, so this is timing, not proof.</p>
                </div>
              ) : (
                <p className="mt-3 text-xs text-slate-400">{view.cross ? 'No Facebook posts that week: this one may have been Instagram-only.' : 'Upload Facebook data to see which posts went out that week.'}</p>
              )}
            </Card>
          ))}
        </div>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------- 04 month by month

export function IgMonthsTable({ series, view, onPick }: { series: IgSeries; view: IgView; onPick: (key: string) => void }) {
  const rows = useMemo(() => igMonths(series), [series]);
  const maxViews = Math.max(...rows.map((r) => r.totals.views ?? 0), 1);
  return (
    <Section id="ig-months" title="04 · Month by month" subtitle="Every month in your uploaded history. Click a month to open its report.">
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-brand-600 text-xs uppercase tracking-wide text-white">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Month</th>
              <th className="px-3 py-2 text-left font-medium">Views</th>
              <th className="px-3 py-2 text-right font-medium">vs prior</th>
              <th className="px-3 py-2 text-right font-medium">Reach</th>
              <th className="px-3 py-2 text-right font-medium">Interactions</th>
              <th className="px-3 py-2 text-right font-medium">Follows</th>
              <th className="px-3 py-2 text-right font-medium">Profile visits</th>
              <th className="px-3 py-2 text-right font-medium">Link clicks</th>
              <th className="px-3 py-2 text-right font-medium">Int. / view</th>
              <th className="px-4 py-2 text-right font-medium">Follow rate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-blush-100 tabular-nums">
            {[...rows].reverse().map((r) => (
              <tr key={r.key} onClick={() => onPick(r.key)}
                className={`cursor-pointer ${r.key === view.range.key ? 'bg-brand-50 font-semibold' : 'hover:bg-blush-50'}`}>
                <td className="whitespace-nowrap px-4 py-2 text-slate-800">{r.label}{r.partial && <span className="ml-1 text-xs font-normal text-slate-400">partial</span>}</td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-24 rounded-full bg-blush-100"><div className="h-2 rounded-full bg-hot" style={{ width: `${((r.totals.views ?? 0) / maxViews) * 100}%` }} /></div>
                    <span className="w-14 text-right">{fmtCompact(r.totals.views)}</span>
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right">{r.viewsChange == null ? <span className="text-slate-300">–</span> : <Delta value={r.viewsChange} />}</td>
                <td className="px-3 py-2 text-right">{r.totals.reach == null ? <span className="text-slate-300">N/A</span> : fmtCompact(r.totals.reach)}</td>
                <td className="px-3 py-2 text-right">{fmtCompact(r.totals.interactions)}</td>
                <td className="px-3 py-2 text-right">{fmtInt(r.totals.follows)}</td>
                <td className="px-3 py-2 text-right">{fmtInt(r.totals.visits)}</td>
                <td className="px-3 py-2 text-right">{fmtInt(r.totals.linkClicks)}</td>
                <td className="px-3 py-2 text-right">{fmtPct(r.rates.engagement, 1)}</td>
                <td className="px-4 py-2 text-right">{fmtPct(r.rates.followRate, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </Section>
  );
}

// ---------------------------------------------------------------- 05 rhythm

export function IgRhythm({ series, view }: { series: IgSeries; view: IgView }) {
  const [metric, setMetric] = useState<IgMetric>('views');
  const m = igMetric(metric);
  const wd = view.weekdays.map((w) => ({ ...w, value: w.avg[metric] }));
  const maxWd = Math.max(...wd.map((w) => w.value ?? 0), 1);
  const best = wd.filter((w) => w.value != null).sort((a, b) => b.value! - a.value!)[0];
  return (
    <Section id="ig-rhythm" title="05 · Weekly rhythm"
      subtitle="Which days the account is most active. These are account-level daily totals, so they show when attention arrives, not when posts went out."
      actions={<Tabs value={metric} options={(['views', 'interactions', 'follows', 'visits'] as IgMetric[]).map((k) => ({ value: k, label: igMetric(k).label }))} onChange={setMetric} />}>
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <h3 className="font-semibold text-brand-600">Average {m.label.toLowerCase()} by weekday</h3>
          <p className="mt-0.5 text-xs text-slate-500">{view.range.label}{best?.value != null && <> · best: <span className="font-medium text-slate-700">{best.label}</span></>}</p>
          <div className="mt-4 space-y-2">
            {wd.map((w) => (
              <div key={w.day} className="flex items-center gap-2 text-xs">
                <span className="w-9 text-slate-600">{w.label.slice(0, 3)}</span>
                <div className="h-5 flex-1 rounded bg-blush-50">
                  <div className="h-5 rounded" style={{ width: `${((w.value ?? 0) / maxWd) * 100}%`, background: w === best ? m.color : `${m.color}66` }} />
                </div>
                <span className="w-14 text-right tabular-nums text-slate-700">{w.value == null ? '–' : fmtCompact(w.value)}</span>
              </div>
            ))}
          </div>
          {view.days < 28 && <p className="mt-3 text-xs text-slate-400">Short period: each weekday has only a few days, so treat this as a hint.</p>}
        </Card>
        <Card className="lg:col-span-3">
          <h3 className="font-semibold text-brand-600">Daily {m.label.toLowerCase()}, whole history</h3>
          <p className="mt-0.5 text-xs text-slate-500">Each square is a day; darker means more. The outlined block is the report period.</p>
          <Heatmap series={series} metric={metric} color={m.color} range={view.range} />
        </Card>
      </div>
    </Section>
  );
}

function Heatmap({ series, metric, color, range }: { series: IgSeries; metric: IgMetric; color: string; range: { start: string; end: string } }) {
  const vals = series.values[metric];
  const nonNull = vals.filter((v): v is number => v != null && v > 0);
  const cuts = [0.25, 0.5, 0.75, 0.92].map((q) => quantile(nonNull, q));
  const level = (v: number | null) => (v == null ? -1 : v === 0 ? 0 : 1 + cuts.filter((c) => v > c).length);
  const opacity = [0.06, 0.2, 0.38, 0.58, 0.8, 1];
  // Weeks start on Monday.
  const first = addDays(series.start, -((weekday(series.start) + 6) % 7));
  const weeks = Math.ceil((daysBetween(first, series.end) + 1) / 7);
  const cell = 11;
  const gap = 2;
  const months: { x: number; label: string }[] = [];
  for (let d = series.start; d <= series.end; d = addDays(d, 1)) {
    if (d !== series.start && !d.endsWith('-01')) continue;
    const x = Math.floor(daysBetween(first, d) / 7) * (cell + gap);
    if (months.length && x - months[months.length - 1].x < 3 * (cell + gap)) months.pop();
    months.push({ x, label: new Date(`${d}T00:00:00Z`).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }) });
  }
  const W = weeks * (cell + gap) + 24;
  const H = 7 * (cell + gap) + 18;
  return (
    <div className="mt-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" style={{ maxWidth: W * 1.4 }}>
        {months.map((mo, i) => <text key={i} x={mo.x + 24} y={9} fontSize={9} fill="#94a3b8">{mo.label}</text>)}
        {['Mon', 'Wed', 'Fri'].map((l, i) => <text key={l} x={0} y={18 + (i * 2) * (cell + gap) + 9} fontSize={8} fill="#94a3b8">{l}</text>)}
        {Array.from({ length: weeks * 7 }, (_, k) => {
          const d = addDays(first, k);
          if (d < series.start || d > series.end) return null;
          const v = vals[daysBetween(series.start, d)];
          const lv = level(v);
          const inRange = d >= range.start && d <= range.end;
          return (
            <rect key={d} x={24 + Math.floor(k / 7) * (cell + gap)} y={14 + (k % 7) * (cell + gap)} width={cell} height={cell} rx={2}
              fill={lv < 0 ? '#e2e8f0' : color} fillOpacity={lv < 0 ? 1 : opacity[lv]}
              stroke={inRange ? '#624DA2' : 'none'} strokeWidth={inRange ? 0.8 : 0}>
              <title>{`${formatDate(d)}: ${v == null ? 'no data' : fmtInt(v)}`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="mt-2 flex items-center gap-1 text-[10px] text-slate-400">
        Less {opacity.map((o, i) => <span key={i} className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: color, opacity: o }} />)} More
        <span className="ml-3 inline-block h-2.5 w-2.5 rounded-sm bg-slate-200" /> no data
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- 06 findings

export function IgFindings({ view }: { view: IgView }) {
  const icon = { good: '▲', bad: '▼', neutral: '●' };
  const tone = { good: 'text-emerald-600', bad: 'text-rose-600', neutral: 'text-brand-500' };
  return (
    <Section id="ig-findings" title="06 · Findings & next steps"
      subtitle={<>Built from fixed rules applied to the numbers, not AI. Hover a finding to see its rule.</>}>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="text-xs font-bold uppercase tracking-widest text-hot">What happened</h3>
          <ul className="mt-3 space-y-3">
            {view.findings.map((f) => (
              <li key={f.text} className="flex gap-2.5 text-sm text-slate-700" title={f.rule}>
                <span className={`mt-0.5 text-xs ${tone[f.tone]}`}>{icon[f.tone]}</span><span>{f.text}</span>
              </li>
            ))}
            {view.findings.length === 0 && <li className="text-sm text-slate-400">Not enough data in this period for findings.</li>}
          </ul>
        </Card>
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-widest text-hot">What to do next</h3>
          {view.ideas.map((i, n) => (
            <Card key={i.title} className="p-4">
              <div className="flex items-start gap-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">{n + 1}</span>
                <div className="text-sm">
                  <div className="font-semibold text-slate-900">{i.title}</div>
                  <p className="mt-0.5 text-slate-500">{i.why}</p>
                  <p className="mt-1.5 text-slate-700"><span className="font-semibold text-brand-600">Try: </span>{i.action}</p>
                </div>
              </div>
            </Card>
          ))}
          {view.ideas.length === 0 && <Card className="p-4 text-sm text-slate-400">No suggestions triggered for this period.</Card>}
        </div>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------- 07 data

export function IgData({ series, files }: { series: IgSeries; files: IgFile[] }) {
  const span = series.dates.length;
  const pos = (d: string) => (daysBetween(series.start, d) / span) * 100;
  const batches = useMemo(() => {
    const m = new Map<string, IgFile[]>();
    for (const f of files) { if (!m.has(f.batch)) m.set(f.batch, []); m.get(f.batch)!.push(f); }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [files]);
  return (
    <Section id="ig-data" title="07 · Data & uploads"
      subtitle={<>History covers {formatDate(series.start)} – {formatDate(series.end)} ({span} days) from {files.length} file{files.length === 1 ? '' : 's'}.{series.overlapDays > 0 && ` ${fmtInt(series.overlapDays)} overlapping days were filled from the newest upload.`}</>}>
      <Card>
        <h3 className="font-semibold text-brand-600">Coverage by metric</h3>
        <div className="mt-3 space-y-2.5">
          {IG_METRICS.map((m) => {
            const c = series.coverage[m.key];
            return (
              <div key={m.key} className="flex items-center gap-3 text-xs">
                <span className="w-28 shrink-0 font-medium text-slate-700">{m.label}</span>
                <div className="relative h-4 flex-1 rounded bg-slate-100">
                  {c.notTracked && <div className="absolute h-4 rounded bg-[repeating-linear-gradient(45deg,#e2e8f0,#e2e8f0_3px,#f8fafc_3px,#f8fafc_6px)]" style={{ left: `${pos(c.notTracked.start)}%`, width: `${pos(addDays(c.notTracked.end, 1)) - pos(c.notTracked.start)}%` }} />}
                  {c.start && <div className="absolute h-4 rounded" style={{ left: `${pos(c.start)}%`, width: `${pos(addDays(c.end!, 1)) - pos(c.start)}%`, background: m.color, opacity: 0.75 }} />}
                </div>
                <span className="w-56 shrink-0 text-slate-500">
                  {c.start ? `${formatShortDate(c.start)} – ${formatShortDate(c.end!)}` : 'not uploaded'}
                  {c.missing > 0 && <span className="text-amber-700"> · {c.missing} day{c.missing > 1 ? 's' : ''} missing</span>}
                  {c.notTracked && <span className="text-slate-400"> · 0 until {formatShortDate(c.notTracked.end)}, treated as not tracked</span>}
                </span>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="font-semibold text-brand-600">Uploads</h3>
          <ul className="mt-3 divide-y divide-blush-100">
            {batches.map(([batch, fs]) => {
              const start = fs.map((f) => f.start).sort()[0];
              const end = fs.map((f) => f.end).sort().reverse()[0];
              return (
                <li key={batch} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-slate-800">{formatShortDate(start)} – {formatDate(end)}</div>
                    <div className="text-xs text-slate-500">
                      Uploaded {new Date(batch).toLocaleDateString()} · {fs.map((f) => igMetric(f.metric).label).join(', ')}
                    </div>
                  </div>
                  <Button variant="danger" onClick={() => { if (confirm(`Delete this upload (${fs.length} files)? Days only it covered will disappear from the history.`)) deleteIgBatch(batch); }}>Delete</Button>
                </li>
              );
            })}
          </ul>
        </Card>
        <div>
          <h3 className="mb-2 font-semibold text-brand-600">Add another export</h3>
          <IgUpload compact />
        </div>
      </div>
    </Section>
  );
}
