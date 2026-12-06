// Plain-language notes built from fixed, transparent rules (not AI).
// Every note carries the rule that produced it so the reader can check it.
import type { Post } from './types';
import { categoryByName, formatOf } from './categories';
import { bestSlot, type View } from './view';
import { formatShortDate } from './dates';
import { mean, median, pctChange } from './stats';

export interface Note { text: string; rule: string }

export interface Opportunity {
  category: string;
  title: string;
  whatWorked: string;
  why: string;
  adapt: string;
  hook: string;
  format: string;
  duration: string;
  rule: string;
}

const int = (x: number) => Math.round(x).toLocaleString('en-US');
const pct = (x: number) => `${Math.round(x * 100)}%`;
const times = (a: number, b: number) => (b > 0 ? `${(a / b).toFixed(a / b >= 10 ? 0 : 1)}×` : '');

export function shortTitle(t: string, n = 60): string {
  const one = t.replace(/\s+/g, ' ').trim();
  return one.length > n ? `${one.slice(0, n - 1)}…` : one || '(untitled)';
}

const formatSingular = (p: Post) => ({ Reels: 'Reel', Photos: 'photo', 'Other posts': 'post' })[formatOf(p)];

/** "What did we do?" */
export function whatWeDid(v: View): string {
  if (!v.posts.length) return 'No posts were published in this period.';
  const fm = v.formats.map((f) => `${f.posts} ${f.format.toLowerCase()}`).join(', ');
  const cats = v.dedication.filter((c) => c.posts > 0).slice(0, 3).map((c) => `${c.name} (${c.posts})`).join(', ');
  return `Published ${v.posts.length} post${v.posts.length === 1 ? '' : 's'}: ${fm}. Most went to ${cats}.`;
}

/** "What worked?": 3–5 findings about successful patterns. */
export function findings(v: View): Note[] {
  const out: Note[] = [];
  const cats = v.dedication.filter((c) => c.posts >= 2);

  const top = [...v.posts].sort((a, b) => (b.views ?? 0) - (a.views ?? 0))[0];
  if (top && v.outlierIds.has(top.id)) {
    const share = (top.views ?? 0) / Math.max(1, v.posts.reduce((s, p) => s + (p.views ?? 0), 0));
    out.push({
      text: `One ${formatSingular(top)} (${v.category(top)}, ${formatShortDate(top.publishDate)}) took off: ${int(top.views ?? 0)} views, ${pct(share)} of all post views and ${times(top.views ?? 0, v.medianViews)} the typical post.`,
      rule: 'Report the top post when it is an outlier (views above Q3 + 3×IQR and at least 5× the median).',
    });
  }

  const byMedian = [...cats].sort((a, b) => medianViewsOf(v, b.name) - medianViewsOf(v, a.name));
  if (byMedian[0] && medianViewsOf(v, byMedian[0].name) > v.medianViews * 1.2) {
    const c = byMedian[0];
    out.push({
      text: `${c.name} was the strongest topic: a typical post got ${int(medianViewsOf(v, c.name))} views vs ${int(v.medianViews)} across all posts (${c.posts} posts).`,
      rule: 'Highest median views per post among categories with 2+ posts, when at least 20% above the overall median.',
    });
  }

  const punch = cats
    .filter((c) => c.shareOfPosts > 0 && c.shareOfViews / c.shareOfPosts >= 1.5)
    .sort((a, b) => b.shareOfViews / b.shareOfPosts - a.shareOfViews / a.shareOfPosts)[0];
  if (punch) {
    out.push({
      text: `${punch.name} punched above its weight: ${pct(punch.shareOfPosts)} of posts brought in ${pct(punch.shareOfViews)} of views.`,
      rule: 'Category whose share of views is at least 1.5× its share of posts (2+ posts).',
    });
  }

  const reels = v.formats.find((f) => f.format === 'Reels');
  const photos = v.formats.find((f) => f.format === 'Photos');
  if (reels && photos && reels.posts >= 2 && photos.posts >= 2) {
    const [hi, lo] = reels.medianViews >= photos.medianViews ? [reels, photos] : [photos, reels];
    if (hi.medianViews > lo.medianViews * 1.2) {
      out.push({
        text: `${hi.format} outperformed ${lo.format.toLowerCase()}: median ${int(hi.medianViews)} vs ${int(lo.medianViews)} views per post.`,
        rule: 'Compare median views of Reels and photos (2+ of each) and report a gap over 20%.',
      });
    }
  }

  const eng = cats.filter((c) => c.engagementRate != null).sort((a, b) => b.engagementRate! - a.engagementRate!)[0];
  if (eng && v.totals.engagementRate != null && eng.engagementRate! > v.totals.engagementRate * 1.2) {
    out.push({
      text: `${eng.name} got the most engagement: ${(eng.engagementRate! * 100).toFixed(1)}% of impressions turned into reactions, comments or shares.`,
      rule: 'Category with the highest engagement rate (2+ posts), when 20% above the Page rate for the period.',
    });
  }

  const ret = v.retention.byCategory.filter((c) => c.videos >= 2).sort((a, b) => b.avgPct - a.avgPct)[0];
  if (ret && v.retention.avgPct != null && ret.avgPct > v.retention.avgPct * 1.15) {
    out.push({
      text: `${ret.name} videos held attention best: people watched ${pct(ret.avgPct)} of the video on average (avg length ${Math.round(ret.avgLength)}s).`,
      rule: 'Category with the highest average % watched (2+ videos), when 15% above the overall average.',
    });
  }

  if (v.prevTotals && v.totals.netFollows > 0) {
    const ch = pctChange(v.prevTotals.netFollows, v.totals.netFollows);
    if (ch != null && ch > 0.2) {
      out.push({
        text: `Follower growth picked up: +${int(v.totals.netFollows)} net follows, up ${pct(ch)} from the previous month.`,
        rule: 'Net follows up more than 20% from the previous month.',
      });
    }
  }

  const shared = [...v.posts].sort((a, b) => (b.shares ?? 0) - (a.shares ?? 0))[0];
  if (shared && (shared.shares ?? 0) >= Math.max(5, 3 * median(v.posts.map((p) => p.shares ?? 0)))) {
    out.push({
      text: `"${shortTitle(shared.title, 50)}" was shared ${int(shared.shares ?? 0)} times, so it spread beyond your followers.`,
      rule: 'Most-shared post, when it has 5+ shares and at least 3× the median shares.',
    });
  }

  return out.slice(0, 5);
}

