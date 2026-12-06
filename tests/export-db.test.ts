import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { RawRow, Report } from '../src/lib/types';
import { buildReport, readExports } from '../src/lib/report';
import { buildPdf } from '../src/lib/export';
import { buildView, defaultRange, periodRange } from '../src/lib/view';
import { db, exportBackup, importBackup, saveUpload, updatePostMeta } from '../src/lib/db';

const dir = join(__dirname, '..', 'sample-data');
const files = existsSync(dir) ? readdirSync(dir) : [];
const dailyName = files.find((f) => /Page_Activity/i.test(f))!;
const postsName = files.find((f) => /Content_Publish/i.test(f))!;

describe.skipIf(!dailyName || !postsName)('export and storage', () => {
  let rawDaily: RawRow[];
  let rawPosts: RawRow[];
  let report: Report;
  beforeAll(() => {
    ({ rawDaily, rawPosts } = readExports(readFileSync(join(dir, dailyName), 'utf8'), dailyName, readFileSync(join(dir, postsName), 'utf8'), postsName));
    report = buildReport(rawDaily, rawPosts, [dailyName, postsName]);
  });

  it('builds a 5-page PDF for a month and for the full period', () => {
    for (const range of [defaultRange(report), periodRange(report)]) {
      const doc = buildPdf({ report, view: buildView(report, range, new Map()), meta: new Map() });
      expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(5);
      expect(doc.output('arraybuffer').byteLength).toBeGreaterThan(5000);
    }
  });

  it('saves, backs up and restores uploads, post details and research', async () => {
    await saveUpload({ createdAt: '2026-12-01T00:00:00.000Z', fileNames: { daily: dailyName, posts: postsName }, rawDaily, rawPosts, report });
    await updatePostMeta(report.posts[0].id, { category: 'Festivals' });
    await updatePostMeta(report.posts[0].id, { paid: 'paid' });
    await db.research.add({ date: '2026-11-01', area: 'Facebook', sourceType: 'Official announcement', source: 'Meta', link: '', working: 'x', relevance: 'y', idea: 'z', format: 'Reel', priority: 'High' });
    expect(await db.postMeta.get(report.posts[0].id)).toMatchObject({ category: 'Festivals', paid: 'paid' });
    const json = await exportBackup();
    await Promise.all([db.uploads.clear(), db.postMeta.clear(), db.research.clear()]);
    expect(await importBackup(json)).toEqual({ added: 1, skipped: 0 });
    expect(await importBackup(json)).toEqual({ added: 0, skipped: 1 });
    expect(await db.postMeta.count()).toBe(1);
    expect(await db.research.count()).toBe(1);
    await expect(importBackup('{"foo":1}')).rejects.toThrow(/not a backup/);
  });
});
