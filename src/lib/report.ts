import type { DailyRow, Period, Post, RawRow, Report, Upload } from './types';
import { findMissingDays, parseCsvText, resolvePeriod, toDailyRows, toPosts, validate } from './parse';
import { detectEvents, perDayOf, totalsOf, weeklyOf } from './metrics';
import { buildInsights, buildSummary } from './insights';
import { daysBetween } from './dates';

export const REPORT_VERSION = 3;

/** Turn the two CSV texts into raw rows, validating each against its expected export. */
export function readExports(dailyText: string, dailyName: string, postsText: string, postsName: string) {
  const a = parseCsvText(dailyText, dailyName);
  const b = parseCsvText(postsText, postsName);
  validate(a, 'daily');
  validate(b, 'posts');
  return { rawDaily: a.rows, rawPosts: b.rows };
}

function pageNameOf(rawDaily: RawRow[]): string {
  return rawDaily.find((r) => r['Page name']?.trim())?.['Page name'].trim() ?? 'Your Page';
}

/** Build a full report from raw rows. Pure: same input, same output. */
export function buildReport(rawDaily: RawRow[], rawPosts: RawRow[], fileNames: string[]): Report {
  const pageName = pageNameOf(rawDaily);
  const { daily, duplicates: dupDays, badDates } = toDailyRows(rawDaily);
  const { posts, duplicates: dupPosts } = toPosts(rawPosts, pageName);
  const period = resolvePeriod(fileNames, daily);
  return assemble(pageName, daily, posts, period, [
    ...(dupDays ? [`${dupDays} duplicate day row(s) in the Page Activity file were merged (last one kept).`] : []),
    ...(dupPosts ? [`${dupPosts} duplicate post row(s) were merged by Post ID.`] : []),
    ...(badDates ? [`${badDates} row(s) with an unreadable date were skipped.`] : []),
  ]);
}

function assemble(pageName: string, daily: DailyRow[], allPosts: Post[], period: Period, warnings: string[]): Report {
  // Only days inside the reporting period count toward totals.
  const inPeriod = daily.filter((d) => d.date >= period.start && d.date <= period.end);
  if (inPeriod.length < daily.length) {
    warnings.push(`${daily.length - inPeriod.length} day(s) outside the reporting period were ignored.`);
  }
  const missingDays = findMissingDays(inPeriod, period);
  if (missingDays.length) {
    warnings.push(`${missingDays.length} day(s) in the period have no data in the Page Activity file and are shown as gaps.`);
  }
  const totals = totalsOf(inPeriod);
  // The Content export is by publish time: only posts published in the period belong to it.
  const posts = allPosts.filter((p) => p.publishDate >= period.start && p.publishDate <= period.end);
  if (posts.length < allPosts.length) {
    warnings.push(`${allPosts.length - posts.length} post(s) published outside the reporting period were left out.`);
  }
  const own = posts.filter((p) => p.isOwn);
  const tagged = posts.length - own.length;
  if (tagged) warnings.push(`${tagged} post(s) from other Pages that tagged you are flagged and left out of post totals.`);
  const insights = buildInsights(own);
  const events = detectEvents(inPeriod, posts);
  const summary = buildSummary({ totals, daily: inPeriod, ownPosts: own, insights, events, periodDays: period.days });
  return {
    version: REPORT_VERSION,
    pageName,
    period,
    totals,
    perDay: perDayOf(totals, period.days),
    daily: inPeriod,
    missingDays,
    weekly: weeklyOf(inPeriod),
    posts,
    ownPostTotals: { ...totalsOf(own), count: own.length },
    taggedPostCount: tagged,
    events,
    insights,
    summary,
    warnings,
  };
}

/**
 * Combine several uploads into one report. Overlapping exports are deduped:
 * days by Date and posts by Post ID, with the most recent upload winning
 * (its lifetime totals are the freshest).
 */
export function buildMergedReport(uploads: Upload[]): Report {
  const sorted = [...uploads].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const days = new Map<string, DailyRow>();
  const posts = new Map<string, Post>();
  let pageName = 'Your Page';
  for (const u of sorted) {
    const r = buildReport(u.rawDaily, u.rawPosts, [u.fileNames.daily, u.fileNames.posts]);
    pageName = r.pageName;
    for (const d of r.daily) days.set(d.date, d);
    for (const p of r.posts) posts.set(p.id, p);
  }
  const daily = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  const start = daily[0]?.date ?? '';
  const end = daily[daily.length - 1]?.date ?? '';
  const period: Period = { start, end, days: start ? daysBetween(start, end) + 1 : 0, source: 'data' };
  const merged = assemble(pageName, daily, [...posts.values()].sort((a, b) => b.publishTime.localeCompare(a.publishTime)), period, [
    `Combined from ${uploads.length} uploads. Overlapping days and posts are counted once (newest upload wins).`,
  ]);
  return merged;
}
