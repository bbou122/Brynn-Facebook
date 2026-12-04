/** A raw CSV record exactly as Papa Parse returns it (header -> cell text). */
export type RawRow = Record<string, string>;

/** One day of Page-level activity (File A). `null` = no data in the export. */
export interface DailyRow {
  date: string; // YYYY-MM-DD
  impressions: number | null;
  views: number | null;
  viewers: number | null;
  interactions: number | null;
  reactions: number | null;
  shares: number | null;
  comments: number | null;
  netFollows: number | null;
  earnings: number | null;
}

/** One post with lifetime totals (File B). */
export interface Post {
  id: string;
  pageId: string;
  pageName: string;
  title: string;
  type: string;
  publishTime: string; // YYYY-MM-DDTHH:mm (Page local time, as exported)
  publishDate: string; // YYYY-MM-DD
  permalink: string;
  durationSec: number | null;
  avgSecondsViewed: number | null;
  secondsViewed: number | null;
  distribution: number | null;
  impressions: number | null;
  views: number | null;
  viewers: number | null;
  interactions: number | null;
  reactions: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  netFollows: number | null;
  earnings: number | null;
  /** false = a post by another Page that tagged you. Excluded from totals by default. */
  isOwn: boolean;
  engagementRate: number | null;
}

export type PeriodSource = 'filename' | 'data';

export interface Period {
  start: string;
  end: string;
  days: number;
  source: PeriodSource;
}

export interface Totals {
  impressions: number;
  views: number;
  viewers: number;
  interactions: number;
  reactions: number;
  shares: number;
  comments: number;
  netFollows: number;
  earnings: number;
  engagementRate: number | null;
}

export interface WeeklyRow extends Omit<DailyRow, 'date'> {
  weekStart: string;
  daysWithData: number;
  partial: boolean;
}

export interface TrendEvent {
  kind: 'spike' | 'dip';
  metric: 'views';
  start: string;
  end: string;
  peakDate: string;
  peakValue: number;
  baseline: number;
  ratio: number;
  /** Own posts published from 3 days before the event start through its end, by views. */
  postIds: string[];
  note: string;
}

export interface TypeStat {
  type: string;
  count: number;
  views: number;
  impressions: number;
  interactions: number;
  netFollows: number;
  earnings: number;
  avgViews: number;
  medianViews: number;
  engagementRate: number | null;
  shareOfPosts: number;
  shareOfViews: number;
}

export interface SlotStat {
  key: number; // 0-6 (Sun-Sat) or 0-23
  label: string;
  count: number;
  avgViews: number;
  medianViews: number;
  engagementRate: number | null;
}

export interface DurationBucket {
  label: string;
  count: number;
  avgDuration: number;
  avgWatch: number;
  avgPctWatched: number;
  avgViews: number;
}

export interface Outlier {
  postId: string;
  views: number;
  timesMedian: number;
  shareOfViews: number;
}

export interface Insights {
  byType: TypeStat[];
  byWeekday: SlotStat[];
  byHour: SlotStat[];
  durationBuckets: DurationBucket[];
  durationWatchCorrelation: number | null;
  videoCount: number;
  outliers: Outlier[];
  topPostShareOfViews: number | null;
  medianPostViews: number;
}

export interface SummaryNote {
  text: string;
  rule: string;
}

export interface Summary {
  worked: SummaryNote[];
  didnt: SummaryNote[];
  tryNext: SummaryNote[];
}

export interface Report {
  version: number;
  pageName: string;
  period: Period;
  totals: Totals;
  perDay: Totals;
  daily: DailyRow[];
  missingDays: string[];
  weekly: WeeklyRow[];
  posts: Post[];
  ownPostTotals: Totals & { count: number };
  taggedPostCount: number;
  events: TrendEvent[];
  insights: Insights;
  summary: Summary;
  warnings: string[];
}

export interface Upload {
  id?: number;
  createdAt: string; // ISO timestamp
  fileNames: { daily: string; posts: string };
  rawDaily: RawRow[];
  rawPosts: RawRow[];
  report: Report;
}
