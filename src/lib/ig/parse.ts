import Papa from 'papaparse';
import { num, parseUsDate } from '../parse';

/** The Instagram metrics Meta Business Suite exports as one-metric daily CSVs. */
export type IgMetric = 'views' | 'reach' | 'interactions' | 'follows' | 'visits' | 'linkClicks';

export interface IgMetricDef {
  key: IgMetric;
  label: string;
  /** Title Meta puts on the second line of the export. */
  exportTitle: string;
  definition: string;
  color: string;
  /** Smallest daily value that can count as a spike. */
  spikeMin: number;
}

export const IG_METRICS: IgMetricDef[] = [
  { key: 'views', label: 'Views', exportTitle: 'Views', definition: 'Times your content was played or displayed (Meta\'s main visibility metric).', color: '#EA088D', spikeMin: 500 },
  { key: 'reach', label: 'Reach', exportTitle: 'Viewers', definition: 'Accounts that saw your content at least once ("Viewers" in the export).', color: '#624DA2', spikeMin: 300 },
  { key: 'interactions', label: 'Interactions', exportTitle: 'Content interactions', definition: 'Likes, comments, saves, shares and replies on your content.', color: '#F5A400', spikeMin: 50 },
  { key: 'follows', label: 'Follows', exportTitle: 'Instagram follows', definition: 'New followers gained.', color: '#61BB46', spikeMin: 10 },
  { key: 'visits', label: 'Profile visits', exportTitle: 'Instagram profile visits', definition: 'Times your profile was visited.', color: '#33C1CA', spikeMin: 40 },
  { key: 'linkClicks', label: 'Link clicks', exportTitle: 'Instagram link clicks', definition: 'Taps on the link in your bio or profile.', color: '#8E6CC8', spikeMin: 5 },
];

export const igMetric = (k: IgMetric) => IG_METRICS.find((m) => m.key === k)!;

/** Map an export's title (or file name) to a metric. Order matters: "viewers" before "views". */
const TITLE_RULES: [RegExp, IgMetric][] = [
  [/viewers|reach|accounts reached/, 'reach'],
  [/link click|link tap|website tap|external link/, 'linkClicks'],
  [/profile visit|visits/, 'visits'],
  [/interaction|engagement/, 'interactions'],
  [/follow/, 'follows'],
  [/views|impression|plays/, 'views'],
];

export function metricFromTitle(title: string): IgMetric | null {
  const t = title.toLowerCase();
  for (const [re, m] of TITLE_RULES) if (re.test(t)) return m;
  return null;
}

export interface IgPoint { date: string; value: number | null }

export interface IgParsed {
  fileName: string;
  title: string;
  metric: IgMetric;
  points: IgPoint[];
  start: string;
  end: string;
}

export class IgParseError extends Error {}

/**
 * Decode CSV bytes. Instagram exports from Meta Business Suite are UTF-16 (with a byte-order mark),
 * unlike the Facebook ones, so the encoding is detected rather than assumed.
 */
export function decodeCsv(bytes: ArrayBuffer | Uint8Array): string {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2));
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2));
  // No BOM: lots of zero bytes in odd positions means UTF-16LE without a marker.
  const n = Math.min(b.length, 200);
  let zeros = 0;
  for (let i = 1; i < n; i += 2) if (b[i] === 0) zeros++;
  if (n > 8 && zeros > n / 4) return new TextDecoder('utf-16le').decode(b);
  return new TextDecoder('utf-8').decode(b);
}

const toDate = (v: string): string | null => {
  const s = v?.trim() ?? '';
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  return parseUsDate(s);
};

/**
 * Parse one Instagram export: an optional "sep=," line, a title line naming the metric,
 * then a "Date","Primary" table. The first column after Date holds the values.
 */
export function parseIgCsv(text: string, fileName: string): IgParsed {
  const rows = Papa.parse<string[]>(text.replace(/^﻿/, ''), { skipEmptyLines: 'greedy' }).data
    .filter((r) => !(r.length === 1 && /^sep=/i.test(r[0] ?? '')));
  const headerAt = rows.findIndex((r) => r[0]?.trim().toLowerCase() === 'date');
  if (headerAt < 0) {
    throw new IgParseError(`"${fileName}" doesn't look like an Instagram export: no "Date" column was found.`);
  }
  const title = rows.slice(0, headerAt).map((r) => r.join(' ').trim()).filter(Boolean).join(' ') || fileName.replace(/\.csv$/i, '');
  const metric = metricFromTitle(title) ?? metricFromTitle(fileName);
  if (!metric) {
    throw new IgParseError(`"${fileName}" is titled "${title}", which isn't one of the Instagram metrics this dashboard reads (views, viewers, interactions, follows, profile visits, link clicks).`);
  }
  const byDate = new Map<string, number | null>();
  for (const r of rows.slice(headerAt + 1)) {
    const date = toDate(r[0]);
    if (!date) continue;
    byDate.set(date, num(r[1]));
  }
  if (byDate.size === 0) throw new IgParseError(`"${fileName}" has no dated rows.`);
  const points = [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, value]) => ({ date, value }));
  return { fileName, title, metric, points, start: points[0].date, end: points[points.length - 1].date };
}
