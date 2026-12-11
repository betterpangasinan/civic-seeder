export interface ApiListEnvelope<T> {
  row: T[];
  total_count: number | null;
  limit: number;
  offset: number;
  next_offset: number | null;
  generated_at: string;
  methodology_version: string;
  window_start?: string;
  window_end?: string;
  reason?: string;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    request_id?: string;
  };
}

export interface StorySummary {
  story_id: string;
  headline: string;
  article_count: number;
  outlet_count: number;
  first_seen_at: string;
  last_seen_at: string;
  outlet: string[];
  category_code: string | null;
  image_url: string | null;
  image_outlet_code: string | null;
  entity: string[];
  entity_label: string[];
  axis_topic_code: string | null;
}

export interface ArticleFramingMatch {
  term: string;
  count: number;
  topic: string;
  stance: string;
}

export interface StoryArticle {
  article_id: string;
  title: string;
  url: string;
  published_at: string;
  word_count: number | null;
  image_url: string | null;
  category_code: string | null;
  outlet_code: string;
  corpus_code: string;
  framing: ArticleFramingMatch[];
  body_excerpt: string | null;
}

export interface MissingOutletAudit {
  is_missing: boolean;
  outlet_code: string;
  roster_since: string;
  stance_bucket: string;
  is_bucket_peer_met: boolean;
  bucket_outlet_count: number;
  bucket_covered_count: number;
  is_bucket_under_half: boolean;
  is_catch_up_eligible: boolean;
  is_split_significant: boolean;
  bucket_coverage_share: number;
  is_cross_bucket_gap_met: boolean;
}

export interface StoryAudit {
  confidence: string;
  topic_code: string | null;
  is_political: boolean;
  is_blind_spot: boolean;
  covered_outlet: string[];
  missing_outlet: MissingOutletAudit[];
  excluded_outlet: unknown[];
  topic_match_count: number;
  unreachable_outlet: unknown[];
  topic_article_count: number;
  coverage_floor_count: number;
  is_coverage_floor_met: boolean;
  qualified_missing_count: number;
}

export interface StoryDetail {
  story_id: string;
  headline: string;
  article_count: number;
  outlet_count: number;
  first_seen_at: string;
  last_seen_at: string;
  summary: string | null;
  summary_model: string | null;
  summary_generated_at: string | null;
  outlet: string[];
  entity: string[];
  entity_label: string[];
  category_code: string | null;
  image_url: string | null;
  image_outlet_code: string | null;
  axis_topic_code: string | null;
  copy_reliance: unknown | null;
  article: StoryArticle[];
  audit: StoryAudit | null;
  dominant_topic: string | null;
  missing_from: unknown[];
}

export interface RecentArticle {
  article_id: string;
  title: string;
  url: string;
  published_at: string;
  fetched_at: string;
  word_count: number | null;
  outlet_code: string;
  story_id: string | null;
  corpus_code: string;
}

export interface OutletBasic {
  outlet_code: string;
  name: string;
  url: string;
  is_active: boolean;
}

export interface OutletBiasData {
  id: string;
  url: string;
  bias: {
    note?: string;
    issue?: Record<string, string>;
    confidence?: string;
    last_reviewed?: string;
    is_panel_rated?: boolean;
  };
  feed?: {
    rss?: string[];
    sitemap?: Array<{ url: string; article_url_pattern?: string }>;
    json_api?: string[];
  };
  name: string;
  type?: string[];
  language?: string[];
  scraping?: {
    note?: string;
  };
}

export interface OutletWithBias {
  outlet_id: string;
  outlet_code: string;
  name: string;
  url: string;
  bias_data: OutletBiasData | null;
  is_active?: boolean;
}

export interface OutletDirectoryEntry {
  outlet_code: string;
  outlet_id?: string;
  name: string;
  url: string;
  is_active: boolean;
  bias_data: OutletBiasData | null;
  stat?: OutletStatRow;
}

export interface OutletRatingHistoryRow {
  outlet_rating_history_id: string;
  outlet_id: string;
  issue_code: string;
  stance: string;
  confidence: string;
  rating_method: string;
  methodology_version: string;
  reviewed_on: string;
  ownership_snapshot?: {
    source?: string[];
    publisher?: string;
    ownership_type?: string;
    ultimate_owner?: string;
  };
  panel_composition?: {
    status?: string;
    seed_source?: string;
  };
  sample_article_id?: string[];
  rationale?: string;
  created_at: string;
  updated_at: string;
  outlet_code: string;
}

export interface OutletStatRow {
  outlet_code: string;
  corpus_code: string;
  article_count: number;
  body_count: number;
  score_count: number;
  story_count: number;
}

export interface FramingTopicRow {
  topic_code: string;
  stance: string;
  outlet_code: string;
  article_count: number;
  match_count: number;
}

export interface FramingTrendRow {
  week_start: string;
  topic_code: string;
  outlet_code: string;
  article_count: number;
  match_count: number;
}

export interface BlindSpotCandidate {
  story_id?: string;
  headline?: string;
  topic_code?: string | null;
  outlet?: string[];
  missing_from?: string[];
  first_seen_at?: string;
  last_seen_at?: string;
  audit?: StoryAudit;
  [key: string]: unknown;
}

export interface RateLimitInfo {
  limit: number | null;
  remaining: number | null;
  resetSeconds: number | null;
  resetAtIso: string | null;
}

export interface EndpointTelemetry {
  endpoint: string;
  lastUrl: string;
  status: 'healthy' | 'degraded' | 'error' | 'idle';
  lastHttpCode: number | null;
  lastSuccessAt: string | null;
  lastAttemptAt: string | null;
  lastDurationMs: number | null;
  failureCount: number;
  lastError: string | null;
  withheldRowCount: number | null;
  cacheHit: boolean;
  rateLimit: RateLimitInfo;
}

export interface ResearchCollection {
  id: string;
  name: string;
  description: string;
  createdAt: string;
}

export type ResearchStatus = 'exploring' | 'verifying' | 'drafting' | 'archived';

export interface BookmarkedStory {
  storyId: string;
  headline: string;
  categoryCode: string | null;
  outlets: string[];
  firstSeenAt: string;
  lastSeenAt: string;
  savedAt: string;
  collectionId: string | null;
  status: ResearchStatus;
}

export interface SavedOutlet {
  outletCode: string;
  name: string;
  url: string;
  savedAt: string;
  collectionId: string | null;
  note: string;
}

export interface ResearchNote {
  id: string;
  title: string;
  content: string;
  status: ResearchStatus;
  collectionId: string | null;
  storyId?: string;
  outletCode?: string;
  sourceLinks: Array<{ label: string; url: string }>;
  createdAt: string;
  updatedAt: string;
}
