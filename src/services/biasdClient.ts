import type {
  ApiErrorEnvelope,
  ApiListEnvelope,
  BlindSpotCandidate,
  EndpointTelemetry,
  FramingTopicRow,
  FramingTrendRow,
  OutletBasic,
  OutletDirectoryEntry,
  OutletRatingHistoryRow,
  OutletStatRow,
  OutletWithBias,
  RateLimitInfo,
  RecentArticle,
  StoryDetail,
  StorySummary,
} from '../types/biasd';

const DEFAULT_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api/biasd';
const DEFAULT_TIMEOUT_MS = 15_000;
const CLIENT_CACHE_TTL_MS = 60_000;

interface CacheRecord<T> {
  data: T;
  timestamp: number;
  withheldRowCount: number | null;
  rateLimit: RateLimitInfo;
}

export class BiasdApiError extends Error {
  status: number;
  code: string;
  requestId?: string;

  constructor(message: string, status: number, code = 'api_error', requestId?: string) {
    super(message);
    this.name = 'BiasdApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

export interface StoryQueryParams {
  limit?: number;
  offset?: number;
  is_multi_outlet?: boolean;
  category?: string;
  outlet?: string;
  sort?: 'recent' | 'outlet_count';
}

export interface ArticleQueryParams {
  outlet?: string;
  limit?: number;
  offset?: number;
}

export interface RatingHistoryQueryParams {
  outlet?: string;
  limit?: number;
  offset?: number;
}

export interface FramingTrendQueryParams {
  since_day?: number;
  topic?: string;
  outlet?: string;
  limit?: number;
  offset?: number;
}

export interface BlindSpotQueryParams {
  limit?: number;
  offset?: number;
}

function buildQuery(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      sp.set(k, String(v));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

function parseIntOrNull(val: string | null): number | null {
  if (val === null || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

export class BiasdApiClient {
  private baseUrl: string;
  private cache = new Map<string, CacheRecord<unknown>>();
  private telemetry = new Map<string, EndpointTelemetry>();
  private listeners = new Set<() => void>();
  private lastSyncAt: string | null = null;
  private latestRateLimit: RateLimitInfo = {
    limit: null,
    remaining: null,
    resetSeconds: null,
    resetAtIso: null,
  };

  constructor(baseUrl = DEFAULT_BASE_URL) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public getLastSyncAt(): string | null {
    return this.lastSyncAt;
  }

  public getLatestRateLimit(): RateLimitInfo {
    return this.latestRateLimit;
  }

  public getTelemetrySnapshot(): EndpointTelemetry[] {
    return Array.from(this.telemetry.values()).sort((a, b) => a.endpoint.localeCompare(b.endpoint));
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  public clearCache(): void {
    this.cache.clear();
  }

  private updateTelemetry(
    endpointKey: string,
    url: string,
    partial: Partial<EndpointTelemetry>
  ): void {
    const prev: EndpointTelemetry = this.telemetry.get(endpointKey) || {
      endpoint: endpointKey,
      lastUrl: url,
      status: 'idle',
      lastHttpCode: null,
      lastSuccessAt: null,
      lastAttemptAt: null,
      lastDurationMs: null,
      failureCount: 0,
      lastError: null,
      withheldRowCount: null,
      cacheHit: false,
      rateLimit: { limit: null, remaining: null, resetSeconds: null, resetAtIso: null },
    };

    const next: EndpointTelemetry = {
      ...prev,
      ...partial,
      lastUrl: url,
    };
    this.telemetry.set(endpointKey, next);
    this.notify();
  }

  private async request<T>(
    endpointKey: string,
    path: string,
    options?: { bypassCache?: boolean; ttlMs?: number }
  ): Promise<{ data: T; withheldRowCount: number | null; rateLimit: RateLimitInfo }> {
    const url = `${this.baseUrl}${path}`;
    const ttlMs = options?.ttlMs ?? CLIENT_CACHE_TTL_MS;

    if (!options?.bypassCache) {
      const cached = this.cache.get(url) as CacheRecord<T> | undefined;
      if (cached && Date.now() - cached.timestamp < ttlMs) {
        this.updateTelemetry(endpointKey, url, {
          status: 'healthy',
          cacheHit: true,
        });
        return {
          data: cached.data,
          withheldRowCount: cached.withheldRowCount,
          rateLimit: cached.rateLimit,
        };
      }
    }

    const startedAt = performance.now();
    const attemptIso = new Date().toISOString();
    const maxRetries = 2;
    let attempt = 0;

    while (true) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

      try {
        const res = await fetch(url, {
          method: 'GET',
          headers: options?.bypassCache ? { 'x-bypass-cache': '1' } : undefined,
          signal: controller.signal,
        });
        clearTimeout(timeout);

        const rateLimit: RateLimitInfo = {
          limit: parseIntOrNull(res.headers.get('ratelimit-limit') || res.headers.get('x-ratelimit-limit')),
          remaining: parseIntOrNull(res.headers.get('ratelimit-remaining') || res.headers.get('x-ratelimit-remaining')),
          resetSeconds: parseIntOrNull(res.headers.get('ratelimit-reset')),
          resetAtIso: res.headers.get('x-ratelimit-reset'),
        };
        if (rateLimit.limit !== null) {
          this.latestRateLimit = rateLimit;
        }
        const withheldRowCount = parseIntOrNull(res.headers.get('x-corpus-withheld-row-count'));

        if (res.status === 429 && attempt < maxRetries) {
          const retryAfter = parseIntOrNull(res.headers.get('retry-after'));
          const waitMs = retryAfter ? Math.min(retryAfter * 1000, 10_000) : Math.min(1000 * 2 ** attempt, 8000);
          await new Promise((resolve) => setTimeout(resolve, waitMs));
          attempt += 1;
          continue;
        }

        const durationMs = Math.round(performance.now() - startedAt);
        const rawText = await res.text();
        let parsed: unknown;
        try {
          parsed = rawText ? JSON.parse(rawText) : {};
        } catch {
          throw new BiasdApiError(`Invalid JSON response (${res.status})`, res.status, 'invalid_json');
        }

        if (!res.ok) {
          const errEnv = parsed as Partial<ApiErrorEnvelope>;
          const msg = errEnv?.error?.message || `HTTP ${res.status}`;
          const code = errEnv?.error?.code || 'http_error';
          const prevFailures = this.telemetry.get(endpointKey)?.failureCount || 0;
          this.updateTelemetry(endpointKey, url, {
            status: res.status === 404 ? 'degraded' : 'error',
            lastHttpCode: res.status,
            lastAttemptAt: attemptIso,
            lastDurationMs: durationMs,
            failureCount: prevFailures + 1,
            lastError: `${code}: ${msg}`,
            withheldRowCount,
            cacheHit: false,
            rateLimit,
          });
          throw new BiasdApiError(msg, res.status, code, errEnv?.error?.request_id);
        }

        const nowIso = new Date().toISOString();
        this.lastSyncAt = nowIso;
        this.cache.set(url, {
          data: parsed,
          timestamp: Date.now(),
          withheldRowCount,
          rateLimit,
        });

        this.updateTelemetry(endpointKey, url, {
          status: 'healthy',
          lastHttpCode: res.status,
          lastSuccessAt: nowIso,
          lastAttemptAt: attemptIso,
          lastDurationMs: durationMs,
          lastError: null,
          withheldRowCount,
          cacheHit: false,
          rateLimit,
        });

        return {
          data: parsed as T,
          withheldRowCount,
          rateLimit,
        };
      } catch (err) {
        clearTimeout(timeout);
        if (err instanceof BiasdApiError) {
          throw err;
        }
        if (attempt < maxRetries && err instanceof Error && err.name !== 'AbortError') {
          await new Promise((resolve) => setTimeout(resolve, 600 * 2 ** attempt));
          attempt += 1;
          continue;
        }
        const durationMs = Math.round(performance.now() - startedAt);
        const message = err instanceof Error && err.name === 'AbortError'
          ? 'Request timed out after 15 seconds'
          : err instanceof Error
          ? err.message
          : 'Network request failed';
        const prevFailures = this.telemetry.get(endpointKey)?.failureCount || 0;
        this.updateTelemetry(endpointKey, url, {
          status: 'error',
          lastHttpCode: null,
          lastAttemptAt: attemptIso,
          lastDurationMs: durationMs,
          failureCount: prevFailures + 1,
          lastError: message,
          cacheHit: false,
        });
        throw new BiasdApiError(message, 0, 'network_error');
      }
    }
  }

  public async getRecentStories(params: StoryQueryParams = {}, bypassCache = false) {
    const qs = buildQuery({
      limit: params.limit ?? 20,
      offset: params.offset ?? 0,
      is_multi_outlet: params.is_multi_outlet,
      category: params.category,
      outlet: params.outlet,
      sort: params.sort,
    });
    return this.request<ApiListEnvelope<StorySummary>>('/v1/story/recent', `/v1/story/recent${qs}`, {
      bypassCache,
    });
  }

  public async getStoryDetail(storyId: string, bypassCache = false) {
    const cleanId = encodeURIComponent(storyId.trim());
    return this.request<StoryDetail>('/v1/story/{story_id}', `/v1/story/${cleanId}`, {
      bypassCache,
      ttlMs: 120_000,
    });
  }

  public async getRecentArticles(params: ArticleQueryParams = {}, bypassCache = false) {
    const qs = buildQuery({
      outlet: params.outlet,
      limit: params.limit ?? 30,
      offset: params.offset,
    });
    return this.request<ApiListEnvelope<RecentArticle>>('/v1/article/recent', `/v1/article/recent${qs}`, {
      bypassCache,
    });
  }

  public async getOutletsBasic(bypassCache = false) {
    return this.request<ApiListEnvelope<OutletBasic>>('/v1/outlet', '/v1/outlet', {
      bypassCache,
      ttlMs: 300_000,
    });
  }

  public async getOutletsWithBias(bypassCache = false) {
    return this.request<ApiListEnvelope<OutletWithBias>>(
      '/v1/outlet?include=bias_data',
      '/v1/outlet?include=bias_data',
      {
        bypassCache,
        ttlMs: 300_000,
      }
    );
  }

  public async getOutletStats(bypassCache = false) {
    return this.request<ApiListEnvelope<OutletStatRow>>('/v1/stat', '/v1/stat', {
      bypassCache,
      ttlMs: 180_000,
    });
  }

  public async getOutletDirectory(bypassCache = false): Promise<{
    outlets: OutletDirectoryEntry[];
    statsMeta: { generatedAt: string; methodologyVersion: string };
    withheldRowCount: number | null;
  }> {
    const [basicRes, biasRes, statRes] = await Promise.all([
      this.getOutletsBasic(bypassCache),
      this.getOutletsWithBias(bypassCache),
      this.getOutletStats(bypassCache),
    ]);

    const statMap = new Map<string, OutletStatRow>();
    for (const s of statRes.data.row || []) {
      statMap.set(s.outlet_code, s);
    }

    const biasMap = new Map<string, OutletWithBias>();
    for (const b of biasRes.data.row || []) {
      biasMap.set(b.outlet_code, b);
    }

    const merged: OutletDirectoryEntry[] = (basicRes.data.row || []).map((basic) => {
      const withBias = biasMap.get(basic.outlet_code);
      return {
        outlet_code: basic.outlet_code,
        outlet_id: withBias?.outlet_id,
        name: basic.name,
        url: basic.url,
        is_active: basic.is_active,
        bias_data: withBias?.bias_data ?? null,
        stat: statMap.get(basic.outlet_code),
      };
    });

    // Include any outlets that might only appear in biasRes
    for (const b of biasRes.data.row || []) {
      if (!merged.some((m) => m.outlet_code === b.outlet_code)) {
        merged.push({
          outlet_code: b.outlet_code,
          outlet_id: b.outlet_id,
          name: b.name,
          url: b.url,
          is_active: b.is_active ?? true,
          bias_data: b.bias_data ?? null,
          stat: statMap.get(b.outlet_code),
        });
      }
    }

    const withheldValues = [
      basicRes.withheldRowCount,
      biasRes.withheldRowCount,
      statRes.withheldRowCount,
    ].filter((v): v is number => v !== null);

    return {
      outlets: merged.sort((a, b) => a.name.localeCompare(b.name)),
      statsMeta: {
        generatedAt: statRes.data.generated_at || basicRes.data.generated_at,
        methodologyVersion: statRes.data.methodology_version || basicRes.data.methodology_version,
      },
      withheldRowCount: withheldValues.length ? Math.max(...withheldValues) : null,
    };
  }

  public async getOutletRatingHistory(params: RatingHistoryQueryParams = {}, bypassCache = false) {
    const qs = buildQuery({
      outlet: params.outlet,
      limit: params.limit ?? 50,
      offset: params.offset ?? 0,
    });
    return this.request<ApiListEnvelope<OutletRatingHistoryRow>>(
      '/v1/outlet/rating-history',
      `/v1/outlet/rating-history${qs}`,
      { bypassCache, ttlMs: 300_000 }
    );
  }

  public async getFramingTopics(bypassCache = false) {
    return this.request<ApiListEnvelope<FramingTopicRow>>('/v1/framing/topic', '/v1/framing/topic', {
      bypassCache,
      ttlMs: 300_000,
    });
  }

  public async getFramingTrends(params: FramingTrendQueryParams = {}, bypassCache = false) {
    const qs = buildQuery({
      since_day: params.since_day,
      topic: params.topic,
      outlet: params.outlet,
      limit: params.limit ?? 200,
      offset: params.offset ?? 0,
    });
    return this.request<ApiListEnvelope<FramingTrendRow>>(
      '/v1/framing/trend',
      `/v1/framing/trend${qs}`,
      { bypassCache, ttlMs: 180_000 }
    );
  }

  public async getBlindSpots(params: BlindSpotQueryParams = {}, bypassCache = false) {
    const qs = buildQuery({
      limit: params.limit ?? 50,
      offset: params.offset ?? 0,
    });
    return this.request<ApiListEnvelope<BlindSpotCandidate>>(
      '/v1/blind-spot',
      `/v1/blind-spot${qs}`,
      { bypassCache }
    );
  }
}

export const biasdClient = new BiasdApiClient();
