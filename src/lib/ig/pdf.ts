import { jsPDF } from 'jspdf';
import autoTable, { type CellHookData } from 'jspdf-autotable';
import { IG_METRICS, igMetric } from './parse';
import { igMonths, type IgRates, type IgSeries, type IgView } from './model';
import { formatDate, formatShortDate } from '../dates';
import { fmtInt, fmtPct } from '../format';
import { pctChange } from '../stats';

const PURPLE: [number, number, number] = [98, 77, 162];
const PINK: [number, number, number] = [234, 8, 141];
const BLUSH: [number, number, number] = [252, 231, 243];
const SLATE: [number, number, number] = [51, 65, 85];

const latin = (s: string) =>
  s.replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/…/g, '...').replace(/→/g, '->').replace(/×/g, 'x').replace(/÷/g, '/')
    .replace(/[^\x20-\x7E -ÿ]/g, '').replace(/\s+/g, ' ').trim();

export interface IgPdfInput { series: IgSeries; view: IgView; logo?: string; account?: string }

const RATE_ROWS: { key: keyof IgRates; label: string; note: string }[] = [
  { key: 'engagement', label: 'Interactions per view', note: 'Interactions / views' },
  { key: 'followRate', label: 'Follow rate', note: 'Follows / profile visits' },
  { key: 'visitRate', label: 'Profile visit rate', note: 'Profile visits / accounts reached' },
  { key: 'clickRate', label: 'Link click rate', note: 'Link clicks / profile visits' },
];

