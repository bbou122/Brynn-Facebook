import Dexie, { type Table } from 'dexie';
import type { PostMeta, ResearchEntry, Upload } from './types';
import { REPORT_VERSION, buildReport } from './report';
import type { IgFile } from './ig/model';
import type { IgParsed } from './ig/parse';

class AnalyticsDb extends Dexie {
  uploads!: Table<Upload, number>;
  postMeta!: Table<PostMeta, string>;
  research!: Table<ResearchEntry, number>;
  igFiles!: Table<IgFile, number>;
  constructor() {
    super('fb-page-analytics');
    this.version(1).stores({ uploads: '++id, createdAt' });
    this.version(2).stores({ uploads: '++id, createdAt', postMeta: 'postId', research: '++id, date' });
    this.version(3).stores({ uploads: '++id, createdAt', postMeta: 'postId', research: '++id, date', igFiles: '++id, batch, metric' });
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

/** Merge a change into a post's hand-entered details (category, paid status, preview image). */
export async function updatePostMeta(postId: string, change: Partial<Omit<PostMeta, 'postId'>>) {
  const cur = (await db.postMeta.get(postId)) ?? { postId };
  await db.postMeta.put({ ...cur, ...change, postId });
}

const igSig = (f: Pick<IgFile, 'metric' | 'start' | 'end' | 'points'>) => `${f.metric}|${f.start}|${f.end}|${f.points.map((p) => p.value ?? '').join(',')}`;

/** Save one drop of Instagram files as a batch. Files identical to one already saved are skipped. */
export async function addIgFiles(parsed: IgParsed[], createdAt = new Date().toISOString()): Promise<{ added: number; skipped: number }> {
  const have = new Set((await db.igFiles.toArray()).map(igSig));
  let added = 0;
  let skipped = 0;
  for (const p of parsed) {
    if (have.has(igSig(p))) { skipped++; continue; }
    have.add(igSig(p));
    await db.igFiles.add({ batch: createdAt, createdAt, fileName: p.fileName, title: p.title, metric: p.metric, start: p.start, end: p.end, points: p.points });
    added++;
  }
  return { added, skipped };
}

export async function deleteIgBatch(batch: string) {
  await db.igFiles.where('batch').equals(batch).delete();
}

/** The most recent Facebook upload, for cross-platform comparisons. */
export async function latestFacebookUpload(): Promise<Upload | undefined> {
  const last = await db.uploads.orderBy('createdAt').last();
  return last?.id != null ? getUpload(last.id) : undefined;
}

const BACKUP_KIND = 'fb-page-analytics-backup';

export async function exportBackup(): Promise<string> {
  const [uploads, postMeta, research, igFiles] = await Promise.all([db.uploads.toArray(), db.postMeta.toArray(), db.research.toArray(), db.igFiles.toArray()]);
  return JSON.stringify({ kind: BACKUP_KIND, version: 3, exportedAt: new Date().toISOString(), uploads, postMeta, research, igFiles });
}

/** Import a backup. Uploads already present (same files and upload time) are skipped; post details and research are merged. */
export async function importBackup(json: string): Promise<{ added: number; skipped: number }> {
  let data: { kind?: string; uploads?: Upload[]; postMeta?: PostMeta[]; research?: ResearchEntry[]; igFiles?: IgFile[] };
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
  if (Array.isArray(data.postMeta)) await db.postMeta.bulkPut(data.postMeta.filter((m) => m?.postId));
  if (Array.isArray(data.research)) {
    const sig = (r: ResearchEntry) => `${r.date}|${r.source}|${r.idea}`;
    const haveR = new Set((await db.research.toArray()).map(sig));
    for (const r of data.research) {
      if (!haveR.has(sig(r))) { const { id: _id, ...rest } = r; void _id; await db.research.add(rest as ResearchEntry); }
    }
  }
  if (Array.isArray(data.igFiles)) {
    const haveIg = new Set((await db.igFiles.toArray()).map(igSig));
    for (const f of data.igFiles) {
      if (!f?.metric || !Array.isArray(f.points) || haveIg.has(igSig(f))) continue;
      haveIg.add(igSig(f));
      const { id: _id, ...rest } = f; void _id;
      await db.igFiles.add(rest);
    }
  }
  return { added, skipped };
}
