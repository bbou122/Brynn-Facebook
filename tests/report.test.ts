import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import Papa from 'papaparse';
import { buildReport, readExports } from '../src/lib/report';
import { num, periodFromFileName, ParseError } from '../src/lib/parse';
import { buildView, defaultRange, monthRanges, periodRange } from '../src/lib/view';
import { suggestCategory } from '../src/lib/categories';
import { findings, opportunities } from '../src/lib/findings';
import type { Report } from '../src/lib/types';

const dir = join(__dirname, '..', 'sample-data');
const files = existsSync(dir) ? readdirSync(dir) : [];
const dailyName = files.find((f) => /Page_Activity/i.test(f))!;
const postsName = files.find((f) => /Content_Publish/i.test(f))!;
const haveSamples = Boolean(dailyName && postsName);

describe('cell parsing', () => {
  it('treats blank and -- as no data', () => {
    expect(num('')).toBeNull();
    expect(num('--')).toBeNull();
    expect(num('0')).toBe(0);
    expect(num('-3')).toBe(-3);
  });
  it('reads the period from the filename', () => {
    expect(periodFromFileName('Jan-01-2026_Nov-29-2026_Page_Activity.csv')).toEqual({ start: '2026-01-01', end: '2026-11-29' });
    expect(periodFromFileName('export.csv')).toBeNull();
  });
  it('suggests categories from captions', () => {
    expect(suggestCategory('FREE TICKETS giveaway this Friday')).toBe('Promotions');
    expect(suggestCategory('NEW HUCKABUCK LOCATION ALERT, now available at the store freezer')).toBe('Retail Locations and Restocks');
    expect(suggestCategory('Book the Cart Experience for your next party')).toBe('Party Packages');
    expect(suggestCategory('hello')).toBe('Brand Awareness');
  });
});

