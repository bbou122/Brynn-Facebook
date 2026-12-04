import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import Papa from 'papaparse';
import { buildReport, readExports } from '../src/lib/report';
import { num, parseDistribution, periodFromFileName, ParseError } from '../src/lib/parse';

const dir = join(__dirname, '..', 'sample-data');
const files = existsSync(dir) ? readdirSync(dir) : [];
const dailyName = files.find((f) => /Page_Activity/i.test(f));
const postsName = files.find((f) => /Content_Publish/i.test(f));
const haveSamples = Boolean(dailyName && postsName);

describe('cell parsing', () => {
  it('treats blank and -- as no data', () => {
    expect(num('')).toBeNull();
    expect(num('--')).toBeNull();
    expect(num('0')).toBe(0);
    expect(num('-3')).toBe(-3);
  });
  it('parses distribution scores', () => {
    expect(parseDistribution('+0.6x')).toBe(0.6);
    expect(parseDistribution('-1.4x')).toBe(-1.4);
    expect(parseDistribution('0x')).toBe(0);
    expect(parseDistribution('--')).toBeNull();
  });
  it('reads the period from the filename', () => {
    expect(periodFromFileName('Jan-01-2026_Nov-29-2026_Page_Activity.csv')).toEqual({ start: '2026-01-01', end: '2026-11-29' });
    expect(periodFromFileName('export.csv')).toBeNull();
  });
});

describe.skipIf(!haveSamples)('sample exports', () => {
  const dailyText = haveSamples ? readFileSync(join(dir, dailyName!), 'utf8') : '';
  const postsText = haveSamples ? readFileSync(join(dir, postsName!), 'utf8') : '';

  // Independent reference totals computed straight from the CSVs.
  const rawA = Papa.parse<Record<string, string>>(dailyText.replace(/^﻿/, ''), { header: true, skipEmptyLines: true }).data;
  const col = (c: string) => rawA.reduce((s, r) => s + (Number(r[c]) || 0), 0);

  it('matches File A column totals', () => {
    const { rawDaily, rawPosts } = readExports(dailyText, dailyName!, postsText, postsName!);
    const r = buildReport(rawDaily, rawPosts, [dailyName!, postsName!]);
    expect(r.totals.impressions).toBe(col('Impressions'));
    expect(r.totals.views).toBe(col('Views'));
    expect(r.totals.viewers).toBe(col('Viewers'));
    expect(r.totals.interactions).toBe(col('Interactions'));
    expect(r.totals.netFollows).toBe(col('Net follows'));
    expect(r.totals.earnings).toBeCloseTo(col('Approximate earnings (USD)'), 2);
    expect(r.period).toMatchObject({ start: '2026-01-01', end: '2026-11-29', days: 333, source: 'filename' });
    expect(r.daily.length).toBe(rawA.length);
    // Out-of-order row (10/25 at the end of the file) is sorted into place.
    expect(r.daily.map((d) => d.date)).toEqual([...r.daily.map((d) => d.date)].sort());
    console.log('totals', r.totals, 'missing', r.missingDays.length, 'events', r.events.map((e) => `${e.kind} ${e.start}..${e.end} ${e.postIds.length}`));
    console.log(JSON.stringify(r.summary, null, 1));
  });

  it('flags posts from other Pages and keeps them out of post totals', () => {
    const { rawDaily, rawPosts } = readExports(dailyText, dailyName!, postsText, postsName!);
    const r = buildReport(rawDaily, rawPosts, [dailyName!, postsName!]);
    expect(r.posts.length).toBe(116);
    expect(r.taggedPostCount).toBe(2);
    expect(r.ownPostTotals.count).toBe(114);
    const ownViews = rawPosts.filter((p) => p['Page name'] === "Jessie's Huckabucks").reduce((s, p) => s + Number(p.Views), 0);
    expect(r.ownPostTotals.views).toBe(ownViews);
    const photo = r.posts.find((p) => p.type === 'Photo')!;
    expect(photo.avgSecondsViewed).toBeNull();
    expect(photo.durationSec).toBeNull();
    expect(r.posts.some((p) => p.title.includes('\n'))).toBe(true);
  });

  it('dedupes overlapping rows', () => {
    const doubledA = dailyText + '\n' + dailyText.split(/\r?\n/).slice(1).join('\n');
    const lines = postsText.replace(/^﻿/, '');
    const doubledB = lines + '\n' + lines.slice(lines.indexOf('\n') + 1);
    const { rawDaily, rawPosts } = readExports(doubledA, dailyName!, doubledB, postsName!);
    const r = buildReport(rawDaily, rawPosts, [dailyName!, postsName!]);
    expect(r.totals.views).toBe(col('Views'));
    expect(r.posts.length).toBe(116);
  });

  it('reports swapped files clearly', () => {
    expect(() => readExports(postsText, postsName!, dailyText, dailyName!)).toThrow(ParseError);
    expect(() => readExports(postsText, postsName!, dailyText, dailyName!)).toThrow(/swapped/);
    expect(() => readExports('a,b\n1,2', 'x.csv', postsText, postsName!)).toThrow(/missing column/);
  });
});
