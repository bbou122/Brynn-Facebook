import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { IgParseError, decodeCsv, parseIgCsv, type IgParsed } from '../src/lib/ig/parse';
import { buildIgView, defaultIgRange, igMonths, igRanges, mergeIgFiles, type IgFile } from '../src/lib/ig/model';
import { buildIgPdf } from '../src/lib/ig/pdf';
import { addIgFiles, db, deleteIgBatch, exportBackup, importBackup } from '../src/lib/db';

const csv = (title: string, rows: [string, number | string][]) =>
  `sep=,\n"${title}"\n"Date","Primary"\n${rows.map(([d, v]) => `"${d}T00:00:00","${v}"`).join('\n')}\n\n`;

const file = (p: IgParsed, createdAt: string, id: number): IgFile => ({ ...p, id, batch: createdAt, createdAt });

describe('Instagram parsing', () => {
  it('reads the title line to identify the metric', () => {
    const cases: [string, string][] = [
      ['Views', 'views'], ['Viewers', 'reach'], ['Content interactions', 'interactions'],
      ['Instagram follows', 'follows'], ['Instagram profile visits', 'visits'], ['Instagram link clicks', 'linkClicks'],
    ];
    for (const [title, metric] of cases) {
      const p = parseIgCsv(csv(title, [['2026-01-02', 5], ['2026-01-01', 3]]), 'x.csv');
      expect(p.metric).toBe(metric);
      expect(p.points.map((x) => x.date)).toEqual(['2026-01-01', '2026-01-02']);
      expect([p.start, p.end]).toEqual(['2026-01-01', '2026-01-02']);
    }
  });

  it('decodes UTF-16 exports (with or without a byte-order mark) and UTF-8', () => {
    const text = csv('Views', [['2026-01-01', 7]]);
    const le = new Uint8Array([0xff, 0xfe, ...Array.from(text).flatMap((c) => [c.charCodeAt(0), 0])]);
    expect(parseIgCsv(decodeCsv(le), 'a.csv').points[0].value).toBe(7);
    expect(parseIgCsv(decodeCsv(le.subarray(2)), 'a.csv').points[0].value).toBe(7);
    expect(parseIgCsv(decodeCsv(new TextEncoder().encode(text)), 'a.csv').points[0].value).toBe(7);
  });

  it('rejects files it cannot read', () => {
    expect(() => parseIgCsv('a,b\n1,2', 'x.csv')).toThrow(IgParseError);
    expect(() => parseIgCsv(csv('Average order value', [['2026-01-01', 1]]), 'x.csv')).toThrow(/isn't one of/);
  });

  it('merges overlapping uploads with the newest winning and keeps gaps as no data', () => {
    const a = parseIgCsv(csv('Views', [['2026-01-01', 10], ['2026-01-02', 20], ['2026-01-03', 30]]), 'a.csv');
    const b = parseIgCsv(csv('Views', [['2026-01-03', 99], ['2026-01-05', 50]]), 'b.csv');
    const s = mergeIgFiles([file(b, '2026-02-01', 2), file(a, '2026-01-10', 1)])!;
    expect(s.dates).toEqual(['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04', '2026-01-05']);
    expect(s.values.views).toEqual([10, 20, 99, null, 50]);
    expect(s.coverage.views).toMatchObject({ days: 4, missing: 1 });
    expect(s.overlapDays).toBe(1);
  });

  it('treats a long run of leading zeros on a normally large metric as not tracked', () => {
    const rows: [string, number][] = [];
    for (let i = 1; i <= 40; i++) rows.push([`2026-01-${String(Math.min(i, 31)).padStart(2, '0')}`, 0]);
    const days = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));
    const p = parseIgCsv(csv('Viewers', days.map((d, i) => [d, i < 30 ? 0 : 400 + i])), 'v.csv');
    const s = mergeIgFiles([file(p, '2026-03-01', 1)])!;
    expect(s.coverage.reach.notTracked).toEqual({ start: '2026-01-01', end: '2026-01-30' });
    expect(s.values.reach.slice(0, 30).every((v) => v == null)).toBe(true);
    // A metric that is legitimately near zero (link clicks) is left alone.
    const lc = parseIgCsv(csv('Instagram link clicks', days.map((d, i) => [d, i === 45 ? 3 : 0])), 'l.csv');
    expect(mergeIgFiles([file(lc, '2026-03-01', 2)])!.coverage.linkClicks.notTracked).toBeNull();
  });
});

const dir = join(__dirname, '..', 'sample-data', 'instagram');
const names = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.csv')) : [];

describe.skipIf(names.length < 6)('Instagram sample exports', () => {
  let parsed: IgParsed[];
  let files: IgFile[];
  beforeAll(() => {
    parsed = names.map((n) => parseIgCsv(decodeCsv(readFileSync(join(dir, n))), n));
    files = parsed.map((p, i) => file(p, '2026-12-01T00:00:00.000Z', i + 1));
  });

  it('reads all six metrics and matches the raw column totals', () => {
    expect(new Set(parsed.map((p) => p.metric)).size).toBe(6);
    const s = mergeIgFiles(files)!;
    expect([s.start, s.end]).toEqual(['2026-01-01', '2026-11-30']);
    const all = igRanges(s).find((r) => r.kind === 'all')!;
    const v = buildIgView(s, all);
    for (const p of parsed) {
      const raw = p.points.reduce((a, x) => a + (x.value ?? 0), 0);
      expect(v.totals[p.metric]).toBe(raw);
    }
    // Viewers is 0 until May 21 in the export: that is "not tracked", not zero reach.
    expect(s.coverage.reach.notTracked?.end).toBe('2026-05-20');
    // Follows has no row for Jan 7.
    expect(s.coverage.follows.missing).toBe(1);
  });

  it('builds a month view with comparisons, spikes, findings and ideas', () => {
    const s = mergeIgFiles(files)!;
    const ranges = igRanges(s);
    const r = defaultIgRange(ranges);
    expect(r.key).toBe('2026-11');
    const oct = ranges.find((x) => x.key === '2026-10')!;
    const v = buildIgView(s, oct);
    expect(v.prevTotals?.views).toBeGreaterThan(0);
    expect(v.spikes.views.some((x) => x.peakDate === '2026-10-10')).toBe(true);
    expect(v.findings.length).toBeGreaterThanOrEqual(3);
    expect(v.ideas.length).toBeGreaterThanOrEqual(2);
    expect(v.daily).toHaveLength(31);
    expect(igMonths(s)).toHaveLength(11);
    const doc = buildIgPdf({ series: s, view: v });
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(2);
  });

  it('stores batches, skips re-uploads, deletes batches and backs up', async () => {
    expect(await addIgFiles(parsed, '2026-12-01T00:00:00.000Z')).toEqual({ added: 6, skipped: 0 });
    expect(await addIgFiles(parsed, '2026-12-02T00:00:00.000Z')).toEqual({ added: 0, skipped: 6 });
    const json = await exportBackup();
    await deleteIgBatch('2026-12-01T00:00:00.000Z');
    expect(await db.igFiles.count()).toBe(0);
    await importBackup(json);
    expect(await db.igFiles.count()).toBe(6);
  });
});
