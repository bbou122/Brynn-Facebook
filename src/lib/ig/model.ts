import type { Post, Report } from '../types';
import { IG_METRICS, type IgMetric, type IgPoint } from './parse';
import { addDays, daysBetween, formatDate, formatShortDate, weekday, WEEKDAYS } from '../dates';
import { findSpikes, postsAround, type SeriesSpike } from '../metrics';
import { mean, median, pearson, pctChange, sum } from '../stats';

/** One uploaded Instagram CSV, as stored. Files from one drop share a batch id. */
export interface IgFile {
  id?: number;
  batch: string;
  createdAt: string;
  fileName: string;
  title: string;
  metric: IgMetric;
  start: string;
  end: string;
  points: IgPoint[];
}

export interface IgCoverage {
  /** First and last day with data for this metric (after removing "not tracked" days). */
  start: string | null;
  end: string | null;
  /** Days with a value. */
  days: number;
  /** Days inside the history with no value for this metric. */
  missing: number;
  /** A leading run of zeros that looks like "not tracked yet", treated as no data. */
  notTracked: { start: string; end: string } | null;
}

/** All uploads merged into one continuous daily history. */
export interface IgSeries {
  start: string;
  end: string;
  dates: string[];
  values: Record<IgMetric, (number | null)[]>;
  coverage: Record<IgMetric, IgCoverage>;
  /** Overlapping days that newer uploads replaced. */
  overlapDays: number;
}

const METRIC_KEYS = IG_METRICS.map((m) => m.key);

/**
 * Merge uploaded files: for every metric and day, the most recently uploaded file wins.
 * A long leading run of zeros on a metric that is normally large (Meta exports 0 before it
 * started counting, as with Viewers) is treated as "no data", not as zero.
 */
export function mergeIgFiles(files: IgFile[]): IgSeries | null {
  if (!files.length) return null;
  const ordered = [...files].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || (a.id ?? 0) - (b.id ?? 0));
  const maps = Object.fromEntries(METRIC_KEYS.map((k) => [k, new Map<string, number | null>()])) as Record<IgMetric, Map<string, number | null>>;
  let overlapDays = 0;
  for (const f of ordered) {
    const m = maps[f.metric];
    for (const p of f.points) {
      if (m.has(p.date)) overlapDays++;
      m.set(p.date, p.value);
    }
  }
  let start = '9999-12-31';
  let end = '0000-01-01';
  for (const k of METRIC_KEYS) for (const d of maps[k].keys()) { if (d < start) start = d; if (d > end) end = d; }
  const dates: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) dates.push(d);

  const values = {} as IgSeries['values'];
  const coverage = {} as IgSeries['coverage'];
  for (const k of METRIC_KEYS) {
    const arr = dates.map((d) => (maps[k].has(d) ? maps[k].get(d)! : null));
    let notTracked: IgCoverage['notTracked'] = null;
    if (maps[k].size) {
      const firstData = arr.findIndex((v) => v != null);
      let i = firstData;
      while (i < arr.length && (arr[i] === 0 || arr[i] == null)) i++;
      const zeros = arr.slice(firstData, i).filter((v) => v === 0).length;
      const rest = arr.slice(i).filter((v): v is number => v != null && v > 0);
      if (zeros >= 14 && i < arr.length && median(rest) >= 20) {
        notTracked = { start: dates[firstData], end: dates[i - 1] };
        for (let j = firstData; j < i; j++) arr[j] = null;
      }
    }
    const idx = arr.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0);
    const s = idx.length ? idx[0] : -1;
    const e = idx.length ? idx[idx.length - 1] : -1;
    values[k] = arr;
    coverage[k] = {
      start: s >= 0 ? dates[s] : null,
      end: e >= 0 ? dates[e] : null,
      days: idx.length,
      missing: s >= 0 ? e - s + 1 - idx.length : 0,
      notTracked,
    };
  }
  return { start, end, dates, values, coverage, overlapDays };
}

// ---------------------------------------------------------------- ranges

