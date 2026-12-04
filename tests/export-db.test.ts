import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it } from 'vitest';
import type { RawRow, Report } from '../src/lib/types';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import Papa from 'papaparse';
import { buildMergedReport, buildReport, readExports } from '../src/lib/report';
import { buildPdf, dailyCsv, postsCsv } from '../src/lib/export';
import { db, exportBackup, importBackup, saveUpload } from '../src/lib/db';

const dir = join(__dirname, '..', 'sample-data');
const files = existsSync(dir) ? readdirSync(dir) : [];
const dailyName = files.find((f) => /Page_Activity/i.test(f))!;
const postsName = files.find((f) => /Content_Publish/i.test(f))!;

// Your exports aren't committed, so in CI these tests skip. Files are read in beforeAll,
// because a skipped suite's body still runs while tests are being collected.
describe.skipIf(!dailyName || !postsName)('export and storage', () => {
  let rawDaily: RawRow[];
  let rawPosts: RawRow[];
  let report: Report;
  beforeAll(() => {
    ({ rawDaily, rawPosts } = readExports(readFileSync(join(dir, dailyName), 'utf8'), dailyName, readFileSync(join(dir, postsName), 'utf8'), postsName));
    report = buildReport(rawDaily, rawPosts, [dailyName, postsName]);
  });

  it('writes processed CSVs that round-trip the totals', () => {
    const d = Papa.parse<Record<string, string>>(dailyCsv(report), { header: true }).data;
    expect(d.reduce((s, r) => s + Number(r.views), 0)).toBe(report.totals.views);
    const p = Papa.parse<Record<string, string>>(postsCsv(report), { header: true }).data;
    expect(p.length).toBe(report.posts.length);
  });

  it('builds a PDF without errors', () => {
    const doc = buildPdf(report);
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    expect(doc.output('arraybuffer').byteLength).toBeGreaterThan(5000);
  });

  it('saves, backs up and restores uploads; merged view dedupes overlaps', async () => {
    const createdAt = '2026-12-01T00:00:00.000Z';
    await saveUpload({ createdAt, fileNames: { daily: dailyName, posts: postsName }, rawDaily, rawPosts, report });
    await saveUpload({ createdAt: '2026-12-02T00:00:00.000Z', fileNames: { daily: dailyName, posts: postsName }, rawDaily, rawPosts, report });
    const json = await exportBackup();
    const all = await db.uploads.toArray();
    expect(buildMergedReport(all).totals.views).toBe(report.totals.views);
    await db.uploads.clear();
    expect(await importBackup(json)).toEqual({ added: 2, skipped: 0 });
    expect(await importBackup(json)).toEqual({ added: 0, skipped: 2 });
    await expect(importBackup('{"foo":1}')).rejects.toThrow(/not a backup/);
  });
});
