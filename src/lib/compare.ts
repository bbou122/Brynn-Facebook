import type { Report, Totals } from './types';
import { pctChange } from './stats';

export const OVERVIEW_METRICS: { key: keyof Totals; label: string; kind: 'int' | 'money' | 'pct' }[] = [
  { key: 'impressions', label: 'Impressions', kind: 'int' },
  { key: 'views', label: 'Views', kind: 'int' },
  { key: 'viewers', label: 'Viewers (daily sum)', kind: 'int' },
  { key: 'interactions', label: 'Interactions', kind: 'int' },
  { key: 'netFollows', label: 'Net follows', kind: 'int' },
  { key: 'earnings', label: 'Earnings', kind: 'money' },
  { key: 'engagementRate', label: 'Engagement rate', kind: 'pct' },
];

export interface MetricDelta {
  key: keyof Totals;
  label: string;
  kind: 'int' | 'money' | 'pct';
  a: number | null;
  b: number | null;
  change: number | null;
  aPerDay: number | null;
  bPerDay: number | null;
  perDayChange: number | null;
}

export function compareTotals(a: Report, b: Report): MetricDelta[] {
  return OVERVIEW_METRICS.map(({ key, label, kind }) => {
    const av = a.totals[key];
    const bv = b.totals[key];
    const ap = kind === 'pct' ? av : a.perDay[key];
    const bp = kind === 'pct' ? bv : b.perDay[key];
    return {
      key, label, kind,
      a: av, b: bv,
      change: kind === 'pct' ? (av != null && bv != null ? bv - av : null) : pctChange(av, bv),
      aPerDay: ap, bPerDay: bp,
      perDayChange: kind === 'pct' ? null : pctChange(ap, bp),
    };
  });
}

export interface TypeMixRow {
  type: string;
  aShare: number;
  bShare: number;
  aViewsShare: number;
  bViewsShare: number;
  aMedian: number | null;
  bMedian: number | null;
}

export function compareTypeMix(a: Report, b: Report): TypeMixRow[] {
  const types = new Set([...a.insights.byType, ...b.insights.byType].map((t) => t.type));
  return [...types].map((type) => {
    const x = a.insights.byType.find((t) => t.type === type);
    const y = b.insights.byType.find((t) => t.type === type);
    return {
      type,
      aShare: x?.shareOfPosts ?? 0,
      bShare: y?.shareOfPosts ?? 0,
      aViewsShare: x?.shareOfViews ?? 0,
      bViewsShare: y?.shareOfViews ?? 0,
      aMedian: x?.medianViews ?? null,
      bMedian: y?.medianViews ?? null,
    };
  });
}
