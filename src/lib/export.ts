import { jsPDF } from 'jspdf';
import autoTable, { type CellHookData } from 'jspdf-autotable';
import type { Post, Report, ResearchEntry } from './types';
import type { View } from './view';
import { CATEGORIES, categoryByName, type MetaMap } from './categories';
import { explainPost, findings, opportunities, shortTitle, whatWeDid } from './findings';
import { formatDate, formatShortDate } from './dates';
import { fmtInt, fmtMoney, fmtPct, fmtSec, fmtSigned } from './format';
import { pctChange } from './stats';
import { SPIKE_METRICS } from './metrics';

const PURPLE: [number, number, number] = [98, 77, 162];
const PINK: [number, number, number] = [234, 8, 141];
const BLUSH: [number, number, number] = [252, 231, 243];
const SLATE: [number, number, number] = [51, 65, 85];

/** jsPDF's built-in fonts are Latin-1 only: map common typography and drop emoji. */
const latin = (s: string) =>
  s.replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/…/g, '...').replace(/→/g, '->').replace(/×/g, 'x')
    .replace(/[^\x20-\x7E -ÿ]/g, '').replace(/\s+/g, ' ').trim();

export interface PdfInput {
  report: Report;
  view: View;
  meta: MetaMap;
  research?: ResearchEntry[];
  /** PNG data URL of the logo. */
  logo?: string;
}

