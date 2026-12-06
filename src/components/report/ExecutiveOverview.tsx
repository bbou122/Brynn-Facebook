import type { View } from '../../lib/view';
import { fmtCompact, fmtInt, fmtPct, fmtSigned } from '../../lib/format';
import { pctChange } from '../../lib/stats';
import { Card, Delta, Section } from '../ui';

interface Metric {
  label: string;
  definition: string;
  value: number | null;
  prev: number | null;
  show: (n: number | null) => string;
  kind?: 'pts';
  unavailable?: string;
}

export default function ExecutiveOverview({ view }: { view: View }) {
  const t = view.totals;
  const p = view.prevTotals;
  const metrics: Metric[] = [
    { label: 'Impressions', definition: 'Times content entered a screen, including repeat appearances.', value: t.impressions, prev: p?.impressions ?? null, show: fmtCompact },
    { label: 'Views', definition: 'Content views as Meta defines them; its main visibility metric.', value: t.views, prev: p?.views ?? null, show: fmtCompact },
    { label: 'Engagement', definition: 'Reactions, comments and shares (Meta "interactions").', value: t.interactions, prev: p?.interactions ?? null, show: fmtCompact },
    { label: 'Post link clicks', definition: 'Clicks on links within posts.', value: null, prev: null, show: fmtInt, unavailable: 'Not included in these Facebook exports.' },
    { label: 'Engagement rate', definition: 'Engagement ÷ impressions.', value: t.engagementRate, prev: p?.engagementRate ?? null, show: (n) => fmtPct(n), kind: 'pts' },
    { label: 'Net follower growth', definition: 'New followers minus unfollows.', value: t.netFollows, prev: p?.netFollows ?? null, show: fmtSigned },
    { label: 'Shares', definition: 'Times content was shared.', value: t.shares, prev: p?.shares ?? null, show: fmtCompact },
    { label: 'Published posts', definition: 'Original feed posts published in the period. Stories aren\'t in these exports.', value: view.published, prev: view.prevPublished, show: fmtInt },
  ];
  const isMonth = view.range.kind === 'month';

  return (
    <Section id="overview" title="01 · Executive overview"
      subtitle={isMonth
        ? <>{view.range.label}{view.range.partial && ' (partial month: the export doesn\'t cover all of it)'} compared with {view.prevRange?.label ?? 'the previous month'}.</>
        : 'Totals for the whole upload. Pick a month above to see month-over-month changes.'}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {metrics.map((m) => {
          const change = m.value == null || m.prev == null ? null : m.kind === 'pts' ? m.value - m.prev : pctChange(m.prev, m.value);
          return (
            <Card key={m.label} className="flex flex-col p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-brand-600">{m.label}</div>
              <div className={`mt-1.5 text-2xl font-semibold tabular-nums ${m.value == null ? 'text-slate-300' : 'text-slate-900'}`} title={m.unavailable ?? fmtInt(m.value)}>
                {m.value == null ? 'N/A' : m.show(m.value)}
              </div>
              {isMonth && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                  {m.unavailable ? <span>{m.unavailable}</span> : (
                    <>
                      <Delta value={change} kind={m.kind === 'pts' ? 'pts' : 'pct'} />
                      <span>From previous month{m.prev != null && ` (${m.show(m.prev)})`}</span>
                    </>
                  )}
                </div>
              )}
              {!isMonth && m.unavailable && <div className="mt-1 text-xs text-slate-500">{m.unavailable}</div>}
              <p className="mt-auto pt-2 text-[11px] leading-snug text-slate-400">{m.definition}</p>
            </Card>
          );
        })}
      </div>
    </Section>
  );
}
