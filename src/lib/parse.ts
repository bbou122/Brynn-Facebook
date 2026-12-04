import Papa from 'papaparse';
import type { DailyRow, Period, Post, RawRow } from './types';
import { addDays, daysBetween, toIsoDate } from './dates';

export type FileKind = 'daily' | 'posts';

export const REQUIRED_COLUMNS: Record<FileKind, string[]> = {
  daily: [
    'Date', 'Impressions', 'Interactions', 'Net follows', 'Reactions', 'Shares',
    'Comments and replies', 'Viewers', 'Views', 'Approximate earnings (USD)',
  ],
  posts: [
    'Post ID', 'Page ID', 'Page name', 'Title', 'Duration (sec)', 'Publish time', 'Permalink',
    'Post type', 'Average Seconds viewed', 'Comments', 'Distribution', 'Impressions',
    'Interactions', 'Net follows', 'Reactions', 'Saves', 'Shares', 'Seconds viewed',
    'Viewers', 'Views', 'Approximate earnings (USD)',
  ],
};

export const KIND_LABEL: Record<FileKind, string> = {
  daily: 'Page Activity (daily breakdown)',
  posts: 'Content (publish time summary)',
};

export class ParseError extends Error {}

export interface ParsedCsv {
  kind: FileKind | null;
  fileName: string;
  headers: string[];
  rows: RawRow[];
  missing: Record<FileKind, string[]>;
}

/** Parse CSV text and work out which export it is from its header row. */
export function parseCsvText(text: string, fileName: string): ParsedCsv {
  const result = Papa.parse<RawRow>(text.replace(/^﻿/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.replace(/^﻿/, '').trim(),
  });
  const headers = (result.meta.fields ?? []).filter(Boolean);
  const set = new Set(headers);
  const missing = {
    daily: REQUIRED_COLUMNS.daily.filter((c) => !set.has(c)),
    posts: REQUIRED_COLUMNS.posts.filter((c) => !set.has(c)),
  };
  // "Post ID" is the tell-tale column; otherwise pick whichever schema fits.
  let kind: FileKind | null = null;
  if (set.has('Post ID') || set.has('Publish time')) kind = 'posts';
  else if (set.has('Date') && set.has('Impressions')) kind = 'daily';
  return { kind, fileName, headers, rows: result.data, missing };
}

/** Which export the filename claims to be, if it follows Meta's naming. */
export function kindFromFileName(name: string): FileKind | null {
  const n = name.toLowerCase().replace(/[\s_]+/g, '_');
  if (n.includes('page_activity')) return 'daily';
  if (n.includes('content_publish')) return 'posts';
  return null;
}

/** Throws a ParseError with a human message if the file is not the expected export. */
export function validate(parsed: ParsedCsv, expected: FileKind): void {
  if (parsed.rows.length === 0) {
    throw new ParseError(`"${parsed.fileName}" has no data rows.`);
  }
  if (parsed.kind && parsed.kind !== expected && parsed.missing[parsed.kind].length === 0) {
    throw new ParseError(
      `"${parsed.fileName}" looks like the ${KIND_LABEL[parsed.kind]} export, not the ${KIND_LABEL[expected]} export. Were the files swapped?`,
    );
  }
  const missing = parsed.missing[expected];
  if (missing.length) {
    throw new ParseError(
      `"${parsed.fileName}" is missing column${missing.length > 1 ? 's' : ''} expected in the ${KIND_LABEL[expected]} export: ${missing.join(', ')}.`,
    );
  }
}

