import type { Report, SummaryNote } from '../../lib/types';
import { Badge, Card, Section } from '../ui';

const GROUPS: { key: keyof Report['summary']; title: string; icon: string; tone: string }[] = [
  { key: 'worked', title: 'What worked', icon: '✓', tone: 'bg-emerald-100 text-emerald-700' },
  { key: 'didnt', title: "What didn't", icon: '!', tone: 'bg-rose-100 text-rose-700' },
  { key: 'tryNext', title: 'What to try next', icon: '→', tone: 'bg-indigo-100 text-indigo-700' },
];

export default function SummarySection({ report }: { report: Report }) {
  return (
    <Section id="summary" title="Summary"
      subtitle={<>Plain-language notes from fixed rules applied to your numbers. <Badge tone="amber">Rule-based · not AI</Badge> Hover or tap a note to see its rule.</>}>
      <div className="grid gap-4 lg:grid-cols-3">
        {GROUPS.map((g) => (
          <Card key={g.key}>
            <h3 className="flex items-center gap-2 font-semibold text-slate-800">
              <span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${g.tone}`}>{g.icon}</span>
              {g.title}
            </h3>
            {report.summary[g.key].length ? (
              <ul className="mt-3 space-y-3">{report.summary[g.key].map((n) => <Note key={n.text} note={n} />)}</ul>
            ) : (
              <p className="mt-3 text-sm text-slate-400">No rule fired for this period.</p>
            )}
          </Card>
        ))}
      </div>
    </Section>
  );
}

function Note({ note }: { note: SummaryNote }) {
  return (
    <li className="text-sm leading-relaxed text-slate-700">
      <details className="group">
        <summary className="cursor-pointer list-none">{note.text}</summary>
        <p className="mt-1 rounded-md bg-slate-50 px-2 py-1 text-xs text-slate-500"><span className="font-medium">Rule:</span> {note.rule}</p>
      </details>
    </li>
  );
}
