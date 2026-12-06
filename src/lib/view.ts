import type { Post, Report } from './types';
import { CATEGORIES, categoryByName, categoryOf, formatOf, type MetaMap } from './categories';
import { SPIKE_METRICS, detectSpikes, totalsOf, type Spike, type SpikeMetric, type Totals } from './metrics';
import { WEEKDAYS, addDays, daysBetween, formatHour, weekday } from './dates';
import { mean, median, pearson, quantile, ratio, sum } from './stats';

/** A reporting window: one calendar month, or the whole upload. */
export interface Range {
  kind: 'month' | 'period';
  key: string; // "2026-10" or "period"
  start: string;
  end: string;
  label: string;
  /** Month not fully covered by the export. */
  partial: boolean;
}

const MONTH_FMT = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function monthRange(y: number, m: number, report: Report): Range {
  const start = `${y}-${String(m).padStart(2, '0')}-01`;
  const end = addDays(m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`, -1);
  return {
    kind: 'month',
    key: start.slice(0, 7),
    start,
    end,
    label: MONTH_FMT.format(Date.UTC(y, m - 1, 1)),
    partial: start < report.period.start || end > report.period.end,
  };
}

/** Calendar months covered by the upload, newest first. */
export function monthRanges(report: Report): Range[] {
  const out: Range[] = [];
  let [y, m] = report.period.start.split('-').map(Number);
  const [ey, em] = report.period.end.split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) {
    out.push(monthRange(y, m, report));
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return out.reverse();
}

export function periodRange(report: Report): Range {
  return { kind: 'period', key: 'period', start: report.period.start, end: report.period.end, label: 'Full period', partial: false };
}

/** Default view: the most recent complete month, else the full period. */
export function defaultRange(report: Report): Range {
  return monthRanges(report).find((r) => !r.partial) ?? periodRange(report);
}

export function previousMonth(r: Range, report: Report): Range | null {
  if (r.kind !== 'month') return null;
  const [y, m] = r.key.split('-').map(Number);
  const prev = monthRange(m === 1 ? y - 1 : y, m === 1 ? 12 : m - 1, report);
  return prev.end < report.period.start ? null : prev;
}

export interface CategoryStat {
  name: string;
  color: string;
  posts: number;
  shareOfPosts: number;
  views: number;
  shareOfViews: number;
  interactions: number;
  shares: number;
  engagementRate: number | null;
  avgViews: number;
  avgRetention: number | null;
}

export interface FormatStat {
  format: string;
  posts: number;
  shareOfPosts: number;
  views: number;
  shareOfViews: number;
  medianViews: number;
  engagementRate: number | null;
  avgRetention: number | null;
}

/** One row per Meta "Post type" (Reel, Photo, Content, Text...). */
export interface PostTypeStat {
  type: string;
  label: string;
  posts: number;
  avgViews: number;
  engagementRate: number | null;
  netFollows: number | null;
  earnings: number | null;
}

const TYPE_ORDER = ['Reel', 'Photo', 'Content', 'Text'];
const TYPE_LABEL: Record<string, string> = { Reel: 'Reels', Photo: 'Photos', Content: 'Content posts', Text: 'Text posts', Video: 'Videos', Link: 'Link posts', Live: 'Live videos' };
export const postTypeLabel = (t: string) => TYPE_LABEL[t] ?? `${t} posts`;

export interface SlotStat {
  key: number;
  label: string;
  count: number;
  medianViews: number;
}

export interface RetentionCategory {
  name: string;
  color: string;
  videos: number;
  avgLength: number;
  avgWatch: number;
  avgPct: number;
  targetLabel: string;
  target: [number, number];
  status: 'longer' | 'within' | 'shorter';
}

export interface NumberedSpike extends Spike { n: number }

export interface View {
  range: Range;
  prevRange: Range | null;
  totals: Totals;
  prevTotals: Totals | null;
  published: number;
  prevPublished: number | null;
  posts: Post[];
  category: (p: Post) => string;
  medianViews: number;
  medianByFormat: Map<string, number>;
  outlierIds: Set<string>;
  dedication: CategoryStat[];
  formats: FormatStat[];
  postTypes: PostTypeStat[];
  timing: { byWeekday: SlotStat[]; byHour: SlotStat[]; excluded: Post[] };
  retention: {
    videos: Post[];
    avgLength: number | null;
    avgWatch: number | null;
    avgPct: number | null;
    watchHours: number;
    correlation: number | null;
    byCategory: RetentionCategory[];
  };
  spikes: Record<SpikeMetric, NumberedSpike[]>;
  /** Top and bottom list size the brief asks for: 3 for a month, 8 for a year/period. */
  listSize: number;
}

const inRange = (d: string, r: Range) => d >= r.start && d <= r.end;

export const OUTLIER_RULE = 'An outlier is a post with views above Q3 + 3×IQR of the posts in view and at least 5× the median post.';

export function buildView(report: Report, range: Range, meta: MetaMap): View {
  const daily = report.daily.filter((d) => inRange(d.date, range));
  const prevRange = previousMonth(range, report);
  const prevDaily = prevRange ? report.daily.filter((d) => inRange(d.date, prevRange)) : [];
  const own = report.posts.filter((p) => p.isOwn);
  const posts = own.filter((p) => inRange(p.publishDate, range));
  const catCache = new Map(report.posts.map((p) => [p.id, categoryOf(p, meta).name]));
  const category = (p: Post) => catCache.get(p.id) ?? 'Brand Awareness';

  const views = posts.map((p) => p.views ?? 0);
  const totalViews = sum(views);
  const med = median(views);
  const q1 = quantile(views, 0.25);
  const q3 = quantile(views, 0.75);
  const outlierIds = new Set(
    posts.filter((p) => (p.views ?? 0) > q3 + 3 * (q3 - q1) && (p.views ?? 0) >= 5 * Math.max(med, 1)).map((p) => p.id),
  );

  const groupStats = (ps: Post[]) => {
    const v = sum(ps.map((p) => p.views));
    const vids = ps.filter((p) => p.pctWatched != null);
    return {
      posts: ps.length,
      shareOfPosts: ps.length / Math.max(posts.length, 1),
      views: v,
      shareOfViews: totalViews ? v / totalViews : 0,
      interactions: sum(ps.map((p) => p.interactions)),
      shares: sum(ps.map((p) => p.shares)),
      engagementRate: ratio(sum(ps.map((p) => p.interactions)), sum(ps.map((p) => p.impressions))),
      avgViews: ps.length ? v / ps.length : 0,
      medianViews: median(ps.map((p) => p.views ?? 0)),
      avgRetention: vids.length ? mean(vids.map((p) => p.pctWatched!)) : null,
    };
  };

  const dedication: CategoryStat[] = CATEGORIES.map((c) => {
    const g = groupStats(posts.filter((p) => category(p) === c.name));
    return { name: c.name, color: c.color, ...g };
  }).sort((a, b) => b.posts - a.posts || b.views - a.views);

  const formats: FormatStat[] = (['Reels', 'Photos', 'Other posts'] as const)
    .map((f) => ({ format: f, ...groupStats(posts.filter((p) => formatOf(p) === f)) }))
    .filter((f) => f.posts > 0);
  const typeNames = [...new Set(posts.map((p) => p.type))]
    .sort((a, b) => (TYPE_ORDER.indexOf(a) + 1 || 99) - (TYPE_ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b));
  const sumOrNull = (xs: (number | null)[]) => (xs.some((x) => x != null) ? sum(xs) : null);
  const postTypes: PostTypeStat[] = typeNames.map((type) => {
    const ps = posts.filter((p) => p.type === type);
    const earn = sumOrNull(ps.map((p) => p.earnings));
    return {
      type,
      label: postTypeLabel(type),
      posts: ps.length,
      avgViews: sum(ps.map((p) => p.views)) / ps.length,
      engagementRate: ratio(sum(ps.map((p) => p.interactions)), sum(ps.map((p) => p.impressions))),
      netFollows: sumOrNull(ps.map((p) => p.netFollows)),
      earnings: earn == null ? null : Math.round(earn * 100) / 100,
    };
  });
  const medianByFormat = new Map(formats.map((f) => [f.format, f.medianViews]));

  // Best day/hour: leave outliers out so one viral hit doesn't decide the answer.
  const timed = posts.filter((p) => !outlierIds.has(p.id));
  const slot = (keyOf: (p: Post) => number, keys: number[], label: (k: number) => string): SlotStat[] =>
    keys.map((k) => {
      const ps = timed.filter((p) => keyOf(p) === k);
      return { key: k, label: label(k), count: ps.length, medianViews: median(ps.map((p) => p.views ?? 0)) };
    });

  const videos = posts.filter((p) => p.durationSec != null && p.avgSecondsViewed != null);
  const byCategory: RetentionCategory[] = CATEGORIES.map((c) => {
    const vs = videos.filter((p) => category(p) === c.name);
    const avgLength = mean(vs.map((p) => p.durationSec!));
    return {
      name: c.name,
      color: c.color,
      videos: vs.length,
      avgLength,
      avgWatch: mean(vs.map((p) => p.avgSecondsViewed!)),
      avgPct: mean(vs.map((p) => p.pctWatched!)),
      targetLabel: c.targetLabel,
      target: c.target,
      status: (avgLength > c.target[1] ? 'longer' : avgLength < c.target[0] ? 'shorter' : 'within') as RetentionCategory['status'],
    };
  }).filter((c) => c.videos > 0).sort((a, b) => b.videos - a.videos);

  const spikes = {} as Record<SpikeMetric, NumberedSpike[]>;
  for (const m of SPIKE_METRICS) {
    spikes[m.key] = detectSpikes(report.daily, report.posts, m.key)
      .filter((s) => s.end >= range.start && s.start <= range.end)
      .map((s, i) => ({ ...s, n: i + 1 }));
  }

  return {
    range,
    prevRange,
    totals: totalsOf(daily),
    prevTotals: prevDaily.length ? totalsOf(prevDaily) : null,
    published: posts.length,
    prevPublished: prevRange ? own.filter((p) => inRange(p.publishDate, prevRange)).length : null,
    posts,
    category,
    medianViews: med,
    medianByFormat,
    outlierIds,
    dedication,
    formats,
    postTypes,
    timing: {
      byWeekday: slot((p) => weekday(p.publishDate), [1, 2, 3, 4, 5, 6, 0], (k) => WEEKDAYS[k]),
      byHour: slot((p) => Number(p.publishTime.slice(11, 13)), [...Array(24).keys()], formatHour),
      excluded: posts.filter((p) => outlierIds.has(p.id)),
    },
    retention: {
      videos,
      avgLength: videos.length ? mean(videos.map((p) => p.durationSec!)) : null,
      avgWatch: videos.length ? mean(videos.map((p) => p.avgSecondsViewed!)) : null,
      avgPct: videos.length ? mean(videos.map((p) => p.pctWatched!)) : null,
      watchHours: sum(posts.map((p) => p.secondsViewed)) / 3600,
      correlation: pearson(videos.map((p) => [p.durationSec!, p.avgSecondsViewed!])),
      byCategory,
    },
    spikes,
    listSize: range.kind === 'month' ? 3 : 8,
  };
}

export function categoryColor(name: string): string {
  return categoryByName.get(name)?.color ?? '#94a3b8';
}

export function bestSlot(slots: SlotStat[], min = 3): SlotStat | null {
  const ok = slots.filter((s) => s.count >= min);
  return ok.length ? ok.reduce((a, b) => (b.medianViews > a.medianViews ? b : a)) : null;
}

export function rangeDays(r: Range): number {
  return daysBetween(r.start, r.end) + 1;
}
