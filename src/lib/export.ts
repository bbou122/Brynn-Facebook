import Papa from 'papaparse';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Report } from './types';
import { formatDate, formatShortDate } from './dates';
import { fmtDist, fmtInt, fmtMoney, fmtPct, fmtSigned } from './format';
import { shortTitle, typePlural } from './insights';
import { OVERVIEW_METRICS } from './compare';
import { SPIKE_RULE } from './metrics';
import { download } from './download';

const slug = (r: Report) => `${r.pageName.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}_${r.period.start}_${r.period.end}`;

export function dailyCsv(r: Report): string {
  return Papa.unparse(
    r.daily.map((d) => ({
      date: d.date,
      impressions: d.impressions ?? '',
      views: d.views ?? '',
      viewers: d.viewers ?? '',
      interactions: d.interactions ?? '',
      reactions: d.reactions ?? '',
      shares: d.shares ?? '',
      comments: d.comments ?? '',
      net_follows: d.netFollows ?? '',
      earnings_usd: d.earnings ?? '',
      engagement_rate: d.impressions && d.interactions != null ? (d.interactions / d.impressions).toFixed(4) : '',
    })),
  );
}

export function postsCsv(r: Report): string {
  return Papa.unparse(
    r.posts.map((p) => ({
      post_id: p.id,
      page: p.pageName,
      own_page: p.isOwn ? 'yes' : 'no (tagged you)',
      type: p.type,
      publish_time: p.publishTime.replace('T', ' '),
      title: p.title.replace(/\s+/g, ' '),
      duration_sec: p.durationSec ?? '',
      avg_seconds_viewed: p.avgSecondsViewed ?? '',
      distribution: p.distribution ?? '',
      impressions: p.impressions ?? '',
      views: p.views ?? '',
      viewers: p.viewers ?? '',
      interactions: p.interactions ?? '',
      reactions: p.reactions ?? '',
      comments: p.comments ?? '',
      shares: p.shares ?? '',
      saves: p.saves ?? '',
      net_follows: p.netFollows ?? '',
      earnings_usd: p.earnings ?? '',
      engagement_rate: p.engagementRate != null ? p.engagementRate.toFixed(4) : '',
      permalink: p.permalink,
    })),
  );
}

export function downloadDailyCsv(r: Report) {
  download(`${slug(r)}_daily.csv`, dailyCsv(r), 'text/csv;charset=utf-8');
}

export function downloadPostsCsv(r: Report) {
  download(`${slug(r)}_posts.csv`, postsCsv(r), 'text/csv;charset=utf-8');
}

/** jsPDF's built-in fonts are Latin-1 only: strip emoji and other characters it cannot draw. */
const latin = (s: string) =>
  s.replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/…/g, '...').replace(/→/g, '->')
    .replace(/[^\x20-\x7E -ÿ]/g, '').replace(/\s+/g, ' ').trim();

/** Build the PDF report document (kept separate from saving so it can be tested). */
export function buildPdf(r: Report): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const margin = 40;
  let y = margin;
  const width = doc.internal.pageSize.getWidth() - margin * 2;
  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  const heading = (t: string) => {
    if (y > 680) { doc.addPage(); y = margin; }
    doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(30, 41, 59).text(t, margin, y);
    y += 16;
  };
  const para = (t: string, size = 9) => {
    doc.setFont('helvetica', 'normal').setFontSize(size).setTextColor(71, 85, 105);
    const lines = doc.splitTextToSize(latin(t), width);
    if (y + lines.length * (size + 3) > 760) { doc.addPage(); y = margin; }
    doc.text(lines, margin, y);
    y += lines.length * (size + 3) + 4;
  };
  const table = (head: string[], body: (string | number)[][]) => {
    autoTable(doc, {
      startY: y + 4,
      head: [head],
      body: body.map((row) => row.map((c) => latin(String(c)))),
      margin: { left: margin, right: margin },
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [79, 70, 229] },
    });
    y = lastY() + 22;
  };

  doc.setFont('helvetica', 'bold').setFontSize(18).setTextColor(15, 23, 42).text(latin(`${r.pageName}: Page report`), margin, y);
  y += 18;
  para(`${formatDate(r.period.start)} – ${formatDate(r.period.end)} (${r.period.days} days). Generated ${formatDate(new Date().toISOString().slice(0, 10))}.`, 10);
  y += 6;

  heading('Overview');
  table(
    ['Metric', 'Total', 'Per day'],
    OVERVIEW_METRICS.map((m) => {
      const fmt = m.kind === 'money' ? fmtMoney : m.kind === 'pct' ? (n: number | null) => fmtPct(n) : fmtInt;
      return [m.label, fmt(r.totals[m.key]), m.kind === 'pct' ? '' : m.kind === 'money' ? fmtMoney(r.perDay[m.key]) : fmtInt(r.perDay[m.key])];
    }),
  );

  heading('Summary (rule-based, not AI)');
  for (const [label, notes] of [['What worked', r.summary.worked], ["What didn't", r.summary.didnt], ['What to try next', r.summary.tryNext]] as const) {
    if (!notes.length) continue;
    doc.setFont('helvetica', 'bold').setFontSize(10).setTextColor(30, 41, 59).text(label, margin, y + 6);
    y += 18;
    for (const n of notes) para(`• ${n.text}`);
  }
  y += 6;

  const byId = new Map(r.posts.map((p) => [p.id, p]));
  if (r.events.length) {
    heading('Spikes and dips in daily views');
    table(
      ['When', 'Kind', 'Peak views', 'vs normal', 'Posts just before'],
      r.events.map((e) => [
        e.start === e.end ? formatShortDate(e.start) : `${formatShortDate(e.start)} – ${formatShortDate(e.end)}`,
        e.kind,
        fmtInt(e.peakValue),
        `${e.ratio.toFixed(1)}x`,
        e.postIds.slice(0, 2).map((id) => shortTitle(byId.get(id)?.title ?? '', 40)).join('; ') || '–',
      ]),
    );
    para(SPIKE_RULE, 7.5);
  }

  heading('Post types (your posts, lifetime totals)');
  table(
    ['Type', 'Posts', 'Views', 'Median views', 'Engagement', 'Share of views'],
    r.insights.byType.map((t) => [typePlural(t.type), t.count, fmtInt(t.views), fmtInt(t.medianViews), fmtPct(t.engagementRate), fmtPct(t.shareOfViews, 0)]),
  );

  heading('Top 10 posts by views');
  table(
    ['Published', 'Type', 'Title', 'Views', 'Eng.', 'Dist.', 'Follows'],
    r.posts.filter((p) => p.isOwn).sort((a, b) => (b.views ?? 0) - (a.views ?? 0)).slice(0, 10).map((p) => [
      formatShortDate(p.publishDate), p.type, shortTitle(p.title, 45), fmtInt(p.views), fmtPct(p.engagementRate), fmtDist(p.distribution), fmtSigned(p.netFollows),
    ]),
  );

  if (r.warnings.length) {
    heading('Data notes');
    for (const w of r.warnings) para(`• ${w}`);
  }
  para('Overview totals come from the Page Activity export (daily). Post figures are lifetime totals from the Content export and can include days after the period ends. Viewers is a sum of daily viewers, so the same person can be counted on several days.', 7.5);

  return doc;
}

export function downloadPdf(r: Report) {
  buildPdf(r).save(`${slug(r)}_report.pdf`);
}