export function buildIgPdf({ series, view, logo, account = "Jessie's HuckABucks" }: IgPdfInput): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 40;
  const width = W - M * 2;
  let y = M;
  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  const period = view.range.kind === 'month' ? view.range.label : `${formatDate(view.range.start)} - ${formatDate(view.range.end)}`;

  const header = (n: number, title: string) => {
    doc.setFillColor(...PINK).rect(0, 0, W, 4, 'F');
    if (logo) doc.addImage(logo, 'PNG', W - M - 96, 16, 96, 36.5);
    doc.setFont('helvetica', 'bold').setFontSize(9).setTextColor(...PINK).text(latin(`${account.toUpperCase()}  /  INSTAGRAM  /  ${period.toUpperCase()}`), M, 32);
    doc.setFontSize(20).setTextColor(...PURPLE).text(latin(`${String(n).padStart(2, '0')}  ${title}`), M, 62);
    y = 84;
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
    y = lastY() + 12;
  };
  const changeColor = (col: number) => (d: CellHookData) => {
    if (d.section !== 'body' || d.column.index !== col) return;
    const t = String(d.cell.raw);
    if (t.startsWith('+')) d.cell.styles.textColor = [4, 120, 87];
    else if (t.startsWith('-') && t !== '-') d.cell.styles.textColor = [190, 18, 60];
  };
  const signed = (v: number | null, pts = false) =>
    v == null ? 'N/A' : `${v > 0 ? '+' : v < 0 ? '-' : ''}${pts ? `${Math.abs(v * 100).toFixed(1)} pts` : `${Math.abs(v * 100).toFixed(Math.abs(v) < 0.1 ? 1 : 0)}%`}`;

  // 01 Overview
  header(1, 'Instagram Overview');
  para(view.range.prev ? `${period} compared with ${view.range.prev.label}.` : `${period}. Pick a month or a "last N days" window to compare with the period before.`);
  const t = view.totals;
  const p = view.prevTotals;
  table(['Metric', 'This period', 'Previous', 'Change', 'What it means'], [
    ...IG_METRICS.map((m) => [m.label, fmtInt(t[m.key]), p ? fmtInt(p[m.key]) : '-', p ? signed(pctChange(p[m.key], t[m.key])) : 'N/A', m.definition]),
    ...RATE_ROWS.map((r) => [r.label, fmtPct(view.rates[r.key], 1), view.prevRates ? fmtPct(view.prevRates[r.key], 1) : '-',
      view.prevRates && view.rates[r.key] != null && view.prevRates[r.key] != null ? signed(view.rates[r.key]! - view.prevRates[r.key]!, true) : 'N/A', r.note]),
  ], { didParseCell: changeColor(3), columnStyles: { 4: { cellWidth: 210 } } });

  sub('Growth funnel');
  const steps: [string, number | null][] = [['Views', t.views], ['Accounts reached', t.reach], ['Profile visits', t.visits], ['Follows', t.follows], ['Link clicks', t.linkClicks]];
  table(['Step', 'Total', 'Rate'], steps.map(([l, v], i) => [l, fmtInt(v), i === 0 ? '' :
    i === 1 ? `${fmtPct(view.rates.viewsPerAccount ? 1 / view.rates.viewsPerAccount : null, 0)} of views were unique accounts` :
    i === 2 ? `${fmtPct(view.rates.visitRate, 1)} of reached accounts visited` :
    i === 3 ? `${fmtPct(view.rates.followRate, 1)} of visits followed` : `${fmtPct(view.rates.clickRate, 1)} of visits clicked`]));
  if (series.coverage.reach.notTracked) para(`Reach ("Viewers") reads 0 until ${formatDate(series.coverage.reach.notTracked.end)} in the export, so it is treated as not tracked before then. Rates that use reach only count days with both numbers.`, 7.5, [148, 163, 184]);

  // 02 Trends
  doc.addPage();
  header(2, 'Month by Month & Spikes');
  sub('Month by month (all uploaded data)');
  const months = igMonths(series);
  table(['Month', 'Views', 'vs prior', 'Reach', 'Interactions', 'Follows', 'Profile visits', 'Link clicks', 'Follow rate'],
    months.map((r) => [`${r.label}${r.partial ? ' (partial)' : ''}`, fmtInt(r.totals.views), signed(r.viewsChange), fmtInt(r.totals.reach), fmtInt(r.totals.interactions), fmtInt(r.totals.follows), fmtInt(r.totals.visits), fmtInt(r.totals.linkClicks), fmtPct(r.rates.followRate, 1)]),
    { didParseCell: (d) => { changeColor(2)(d); if (d.section === 'body' && months[d.row.index]?.key === view.range.key) d.cell.styles.fontStyle = 'bold'; } });

  sub('Spikes in this period');
  const spikes = (['views', 'follows', 'visits'] as const).flatMap((k) => view.spikes[k].map((s) => ({ ...s, label: igMetric(k).label })));
  if (!spikes.length) para('No day in this period reached 3x the days around it.');
  else table(['Metric', '#', 'When', 'Peak', 'vs normal', 'Brought', 'Facebook posts that week'], spikes.map((s) => [
    s.label, s.n, s.start === s.end ? formatShortDate(s.start) : `${formatShortDate(s.start)} - ${formatShortDate(s.end)}`,
    fmtInt(s.peakValue), `${s.ratio >= 10 ? Math.round(s.ratio) : s.ratio.toFixed(1)}x`,
    `${fmtInt(s.brought.follows)} follows, ${fmtInt(s.brought.visits)} visits`,
    s.fbPosts.length ? s.fbPosts.map((x) => x.title.slice(0, 50)).join(' | ') : '-',
  ]), { columnStyles: { 6: { cellWidth: 160 } } });

  // 03 Findings
  doc.addPage();
  header(3, 'Findings & Next Steps');
  sub('What happened');
  for (const f of view.findings) para(`- ${f.text}`);
  if (view.cross?.overlap) {
    sub('Instagram vs Facebook');
    const c = view.cross;
    const share = c.igViews + c.fbViews ? c.igViews / (c.igViews + c.fbViews) : null;
    para(`${formatShortDate(c.overlap!.start)} - ${formatDate(c.overlap!.end)}: Instagram ${fmtInt(c.igViews)} views, Facebook ${fmtInt(c.fbViews)} views (Instagram ${fmtPct(share, 0)} of the total).${c.correlation != null ? ` Daily views on the two platforms correlate at ${c.correlation.toFixed(2)}.` : ''}`);
  }
  sub('What to do next');
  table(['Idea', 'Why', 'How'], view.ideas.map((i) => [i.title, i.why, i.action]), { columnStyles: { 0: { cellWidth: 120, fontStyle: 'bold' } } });
  para('Notes are generated by fixed rules from the numbers, not by AI. Instagram exports are account-level daily totals: they cannot show which post drove a day, so spikes are matched to Facebook posts from the same week when Facebook data is loaded.', 7.5, [148, 163, 184]);

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...PURPLE).text(latin(`${account} / Instagram report`), M, H - 20);
    doc.text(String(i), W - M, H - 20, { align: 'right' });
  }
  return doc;
}

export async function downloadIgPdf(series: IgSeries, view: IgView) {
  let logo: string | undefined;
  try {
    const blob = await (await fetch(`${import.meta.env.BASE_URL}logo.png`)).blob();
    logo = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(blob); });
  } catch { /* the PDF works without the logo */ }
  const doc = buildIgPdf({ series, view, logo });
  doc.save(`instagram-report_${view.range.key}.pdf`);
}
