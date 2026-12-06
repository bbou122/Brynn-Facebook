import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts';
import type { View } from '../../lib/view';
import { CATEGORIES } from '../../lib/categories';
import { shortTitle } from '../../lib/findings';
import { fmtInt, fmtPct, fmtSec } from '../../lib/format';
import { COLORS, Card, ChartPanel, Section } from '../ui';
import { TipBox } from './TrendsSection';

const NEEDS_EXPORT = ['Opening retention', 'Largest drop-off', 'End retention', 'Discovery sources', 'Retention curves'];

export default function Retention({ view }: { view: View }) {
  const r = view.retention;
  const cards: [string, string, string][] = [
    ['Average video length', fmtSec(r.avgLength), 'Typical published duration.'],
    ['Average watch time', fmtSec(r.avgWatch), 'Average viewing duration per view.'],
    ['Average % watched', r.avgPct == null ? '–' : fmtPct(r.avgPct, 0), 'Watch time ÷ length. Can go over 100% with replays; not a completion rate.'],
    ['Total watch hours', r.watchHours ? fmtInt(r.watchHours) : '–', 'Accumulated audience attention.'],
  ];
  const byCat = CATEGORIES.map((c) => ({ c, s: r.byCategory.find((b) => b.name === c.name) }));

  return (
    <Section id="retention" title="06 · Video retention"
      subtitle={`${r.videos.length} video${r.videos.length === 1 ? '' : 's'} with watch data in this period.`}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map(([k, v, d]) => (
          <Card key={k} className="p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-brand-600">{k}</div>
            <div className="mt-1.5 text-2xl font-semibold tabular-nums text-slate-900">{v}</div>
            <p className="mt-1 text-[11px] leading-snug text-slate-400">{d}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <h3 className="font-semibold text-brand-600">Video length vs average watch time</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Each dot is a video, sized by views and colored by category.
            {r.correlation != null && <> Correlation: {r.correlation.toFixed(2)} ({Math.abs(r.correlation) < 0.2 ? 'little relationship' : r.correlation > 0 ? 'longer videos tend to get more seconds watched' : 'longer videos tend to get fewer seconds watched'}).</>}
          </p>
          <ChartPanel className="mt-3">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 12, left: 0, bottom: 14 }}>
                  <CartesianGrid stroke={COLORS.grid} />
                  <XAxis type="number" dataKey="durationSec" unit="s" tick={{ fontSize: 11, fill: '#64748b' }} label={{ value: 'Video length (s)', position: 'insideBottom', offset: -8, fontSize: 11, fill: '#64748b' }} />
                  <YAxis type="number" dataKey="avgSecondsViewed" unit="s" tick={{ fontSize: 11, fill: '#64748b' }} width={44} />
                  <ZAxis type="number" dataKey="views" range={[30, 400]} />
                  <Tooltip content={({ active, payload }) => active && payload?.length ? (
                    <TipBox title={shortTitle(payload[0].payload.title, 50)} label="Avg watched" value={`${payload[0].payload.avgSecondsViewed.toFixed(1)}s of ${payload[0].payload.durationSec}s`} extra={`${fmtInt(payload[0].payload.views)} views · ${view.category(payload[0].payload)}`} />
                  ) : null} />
                  {CATEGORIES.map((c) => (
                    <Scatter key={c.name} data={r.videos.filter((p) => view.category(p) === c.name)} fill={c.color} fillOpacity={0.75} />
                  ))}
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </ChartPanel>
        </Card>
        <Card className="lg:col-span-2">
          <h3 className="font-semibold text-brand-600">Not available from these exports</h3>
          <p className="mt-1 text-sm text-slate-600">These need Meta's <span className="font-medium">Video retention</span> export (Audience • Lifetime • Video):</p>
          <ul className="mt-2 space-y-1 text-sm">
            {NEEDS_EXPORT.map((m) => <li key={m} className="flex justify-between"><span className="text-slate-700">{m}</span><span className="text-slate-300">N/A</span></li>)}
          </ul>
        </Card>
      </div>

      <Card className="overflow-x-auto p-0">
        <div className="px-4 pt-4">
          <h3 className="font-semibold text-brand-600">Recommended duration by category</h3>
          <p className="mt-0.5 text-xs text-slate-500">Suggested targets to test from the brief, next to your actual averages. Targets are starting points, not guarantees.</p>
        </div>
        <table className="mt-3 w-full text-sm">
          <thead className="bg-brand-600 text-xs uppercase tracking-wide text-white">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Category</th>
              <th className="px-3 py-2 text-left font-medium">Target to test</th>
              <th className="px-3 py-2 text-right font-medium">Videos</th>
              <th className="px-3 py-2 text-right font-medium">Avg length</th>
              <th className="px-3 py-2 text-right font-medium">Avg watch</th>
              <th className="px-3 py-2 text-right font-medium">Avg % watched</th>
              <th className="px-4 py-2 text-left font-medium">vs target</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-blush-100 tabular-nums">
            {byCat.map(({ c, s }, i) => (
              <tr key={c.name} className={`${i % 2 ? 'bg-blush-50' : ''} ${s ? '' : 'text-slate-400'}`}>
                <td className="px-4 py-2"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: c.color }} />{c.name}</td>
                <td className="px-3 py-2">{c.targetLabel}</td>
                <td className="px-3 py-2 text-right">{s?.videos ?? 0}</td>
                <td className="px-3 py-2 text-right">{s ? fmtSec(s.avgLength) : '–'}</td>
                <td className="px-3 py-2 text-right">{s ? fmtSec(s.avgWatch) : '–'}</td>
                <td className="px-3 py-2 text-right">{s ? fmtPct(s.avgPct, 0) : '–'}</td>
                <td className="px-4 py-2">
                  {s ? (s.status === 'within' ? <span className="text-slate-600">Within</span> : s.status === 'longer' ? <span className="font-medium text-brand-600">Longer: try trimming</span> : <span className="text-slate-600">Shorter</span>) : '–'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </Section>
  );
}
