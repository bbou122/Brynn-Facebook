import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { SlotStat, View } from '../../lib/view';
import { bestSlot } from '../../lib/view';
import { shortTitle } from '../../lib/findings';
import { fmtCompact, fmtInt } from '../../lib/format';
import { COLORS, Card, ChartPanel, Section, Tabs } from '../ui';
import { TipBox } from './TrendsSection';

export default function Timing({ view }: { view: View }) {
  const ex = view.timing.excluded;
  return (
    <Section id="timing" title="Best time to post"
      subtitle={<>Median views per post by publish day and hour (Page time zone).{ex.length > 0 && <> Leaves out {ex.length} outlier post{ex.length > 1 ? 's' : ''} so one viral hit doesn't decide it: {ex.slice(0, 2).map((p) => `"${shortTitle(p.title, 40)}"`).join(', ')}{ex.length > 2 ? '…' : ''}.</>}</>}>
      <div className="grid gap-4 lg:grid-cols-2">
        <TimingChart title="Best day" slots={view.timing.byWeekday} />
        <TimingChart title="Best hour" slots={view.timing.byHour} hourly />
      </div>
    </Section>
  );
}

function TimingChart({ title, slots, hourly }: { title: string; slots: SlotStat[]; hourly?: boolean }) {
  const [measure, setMeasure] = useState<'medianViews' | 'count'>('medianViews');
  const data = hourly ? slots.filter((s) => s.count > 0) : slots;
  const best = bestSlot(slots);
  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold text-brand-600">{title}</h3>
        <Tabs value={measure} options={[{ value: 'medianViews', label: 'Median views' }, { value: 'count', label: 'Posts' }]} onChange={setMeasure} />
      </div>
      <p className="mt-0.5 text-xs text-slate-500">
        {best ? <>Best: <span className="font-medium text-slate-700">{best.label}</span> ({fmtInt(best.medianViews)} median views, {best.count} posts). </> : 'Not enough posts per slot yet. '}
        Slots with fewer than 3 posts are greyed out.
      </p>
      <ChartPanel className="mt-3">
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={COLORS.grid} vertical={false} />
              <XAxis dataKey="label" tickFormatter={(l: string) => (hourly ? l : l.slice(0, 3))} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} interval={hourly ? 'preserveStartEnd' : 0} />
              <YAxis tickFormatter={fmtCompact} tick={{ fontSize: 11, fill: '#64748b' }} tickLine={false} axisLine={false} width={40} />
              <Tooltip cursor={{ fill: '#ffffff80' }} content={({ active, payload }) => active && payload?.length ? (
                <TipBox title={payload[0].payload.label} label="Median views" value={fmtInt(payload[0].payload.medianViews)} extra={`${payload[0].payload.count} posts`} />
              ) : null} />
              <Bar dataKey={measure} radius={[4, 4, 0, 0]}>
                {data.map((s) => <Cell key={s.key} fill={s.count < 3 ? COLORS.muted : best && s.key === best.key ? COLORS.pink : COLORS.primary} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartPanel>
    </Card>
  );
}