/** Blank, "--" and unparsable cells are "no data" (null), never zero. */
export function num(v: string | undefined): number | null {
  if (v == null) return null;
  const s = v.trim();
  if (s === '' || s === '--' || s === '-') return null;
  const n = Number(s.replace(/[,$\s]/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** "+0.6x" -> 0.6, "-1.4x" -> -1.4, "0x" -> 0, "--" -> null */
export function parseDistribution(v: string | undefined): number | null {
  if (v == null) return null;
  const s = v.trim().replace(/x$/i, '');
  return num(s);
}

/** MM/DD/YYYY -> YYYY-MM-DD */
export function parseUsDate(v: string): string | null {
  const m = v?.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return null;
  return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

/** MM/DD/YYYY HH:MM -> YYYY-MM-DDTHH:mm */
export function parseUsDateTime(v: string): string | null {
  const d = parseUsDate(v);
  if (!d) return null;
  const t = v.trim().match(/\s(\d{1,2}):(\d{2})/);
  return `${d}T${t ? `${t[1].padStart(2, '0')}:${t[2]}` : '00:00'}`;
}

/** Earnings and Content monetization repeat the same value: take earnings, fall back to monetization. */
function earningsOf(r: RawRow): number | null {
  return num(r['Approximate earnings (USD)']) ?? num(r['Content monetization (USD)']);
}

/** Daily rows sorted by date, deduped by date (the later row in the file wins). */
export function toDailyRows(rows: RawRow[]): { daily: DailyRow[]; duplicates: number; badDates: number } {
  const byDate = new Map<string, DailyRow>();
  let duplicates = 0;
  let badDates = 0;
  for (const r of rows) {
    const date = parseUsDate(r['Date']);
    if (!date) { badDates++; continue; }
    if (byDate.has(date)) duplicates++;
    byDate.set(date, {
      date,
      impressions: num(r['Impressions']),
      views: num(r['Views']),
      viewers: num(r['Viewers']),
      interactions: num(r['Interactions']),
      reactions: num(r['Reactions']),
      shares: num(r['Shares']),
      comments: num(r['Comments and replies']),
      netFollows: num(r['Net follows']),
      earnings: earningsOf(r),
    });
  }
  const daily = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  return { daily, duplicates, badDates };
}

const VIDEO_TYPES = new Set(['reel', 'video', 'live']);

/**
 * Posts deduped by Post ID (the row with more views wins, since lifetime totals only grow).
 * A post is "own" when its Page name matches the Page in File A, or (if that fails)
 * when it belongs to the Page ID with the most posts.
 */
export function toPosts(rows: RawRow[], ownPageName: string): { posts: Post[]; duplicates: number } {
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r['Page ID'], (counts.get(r['Page ID']) ?? 0) + 1);
  const target = ownPageName.trim().toLowerCase();
  const ownIds = new Set(rows.filter((r) => r['Page name']?.trim().toLowerCase() === target).map((r) => r['Page ID']));
  if (ownIds.size === 0) {
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top) ownIds.add(top[0]);
  }

  const byId = new Map<string, Post>();
  let duplicates = 0;
  for (const r of rows) {
    const id = r['Post ID']?.trim();
    const publishTime = parseUsDateTime(r['Publish time']);
    if (!id || !publishTime) continue;
    const type = r['Post type']?.trim() || 'Unknown';
    const duration = num(r['Duration (sec)']);
    const impressions = num(r['Impressions']);
    const interactions = num(r['Interactions']);
    const post: Post = {
      id,
      pageId: r['Page ID'],
      pageName: r['Page name'],
      title: (r['Title'] ?? '').trim(),
      type,
      publishTime,
      publishDate: publishTime.slice(0, 10),
      permalink: r['Permalink'] ?? '',
      // Photos and text posts export a duration of 0, which means "not a video".
      durationSec: duration && duration > 0 && VIDEO_TYPES.has(type.toLowerCase()) ? duration : null,
      avgSecondsViewed: num(r['Average Seconds viewed']),
      secondsViewed: num(r['Seconds viewed']),
      distribution: parseDistribution(r['Distribution']),
      impressions,
      views: num(r['Views']),
      viewers: num(r['Viewers']),
      interactions,
      reactions: num(r['Reactions']),
      comments: num(r['Comments']),
      shares: num(r['Shares']),
      saves: num(r['Saves']),
      netFollows: num(r['Net follows']),
      earnings: earningsOf(r),
      isOwn: ownIds.has(r['Page ID']),
      engagementRate: impressions && interactions != null ? interactions / impressions : null,
    };
    const prev = byId.get(id);
    if (prev) {
      duplicates++;
      if ((prev.views ?? 0) > (post.views ?? 0)) continue;
    }
    byId.set(id, post);
  }
  const posts = [...byId.values()].sort((a, b) => b.publishTime.localeCompare(a.publishTime));
  return { posts, duplicates };
}

const MONTHS: Record<string, string> = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
};

/** "Jan-01-2026_Nov-29-2026_..." -> { start, end } */
export function periodFromFileName(name: string): { start: string; end: string } | null {
  const m = name.match(/([A-Za-z]{3})-(\d{1,2})-(\d{4})_([A-Za-z]{3})-(\d{1,2})-(\d{4})/);
  if (!m) return null;
  const a = MONTHS[m[1].toLowerCase()];
  const b = MONTHS[m[4].toLowerCase()];
  if (!a || !b) return null;
  const start = `${m[3]}-${a}-${m[2].padStart(2, '0')}`;
  const end = `${m[6]}-${b}-${m[5].padStart(2, '0')}`;
  return start <= end ? { start, end } : null;
}

export function resolvePeriod(fileNames: string[], daily: DailyRow[]): Period {
  for (const f of fileNames) {
    const p = periodFromFileName(f);
    if (p) return { ...p, days: daysBetween(p.start, p.end) + 1, source: 'filename' };
  }
  const start = daily[0]?.date ?? toIsoDate(new Date());
  const end = daily[daily.length - 1]?.date ?? start;
  return { start, end, days: daysBetween(start, end) + 1, source: 'data' };
}

/** Dates inside the period that have no row in File A. */
export function findMissingDays(daily: DailyRow[], period: Period): string[] {
  const have = new Set(daily.map((d) => d.date));
  const out: string[] = [];
  for (let d = period.start; d <= period.end; d = addDays(d, 1)) if (!have.has(d)) out.push(d);
  return out;
}

export function readFileText(file: File): Promise<string> {
  return file.text();
}
