import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import type { ResearchEntry } from '../lib/types';
import { formatDate } from '../lib/dates';
import { Badge, Button, Card, Empty, Section } from './ui';
import StorageNotice from './StorageNotice';

export const RESEARCH_AREAS: [string, string][] = [
  ['Facebook', 'Reels, recommendations, discovery and sharing.'],
  ['Instagram', 'Reels, carousels, search visibility and feature updates.'],
  ['TikTok', 'Trending formats, hooks, editing and consumer behavior.'],
  ['Meta', 'Official announcements and platform changes.'],
  ['Food and beverage', 'Dessert marketing, product launches and food content.'],
  ['New Orleans culture', 'Local conversations, humor, events and seasonal opportunities.'],
  ['Creative / competitor inspiration', 'Public examples from creators and brands.'],
];

const blank = (): ResearchEntry => ({
  date: new Date().toISOString().slice(0, 10),
  area: RESEARCH_AREAS[0][0],
  sourceType: 'Creator observation',
  source: '',
  link: '',
  working: '',
  relevance: '',
  idea: '',
  format: 'Reel',
  priority: 'Medium',
});

const input = 'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100';

export default function ResearchPage() {
  const entries = useLiveQuery(() => db.research.orderBy('date').reverse().toArray(), []);
  const [draft, setDraft] = useState<ResearchEntry | null>(null);
  const [area, setArea] = useState('all');
  const set = <K extends keyof ResearchEntry>(k: K, v: ResearchEntry[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  async function save() {
    if (!draft) return;
    if (draft.id) await db.research.put(draft);
    else await db.research.add(draft);
    setDraft(null);
  }

  const shown = (entries ?? []).filter((e) => area === 'all' || e.area === area);

  return (
    <div className="space-y-6">
      <Section title="Research & creative intelligence"
        subtitle="A monthly log of platform updates and creative ideas. It doesn't fill itself in: add entries each month and test ideas against Jessie's audience."
        actions={<Button variant="primary" onClick={() => setDraft(blank())}>Add entry</Button>}>

        {draft && (
          <Card className="space-y-3 border-brand-200">
            <h3 className="font-semibold text-brand-600">{draft.id ? 'Edit entry' : 'New entry'}</h3>
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="text-xs font-medium text-slate-600">Date<input type="date" value={draft.date} onChange={(e) => set('date', e.target.value)} className={input} /></label>
              <label className="text-xs font-medium text-slate-600">Area
                <select value={draft.area} onChange={(e) => set('area', e.target.value)} className={input}>{RESEARCH_AREAS.map(([a]) => <option key={a}>{a}</option>)}</select>
              </label>
              <label className="text-xs font-medium text-slate-600">Source type
                <select value={draft.sourceType} onChange={(e) => set('sourceType', e.target.value as ResearchEntry['sourceType'])} className={input}>
                  <option>Official announcement</option><option>Creator observation</option>
                </select>
              </label>
              <label className="text-xs font-medium text-slate-600">Priority
                <select value={draft.priority} onChange={(e) => set('priority', e.target.value as ResearchEntry['priority'])} className={input}>
                  <option>High</option><option>Medium</option><option>Low</option>
                </select>
              </label>
              <label className="text-xs font-medium text-slate-600 sm:col-span-2">Source<input value={draft.source} onChange={(e) => set('source', e.target.value)} placeholder="e.g. Meta newsroom, @creator" className={input} /></label>
              <label className="text-xs font-medium text-slate-600 sm:col-span-2">Link<input type="url" value={draft.link} onChange={(e) => set('link', e.target.value)} placeholder="https://…" className={input} /></label>
              <label className="text-xs font-medium text-slate-600 sm:col-span-2">What is working<textarea rows={2} value={draft.working} onChange={(e) => set('working', e.target.value)} className={input} /></label>
              <label className="text-xs font-medium text-slate-600 sm:col-span-2">Relevance to Jessie's<textarea rows={2} value={draft.relevance} onChange={(e) => set('relevance', e.target.value)} className={input} /></label>
              <label className="text-xs font-medium text-slate-600 sm:col-span-3">Suggested idea<textarea rows={2} value={draft.idea} onChange={(e) => set('idea', e.target.value)} className={input} /></label>
              <label className="text-xs font-medium text-slate-600">Format<input value={draft.format} onChange={(e) => set('format', e.target.value)} className={input} /></label>
            </div>
            <div className="flex gap-2">
              <Button variant="primary" onClick={save}>Save</Button>
              <Button variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
            </div>
          </Card>
        )}

        <div className="no-print flex flex-wrap gap-1">
          {[['all', ''] as [string, string], ...RESEARCH_AREAS].map(([a, focus]) => (
            <button key={a} title={focus} onClick={() => setArea(a)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${area === a ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 hover:bg-blush-100'}`}>
              {a === 'all' ? 'All areas' : a}
            </button>
          ))}
        </div>

        {entries === undefined ? null : shown.length === 0 ? (
          <Empty>No research entries{area !== 'all' ? ` for ${area}` : ''} yet.</Empty>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {shown.map((e) => (
              <Card key={e.id} className="p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-medium text-slate-500">{formatDate(e.date)}</span>
                  <Badge tone="indigo">{e.area}</Badge>
                  <Badge tone={e.sourceType === 'Official announcement' ? 'emerald' : 'slate'}>{e.sourceType}</Badge>
                  <Badge tone={e.priority === 'High' ? 'rose' : e.priority === 'Medium' ? 'amber' : 'slate'}>{e.priority}</Badge>
                </div>
                <div className="mt-2 text-sm font-medium text-slate-800">
                  {e.link ? <a href={e.link} target="_blank" rel="noreferrer" className="hover:text-brand-600">{e.source || e.link} ↗</a> : e.source}
                </div>
                <dl className="mt-2 space-y-1 text-sm">
                  {([['What is working', e.working], ['Relevance', e.relevance], ['Idea', e.idea], ['Format', e.format]] as const).filter(([, v]) => v).map(([k, v]) => (
                    <div key={k}><dt className="inline text-xs font-semibold text-brand-600">{k}: </dt><dd className="inline text-slate-700">{v}</dd></div>
                  ))}
                </dl>
                <div className="no-print mt-3 flex gap-1">
                  <Button variant="ghost" onClick={() => setDraft(e)}>Edit</Button>
                  <Button variant="danger" onClick={() => e.id && window.confirm('Delete this research entry?') && db.research.delete(e.id)}>Delete</Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Section>
      <StorageNotice />
    </div>
  );
}
