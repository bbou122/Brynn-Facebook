import { useRef, useState } from 'react';
import { exportBackup, importBackup } from '../lib/db';
import { download } from '../lib/download';
import { Button } from './ui';

export default function StorageNotice({ compact = false }: { compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function doExport() {
    const json = await exportBackup();
    download(`page-analytics-backup_${new Date().toISOString().slice(0, 10)}.json`, json, 'application/json');
  }

  async function doImport(file: File) {
    try {
      const { added, skipped } = await importBackup(await file.text());
      setMsg({ ok: true, text: `Imported ${added} upload${added === 1 ? '' : 's'}${skipped ? `, skipped ${skipped} already here` : ''}.` });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }

  return (
    <div className={`no-print rounded-xl border border-amber-200 bg-amber-50/60 ${compact ? 'p-3' : 'p-4'} text-sm text-amber-900`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-xl">
          <strong>Your data stays in this browser.</strong> Uploads are saved in this browser's local storage (IndexedDB) on this device only. Clearing browser data, or using private browsing, erases them. Export a backup to keep a copy.
        </p>
        <div className="flex gap-2">
          <Button onClick={doExport}>Export backup</Button>
          <Button onClick={() => input.current?.click()}>Import backup</Button>
        </div>
      </div>
      {msg && <p className={`mt-2 font-medium ${msg.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{msg.text}</p>}
      <input ref={input} type="file" accept=".json,application/json" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) doImport(f); e.target.value = ''; }} />
    </div>
  );
}
