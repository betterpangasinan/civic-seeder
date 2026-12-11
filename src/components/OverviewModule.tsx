import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ExternalLink } from 'lucide-react';
import type {
  FramingTopicRow,
  FramingTrendRow,
  OutletDirectoryEntry,
  RateLimitInfo,
  RecentArticle,
  StorySummary,
} from '../types/biasd';
import { formatCodeLabel, formatNumber, formatUtcTimestamp } from '../utils/format';
import { DataAttributionFooter, ErrorNotice, LoadingRows } from './StateViews';

interface OverviewModuleProps {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  totalStoriesCount: number | null;
  multiOutletStoriesCount: number | null;
  outlets: OutletDirectoryEntry[];
  recentStories: StorySummary[];
  recentArticles: RecentArticle[];
  framingTopics: FramingTopicRow[];
  framingTrends: FramingTrendRow[];
  framingTrendWindow: { start?: string; end?: string; methodology?: string };
  storiesMeta: { generatedAt?: string; methodologyVersion?: string };
  withheldRowCount: number | null;
  lastSyncAt: string | null;
  rateLimit: RateLimitInfo;
  onSelectStory: (storyId: string) => void;
  onNavigateSection: (section: 'stories' | 'outlets' | 'framing' | 'monitor') => void;
}

export function OverviewModule({
  loading,
  error,
  onRetry,
  totalStoriesCount,
  multiOutletStoriesCount,
  outlets,
  recentStories,
  recentArticles,
  framingTopics,
  framingTrends,
  framingTrendWindow,
  storiesMeta,
  withheldRowCount,
  lastSyncAt,
  rateLimit,
  onSelectStory,
  onNavigateSection,
}: OverviewModuleProps) {
  const activeOutletCount = useMemo(
    () => outlets.filter((o) => o.is_active).length,
    [outlets]
  );

  const totalIndexedArticles = useMemo(() => {
    if (!outlets.length) return null;
    let sum = 0;
    let hasAny = false;
    for (const o of outlets) {
      if (o.stat?.article_count !== undefined) {
        sum += o.stat.article_count;
        hasAny = true;
      }
    }
    return hasAny ? sum : null;
  }, [outlets]);

  const distinctTopicsCount = useMemo(() => {
    if (!framingTopics.length) return null;
    return new Set(framingTopics.map((r) => r.topic_code)).size;
  }, [framingTopics]);

  const outletVolumeChartData = useMemo(() => {
    return outlets
      .filter((o) => o.stat && o.stat.article_count > 0)
      .sort((a, b) => (b.stat?.article_count ?? 0) - (a.stat?.article_count ?? 0))
      .slice(0, 12)
      .map((o) => ({
        name: o.name.length > 18 ? o.outlet_code : o.name,
        fullName: o.name,
        articles: o.stat?.article_count ?? 0,
        stories: o.stat?.story_count ?? 0,
      }));
  }, [outlets]);

  const coverageDistributionData = useMemo(() => {
    const buckets = new Map<string, number>([
      ['1 outlet', 0],
      ['2 outlets', 0],
      ['3–4 outlets', 0],
      ['5+ outlets', 0],
    ]);
    for (const s of recentStories) {
      if (s.outlet_count <= 1) buckets.set('1 outlet', (buckets.get('1 outlet') ?? 0) + 1);
      else if (s.outlet_count === 2) buckets.set('2 outlets', (buckets.get('2 outlets') ?? 0) + 1);
      else if (s.outlet_count <= 4) buckets.set('3–4 outlets', (buckets.get('3–4 outlets') ?? 0) + 1);
      else buckets.set('5+ outlets', (buckets.get('5+ outlets') ?? 0) + 1);
    }
    return Array.from(buckets.entries()).map(([bucket, count]) => ({ bucket, count }));
  }, [recentStories]);

  const activityByHourData = useMemo(() => {
    const map = new Map<string, { slot: string; stories: number; articles: number }>();
    for (const st of recentStories) {
      const d = new Date(st.last_seen_at);
      if (Number.isNaN(d.getTime())) continue;
      const key = d.toISOString().slice(0, 13) + ':00';
      const entry = map.get(key) || { slot: key.slice(5, 13) + 'h', stories: 0, articles: 0 };
      entry.stories += 1;
      map.set(key, entry);
    }
    for (const art of recentArticles) {
      const d = new Date(art.published_at);
      if (Number.isNaN(d.getTime())) continue;
      const key = d.toISOString().slice(0, 13) + ':00';
      const entry = map.get(key) || { slot: key.slice(5, 13) + 'h', stories: 0, articles: 0 };
      entry.articles += 1;
      map.set(key, entry);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-16)
      .map(([, val]) => val);
  }, [recentStories, recentArticles]);

  const weeklyFramingTrendData = useMemo(() => {
    const map = new Map<string, { week: string; matches: number; articles: number }>();
    for (const row of framingTrends) {
      const entry = map.get(row.week_start) || { week: row.week_start, matches: 0, articles: 0 };
      entry.matches += row.match_count;
      entry.articles += row.article_count;
      map.set(row.week_start, entry);
    }
    return Array.from(map.values()).sort((a, b) => a.week.localeCompare(b.week));
  }, [framingTrends]);

  if (loading && outlets.length === 0 && recentStories.length === 0) {
    return <LoadingRows rows={6} />;
  }

  return (
    <div className="space-y-6">
      {error && <ErrorNotice message={error} onRetry={onRetry} />}

      {/* Summary metrics grid */}
      <section aria-label="Corpus overview metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Story Clusters
            </div>
            <div className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {formatNumber(totalStoriesCount)}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {multiOutletStoriesCount !== null
                ? `${formatNumber(multiOutletStoriesCount)} multi-outlet clusters`
                : 'From /v1/story/recent'}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Active Outlets Monitored
            </div>
            <div className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {outlets.length > 0 ? formatNumber(activeOutletCount) : '—'}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {totalIndexedArticles !== null
                ? `${formatNumber(totalIndexedArticles)} indexed articles total`
                : `${outlets.length} outlets listed`}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Framing Topics Tracked
            </div>
            <div className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {formatNumber(distinctTopicsCount)}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {framingTopics.length > 0
                ? `${formatNumber(framingTopics.length)} topic-stance-outlet rows`
                : 'From /v1/framing/topic'}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              API Health & Withheld Records
            </div>
            <div className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {error ? 'Degraded' : 'Operational'}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Withheld: {withheldRowCount !== null ? formatNumber(withheldRowCount) : '—'}
              {rateLimit.remaining !== null && rateLimit.limit !== null
                ? ` · Quota ${rateLimit.remaining}/${rateLimit.limit}`
                : ''}
            </div>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          <span>
            Last synchronized: {formatUtcTimestamp(lastSyncAt || storiesMeta.generatedAt)}
          </span>
          <button
            type="button"
            onClick={() => onNavigateSection('monitor')}
            className="text-slate-700 dark:text-slate-300 underline hover:text-slate-900 dark:hover:text-white"
          >
            Inspect API telemetry
          </button>
        </div>
      </section>

      {/* Primary Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Recent Story & Article Activity */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent Ingestion Activity (UTC Hour Buckets)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Timestamp distribution across the latest {recentStories.length} stories and{' '}
                {recentArticles.length} articles retrieved.
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            {activityByHourData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={activityByHourData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="slot" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '6px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="articles"
                    name="Recent Articles"
                    stroke="#4f46e5"
                    fill="#4f46e5"
                    fillOpacity={0.14}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="stories"
                    name="Story Clusters"
                    stroke="#0f766e"
                    fill="#0f766e"
                    fillOpacity={0.12}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                No timestamped activity available in current sample.
              </div>
            )}
          </div>
          <DataAttributionFooter
            source="GET /v1/story/recent & /v1/article/recent"
            timeRange="Latest retrieved batch (UTC)"
            methodologyVersion={storiesMeta.methodologyVersion}
            withheldRowCount={withheldRowCount}
          />
        </section>

        {/* Chart 2: Outlet Distribution by Corpus Article Count */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Top Outlets by Indexed Article Volume
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Total indexed articles and clustered stories for the top 12 outlets in the corpus.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('outlets')}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
            >
              View all {outlets.length}
            </button>
          </div>
          <div className="h-64 w-full">
            {outletVolumeChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={outletVolumeChartData} margin={{ top: 8, right: 12, left: -8, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    angle={-25}
                    textAnchor="end"
                    height={52}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '6px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="articles" name="Articles" fill="#334155" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="stories" name="Stories" fill="#4f46e5" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Outlet statistics unavailable.
              </div>
            )}
          </div>
          <DataAttributionFooter
            source="GET /v1/stat"
            timeRange="Cumulative corpus totals"
            methodologyVersion={storiesMeta.methodologyVersion}
          />
        </section>

        {/* Chart 3: Story Coverage Across Outlets */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="mb-4">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Story Coverage Breadth Across Outlets
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Distribution of outlet counts per story cluster within the latest {recentStories.length}{' '}
              stories.
            </p>
          </div>
          <div className="h-60 w-full">
            {recentStories.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={coverageDistributionData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '6px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Story Clusters" fill="#0f766e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                No recent story sample loaded.
              </div>
            )}
          </div>
          <DataAttributionFooter
            source="GET /v1/story/recent"
            timeRange={`Latest ${recentStories.length} clusters`}
            methodologyVersion={storiesMeta.methodologyVersion}
          />
        </section>

        {/* Chart 4: Weekly Framing Trend Sample */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Weekly Framing Indicator Volume
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Aggregated framing term matches and matching articles by week from the API sample.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('framing')}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
            >
              Explore framing
            </button>
          </div>
          <div className="h-60 w-full">
            {weeklyFramingTrendData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={weeklyFramingTrendData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '6px',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="matches"
                    name="Term Matches"
                    stroke="#d97706"
                    fill="#d97706"
                    fillOpacity={0.14}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="articles"
                    name="Matched Articles"
                    stroke="#4f46e5"
                    fill="#4f46e5"
                    fillOpacity={0.12}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                No framing trend rows returned for this window.
              </div>
            )}
          </div>
          <DataAttributionFooter
            source="GET /v1/framing/trend (first 200 rows)"
            timeRange={
              framingTrendWindow.start && framingTrendWindow.end
                ? `${framingTrendWindow.start.slice(0, 10)} to ${framingTrendWindow.end.slice(0, 10)}`
                : '90-day API window'
            }
            methodologyVersion={framingTrendWindow.methodology}
          />
        </section>
      </div>

      {/* Latest Multi-Outlet Stories & Recent Articles Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Latest Story Clusters
            </h2>
            <button
              type="button"
              onClick={() => onNavigateSection('stories')}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Open Story Explorer
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {recentStories.slice(0, 6).map((story) => (
              <div key={story.story_id} className="py-3 first:pt-0 last:pb-0">
                <button
                  type="button"
                  onClick={() => onSelectStory(story.story_id)}
                  className="text-left group w-full"
                >
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                    {story.headline}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>{formatCodeLabel(story.category_code)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {story.outlet_count} {story.outlet_count === 1 ? 'outlet' : 'outlets'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {story.article_count} {story.article_count === 1 ? 'article' : 'articles'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatUtcTimestamp(story.last_seen_at)}</span>
                  </div>
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Latest Indexed Articles
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Direct source links
            </span>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {recentArticles.slice(0, 6).map((art) => (
              <div key={art.article_id} className="py-3 first:pt-0 last:pb-0">
                <a
                  href={art.url}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex items-start justify-between gap-2 text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400"
                >
                  <span>{art.title}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-1 text-slate-400 group-hover:text-indigo-500" />
                </a>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {art.outlet_code}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatUtcTimestamp(art.published_at)}</span>
                  {art.word_count !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{formatNumber(art.word_count)} words</span>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