function medianViewsOf(v: View, cat: string): number {
  return median(v.posts.filter((p) => v.category(p) === cat).map((p) => p.views ?? 0));
}

/** Why a post may have done well, from its numbers. */
function reasons(p: Post, v: View): string[] {
  const r: string[] = [];
  const cat = categoryByName.get(v.category(p));
  if (p.pctWatched != null && v.retention.avgPct != null && p.pctWatched > v.retention.avgPct * 1.1) {
    r.push(`viewers watched ${pct(p.pctWatched)} of it, above your ${pct(v.retention.avgPct)} average`);
  }
  if (p.durationSec != null && cat && p.durationSec >= cat.target[0] && p.durationSec <= cat.target[1]) {
    r.push(`its ${p.durationSec}s length sits in the ${cat.targetLabel} target`);
  }
  const medShares = median(v.posts.map((x) => x.shares ?? 0));
  if ((p.shares ?? 0) >= Math.max(3, medShares * 2)) r.push(`it was shared ${int(p.shares ?? 0)} times, which pushes reach past followers`);
  if (p.engagementRate != null && v.totals.engagementRate != null && p.engagementRate > v.totals.engagementRate * 1.2) {
    r.push(`${(p.engagementRate * 100).toFixed(1)}% of people who saw it reacted, commented or shared`);
  }
  return r;
}

