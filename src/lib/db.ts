import Dexie, { type Table } from 'dexie';
import type { Upload } from './types';
import { REPORT_VERSION, buildReport } from './report';

class AnalyticsDb extends Dexie {
  uploads!: Table<Upload, number>;
  constructor() {
    super('fb-page-analytics');
    this.version(1).stores({ uploads: '++id, createdAt' });
  }
}

export const db = new AnalyticsDb();

export async function saveUpload(u: Omit<Upload, 'id'>): Promise<number> {
  return db.uploads.add(u as Upload);
}

/** Load an upload; if it was saved by an older version of the app, rebuild its report from the raw rows. */
export async function getUpload(id: number): Promise<Upload | undefined> {
  const u = await db.uploads.get(id);
  if (u && u.report.version !== REPORT_VERSION) {
    u.report = buildReport(u.rawDaily, u.rawPosts, [u.fileNames.daily, u.fileNames.posts]);
    await db.uploads.put(u);
  }
  return u;
}

export async function deleteUpload(id: number) {
  await db.uploads.delete(id);
}

const BACKUP_KIND = 'fb-page-analytics-backup';

export async function exportBackup(): Promise<string> {
  const uploads = await db.uploads.toArray();
  return JSON.stringify({ kind: BACKUP_KIND, version: 1, exportedAt: new Date().toISOString(), uploads });
}

/** Import a backup. Uploads already present (same files and upload time) are skipped. */
export async function importBackup(json: string): Promise<{ added: number; skipped: number }> {
  let data: { kind?: string; uploads?: Upload[] };
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  if (data.kind !== BACKUP_KIND || !Array.isArray(data.uploads)) {
    throw new Error('That file is not a backup exported from this app.');
  }
  const existing = await db.uploads.toArray();
  const key = (u: Upload) => `${u.createdAt}|${u.fileNames?.daily}|${u.fileNames?.posts}`;
  const have = new Set(existing.map(key));
  let added = 0;
  let skipped = 0;
  for (const u of data.uploads) {
    if (!u.rawDaily || !u.rawPosts || !u.fileNames || have.has(key(u))) { skipped++; continue; }
    const report = buildReport(u.rawDaily, u.rawPosts, [u.fileNames.daily, u.fileNames.posts]);
    await db.uploads.add({ createdAt: u.createdAt, fileNames: u.fileNames, rawDaily: u.rawDaily, rawPosts: u.rawPosts, report });
    added++;
  }
  return { added, skipped };
}
