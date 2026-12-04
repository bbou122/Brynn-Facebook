import type { DailyRow, DurationBucket, Insights, Outlier, Post, SlotStat, Summary, SummaryNote, Totals, TrendEvent, TypeStat } from './types';
import { WEEKDAYS, addDays, daysBetween, formatHour, formatShortDate, weekday } from './dates';
import { mean, median, pearson, quantile, ratio, sum } from './stats';

const pct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`;
const int = (x: number) => Math.round(x).toLocaleString('en-US');

/** "Reel" -> "Reels", "Content" -> "Content posts" */
export function typePlural(t: string): string {
  if (/^(text|content|unknown)$/i.test(t)) return `${t} posts`;
  return t.endsWith('s') ? t : `${t}s`;
}

export function typeStats(posts: Post[]): TypeStat[] {
  const totalViews = sum(posts.map((p) => p.views));
  const groups = new Map<string, Post[]>();
  for (const p of posts) {
    if (!groups.has(p.type)) groups.set(p.type, []);
    groups.get(p.type)!.push(p);
  }
  return [...groups.entries()]
    .map(([type, ps]) => {
      const views = sum(ps.map((p) => p.views));
      const impressions = sum(ps.map((p) => p.impressions));
      const interactions = sum(ps.map((p) => p.interactions));
      return {
        type,
        count: ps.length,
        views,
        impressions,
        interactions,
        netFollows: sum(ps.map((p) => p.netFollows)),
        earnings: Math.round(sum(ps.map((p) => p.earnings)) * 100) / 100,
        avgViews: views / ps.length,
        medianViews: median(ps.map((p) => p.views ?? 0)),
        engagementRate: ratio(interactions, impressions),
        shareOfPosts: ps.length / Math.max(posts.length, 1),
        shareOfViews: totalViews ? views / totalViews : 0,
      };
    })
    .sort((a, b) => b.views - a.views);
}

function slotStats(posts: Post[], keyOf: (p: Post) => number, keys: number[], labelOf: (k: number) => string): SlotStat[] {
  return keys.map((key) => {
    const ps = posts.filter((p) => keyOf(p) === key);
    const views = ps.map((p) => p.views ?? 0);
    return {
      key,
      label: labelOf(key),
      count: ps.length,
      avgViews: mean(views),
      medianViews: median(views),
      engagementRate: ratio(sum(ps.map((p) => p.interactions)), sum(ps.map((p) => p.impressions))),
    };
  });
}

const BUCKETS: [string, number, number][] = [
  ['Under 15s', 0, 15],
  ['15–30s', 15, 30],
  ['30–60s', 30, 60],
  ['60s+', 60, Infinity],
];

export function durationBuckets(videos: Post[]): DurationBucket[] {
  return BUCKETS.map(([label, lo, hi]) => {
    const ps = videos.filter((p) => p.durationSec! >= lo && p.durationSec! < hi);
    return {
      label,
      count: ps.length,
      avgDuration: mean(ps.map((p) => p.durationSec!)),
      avgWatch: mean(ps.map((p) => p.avgSecondsViewed!)),
      avgPctWatched: mean(ps.map((p) => Math.min(p.avgSecondsViewed! / p.durationSec!, 1))),
      avgViews: mean(ps.map((p) => p.views ?? 0)),
    };
  });
}

export const OUTLIER_RULE =
  'An outlier is a post whose views are above Q3 + 3×IQR of your posts and at least 5× the median post.';

export function buildInsights(ownPosts: Post[]): Insights {
  const views = ownPosts.map((p) => p.views ?? 0);
  const totalViews = sum(views);
  const med = median(views);
  const q1 = quantile(views, 0.25);
  const q3 = quantile(views, 0.75);
  const fence = q3 + 3 * (q3 - q1);
  const outliers: Outlier[] = ownPosts
    .filter((p) => (p.views ?? 0) > fence && (p.views ?? 0) >= 5 * Math.max(med, 1))
    .sort((a, b) => (b.views ?? 0) - (a.views ?? 0))
    .map((p) => ({
      postId: p.id,
      views: p.views ?? 0,
      timesMedian: (p.views ?? 0) / Math.max(med, 1),
      shareOfViews: totalViews ? (p.views ?? 0) / totalViews : 0,
    }));
  const videos = ownPosts.filter((p) => p.durationSec != null && p.avgSecondsViewed != null);
  const top = Math.max(0, ...views);
  return {
    byType: typeStats(ownPosts),
    byWeekday: slotStats(ownPosts, (p) => weekday(p.publishDate), [1, 2, 3, 4, 5, 6, 0], (k) => WEEKDAYS[k]),
    byHour: slotStats(ownPosts, (p) => Number(p.publishTime.slice(11, 13)), [...Array(24).keys()], formatHour),
    durationBuckets: durationBuckets(videos),
    durationWatchCorrelation: pearson(videos.map((p) => [p.durationSec!, p.avgSecondsViewed!])),
    videoCount: videos.length,
    outliers,
    topPostShareOfViews: totalViews ? top / totalViews : null,
    medianPostViews: med,
  };
}

/** Minimum posts in a group before we draw a conclusion from it. */
const MIN_N = 3;

function bestSlot(slots: SlotStat[]): SlotStat | null {
  const ok = slots.filter((s) => s.count >= MIN_N);
  return ok.length ? ok.reduce((a, b) => (b.medianViews > a.medianViews ? b : a)) : null;
}

/**
 * Plain-language notes produced by fixed, transparent rules. Each note carries the
 * rule that produced it so the reader can see exactly why it is there.
 */
export function buildSummary(args: {
  totals: Totals;
  daily: DailyRow[];
  ownPosts: Post[];
  insights: Insights;
  events: TrendEvent[];
  periodDays: number;
}): Summary {
  const { totals, daily, ownPosts, insights, events, periodDays } = args;
  const worked: SummaryNote[] = [];
  const didnt: SummaryNote[] = [];
  const tryNext: SummaryNote[] = [];
  const byId = new Map(ownPosts.map((p) => [p.id, p]));

  // Post types
  const types = insights.byType.filter((t) => t.count >= MIN_N).sort((a, b) => b.medianViews - a.medianViews);
  if (types.length >= 2) {
    const best = types[0];
    const worst = types[types.length - 1];
    const rule = `Compare median views per post across post types with at least ${MIN_N} posts.`;
    worked.push({ text: `${typePlural(best.type)} were the most reliable format: a typical one got ${int(best.medianViews)} views (median of ${best.count} posts).`, rule });
    if (worst.medianViews < best.medianViews * 0.6) {
      didnt.push({ text: `${typePlural(worst.type)} lagged: median ${int(worst.medianViews)} views, ${pct(1 - worst.medianViews / Math.max(best.medianViews, 1))} below ${typePlural(best.type).toLowerCase()}.`, rule });
    }
    const reach = insights.byType[0];
    tryNext.push({
      text: reach && reach.type !== best.type
        ? `Keep ${typePlural(best.type).toLowerCase()} in the mix for steady reach, and keep making ${typePlural(reach.type).toLowerCase()}: they brought in ${pct(reach.shareOfViews)} of post views, so they are where big hits come from.`
        : `Lean into ${typePlural(best.type).toLowerCase()}: they are ${pct(best.shareOfPosts)} of your posts and earned ${pct(best.shareOfViews)} of post views.`,
      rule: 'Recommend the type with the highest median views, and the type with the most total views if different.',
    });
  }

  // Viral outlier
  const topOutlier = insights.outliers[0] && byId.get(insights.outliers[0].postId);
  if (topOutlier && insights.outliers[0].shareOfViews >= 0.2) {
    worked.push({
      text: `One ${topOutlier.type.toLowerCase()} from ${formatShortDate(topOutlier.publishDate)} went viral: ${int(topOutlier.views ?? 0)} views, ${pct(insights.outliers[0].shareOfViews)} of all post views in the period.`,
      rule: 'Flag the top outlier post when it alone accounts for 20% or more of post views.',
    });
    tryNext.push({
      text: `Make follow-ups to your viral post ("${shortTitle(topOutlier.title)}"): same hook, format and length (${topOutlier.durationSec ?? '–'}s).`,
      rule: 'Suggest repeating the format of any outlier post.',
    });
  }

  // Follows
  if (totals.netFollows > 0) {
    const best = [...ownPosts].sort((a, b) => (b.netFollows ?? 0) - (a.netFollows ?? 0))[0];
    worked.push({
      text: `The Page gained ${int(totals.netFollows)} net follows${best?.netFollows ? `; the biggest single driver was the ${best.type.toLowerCase()} from ${formatShortDate(best.publishDate)} (+${int(best.netFollows)})` : ''}.`,
      rule: 'Report net follows when positive, with the post that gained the most.',
    });
  } else if (totals.netFollows < 0) {
    didnt.push({ text: `The Page lost ${int(-totals.netFollows)} followers on net.`, rule: 'Report net follows when negative.' });
  }

  // Engagement rate
  if (totals.engagementRate != null) {
    const rule = 'Engagement rate = interactions ÷ impressions. ≥3% is called strong, <1% weak.';
    if (totals.engagementRate >= 0.03) worked.push({ text: `Engagement was strong at ${pct(totals.engagementRate, 1)} of impressions.`, rule });
    else if (totals.engagementRate < 0.01) didnt.push({ text: `Engagement was low at ${pct(totals.engagementRate, 1)} of impressions.`, rule });
  }

  // Recent momentum: last 28 days vs the 28 before
  if (daily.length >= 56) {
    const end = daily[daily.length - 1].date;
    const recent = sum(daily.filter((d) => d.date > addDays(end, -28)).map((d) => d.views));
    const prior = sum(daily.filter((d) => d.date <= addDays(end, -28) && d.date > addDays(end, -56)).map((d) => d.views));
    const rule = 'Compare views in the last 28 days with the 28 days before; a change over 30% is reported.';
    if (prior > 0 && recent < prior * 0.7) didnt.push({ text: `Momentum dropped: views in the last 28 days were ${pct(1 - recent / prior)} lower than the 28 days before.`, rule });
    else if (prior > 0 && recent > prior * 1.3) worked.push({ text: `Momentum is up: views in the last 28 days were ${pct(recent / prior - 1)} higher than the 28 days before.`, rule });
  }

  // Distribution
  const withDist = ownPosts.filter((p) => p.distribution != null);
  if (withDist.length >= 5) {
    const below = withDist.filter((p) => p.distribution! < 0).length / withDist.length;
    if (below >= 0.5) {
      didnt.push({
        text: `${pct(below)} of posts with a distribution score were below your Page's typical reach (negative score).`,
        rule: "Meta's distribution score compares a post with your Page's usual posts; reported when half or more are negative.",
      });
    }
  }

  // Posting gaps and cadence
  const dates = [...new Set(ownPosts.map((p) => p.publishDate))].sort();
  let gap = { days: 0, from: '', to: '' };
  for (let i = 1; i < dates.length; i++) {
    const d = daysBetween(dates[i - 1], dates[i]);
    if (d > gap.days) gap = { days: d, from: dates[i - 1], to: dates[i] };
  }
  if (gap.days > 14) {
    didnt.push({ text: `The longest stretch without posting was ${gap.days} days (${formatShortDate(gap.from)} – ${formatShortDate(gap.to)}).`, rule: 'Report the longest gap between posts when over 14 days.' });
  }
  const perWeek = ownPosts.length / Math.max(periodDays / 7, 1);
  if (perWeek < 2) {
    tryNext.push({ text: `Post more consistently. You averaged ${perWeek.toFixed(1)} posts a week; try a steady 3 or more.`, rule: 'Suggest more frequent posting when the average is under 2 posts per week.' });
  }

  // Timing
  const day = bestSlot(insights.byWeekday);
  const hour = bestSlot(insights.byHour);
  if (day || hour) {
    tryNext.push({
      text: `Schedule key posts for ${[day && `${day.label}s`, hour && `around ${hour.label}`].filter(Boolean).join(' ')}: your best median views (${int((hour ?? day)!.medianViews)}).`,
      rule: `Pick the weekday and hour with the highest median views per post, counting only slots with ${MIN_N}+ posts. Timing is from Publish time.`,
    });
  }

  // Video length
  const buckets = insights.durationBuckets.filter((b) => b.count >= MIN_N);
  if (buckets.length >= 2) {
    const best = buckets.reduce((a, b) => (b.avgViews > a.avgViews ? b : a));
    tryNext.push({
      text: `Videos ${best.label.toLowerCase()} averaged the most views (${int(best.avgViews)}) and were watched ${pct(best.avgPctWatched)} through on average.`,
      rule: `Compare average views across video-length buckets with ${MIN_N}+ videos.`,
    });
  }

  // Shares / saves
  const shareable = [...ownPosts].sort((a, b) => (b.shares ?? 0) + (b.saves ?? 0) - ((a.shares ?? 0) + (a.saves ?? 0)))[0];
  if (shareable && (shareable.shares ?? 0) + (shareable.saves ?? 0) >= 10) {
    tryNext.push({
      text: `"${shortTitle(shareable.title)}" was the most shared and saved post (${int(shareable.shares ?? 0)} shares, ${int(shareable.saves ?? 0)} saves). Content people pass along spreads further, so make more like it.`,
      rule: 'Highlight the post with the most shares + saves when that is 10 or more.',
    });
  }

  // Dips
  const dips = events.filter((e) => e.kind === 'dip');
  if (dips.length) {
    didnt.push({ text: `${dips.length} sharp drop${dips.length > 1 ? 's' : ''} in daily views (see Trends).`, rule: 'Count dip events from the trend detector.' });
  }

  return { worked, didnt, tryNext };
}

export function shortTitle(t: string, n = 60): string {
  const one = t.replace(/\s+/g, ' ').trim();
  return one.length > n ? `${one.slice(0, n - 1)}…` : one || '(untitled)';
}
