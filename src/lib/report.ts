import type { Post, RawRow, Report } from './types';
import { findMissingDays, parseCsvText, resolvePeriod, toDailyRows, toPosts, validate } from './parse';

/** Bump when the saved Report shape changes: saved uploads are rebuilt from their raw rows. */
export const REPORT_VERSION = 5;

/** Turn the two CSV texts into raw rows, validating each against its expected export. */
export function readExports(dailyText: string, dailyName: string, postsText: string, postsName: string) {
  const a = parseCsvText(dailyText, dailyName);
  const b = parseCsvText(postsText, postsName);
  validate(a, 'daily');
  validate(b, 'posts');
  return { rawDaily: a.rows, rawPosts: b.rows };
}

/** Build the saved report from raw rows. Pure: same input, same output. */
export function buildReport(rawDaily: RawRow[], rawPosts: RawRow[], fileNames: string[]): Report {
  const pageName = rawDaily.find((r) => r['Page name']?.trim())?.['Page name'].trim() ?? 'Your Page';
  const { daily: allDaily, duplicates: dupDays, badDates } = toDailyRows(rawDaily);
  const { posts: allPosts, duplicates: dupPosts } = toPosts(rawPosts, pageName);
  const period = resolvePeriod(fileNames, allDaily);
  const warnings: string[] = [];
  if (dupDays) warnings.push(`${dupDays} duplicate day row(s) in the Page Activity file were merged (last one kept).`);
  if (dupPosts) warnings.push(`${dupPosts} duplicate post row(s) were merged by Post ID (latest lifetime totals kept).`);
  if (badDates) warnings.push(`${badDates} row(s) with an unreadable date were skipped.`);

  const daily = allDaily.filter((d) => d.date >= period.start && d.date <= period.end);
  if (daily.length < allDaily.length) warnings.push(`${allDaily.length - daily.length} day(s) outside the reporting period were ignored.`);
  const missingDays = findMissingDays(daily, period);
  if (missingDays.length) warnings.push(`${missingDays.length} day(s) in the period have no data and are shown as gaps.`);

  // The Content export is by publish time: only posts published in the period belong to it.
  const posts: Post[] = allPosts.filter((p) => p.publishDate >= period.start && p.publishDate <= period.end);
  if (posts.length < allPosts.length) warnings.push(`${allPosts.length - posts.length} post(s) published outside the reporting period were left out.`);
  const tagged = posts.filter((p) => !p.isOwn).length;
  if (tagged) warnings.push(`${tagged} post(s) by other Pages that tagged you are flagged and left out of your totals.`);

  return { version: REPORT_VERSION, pageName, period, daily, missingDays, posts, taggedPostCount: tagged, warnings };
}