// Your exports aren't committed, so in CI these skip. Files are read in beforeAll because a
// skipped suite's body still runs while tests are being collected.
describe.skipIf(!haveSamples)('sample exports', () => {
  let dailyText: string, postsText: string, report: Report;
  let rawA: Record<string, string>[];
  const col = (c: string, filter: (r: Record<string, string>) => boolean = () => true) =>
    rawA.filter(filter).reduce((s, r) => s + (Number(r[c]) || 0), 0);
  beforeAll(() => {
    dailyText = readFileSync(join(dir, dailyName), 'utf8');
    postsText = readFileSync(join(dir, postsName), 'utf8');
    rawA = Papa.parse<Record<string, string>>(dailyText.replace(/^﻿/, ''), { header: true, skipEmptyLines: true }).data;
    const { rawDaily, rawPosts } = readExports(dailyText, dailyName, postsText, postsName);
    report = buildReport(rawDaily, rawPosts, [dailyName, postsName]);
  });

  it('breaks posts down by post type with follows and earnings from the raw export', () => {
    const v = buildView(report, periodRange(report), new Map());
    const rawB = Papa.parse<Record<string, string>>(postsText.replace(/^﻿/, ''), { header: true, skipEmptyLines: true }).data;
    const own = new Set(v.posts.map((p) => p.id));
    const rows = rawB.filter((r) => own.has(r['Post ID']));
    for (const t of v.postTypes) {
      const rs = rows.filter((r) => r['Post type'] === t.type);
      expect(t.posts).toBe(rs.length);
      expect(t.netFollows).toBe(rs.reduce((s, r) => s + (Number(r['Net follows']) || 0), 0));
      expect(t.earnings).toBeCloseTo(rs.reduce((s, r) => s + (Number(r['Approximate earnings (USD)']) || 0), 0), 2);
    }
    expect(v.postTypes.map((t) => t.label).slice(0, 2)).toEqual(['Reels', 'Photos']);
    expect(v.postTypes.reduce((s, t) => s + t.posts, 0)).toBe(v.posts.length);
  });

  it('matches File A column totals for the full period', () => {
    const v = buildView(report, periodRange(report), new Map());
    expect(v.totals.impressions).toBe(col('Impressions'));
    expect(v.totals.views).toBe(col('Views'));
    expect(v.totals.interactions).toBe(col('Interactions'));
    expect(v.totals.shares).toBe(col('Shares'));
    expect(v.totals.netFollows).toBe(col('Net follows'));
    expect(report.period).toMatchObject({ start: '2026-01-01', end: '2026-11-29', days: 333, source: 'filename' });
    expect(report.daily.map((d) => d.date)).toEqual([...report.daily.map((d) => d.date)].sort());
    expect(v.listSize).toBe(8);
  });

  it('matches File A totals for a month and its previous month', () => {
    const months = monthRanges(report);
    expect(months[0]).toMatchObject({ key: '2026-11', partial: true });
    const oct = defaultRange(report);
    expect(oct.key).toBe('2026-10');
    const v = buildView(report, oct, new Map());
    expect(v.totals.views).toBe(col('Views', (r) => r.Date.startsWith('10/')));
    expect(v.prevTotals!.views).toBe(col('Views', (r) => r.Date.startsWith('09/')));
    expect(v.listSize).toBe(3);
  });

  it('keeps tagged posts out and treats missing watch data as missing', () => {
    expect(report.posts.length).toBe(116);
    expect(report.taggedPostCount).toBe(2);
    const v = buildView(report, periodRange(report), new Map());
    expect(v.posts.length).toBe(114);
    const photo = report.posts.find((p) => p.type === 'Photo')!;
    expect(photo.pctWatched).toBeNull();
    expect(photo.durationSec).toBeNull();
  });

  it('uses manual categories and leaves the viral outlier out of best-time stats', () => {
    const viral = [...report.posts].sort((a, b) => (b.views ?? 0) - (a.views ?? 0))[0];
    const v = buildView(report, periodRange(report), new Map([[viral.id, { postId: viral.id, category: 'Culture in a Cup' }]]));
    expect(v.category(viral)).toBe('Culture in a Cup');
    expect(v.outlierIds.has(viral.id)).toBe(true);
    expect(v.timing.excluded.map((p) => p.id)).toContain(viral.id);
    const counted = v.timing.byWeekday.reduce((s, d) => s + d.count, 0);
    expect(counted).toBe(v.posts.length - v.timing.excluded.length);
    console.log(v.dedication.filter((c) => c.posts).map((c) => `${c.name}: ${c.posts}`).join(' | '));
  });

  it('produces 3-5 findings and opportunities, and numbered spikes', () => {
    const v = buildView(report, periodRange(report), new Map());
    const f = findings(v);
    const o = opportunities(v);
    expect(f.length).toBeGreaterThanOrEqual(3);
    expect(f.length).toBeLessThanOrEqual(5);
    expect(o.length).toBeGreaterThanOrEqual(3);
    expect(o.length).toBeLessThanOrEqual(5);
    expect(v.spikes.views.map((s) => s.n)).toEqual(v.spikes.views.map((_, i) => i + 1));
    expect(v.spikes.views.some((s) => s.start === '2026-01-25')).toBe(true);
    console.log(f.map((x) => x.text).join('\n'), '\n---\n', o.map((x) => `${x.title}: ${x.whatWorked} ${x.why}`).join('\n'));
    console.log('spikes', Object.fromEntries(Object.entries(v.spikes).map(([k, s]) => [k, s.length])));
  });

  it('dedupes overlapping rows', () => {
    const doubledA = dailyText + '\n' + dailyText.split(/\r?\n/).slice(1).join('\n');
    const lines = postsText.replace(/^﻿/, '');
    const doubledB = lines + '\n' + lines.slice(lines.indexOf('\n') + 1);
    const { rawDaily, rawPosts } = readExports(doubledA, dailyName, doubledB, postsName);
    const r = buildReport(rawDaily, rawPosts, [dailyName, postsName]);
    expect(buildView(r, periodRange(r), new Map()).totals.views).toBe(col('Views'));
    expect(r.posts.length).toBe(116);
  });

  it('reports swapped files clearly', () => {
    expect(() => readExports(postsText, postsName, dailyText, dailyName)).toThrow(ParseError);
    expect(() => readExports(postsText, postsName, dailyText, dailyName)).toThrow(/swapped/);
    expect(() => readExports('a,b\n1,2', 'x.csv', postsText, postsName)).toThrow(/missing column/);
  });
});