/** "What should we do next?": 3–5 opportunities to repeat what worked. */
export function opportunities(v: View): Opportunity[] {
  const out: Opportunity[] = [];
  const used = new Set<string>();
  const ranked = v.dedication
    .filter((c) => c.posts > 0)
    .sort((a, b) => medianViewsOf(v, b.name) - medianViewsOf(v, a.name));

  for (const c of ranked) {
    if (out.length >= 3) break;
    const cat = categoryByName.get(c.name)!;
    const ps = v.posts.filter((p) => v.category(p) === c.name).sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
    const best = ps[0];
    if (!best) continue;
    const why = reasons(best, v);
    const reelMed = median(ps.filter((p) => formatOf(p) === 'Reels').map((p) => p.views ?? 0));
    const photoMed = median(ps.filter((p) => formatOf(p) === 'Photos').map((p) => p.views ?? 0));
    used.add(c.name);
    out.push({
      category: c.name,
      title: `More ${c.name}`,
      whatWorked: `"${shortTitle(best.title, 55)}" (${formatSingular(best)}, ${formatShortDate(best.publishDate)}) got ${int(best.views ?? 0)} views, ${times(best.views ?? 0, v.medianViews)} your typical post.`,
      why: why.length ? `Likely because ${why.join('; ')}.` : 'It reached more people than usual. Compare its opening seconds and posting time with your weaker posts to find the difference.',
      adapt: cat.idea.adapt,
      hook: cat.idea.hook,
      format: photoMed > reelMed && photoMed > 0 ? 'Photo or carousel' : 'Reel',
      duration: cat.targetLabel,
      rule: 'Top categories by median views per post; idea built from that category\'s best post and its template.',
    });
  }

  // A topic that did well per post but got few posts.
  const under = v.dedication
    .filter((c) => !used.has(c.name) && c.posts >= 1 && c.shareOfPosts < 0.1 && c.avgViews > mean(v.posts.map((p) => p.views ?? 0)))
    .sort((a, b) => b.avgViews - a.avgViews)[0];
  if (under) {
    const cat = categoryByName.get(under.name)!;
    out.push({
      category: under.name,
      title: `Post ${under.name} more often`,
      whatWorked: `Only ${under.posts} ${under.name} post${under.posts > 1 ? 's' : ''}, but they averaged ${int(under.avgViews)} views.`,
      why: 'The topic is under-used compared with how well it lands.',
      adapt: cat.idea.adapt,
      hook: cat.idea.hook,
      format: 'Reel',
      duration: cat.targetLabel,
      rule: 'Category under 10% of posts whose average views beat the overall average.',
    });
  }

  const day = bestSlot(v.timing.byWeekday);
  const hour = bestSlot(v.timing.byHour);
  if ((day || hour) && out.length < 5) {
    const lead = out[0];
    out.push({
      category: lead?.category ?? 'Brand Awareness',
      title: 'Schedule the strongest posts at your best time',
      whatWorked: `Posts ${[day && `on ${day.label}s`, hour && `around ${hour.label}`].filter(Boolean).join(' ')} had the best median views (outliers left out).`,
      why: 'Your audience seems most active then.',
      adapt: `Save your best-performing format${lead ? ` (${lead.category})` : ''} for that slot and keep other posts for quieter times.`,
      hook: lead?.hook ?? '',
      format: lead?.format ?? 'Reel',
      duration: lead?.duration ?? '',
      rule: 'Weekday and hour with the highest median views, counting slots with 3+ posts and excluding outliers.',
    });
  }
  return out.slice(0, 5);
}

/** Short explanation and recommendation for a top or bottom post. */
export function explainPost(p: Post, v: View, side: 'top' | 'bottom'): { why: string; rec: string } {
  const cat = categoryByName.get(v.category(p))!;
  const fmtMed = v.medianByFormat.get(formatOf(p)) ?? v.medianViews;
  const parts: string[] = [];
  if (p.views != null && fmtMed > 0) parts.push(`${times(p.views, fmtMed)} the median ${formatSingular(p)}`);
  if (p.engagementRate != null) parts.push(`${(p.engagementRate * 100).toFixed(1)}% engagement`);
  if (p.pctWatched != null) parts.push(`${pct(p.pctWatched)} watched`);
  const why = side === 'top'
    ? [parts.join(', '), ...reasons(p, v)].filter(Boolean).join('. ') + '.'
    : `${parts.join(', ')}.`;

  let rec: string;
  if (side === 'top') {
    rec = `Repeat it: ${cat.idea.adapt}`;
  } else if (p.durationSec != null && p.durationSec > cat.target[1]) {
    rec = `Cut it down: ${p.durationSec}s is longer than the ${cat.targetLabel} target for ${cat.name}.`;
  } else if (p.pctWatched != null && p.pctWatched < 0.3) {
    rec = `Hook sooner: ${cat.idea.hook}`;
  } else if (formatOf(p) !== 'Reels' && (v.medianByFormat.get('Reels') ?? 0) > fmtMed) {
    rec = 'Try this topic as a short Reel; Reels reached more people this period.';
  } else {
    rec = `Stronger opening: ${cat.idea.hook}`;
  }
  return { why, rec };
}

/** One line on why a post near a spike may matter, plus a replication idea. */
export function spikeNote(p: Post, v: View): { driver: string; idea: string } {
  const cat = categoryByName.get(v.category(p))!;
  const why = reasons(p, v);
  return {
    driver: why.length ? why[0][0].toUpperCase() + why[0].slice(1) + '.' : `${int(p.views ?? 0)} views, ${times(p.views ?? 0, v.medianViews)} the typical post.`,
    idea: cat.idea.adapt,
  };
}