/** Build the 5-page client report (kept separate from saving so it can be tested). */
export function buildPdf({ report, view, meta, research = [], logo }: PdfInput): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 40;
  const width = W - M * 2;
  let y = M;
  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  const periodLabel = view.range.kind === 'month' ? view.range.label : `${formatDate(view.range.start)} - ${formatDate(view.range.end)}`;

  const pageHeader = (n: number, title: string) => {
    doc.setFillColor(...PINK).rect(0, 0, W, 4, 'F');
    if (logo) doc.addImage(logo, 'PNG', W - M - 96, 16, 96, 36.5);
    doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(...PINK).text(latin(`${report.pageName.toUpperCase()}  /  ${periodLabel.toUpperCase()}`), M, 32);
    doc.setFontSize(20).setTextColor(...PURPLE).text(latin(`${String(n).padStart(2, '0')}  ${title}`), M, 62);
    y = 84;
  };
  const footer = () => {
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...PURPLE).text(latin(`${report.pageName} / Facebook marketing report`), M, H - 20);
      doc.text(String(i), W - M, H - 20, { align: 'right' });
    }
  };
  const sub = (t: string) => {
    if (y > H - 90) { doc.addPage(); y = M + 10; }
    doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...PURPLE).text(latin(t), M, y + 10);
    y += 18;
  };
  const para = (t: string, size = 9, color: [number, number, number] = SLATE) => {
    doc.setFont('helvetica', 'normal').setFontSize(size).setTextColor(...color);
    const lines = doc.splitTextToSize(latin(t), width);
    if (y + lines.length * (size + 3) > H - 50) { doc.addPage(); y = M + 10; }
    doc.text(lines, M, y + size);
    y += lines.length * (size + 3) + 5;
  };
  const table = (head: string[], body: (string | number)[][], opts: Partial<Parameters<typeof autoTable>[1]> = {}) => {
    autoTable(doc, {
      startY: y + 2,
      head: [head],
      body: body.map((r) => r.map((c) => latin(String(c)))),
      margin: { left: M, right: M, bottom: 40 },
      styles: { fontSize: 8, cellPadding: 4, textColor: SLATE },
      headStyles: { fillColor: PURPLE, textColor: [255, 255, 255] },
      alternateRowStyles: { fillColor: BLUSH },
      ...opts,
    });
    y = lastY() + 16;
  };

  // 01 Executive overview
  pageHeader(1, 'Executive Overview');
  const t = view.totals;
  const p = view.prevTotals;
  const isMonth = view.range.kind === 'month';
  const change = (a: number | null | undefined, b: number | null | undefined, pts = false) => {
    if (a == null || b == null) return 'N/A';
    if (pts) { const d = (b - a) * 100; return Math.abs(d) < 0.05 ? 'No change' : `${d > 0 ? '+' : ''}${d.toFixed(1)} pts`; }
    const c = pctChange(a, b);
    return c == null ? 'N/A' : Math.abs(c) < 0.0005 ? 'No change' : `${c > 0 ? '+' : ''}${(c * 100).toFixed(c > -0.1 && c < 0.1 ? 1 : 0)}%`;
  };
  const rows: [string, string, string, string][] = [
    ['Impressions', fmtInt(t.impressions), fmtInt(p?.impressions), change(p?.impressions, t.impressions)],
    ['Views', fmtInt(t.views), fmtInt(p?.views), change(p?.views, t.views)],
    ['Engagement', fmtInt(t.interactions), fmtInt(p?.interactions), change(p?.interactions, t.interactions)],
    ['Post link clicks', 'N/A', 'N/A', 'N/A'],
    ['Engagement rate', fmtPct(t.engagementRate), fmtPct(p?.engagementRate), change(p?.engagementRate, t.engagementRate, true)],
    ['Net follower growth', fmtSigned(t.netFollows), fmtSigned(p?.netFollows), change(p?.netFollows, t.netFollows)],
    ['Shares', fmtInt(t.shares), fmtInt(p?.shares), change(p?.shares, t.shares)],
    ['Published posts', fmtInt(view.published), fmtInt(view.prevPublished), change(view.prevPublished, view.published)],
  ];
  table(isMonth ? ['Metric', view.range.label, view.prevRange?.label ?? 'Previous month', 'From previous month'] : ['Metric', 'Full period'],
    isMonth ? rows : rows.map((r) => [r[0], r[1]]), {
      didParseCell: (d: CellHookData) => {
        if (d.section !== 'body' || d.column.index !== 3) return;
        const s = String(d.cell.raw);
        d.cell.styles.textColor = s.startsWith('+') ? [4, 120, 87] : s.startsWith('-') ? [190, 18, 60] : [148, 163, 184];
        d.cell.styles.fontStyle = 'bold';
      },
    });
  sub('Summary');
  para(whatWeDid(view));
  for (const f of findings(view).slice(0, 3)) para(`- ${f.text}`);
  para('Post link clicks are not included in these Facebook exports. Notes are generated by fixed rules from the numbers, not by AI.', 7.5, [148, 163, 184]);

  // 02 Content & audience
  doc.addPage();
  pageHeader(2, 'Content & Audience Performance');
  sub('Content dedication by category');
  table(['Category', 'Posts', '% of content', 'Views', '% of views', 'Engagement', 'Shares', 'Avg retention', 'Avg views/post'],
    view.dedication.filter((c) => c.posts > 0).map((c) => [c.name, c.posts, fmtPct(c.shareOfPosts, 0), fmtInt(c.views), fmtPct(c.shareOfViews, 0), fmtInt(c.interactions), fmtInt(c.shares), c.avgRetention == null ? '-' : fmtPct(c.avgRetention, 0), fmtInt(c.avgViews)]));
  sub('Formats');
  table(['Format', 'Posts', 'Median views', 'Engagement rate', 'Views'],
    view.formats.map((f) => [f.format, f.posts, fmtInt(f.medianViews), fmtPct(f.engagementRate), fmtInt(f.views)]));
  sub('Post types');
  table(['Post type', 'Posts', 'Avg views', 'Engagement %', 'Follows', 'Earnings'],
    view.postTypes.map((x) => [x.label, x.posts, fmtInt(x.avgViews), fmtPct(x.engagementRate), fmtSigned(x.netFollows), fmtMoney(x.earnings)]));
  sub('Visibility, follower growth and engagement');
  para(`${fmtInt(t.views)} views and ${fmtInt(t.impressions)} impressions. Net follower growth ${fmtSigned(t.netFollows)}. Engagement rate ${fmtPct(t.engagementRate)} (${fmtInt(t.interactions)} reactions, comments and shares).`);

  // 03 Top & bottom
  doc.addPage();
  pageHeader(3, 'Top & Bottom Performing Content');
  const ranked = [...view.posts].filter((x) => x.views != null).sort((a, b) => b.views! - a.views!);
  const n = view.listSize;
  const top = ranked.slice(0, n);
  const bottom = ranked.length > n ? ranked.slice(-Math.min(n, ranked.length - n)).reverse() : [];
  const postTable = (label: string, list: Post[], side: 'top' | 'bottom') => {
    if (!list.length) return;
    sub(`${label} by views`);
    const imgs = list.map((x) => meta.get(x.id)?.image);
    const hasImg = imgs.some((s) => s?.startsWith('data:image'));
    table([...(hasImg ? [''] : []), 'Post', 'Category', 'Views', 'Eng.', 'Shares', 'Watched', 'Why / next'],
      list.map((x) => {
        const e = explainPost(x, view, side);
        return [
          ...(hasImg ? [''] : []),
          `${shortTitle(x.title, 60)}\n${formatShortDate(x.publishDate)} - ${x.type}${x.durationSec ? ` - ${x.durationSec}s` : ''}`,
          view.category(x), fmtInt(x.views), fmtInt(x.interactions), fmtInt(x.shares),
          x.pctWatched == null ? '-' : fmtPct(x.pctWatched, 0),
          `${e.why}\nNext: ${e.rec}`,
        ];
      }), {
        styles: { fontSize: 7, cellPadding: 3, textColor: SLATE, minCellHeight: hasImg ? 40 : 0 },
        columnStyles: hasImg ? { 0: { cellWidth: 42 }, 1: { cellWidth: 120 }, 7: { cellWidth: 170 } } : { 0: { cellWidth: 130 }, 6: { cellWidth: 180 } },
        didDrawCell: (d: CellHookData) => {
          if (!hasImg || d.section !== 'body' || d.column.index !== 0) return;
          const src = imgs[d.row.index];
          if (src?.startsWith('data:image')) {
            try { doc.addImage(src, 'JPEG', d.cell.x + 3, d.cell.y + 3, 36, 36); } catch { /* skip unreadable image */ }
          }
        },
      });
  };
  postTable(`Top ${top.length}`, top, 'top');
  postTable(`Bottom ${bottom.length}`, bottom, 'bottom');

  // 04 Retention & spikes
  doc.addPage();
  pageHeader(4, 'Video Retention & Performance Spikes');
  const r = view.retention;
  sub('Watch time');
  para(`${r.videos.length} videos. Average length ${fmtSec(r.avgLength)}, average watch time ${fmtSec(r.avgWatch)}, average ${r.avgPct == null ? '-' : fmtPct(r.avgPct, 0)} watched (can exceed 100% with replays; not a completion rate). ${fmtInt(r.watchHours)} total watch hours. Opening retention, drop-off points and end retention need Meta's Video retention export.`);
  table(['Category', 'Target to test', 'Videos', 'Avg length', 'Avg watch', 'Avg % watched', 'vs target'],
    CATEGORIES.map((c) => {
      const s = r.byCategory.find((b) => b.name === c.name);
      return [c.name, c.targetLabel, s?.videos ?? 0, s ? fmtSec(s.avgLength) : '-', s ? fmtSec(s.avgWatch) : '-', s ? fmtPct(s.avgPct, 0) : '-', s ? (s.status === 'longer' ? 'Longer: trim' : s.status === 'within' ? 'Within' : 'Shorter') : '-'];
    }));
  const byId = new Map(report.posts.map((x) => [x.id, x]));
  const spikeRows = SPIKE_METRICS.flatMap((m) => view.spikes[m.key].map((s) => {
    const first = s.postIds[0] ? byId.get(s.postIds[0]) : undefined;
    return [
      `${m.label} #${s.n}`,
      s.start === s.end ? formatShortDate(s.start) : `${formatShortDate(s.start)} - ${formatShortDate(s.end)}`,
      `${fmtInt(s.peakValue)} (${s.ratio.toFixed(1)}x)`,
      first ? `${shortTitle(first.title, 55)} (${view.category(first)})` : 'No post in the 3 days before',
      first ? categoryByName.get(view.category(first))!.idea.adapt : '-',
    ];
  }));
  sub('Performance spikes');
  if (spikeRows.length) {
    table(['Spike', 'When', 'Peak', 'Published just before', 'Replication idea'], spikeRows, { columnStyles: { 3: { cellWidth: 150 }, 4: { cellWidth: 160 } } });
    para('Posts listed were published just before each spike. Lifetime post totals show timing only and cannot prove which post caused it.', 7.5, [148, 163, 184]);
  } else {
    para('No big spikes in views, engagement or follower growth in this period.');
  }

  // 05 Strategy
  doc.addPage();
  pageHeader(5, 'Strategy & Looking Ahead');
  sub('What did we do?');
  para(whatWeDid(view));
  sub('What worked?');
  for (const f of findings(view)) para(`- ${f.text}`);
  sub('Why did it work, and what should we do next?');
  const opps = opportunities(view);
  if (opps.length) {
    table(['Opportunity', 'What worked / why', 'Adapt it', 'Hook', 'Format', 'Duration'],
      opps.map((o) => [`${o.title}\n(${o.category})`, `${o.whatWorked} ${o.why}`, o.adapt, o.hook, o.format, o.duration]),
      { styles: { fontSize: 7, cellPadding: 3, textColor: SLATE }, columnStyles: { 1: { cellWidth: 150 }, 2: { cellWidth: 110 } } });
  }
  // Research covers the month being reported and the one before it.
  const from = view.prevRange?.start ?? view.range.start;
  const trends = research.filter((e) => e.date >= from && e.date <= view.range.end && e.priority !== 'Low').slice(0, 5);
  if (trends.length) {
    sub('Relevant trends');
    table(['Date', 'Area', 'What is working', 'Idea', 'Priority'], trends.map((e) => [formatShortDate(e.date), e.area, e.working, e.idea, e.priority]));
  }
  footer();
  return doc;
}

async function logoDataUrl(): Promise<string | undefined> {
  try {
    const blob = await (await fetch(`${import.meta.env.BASE_URL}logo.png`)).blob();
    return await new Promise((res) => {
      const r = new FileReader();
      r.onload = () => res(r.result as string);
      r.onerror = () => res(undefined);
      r.readAsDataURL(blob);
    });
  } catch {
    return undefined;
  }
}

export async function downloadPdf(report: Report, view: View, meta: MetaMap) {
  const { db } = await import('./db');
  const [research, logo] = await Promise.all([db.research.toArray(), logoDataUrl()]);
  const name = `${report.pageName.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}_${view.range.key}_report.pdf`;
  buildPdf({ report, view, meta, research, logo }).save(name);
}