export interface IgRange {
  key: string;
  kind: 'month' | 'last' | 'all';
  label: string;
  start: string;
  end: string;
  partial: boolean;
  prev: { start: string; end: string; label: string } | null;
}

const MONTH_FMT = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthLabel = (ym: string) => MONTH_FMT.format(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1));
const monthEnd = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return addDays(m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`, -1);
};
const prevMonthKey = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};

export function igMonthKeys(s: IgSeries): string[] {
  const out: string[] = [];
  for (let ym = s.start.slice(0, 7); ym <= s.end.slice(0, 7); ) {
    out.push(ym);
    const [y, m] = ym.split('-').map(Number);
    ym = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  }
  return out;
}

/** Last 30 / 90 days, all data, then each calendar month (newest first). */
export function igRanges(s: IgSeries): IgRange[] {
  const total = s.dates.length;
  const last = (n: number): IgRange => {
    const start = addDays(s.end, -(n - 1));
    const pEnd = addDays(start, -1);
    const pStart = addDays(start, -n);
    return {
      key: `last${n}`, kind: 'last', label: `Last ${n} days`, start, end: s.end, partial: false,
      prev: pEnd >= s.start ? { start: pStart < s.start ? s.start : pStart, end: pEnd, label: `the ${n} days before` } : null,
    };
  };
  const out: IgRange[] = [];
  if (total >= 45) out.push(last(30));
  if (total >= 120) out.push(last(90));
  out.push({ key: 'all', kind: 'all', label: `All data (${formatShortDate(s.start)} – ${formatDate(s.end)})`, start: s.start, end: s.end, partial: false, prev: null });
  for (const ym of igMonthKeys(s).reverse()) {
    const start = `${ym}-01`;
    const end = monthEnd(ym);
    const pk = prevMonthKey(ym);
    out.push({
      key: ym, kind: 'month', label: monthLabel(ym), start, end,
      partial: start < s.start || end > s.end,
      prev: monthEnd(pk) >= s.start ? { start: `${pk}-01`, end: monthEnd(pk), label: monthLabel(pk) } : null,
    });
  }
  return out;
}

/** The most recent complete month; otherwise the last 30 days or everything. */
export function defaultIgRange(ranges: IgRange[]): IgRange {
  return ranges.find((r) => r.kind === 'month' && !r.partial) ?? ranges.find((r) => r.key === 'last30') ?? ranges.find((r) => r.kind === 'all')!;
}

// ---------------------------------------------------------------- the view

export type IgTotals = Record<IgMetric, number | null>;

export interface IgRates {
  /** Interactions ÷ views. */
  engagement: number | null;
  /** Follows ÷ profile visits. */
  followRate: number | null;
  /** Profile visits ÷ accounts reached (days with both). */
  visitRate: number | null;
  /** Link clicks ÷ profile visits. */
  clickRate: number | null;
  /** Views ÷ accounts reached (days with both). */
  viewsPerAccount: number | null;
}

export interface IgDay {
  date: string;
  values: Record<IgMetric, number | null>;
  avg7: Record<IgMetric, number | null>;
}

export interface IgSpike extends SeriesSpike {
  n: number;
  metric: IgMetric;
  /** Same-window totals of the other metrics (what the spike brought). */
  brought: IgTotals;
  /** Facebook posts published from 3 days before through the spike (if Facebook data is loaded). */
  fbPosts: Post[];
}

export interface IgWeekday { day: number; label: string; days: number; avg: Record<IgMetric, number | null>; index: number | null }

export interface IgFinding { text: string; rule: string; tone: 'good' | 'bad' | 'neutral' }
export interface IgIdea { title: string; why: string; action: string }

export interface IgCross {
  overlap: { start: string; end: string } | null;
  fbViews: number;
  igViews: number;
  /** Correlation of daily views across the two platforms. */
  correlation: number | null;
  daily: { date: string; fb: number | null; ig: number | null }[];
}

export interface IgView {
  range: IgRange;
  days: number;
  totals: IgTotals;
  prevTotals: IgTotals | null;
  rates: IgRates;
  prevRates: IgRates | null;
  daily: IgDay[];
  spikes: Record<IgMetric, IgSpike[]>;
  weekdays: IgWeekday[];
  /** Share of the period's views that came on spike days. */
  spikeShare: number | null;
  followsViewsCorrelation: number | null;
  findings: IgFinding[];
  ideas: IgIdea[];
  cross: IgCross | null;
}

function indexRange(s: IgSeries, start: string, end: string): [number, number] {
  const a = Math.max(0, daysBetween(s.start, start));
  const b = Math.min(s.dates.length - 1, daysBetween(s.start, end));
  return [a, b];
}

function slice(s: IgSeries, k: IgMetric, start: string, end: string): (number | null)[] {
  const [a, b] = indexRange(s, start, end);
  return b < a ? [] : s.values[k].slice(a, b + 1);
}

export function igTotals(s: IgSeries, start: string, end: string): IgTotals {
  const out = {} as IgTotals;
  for (const k of METRIC_KEYS) {
    const v = slice(s, k, start, end);
    out[k] = v.some((x) => x != null) ? sum(v) : null;
  }
  return out;
}

/** a ÷ b over the days where both metrics have data (so a partly-tracked metric can't skew it). */
function pairedRatio(s: IgSeries, a: IgMetric, b: IgMetric, start: string, end: string): number | null {
  const va = slice(s, a, start, end);
  const vb = slice(s, b, start, end);
  let x = 0, y = 0, n = 0;
  for (let i = 0; i < va.length; i++) if (va[i] != null && vb[i] != null) { x += va[i]!; y += vb[i]!; n++; }
  return n && y ? x / y : null;
}

export function igRates(s: IgSeries, start: string, end: string): IgRates {
  return {
    engagement: pairedRatio(s, 'interactions', 'views', start, end),
    followRate: pairedRatio(s, 'follows', 'visits', start, end),
    visitRate: pairedRatio(s, 'visits', 'reach', start, end),
    clickRate: pairedRatio(s, 'linkClicks', 'visits', start, end),
    viewsPerAccount: pairedRatio(s, 'views', 'reach', start, end),
  };
}

const pct = (n: number | null, d = 0) => (n == null ? '–' : `${(n * 100).toFixed(d)}%`);
const int = (n: number | null) => (n == null ? '–' : Math.round(n).toLocaleString('en-US'));
const times = (n: number) => (n >= 10 ? `${Math.round(n)}×` : `${n.toFixed(1)}×`);

export function buildIgView(s: IgSeries, range: IgRange, fb?: Report | null): IgView {
  const { start, end } = range;
  const [a, b] = indexRange(s, start, end);
  const days = b - a + 1;
  const totals = igTotals(s, start, end);
  const prevTotals = range.prev ? igTotals(s, range.prev.start, range.prev.end) : null;
  const rates = igRates(s, start, end);
  const prevRates = range.prev ? igRates(s, range.prev.start, range.prev.end) : null;

  const daily: IgDay[] = [];
  for (let i = a; i <= b; i++) {
    const values = {} as IgDay['values'];
    const avg7 = {} as IgDay['avg7'];
    for (const k of METRIC_KEYS) {
      values[k] = s.values[k][i];
      const win = s.values[k].slice(Math.max(0, i - 6), i + 1).filter((v): v is number => v != null);
      avg7[k] = win.length >= 4 ? mean(win) : null;
    }
    daily.push({ date: s.dates[i], values, avg7 });
  }

  // Spikes are found on the whole history (so a month has its context), then kept if they touch the range.
  const fbOwn = fb?.posts.filter((p) => p.isOwn) ?? [];
  const spikes = {} as IgView['spikes'];
  for (const m of IG_METRICS) {
    spikes[m.key] = findSpikes(s.dates.map((date, i) => ({ date, value: s.values[m.key][i] })), m.spikeMin)
      .filter((x) => x.end >= start && x.start <= end)
      .map((x, i) => ({ ...x, n: i + 1, metric: m.key, brought: igTotals(s, x.start, x.end), fbPosts: postsAround(fbOwn, x.start, x.end).slice(0, 3) }));
  }

  const weekdays: IgWeekday[] = [1, 2, 3, 4, 5, 6, 0].map((wd) => {
    const idx = daily.filter((d) => weekday(d.date) === wd);
    const avg = {} as IgWeekday['avg'];
    for (const k of METRIC_KEYS) {
      const v = idx.map((d) => d.values[k]).filter((x): x is number => x != null);
      avg[k] = v.length ? mean(v) : null;
    }
    return { day: wd, label: WEEKDAYS[wd], days: idx.length, avg, index: null };
  });
  const allViews = daily.map((d) => d.values.views).filter((x): x is number => x != null);
  const meanViews = mean(allViews);
  for (const w of weekdays) w.index = w.avg.views != null && meanViews ? w.avg.views / meanViews : null;

  const viewSpikes = spikes.views;
  const spikeDays = new Set<string>();
  for (const x of viewSpikes) for (let d = x.start; d <= x.end; d = addDays(d, 1)) if (d >= start && d <= end) spikeDays.add(d);
  const spikeViews = sum(daily.filter((d) => spikeDays.has(d.date)).map((d) => d.values.views));
  const spikeShare = totals.views ? spikeViews / totals.views : null;

  const pairs: [number, number][] = daily
    .filter((d) => d.values.views != null && d.values.follows != null)
    .map((d) => [d.values.views!, d.values.follows!]);
  const followsViewsCorrelation = pearson(pairs);

  const cross = fb ? crossPlatform(s, range, fb) : null;
  const view: IgView = {
    range, days, totals, prevTotals, rates, prevRates, daily, spikes, weekdays, spikeShare, followsViewsCorrelation,
    findings: [], ideas: [], cross,
  };
  view.findings = igFindings(view);
  view.ideas = igIdeas(view);
  return view;
}

function crossPlatform(s: IgSeries, range: IgRange, fb: Report): IgCross {
  const fbByDate = new Map(fb.daily.map((d) => [d.date, d.views]));
  const start = [range.start, s.start, fb.period.start].sort()[2];
  const end = [range.end, s.end, fb.period.end].sort()[0];
  if (start > end) return { overlap: null, fbViews: 0, igViews: 0, correlation: null, daily: [] };
  const daily: IgCross['daily'] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const i = daysBetween(s.start, d);
    daily.push({ date: d, fb: fbByDate.get(d) ?? null, ig: s.values.views[i] ?? null });
  }
  const both = daily.filter((d) => d.fb != null && d.ig != null);
  return {
    overlap: { start, end },
    fbViews: sum(both.map((d) => d.fb)),
    igViews: sum(both.map((d) => d.ig)),
    correlation: pearson(both.map((d) => [d.fb!, d.ig!])),
    daily,
  };
}

// ---------------------------------------------------------------- findings

function igFindings(v: IgView): IgFinding[] {
  const out: IgFinding[] = [];
  const t = v.totals;
  const p = v.prevTotals;
  const prevLabel = v.range.prev?.label ?? '';

  if (t.views != null) {
    const ch = p?.views != null ? pctChange(p.views, t.views) : null;
    if (ch != null) {
      out.push({
        text: `Views ${ch >= 0 ? 'rose' : 'fell'} ${pct(Math.abs(ch))} compared with ${prevLabel} (${int(p!.views)} → ${int(t.views)}).`,
        rule: 'Total views in this period compared with the previous period of the same kind.',
        tone: Math.abs(ch) < 0.05 ? 'neutral' : ch > 0 ? 'good' : 'bad',
      });
    } else {
      out.push({ text: `${int(t.views)} views over ${v.days} days, about ${int(t.views / Math.max(v.days, 1))} a day.`, rule: 'Total views ÷ days in the period.', tone: 'neutral' });
    }
  }

  const top = [...v.spikes.views].filter((x) => x.peakDate >= v.range.start && x.peakDate <= v.range.end).sort((a, b) => b.peakValue - a.peakValue)[0];
  if (top) {
    const when = top.start === top.end ? formatDate(top.start) : `${formatShortDate(top.start)} – ${formatDate(top.end)}`;
    out.push({
      text: `Biggest moment: ${when} peaked at ${int(top.peakValue)} views, ${times(top.ratio)} a normal day, and brought ${int(top.brought.follows)} follows and ${int(top.brought.visits)} profile visits.`,
      rule: 'Largest views spike (a day at least 3× the median of the 14 days around it).',
      tone: 'good',
    });
  }

  if (v.spikeShare != null && v.spikeShare >= 0.25 && v.spikes.views.length) {
    const n = v.spikes.views.length;
    out.push({
      text: `${pct(v.spikeShare)} of all views came from ${n} spike${n > 1 ? 's' : ''}. Growth is hit-driven: a few posts break out and the rest hold a baseline.`,
      rule: 'Views on spike days ÷ all views in the period (shown when 25% or more).',
      tone: 'neutral',
    });
  }

  if (v.rates.followRate != null && t.visits) {
    const d = v.prevRates?.followRate != null ? v.rates.followRate - v.prevRates.followRate : null;
    out.push({
      text: `${pct(v.rates.followRate, 1)} of profile visits turned into a follow (${int(t.follows)} follows from ${int(t.visits)} visits)${d != null && Math.abs(d) >= 0.005 ? `, ${d > 0 ? 'up' : 'down'} ${(Math.abs(d) * 100).toFixed(1)} pts from ${prevLabel}` : ''}.`,
      rule: 'Follows ÷ profile visits, on days with both.',
      tone: d == null ? 'neutral' : d > 0 ? 'good' : 'bad',
    });
  }

  if (v.followsViewsCorrelation != null && v.followsViewsCorrelation >= 0.6) {
    out.push({
      text: `Follows move with views (correlation ${v.followsViewsCorrelation.toFixed(2)}): new followers come from reach, so the posts that travel furthest are the ones that grow the account.`,
      rule: 'Pearson correlation between daily views and daily follows (shown when 0.6 or higher).',
      tone: 'neutral',
    });
  }

  const ranked = v.weekdays.filter((w) => w.index != null && w.days >= 4).sort((a, b) => b.index! - a.index!);
  if (v.days >= 28 && ranked.length >= 5 && ranked[0].index! >= 1.15) {
    const lo = ranked[ranked.length - 1];
    out.push({
      text: `${ranked[0].label}s average ${pct(ranked[0].index! - 1)} more views than a typical day; ${lo.label}s are the quietest (${pct(1 - lo.index!)} below).`,
      rule: 'Average daily views per weekday ÷ the period\'s average day (weekdays with 4+ days of data).',
      tone: 'neutral',
    });
  }

  if (t.linkClicks != null && t.visits != null && t.visits >= 200 && t.linkClicks < Math.max(10, t.visits * 0.005)) {
    out.push({
      text: `Only ${int(t.linkClicks)} link click${t.linkClicks === 1 ? '' : 's'} from ${int(t.visits)} profile visits: people look at the profile but almost never tap through.`,
      rule: 'Link clicks under 0.5% of profile visits (or under 10).',
      tone: 'bad',
    });
  }

  if (v.rates.engagement != null && v.prevRates?.engagement != null) {
    const d = v.rates.engagement - v.prevRates.engagement;
    if (Math.abs(d) >= 0.005) {
      out.push({
        text: `Interactions per view ${d > 0 ? 'improved' : 'slipped'} to ${pct(v.rates.engagement, 1)} (from ${pct(v.prevRates.engagement, 1)}).`,
        rule: 'Interactions ÷ views, compared with the previous period (shown when the change is 0.5 pts or more).',
        tone: d > 0 ? 'good' : 'bad',
      });
    }
  }
  return out.slice(0, 6);
}

function igIdeas(v: IgView): IgIdea[] {
  const out: IgIdea[] = [];
  const t = v.totals;
  const top = [...v.spikes.views].sort((a, b) => b.peakValue - a.peakValue)[0];
  if (top) {
    const fbPost = top.fbPosts[0];
    out.push({
      title: `Rerun the ${formatShortDate(top.peakDate)} breakout`,
      why: `That spike reached ${times(top.ratio)} a normal day${fbPost ? `. On Facebook, "${fbPost.title.replace(/\s+/g, ' ').slice(0, 70)}${fbPost.title.length > 70 ? '…' : ''}" went out the same week, so it was likely the same content` : ''}.`,
      action: 'Make a follow-up in the same format and hook within two weeks, and pin the original to the top of the grid while it is still bringing visits.',
    });
  }
  if (t.linkClicks != null && t.visits != null && t.visits >= 200 && t.linkClicks < Math.max(10, t.visits * 0.005)) {
    out.push({
      title: 'Turn profile visits into clicks',
      why: `${int(t.visits)} visits produced ${int(t.linkClicks)} link click${t.linkClicks === 1 ? '' : 's'}.`,
      action: 'Put one clear link in the bio (store locator or online order), say "link in bio" in captions of high-reach posts, and add link stickers to Stories.',
    });
  }
  if (v.rates.followRate != null && v.rates.followRate < 0.12) {
    out.push({
      title: 'Give visitors a reason to follow',
      why: `About ${Math.round(1 / Math.max(v.rates.followRate, 0.001))} profile visits are needed for each new follower.`,
      action: 'Pin three posts that explain the brand at a glance (flavors, where to buy, Jessie\'s story) and add Story highlights for Locations and Menu.',
    });
  }
  const ranked = v.weekdays.filter((w) => w.index != null && w.days >= 4).sort((a, b) => b.index! - a.index!);
  if (v.days >= 28 && ranked.length >= 5 && ranked[0].index! >= 1.15) {
    out.push({
      title: `Save your best content for ${ranked[0].label}`,
      why: `${ranked[0].label}s run ${pct(ranked[0].index! - 1)} above an average day for views.`,
      action: `Schedule announcements and Reels you expect to travel on ${ranked[0].label}s; use ${ranked[ranked.length - 1].label}s for Stories and lighter posts.`,
    });
  }
  if (v.spikeShare != null && v.spikeShare >= 0.25) {
    out.push({
      title: 'Lift the baseline between hits',
      why: `${pct(v.spikeShare)} of views came from spike days, so quiet weeks drop fast.`,
      action: 'Keep a steady 3–4 posts a week with recurring series (new store, flavor of the week, customer reactions) so reach doesn\'t depend on one viral post.',
    });
  }
  if (v.cross && v.cross.igViews && v.cross.fbViews) {
    const ig = v.cross.igViews / (v.cross.igViews + v.cross.fbViews);
    out.push({
      title: ig >= 0.5 ? 'Instagram is the bigger stage' : 'Facebook is carrying reach',
      why: `Instagram drew ${pct(ig)} of combined views on overlapping days.`,
      action: ig >= 0.5
        ? 'Create Reels for Instagram first and cross-post them to Facebook, not the other way round.'
        : 'Check which Facebook posts travelled and repost them as Instagram Reels with an on-screen hook.',
    });
  }
  return out.slice(0, 5);
}

// ---------------------------------------------------------------- month by month

export interface IgMonthRow { key: string; label: string; partial: boolean; days: number; totals: IgTotals; rates: IgRates; viewsChange: number | null }

export function igMonths(s: IgSeries): IgMonthRow[] {
  const rows = igMonthKeys(s).map((ym) => {
    const start = `${ym}-01`;
    const end = monthEnd(ym);
    const a = start < s.start ? s.start : start;
    const b = end > s.end ? s.end : end;
    return { key: ym, label: monthLabel(ym), partial: start < s.start || end > s.end, days: daysBetween(a, b) + 1, totals: igTotals(s, a, b), rates: igRates(s, a, b), viewsChange: null as number | null };
  });
  for (let i = 1; i < rows.length; i++) {
    const p = rows[i - 1].totals.views;
    const c = rows[i].totals.views;
    rows[i].viewsChange = p != null && c != null && !rows[i].partial && !rows[i - 1].partial ? pctChange(p, c) : null;
  }
  return rows;
}

