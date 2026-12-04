import type { DailyRow, Post, Totals, TrendEvent, WeeklyRow } from './types';
import { addDays, formatShortDate, weekStart } from './dates';
import { median, ratio, sum } from './stats';

type Summable = Pick<DailyRow, 'impressions' | 'views' | 'viewers' | 'interactions' | 'reactions' | 'shares' | 'comments' | 'netFollows' | 'earnings'>;

export function totalsOf(rows: Summable[]): Totals {
  const t = {
    impressions: sum(rows.map((r) => r.impressions)),
    views: sum(rows.map((r) => r.views)),
    viewers: sum(rows.map((r) => r.viewers)),
    interactions: sum(rows.map((r) => r.interactions)),
    reactions: sum(rows.map((r) => r.reactions)),
    shares: sum(rows.map((r) => r.shares)),
    comments: sum(rows.map((r) => r.comments)),
    netFollows: sum(rows.map((r) => r.netFollows)),
    earnings: round2(sum(rows.map((r) => r.earnings))),
  };
  return { ...t, engagementRate: ratio(t.interactions, t.impressions) };
}

export function perDayOf(t: Totals, days: number): Totals {
  const d = Math.max(days, 1);
  return {
    impressions: t.impressions / d,
    views: t.views / d,
    viewers: t.viewers / d,
    interactions: t.interactions / d,
    reactions: t.reactions / d,
    shares: t.shares / d,
    comments: t.comments / d,
    netFollows: t.netFollows / d,
    earnings: t.earnings / d,
    engagementRate: t.engagementRate,
  };
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Monday-start weeks. A week is partial if it has fewer than 7 days of data. */
export function weeklyOf(daily: DailyRow[]): WeeklyRow[] {
  const groups = new Map<string, DailyRow[]>();
  for (const d of daily) {
    const w = weekStart(d.date);
    if (!groups.has(w)) groups.set(w, []);
    groups.get(w)!.push(d);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([w, rows]) => {
      const t = totalsOf(rows);
      return {
        weekStart: w,
        daysWithData: rows.length,
        partial: rows.length < 7,
        impressions: t.impressions,
        views: t.views,
        viewers: t.viewers,
        interactions: t.interactions,
        reactions: t.reactions,
        shares: t.shares,
        comments: t.comments,
        netFollows: t.netFollows,
        earnings: t.earnings,
      };
    });
}

export const SPIKE_RULE =
  'A day is a spike when its views are at least 3× the median of the 7 days on either side and at least 2× the typical day in the period (min. 200 views). A dip is a day under 0.25× the median of both the 7 days before and the 7 days after (when those are above the typical day). Back-to-back flagged days are grouped into one event.';

/**
 * Find spikes and dips in daily views using a centered rolling median, then
 * attribute each event to own posts published from 3 days before it through its end.
 */
export function detectEvents(daily: DailyRow[], posts: Post[]): TrendEvent[] {
  const series = daily.filter((d) => d.views != null);
  const flagged: { i: number; kind: 'spike' | 'dip'; base: number }[] = [];
  const typical = median(series.map((d) => d.views!));
  for (let i = 0; i < series.length; i++) {
    const before: number[] = [];
    const after: number[] = [];
    for (let j = Math.max(0, i - 7); j < i; j++) before.push(series[j].views!);
    for (let j = i + 1; j <= Math.min(series.length - 1, i + 7); j++) after.push(series[j].views!);
    if (before.length + after.length < 6) continue;
    const base = median([...before, ...after]);
    const v = series[i].views!;
    // A dip must be low against both sides, so the quiet day before a viral jump isn't called a dip.
    const dipBase = Math.min(before.length ? median(before) : Infinity, after.length ? median(after) : Infinity);
    if (v >= Math.max(200, typical * 2) && v >= base * 3) flagged.push({ i, kind: 'spike', base });
    else if (dipBase >= Math.max(100, typical) && v < dipBase * 0.25) flagged.push({ i, kind: 'dip', base: dipBase });
  }

  // Group consecutive flagged days of the same kind.
  const groups: (typeof flagged)[] = [];
  for (const f of flagged) {
    const g = groups[groups.length - 1];
    const last = g?.[g.length - 1];
    if (last && last.kind === f.kind && series[f.i].date === addDays(series[last.i].date, 1)) g.push(f);
    else groups.push([f]);
  }

  const own = posts.filter((p) => p.isOwn);
  return groups.map((g) => {
    const kind = g[0].kind;
    const start = series[g[0].i].date;
    const end = series[g[g.length - 1].i].date;
    const peak = g.reduce((best, f) =>
      kind === 'spike'
        ? (series[f.i].views! > series[best.i].views! ? f : best)
        : (series[f.i].views! < series[best.i].views! ? f : best));
    const peakValue = series[peak.i].views!;
    const windowStart = addDays(start, -3);
    const drivers = own
      .filter((p) => p.publishDate >= windowStart && p.publishDate <= end)
      .sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
    const range = start === end ? formatShortDate(start) : `${formatShortDate(start)} – ${formatShortDate(end)}`;
    let note: string;
    if (kind === 'spike') {
      note = drivers.length
        ? `Views jumped to ${Math.round(peakValue).toLocaleString()} (${(peakValue / Math.max(peak.base, 1)).toFixed(1)}× normal) around ${range}. Most likely driver: the ${drivers[0].type.toLowerCase()} published ${formatShortDate(drivers[0].publishDate)}.`
        : `Views jumped around ${range}, but no post of yours was published in the 3 days before. An older post may have resurfaced, or reach came from shares or tags.`;
    } else {
      note = `Views fell to ${Math.round(peakValue).toLocaleString()} around ${range}, well under the usual ${Math.round(peak.base).toLocaleString()}/day.${drivers.length ? '' : ' No posts were published in the days before.'}`;
    }
    return {
      kind,
      metric: 'views' as const,
      start,
      end,
      peakDate: series[peak.i].date,
      peakValue,
      baseline: peak.base,
      ratio: peakValue / Math.max(peak.base, 1),
      postIds: drivers.slice(0, 5).map((p) => p.id),
      note,
    };
  });
}
