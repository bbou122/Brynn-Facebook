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
  impressions: number | null;
  views: number | null;
  viewers: number | null;
  interactions: number | null;
  reactions: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  netFollows: number | null;
  /** Approximate earnings in USD (falls back to Content monetization). */
  earnings: number | null;
  /** false = a post by another Page that tagged you. Excluded from totals by default. */
  isOwn: boolean;
  engagementRate: number | null;
  /** Average seconds viewed ÷ length. Can exceed 1 with replays; not a completion rate. */
  pctWatched: number | null;
}

export type PeriodSource = 'filename' | 'data';

export interface Period {
  start: string;
  end: string;
  days: number;
  source: PeriodSource;
}

/** The saved, period-independent result of parsing one upload. Views are computed from it on demand. */
export interface Report {
  version: number;
  pageName: string;
  period: Period;
  daily: DailyRow[];
  missingDays: string[];
  posts: Post[];
  taggedPostCount: number;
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

export type PaidStatus = 'paid' | 'organic' | 'unknown';

/** What the user adds to a post by hand. Keyed by Post ID so it carries over between uploads. */
export interface PostMeta {
  postId: string;
  category?: string;
  paid?: PaidStatus;
  /** An image URL or a data: URL of a screenshot the user added. */
  image?: string;
}

export interface ResearchEntry {
  id?: number;
  date: string;
  area: string;
  sourceType: 'Official announcement' | 'Creator observation';
  source: string;
  link: string;
  working: string;
  relevance: string;
  idea: string;
  format: string;
  priority: 'High' | 'Medium' | 'Low';
}
