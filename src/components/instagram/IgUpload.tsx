import { useRef, useState, type DragEvent } from 'react';
import { IG_METRICS, IgParseError, decodeCsv, parseIgCsv, type IgParsed } from '../../lib/ig/parse';
import { addIgFiles } from '../../lib/db';
import { formatDate, formatShortDate } from '../../lib/dates';
import { Button, Card } from '../ui';

interface Bad { name: string; error: string }

/** Drop any number of Instagram exports at once; each is identified from its title line. */
export default function IgUpload({ onDone, compact = false }: { onDone?: () => void; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [good, setGood] = useState<IgParsed[]>([]);
  const [bad, setBad] = useState<Bad[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function accept(list: FileList | File[]) {
    setMsg(null);
    const nextGood = [...good];
    const nextBad: Bad[] = [];
    for (const f of Array.from(list)) {
      if (!/\.csv$/i.test(f.name)) { nextBad.push({ name: f.name, error: 'Not a CSV file.' }); continue; }
      try {
        const p = parseIgCsv(decodeCsv(await f.arrayBuffer()), f.name);
        // Replace a pick of the same metric and dates (dropping the same file twice).
        const i = nextGood.findIndex((g) => g.metric === p.metric && g.start === p.start && g.end === p.end);
        if (i >= 0) nextGood[i] = p; else nextGood.push(p);
      } catch (e) {
        nextBad.push({ name: f.name, error: e instanceof IgParseError ? e.message : `Couldn't read it: ${(e as Error).message}` });
      }
    }
    setGood(nextGood.sort((a, b) => IG_METRICS.findIndex((m) => m.key === a.metric) - IG_METRICS.findIndex((m) => m.key === b.metric) || a.start.localeCompare(b.start)));
    setBad(nextBad);
  }

  async function save() {
    setBusy(true);
    try {
      const { added, skipped } = await addIgFiles(good);
      setMsg(`Added ${added} file${added === 1 ? '' : 's'} to the Instagram history${skipped ? ` (${skipped} already saved, skipped)` : ''}.`);
      setGood([]);
      setBad([]);
      onDone?.();
    } finally {
      setBusy(false);
    }
  }

  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) accept(e.dataTransfer.files); };
  const found = new Set(good.map((g) => g.metric));

  return (
    <Card className={`space-y-4 ${compact ? 'p-4' : 'p-6'}`}>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        onClick={() => input.current?.click()}
        className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition ${over ? 'border-hot bg-blush-100' : 'border-blush-200 hover:border-hot/60 hover:bg-blush-50'}`}
      >
        <IgGlyph className="mx-auto h-10 w-10" />
        <p className="mt-2 font-semibold text-slate-800">Drop your Instagram CSVs here</p>
        <p className="mt-1 text-xs text-slate-500">
          All of them at once: Views, Viewers, Content interactions, Follows, Profile visits, Link clicks. Any date range, 90 days or a year.
        </p>
        <span className="mt-3 inline-block text-xs font-medium text-hot">or click to browse</span>
        <input ref={input} type="file" accept=".csv,text/csv" multiple className="hidden"
          onChange={(e) => { if (e.target.files?.length) accept(e.target.files); e.target.value = ''; }} />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {IG_METRICS.map((m) => (
          <span key={m.key} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${found.has(m.key) ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
            {found.has(m.key) ? '✓' : '○'} {m.label}
          </span>
        ))}
      </div>

      {good.length > 0 && (
        <ul className="divide-y divide-blush-100 rounded-lg border border-blush-100 text-sm">
          {good.map((g) => {
            const m = IG_METRICS.find((x) => x.key === g.metric)!;
            return (
              <li key={`${g.metric}${g.start}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: m.color }} />
                <span className="font-medium text-slate-800">{m.label}</span>
                <span className="text-xs text-slate-500">{formatShortDate(g.start)} – {formatDate(g.end)} · {g.points.length} days</span>
                <span className="ml-auto truncate text-xs text-slate-400">{g.fileName}</span>
                <button className="text-xs font-medium text-slate-400 hover:text-rose-600" onClick={() => setGood(good.filter((x) => x !== g))}>Remove</button>
              </li>
            );
          })}
        </ul>
      )}

      {bad.length > 0 && (
        <div role="alert" className="space-y-1 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {bad.map((b) => <p key={b.name}><span className="font-medium">{b.name}:</span> {b.error}</p>)}
        </div>
      )}
      {msg && <p className="text-sm font-medium text-emerald-700">{msg}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-md text-xs text-slate-500">
          Uploads stack into one history. Where dates overlap, the newest upload wins, so you can keep adding each new 90-day export.
          {good.length > 0 && found.size < IG_METRICS.length && ' Missing metrics are fine: those parts of the report will show N/A.'}
        </p>
        <Button variant="primary" onClick={save} disabled={busy || good.length === 0}>
          {busy ? 'Saving…' : `Add ${good.length || ''} file${good.length === 1 ? '' : 's'} to history`}
        </Button>
      </div>
    </Card>
  );
}

/** A small "IG" badge in brand colors used to label the Instagram section. */
export function IgGlyph({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="igg" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#33C1CA" />
          <stop offset="50%" stopColor="#EA088D" />
          <stop offset="100%" stopColor="#624DA2" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="12" fill="url(#igg)" />
      <text x="24" y="31" textAnchor="middle" fontFamily="system-ui, sans-serif" fontWeight="800" fontSize="19" fill="white">IG</text>
    </svg>
  );
}
