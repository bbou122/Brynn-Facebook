import { useRef, useState, type DragEvent } from 'react';
import { KIND_LABEL, kindFromFileName, parseCsvText, ParseError, type FileKind } from '../lib/parse';
import { buildReport, readExports } from '../lib/report';
import { saveUpload } from '../lib/db';
import { Button, Card } from './ui';

interface Picked { file: File; text: string; note?: string }

const HINT: Record<FileKind, string> = {
  daily: '…_Page_Activity_Daily breakdown_….csv',
  posts: '…_Content_Publish time_Summary_….csv',
};

export default function UploadPanel({ onDone }: { onDone: (id: number) => void }) {
  const [files, setFiles] = useState<Partial<Record<FileKind, Picked>>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Work out which export each file is from its columns, so drop order and slot never matter. */
  async function accept(list: FileList | File[], slot?: FileKind) {
    setError(null);
    const next = { ...files };
    for (const file of Array.from(list)) {
      if (!/\.csv$/i.test(file.name)) {
        setError(`"${file.name}" is not a CSV file. Export from Meta Business Suite as CSV.`);
        continue;
      }
      const text = await file.text();
      const parsed = parseCsvText(text, file.name);
      const kind = parsed.kind ?? kindFromFileName(file.name) ?? slot;
      if (!kind) {
        setError(`"${file.name}" doesn't look like either export. Its columns are: ${parsed.headers.slice(0, 8).join(', ')}${parsed.headers.length > 8 ? '…' : ''}`);
        continue;
      }
      const note = slot && slot !== kind && list.length === 1
        ? `This is the ${KIND_LABEL[kind]} export, so it was placed here instead.`
        : undefined;
      next[kind] = { file, text, note };
    }
    setFiles(next);
  }

  async function analyze() {
    if (!files.daily || !files.posts) {
      const missing = (['daily', 'posts'] as FileKind[]).filter((k) => !files[k]).map((k) => KIND_LABEL[k]);
      setError(`Missing file: ${missing.join(' and ')}.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { rawDaily, rawPosts } = readExports(files.daily.text, files.daily.file.name, files.posts.text, files.posts.file.name);
      const names = { daily: files.daily.file.name, posts: files.posts.file.name };
      const report = buildReport(rawDaily, rawPosts, [names.daily, names.posts]);
      const id = await saveUpload({ createdAt: new Date().toISOString(), fileNames: names, rawDaily, rawPosts, report });
      onDone(id);
    } catch (e) {
      setError(e instanceof ParseError ? e.message : `Couldn't analyze these files: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-5 p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {(['daily', 'posts'] as FileKind[]).map((k, i) => (
          <Slot key={k} letter={i ? 'B' : 'A'} kind={k} picked={files[k]} onFiles={(f) => accept(f, k)}
            onClear={() => setFiles((s) => ({ ...s, [k]: undefined }))} />
        ))}
      </div>
      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
      )}
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-slate-500">Tip: you can drop both files on either box.</p>
        <Button variant="primary" onClick={analyze} disabled={busy || !files.daily || !files.posts}>
          {busy ? 'Analyzing…' : 'Analyze & save'}
        </Button>
      </div>
    </Card>
  );
}

function Slot({ letter, kind, picked, onFiles, onClear }: {
  letter: string; kind: FileKind; picked?: Picked; onFiles: (f: FileList) => void; onClear: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files);
  };
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      onClick={() => !picked && input.current?.click()}
      className={`relative flex min-h-40 flex-col justify-between rounded-xl border-2 border-dashed p-4 transition ${
        picked ? 'border-emerald-300 bg-emerald-50/50' : over ? 'border-indigo-400 bg-indigo-50' : 'cursor-pointer border-slate-300 hover:border-indigo-300 hover:bg-slate-50'}`}
    >
      <div>
        <div className="flex items-center gap-2">
          <span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${picked ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'}`}>{picked ? '✓' : letter}</span>
          <span className="text-sm font-semibold text-slate-800">{KIND_LABEL[kind]}</span>
        </div>
        <p className="mt-2 break-all text-xs text-slate-500">{picked ? picked.file.name : HINT[kind]}</p>
        {picked?.note && <p className="mt-2 text-xs font-medium text-amber-700">{picked.note}</p>}
      </div>
      <div className="mt-3 flex gap-2">
        {picked ? (
          <>
            <span className="text-xs text-slate-500">{(picked.file.size / 1024).toFixed(0)} KB</span>
            <button className="ml-auto text-xs font-medium text-slate-500 hover:text-rose-600" onClick={(e) => { e.stopPropagation(); onClear(); }}>Remove</button>
          </>
        ) : (
          <span className="text-xs font-medium text-indigo-600">Drop CSV here or click to browse</span>
        )}
      </div>
      <input ref={input} type="file" accept=".csv,text/csv" multiple className="hidden"
        onChange={(e) => { if (e.target.files?.length) onFiles(e.target.files); e.target.value = ''; }} />
    </div>
  );
}
