import type { Report } from '../../lib/types';
import { fmtCompact, fmtInt, fmtMoney, fmtPct, fmtSigned } from '../../lib/format';
import { Card, Section } from '../ui';

export default function OverviewCards({ report }: { report: Report }) {
  const t = report.totals;
  const d = report.perDay;
  const cards = [
    { label: 'Impressions', value: fmtCompact(t.impressions), exact: fmtInt(t.impressions), sub: `${fmtInt(d.impressions)} / day` },
    { label: 'Views', value: fmtCompact(t.views), exact: fmtInt(t.views), sub: `${fmtInt(d.views)} / day` },
    { label: 'Viewers', value: fmtCompact(t.viewers), exact: fmtInt(t.viewers), sub: 'sum of daily viewers', hint: 'Facebook counts unique viewers per day; adding days together can count the same person more than once.' },
    { label: 'Interactions', value: fmtCompact(t.interactions), exact: fmtInt(t.interactions), sub: `${fmtInt(t.reactions)} reactions · ${fmtInt(t.shares)} shares · ${fmtInt(t.comments)} comments` },
    { label: 'Net follows', value: fmtSigned(t.netFollows), exact: fmtSigned(t.netFollows), sub: `${d.netFollows.toFixed(1)} / day`, tone: t.netFollows < 0 ? 'text-rose-600' : 'text-slate-900' },
    { label: 'Earnings', value: fmtMoney(t.earnings), exact: fmtMoney(t.earnings), sub: 'approximate, USD' },
    { label: 'Engagement rate', value: fmtPct(t.engagementRate), exact: fmtPct(t.engagementRate, 3), sub: 'interactions ÷ impressions' },
  ];
  return (
    <Section id="overview" title="Overview" subtitle="Page totals from the daily Page Activity export.">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
        {cards.map((c) => (
          <Card key={c.label} className="p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500" title={c.hint}>{c.label}{c.hint && ' ⓘ'}</div>
            <div className={`mt-1.5 text-2xl font-semibold tabular-nums ${c.tone ?? 'text-slate-900'}`} title={c.exact}>{c.value}</div>
            <div className="mt-1 text-xs text-slate-500">{c.sub}</div>
          </Card>
        ))}
      </div>
      <p className="text-xs text-slate-500">
        Your posts in this period: {fmtInt(report.ownPostTotals.count)}
        {report.taggedPostCount > 0 && ` · ${report.taggedPostCount} post(s) by other Pages that tagged you are excluded`}.
        {' '}Post figures are lifetime totals, so they can include activity after the period ended.
      </p>
    </Section>
  );
}
