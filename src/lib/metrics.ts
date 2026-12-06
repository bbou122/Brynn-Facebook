import type { DailyRow, Post } from './types';
import { addDays } from './dates';
import { median, ratio, sum } from './stats';

export interface Totals {
  impressions: number;
  views: number;
  interactions: number;
  shares: number;
  netFollows: number;
  engagementRate: number | null;
  /** Days that actually have a row in the export. */
  daysWithData: number;
}

export function totalsOf(rows: DailyRow[]): Totals {
  const t = {
    impressions: sum(rows.map((r) => r.impressions)),
    views: sum(rows.map((r) => r.views)),
    interactions: sum(rows.map((r) => r.interactions)),
    shares: sum(rows.map((r) => r.shares)),
    netFollows: sum(rows.map((r) => r.netFollows)),
  };
  return { ...t, engagementRate: ratio(t.interactions, t.impressions), daysWithData: rows.length };
}

export type SpikeMetric = 'views' | 'interactions' | 'netFollows';

export const SPIKE_METRICS: { key: SpikeMetric; label: string; min: number }[] = [
  { key: 'views', label: 'Views', min: 200 },
  { key: 'interactions', label: 'Engagement', min: 20 },
  { key: 'netFollows', label: 'Follower growth', min: 10 },
];

export interface Spike {
  metric: SpikeMetric;
  start: string;
  end: string;
  peakDate: string;
  peakValue: number;
  baseline: number;
  ratio: number;
  /** Own posts published from 3 days before the spike through its last day, most viewed first. */
  postIds: string[];
}

export const SPIKE_RULE =
  'A spike is a day at least 3× the median of the 7 days on either side and above the typical day for the whole upload (with a small minimum). Back-to-back spike days are grouped. Posts listed were published from 3 days before the spike through its last day. That shows timing only: lifetime post totals cannot prove which post caused a spike (a Daily • Post export would).';

export interface SeriesSpike {
  start: string;
  end: string;
  peakDate: string;
  peakValue: number;
  baseline: number;
  ratio: number;
}

/**
 * Spikes in any daily series using a centered rolling median (7 days each side).
 * A day counts when it is at least 3x the local median and at least max(min, the series' typical day).
 * Back-to-back spike days are grouped. Days with no data (null) are skipped.
 */
export function findSpikes(points: { date: string; value: number | null }[], min: number): SeriesSpike[] {
  const series = points.filter((d): d is { date: string; value: number } => d.value != null);
  const values = series.map((d) => d.value);
  const typical = median(values);
  const flagged: { i: number; base: number }[] = [];
  for (let i = 0; i < series.length; i++) {
    const win: number[] = [];
    for (let j = Math.max(0, i - 7); j <= Math.min(series.length - 1, i + 7); j++) if (j !== i) win.push(values[j]);
    if (win.length < 6) continue;
    const base = median(win);
    const v = values[i];
    if (v >= Math.max(min, typical) && v >= Math.max(base, 1) * 3) flagged.push({ i, base });
  }
  const groups: (typeof flagged)[] = [];
  for (const f of flagged) {
    const g = groups[groups.length - 1];
    const last = g?.[g.length - 1];
    if (last && series[f.i].date === addDays(series[last.i].date, 1)) g.push(f);
    else groups.push([f]);
  }
  return groups.map((g) => {
    const peak = g.reduce((a, b) => (values[b.i] > values[a.i] ? b : a));
    return {
      start: series[g[0].i].date,
      end: series[g[g.length - 1].i].date,
      peakDate: series[peak.i].date,
      peakValue: values[peak.i],
      baseline: peak.base,
      ratio: values[peak.i] / Math.max(peak.base, 1),
    };
  });
}

/** Posts of yours published from 3 days before a window through its last day, most viewed first. */
export function postsAround(posts: Post[], start: string, end: string): Post[] {
  const from = addDays(start, -3);
  return posts
    .filter((p) => p.isOwn && p.publishDate >= from && p.publishDate <= end)
    .sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
}

/** Find spikes in one daily Page metric and the posts published just before each. */
export function detectSpikes(daily: DailyRow[], posts: Post[], metric: SpikeMetric): Spike[] {
  const min = SPIKE_METRICS.find((m) => m.key === metric)!.min;
  return findSpikes(daily.map((d) => ({ date: d.date, value: d[metric] })), min).map((s) => ({
    metric,
    ...s,
    postIds: postsAround(posts, s.start, s.end).slice(0, 4).map((p) => p.id),
  }));
}
