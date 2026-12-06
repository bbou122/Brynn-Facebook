import type { View } from '../../lib/view';
import { findings, opportunities, whatWeDid } from '../../lib/findings';
import { categoryColor } from '../../lib/view';
import { Badge, Card, Section } from '../ui';

export default function Strategy({ view }: { view: View }) {
  const found = findings(view);
  const opps = opportunities(view);
  return (
    <Section id="strategy" title="05 · Findings & opportunities"
      subtitle={<>Built from fixed rules applied to the numbers. <Badge tone="amber">Rule-based · not AI</Badge> Tap a finding to see its rule.</>}>
      <Card>
        <h3 className="text-sm font-bold uppercase tracking-wide text-brand-600">What did we do?</h3>
        <p className="mt-1 text-sm text-slate-700">{whatWeDid(view)}</p>
      </Card>

      <Card>
        <h3 className="text-sm font-bold uppercase tracking-wide text-brand-600">What worked?</h3>
        {found.length === 0 ? <p className="mt-2 text-sm text-slate-400">Not enough posts in this period for a clear pattern.</p> : (
          <ol className="mt-2 space-y-2">
            {found.map((f, i) => (
              <li key={f.text} className="text-sm text-slate-700">
                <details>
                  <summary className="cursor-pointer list-none"><span className="mr-2 font-bold text-hot">{i + 1}.</span>{f.text}</summary>
                  <p className="ml-5 mt-1 rounded-md bg-blush-50 px-2 py-1 text-xs text-slate-500"><span className="font-medium">Rule:</span> {f.rule}</p>
                </details>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <div>
        <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-brand-600">Why did it work, and what should we do next?</h3>
        {opps.length === 0 ? <Card><p className="text-sm text-slate-400">No opportunities yet. Post a few more times this period.</p></Card> : (
          <div className="grid gap-4 lg:grid-cols-2">
            {opps.map((o) => (
              <Card key={o.title} className="border-t-4" style={{ borderTopColor: categoryColor(o.category) }}>
                <div className="-mt-1 flex items-center justify-between gap-2">
                  <h4 className="font-semibold text-slate-900">{o.title}</h4>
                  <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-white" style={{ background: categoryColor(o.category) }}>{o.category}</span>
                </div>
                <dl className="mt-3 space-y-1.5 text-sm">
                  {([
                    ['What worked', o.whatWorked],
                    ['Why it may have worked', o.why],
                    ['How to adapt it', o.adapt],
                    ['Next hook', o.hook],
                  ] as const).filter(([, v]) => v).map(([k, v]) => (
                    <div key={k}><dt className="text-xs font-semibold text-brand-600">{k}</dt><dd className="text-slate-700">{v}</dd></div>
                  ))}
                </dl>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  {o.format && <Badge tone="indigo">Format: {o.format}</Badge>}
                  {o.duration && <Badge tone="indigo">Duration: {o.duration}</Badge>}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </Section>
  );
}
