import React, { useMemo, useState } from 'react';
import { Bookmark, BookmarkCheck, Columns2, ExternalLink, Search } from 'lucide-react';
import { assessRecentArticle, assessStorySummary } from '../services/editorialRelevance';
import type { OutletDirectoryEntry, RecentArticle, StorySummary } from '../types/biasd';
import { CIVIC_CATEGORIES, type CivicCategory, type RelevanceAssessment } from '../types/editorial';
import { formatUtcTimestamp } from '../utils/format';
import { DataAttributionFooter, EmptyState, ErrorNotice, LoadingRows } from './StateViews';

interface AssessedStory {
  story: StorySummary;
  assessment: RelevanceAssessment;
}

interface AssessedArticle {
  article: RecentArticle;
  assessment: RelevanceAssessment;
}

interface EditorialDiscoveryModuleProps {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  recentStories: StorySummary[];
  multiOutletStories: StorySummary[];
  recentArticles: RecentArticle[];
  outlets: OutletDirectoryEntry[];
  queuedStoryIds: Set<string>;
  queuedArticleIds: Set<string>;
  onOpenStory: (storyId: string) => void;
  onQuickSaveStory: (story: StorySummary, assessment: RelevanceAssessment) => void;
  onQuickSaveArticle: (article: RecentArticle, assessment: RelevanceAssessment) => void;
  onOpenComparison: (storyId: string) => void;
  lastSyncAt: string | null;
  withheldRowCount: number | null;
}

const SEED_PER_CATEGORY = 15;

export function EditorialDiscoveryModule({
  loading,
  error,
  onRetry,
  recentStories,
  multiOutletStories,
  recentArticles,
  outlets,
  queuedStoryIds,
  queuedArticleIds,
  onOpenStory,
  onQuickSaveStory,
  onQuickSaveArticle,
  onOpenComparison,
  lastSyncAt,
  withheldRowCount,
}: EditorialDiscoveryModuleProps) {
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | CivicCategory>('ALL');
  const [relevanceFilter, setRelevanceFilter] = useState<'RELEVANT' | 'HIGH' | 'ALL'>('RELEVANT');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllInView, setShowAllInView] = useState(false);

  const outletNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of outlets) map.set(o.outlet_code, o.name);
    return map;
  }, [outlets]);

  // Deduplicate stories by story_id and sort latest-first so each beat surfaces its newest leads
  const deduplicatedStories = useMemo<AssessedStory[]>(() => {
    const byId = new Map<string, StorySummary>();
    for (const s of recentStories) byId.set(s.story_id, s);
    for (const s of multiOutletStories) {
      if (!byId.has(s.story_id)) byId.set(s.story_id, s);
    }

    const assessed = Array.from(byId.values()).map((story) => ({
      story,
      assessment: assessStorySummary(story),
    }));

    return assessed.sort((a, b) => {
      const dateCmp = b.story.last_seen_at.localeCompare(a.story.last_seen_at);
      if (dateCmp !== 0) return dateCmp;
      return b.assessment.score - a.assessment.score;
    });
  }, [recentStories, multiOutletStories]);

  // Count strictly by primaryCategory within the active relevance filter so tab counts are exact and non-overlapping
  const categoryCounts = useMemo(() => {
    const counts = new Map<CivicCategory, number>();
    for (const cat of CIVIC_CATEGORIES) counts.set(cat, 0);
    for (const item of deduplicatedStories) {
      if (relevanceFilter === 'HIGH' && item.assessment.tier !== 'HIGH') continue;
      if (
        relevanceFilter === 'RELEVANT' &&
        item.assessment.tier !== 'HIGH' &&
        item.assessment.tier !== 'MODERATE'
      ) {
        continue;
      }
      const primary = item.assessment.primaryCategory;
      counts.set(primary, (counts.get(primary) ?? 0) + 1);
    }
    return counts;
  }, [deduplicatedStories, relevanceFilter]);

  const filteredStories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deduplicatedStories.filter(({ story, assessment }) => {
      if (relevanceFilter === 'HIGH' && assessment.tier !== 'HIGH') return false;
      if (
        relevanceFilter === 'RELEVANT' &&
        assessment.tier !== 'HIGH' &&
        assessment.tier !== 'MODERATE'
      ) {
        return false;
      }
      if (selectedCategory !== 'ALL' && assessment.primaryCategory !== selectedCategory) {
        return false;
      }
      if (q) {
        const matchesText =
          story.headline.toLowerCase().includes(q) ||
          story.outlet.some((o) => (outletNameMap.get(o) || o).toLowerCase().includes(q)) ||
          story.entity_label.some((e) => e.toLowerCase().includes(q));
        if (!matchesText) return false;
      }
      return true;
    });
  }, [deduplicatedStories, relevanceFilter, selectedCategory, searchQuery, outletNameMap]);

  // By default, seed the latest 15 per Civic Tech PH category (balanced across all 10 beats when ALL is selected)
  const displayedStories = useMemo(() => {
    if (showAllInView || searchQuery.trim().length > 0) {
      return filteredStories;
    }
    if (selectedCategory !== 'ALL') {
      return filteredStories.slice(0, SEED_PER_CATEGORY);
    }
    const perCatTaken = new Map<CivicCategory, number>();
    const balanced: AssessedStory[] = [];
    for (const item of filteredStories) {
      const cat = item.assessment.primaryCategory;
      const used = perCatTaken.get(cat) ?? 0;
      if (used < SEED_PER_CATEGORY) {
        perCatTaken.set(cat, used + 1);
        balanced.push(item);
      }
    }
    return balanced;
  }, [filteredStories, selectedCategory, showAllInView, searchQuery]);

  const highRelevanceCount = useMemo(
    () => filteredStories.filter((item) => item.assessment.tier === 'HIGH').length,
    [filteredStories]
  );

  // Deduplicate recent individual articles against all clustered stories
  const displayedStoryIdSet = useMemo(
    () => new Set(deduplicatedStories.map((s) => s.story.story_id)),
    [deduplicatedStories]
  );

  const assessedStandaloneArticles = useMemo<AssessedArticle[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    return recentArticles
      .filter((art) => !art.story_id || !displayedStoryIdSet.has(art.story_id))
      .map((article) => ({
        article,
        assessment: assessRecentArticle(article),
      }))
      .filter(({ article, assessment }) => {
        if (relevanceFilter === 'HIGH' && assessment.tier !== 'HIGH') return false;
        if (
          relevanceFilter === 'RELEVANT' &&
          assessment.tier !== 'HIGH' &&
          assessment.tier !== 'MODERATE'
        ) {
          return false;
        }
        if (selectedCategory !== 'ALL' && assessment.primaryCategory !== selectedCategory) {
          return false;
        }
        if (q) {
          const pubName = (outletNameMap.get(article.outlet_code) || article.outlet_code).toLowerCase();
          if (!article.title.toLowerCase().includes(q) && !pubName.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.article.published_at.localeCompare(a.article.published_at));
  }, [recentArticles, displayedStoryIdSet, relevanceFilter, selectedCategory, searchQuery, outletNameMap]);

  if (loading && recentStories.length === 0) {
    return <LoadingRows rows={6} />;
  }

  return (
    <div className="space-y-6">
      {error && <ErrorNotice message={error} onRetry={onRetry} />}

      {/* Newsroom Lead Question & Controls */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Philippine Governance & Civic Tech Story Discovery
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Seeding up to the latest {SEED_PER_CATEGORY} stories per Civic Tech PH category from the{' '}
              <span className="font-medium text-slate-800 dark:text-slate-200">last 48 hours</span> (
              {deduplicatedStories.length.toLocaleString()} clusters scanned), without cross-category duplicates.
            </p>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
            Last 48h · {highRelevanceCount} high relevance · {filteredStories.length} matching
          </div>
        </div>

        {/* Search + Relevance Segmented Control */}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter discovered stories by topic, agency, publication, or keyword..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-nowrap sm:inline-flex w-full sm:w-auto items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
            {(
              [
                { id: 'RELEVANT', label: 'Civic Relevant', mobileLabel: 'Civic Relevant' },
                { id: 'HIGH', label: 'High Priority Only', mobileLabel: 'High Priority' },
                { id: 'ALL', label: 'All Feeds', mobileLabel: 'All Feeds' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRelevanceFilter(opt.id)}
                className={`flex-1 sm:flex-initial text-center px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  relevanceFilter === opt.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span className="sm:hidden">{opt.mobileLabel}</span>
                <span className="hidden sm:inline">{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Primary Civic Tech PH Category Filter (Dropdown on mobile, tabs on tablet/desktop) */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="md:hidden">
            <label
              htmlFor="mobile-category-select"
              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              Civic Tech PH Category
            </label>
            <select
              id="mobile-category-select"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value as 'ALL' | CivicCategory);
                setShowAllInView(false);
              }}
              className="w-full px-3 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
            >
              <option value="ALL">All Beats</option>
              {CIVIC_CATEGORIES.map((cat) => {
                const count = categoryCounts.get(cat) ?? 0;
                return (
                  <option key={cat} value={cat}>
                    {cat} ({count})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="hidden md:flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('ALL');
                setShowAllInView(false);
              }}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                selectedCategory === 'ALL'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              All Beats
            </button>
            {CIVIC_CATEGORIES.map((cat) => {
              const count = categoryCounts.get(cat) ?? 0;
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setShowAllInView(false);
                  }}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {cat}
                  {count > 0 ? ` (${count})` : ' (0)'}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Newsroom Feed */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              {selectedCategory === 'ALL'
                ? 'Latest 48h Seeded Leads Across Civic Tech PH Categories'
                : `${selectedCategory} Leads (Last 48 Hours)`}
            </h3>
            {selectedCategory !== 'ALL' &&
              filteredStories.length > 0 &&
              filteredStories.length < SEED_PER_CATEGORY && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Showing all {filteredStories.length} matching {selectedCategory} stories published in the last 48 hours.
                </p>
              )}
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              Showing {displayedStories.length} of {filteredStories.length}
            </span>
            {filteredStories.length > displayedStories.length && (
              <button
                type="button"
                onClick={() => setShowAllInView(true)}
                className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Show all {filteredStories.length}
              </button>
            )}
            {showAllInView && filteredStories.length > SEED_PER_CATEGORY && (
              <button
                type="button"
                onClick={() => setShowAllInView(false)}
                className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Cap at 15/beat
              </button>
            )}
          </div>
        </div>

        {displayedStories.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title={`No matching ${selectedCategory === 'ALL' ? 'civic' : selectedCategory} stories in the last 48 hours`}
              description={
                selectedCategory === 'Tools'
                  ? 'No community-built civic tools, websites, or student/local-org apps (such as BetterGov projects) appeared in mainstream biasd.news feeds over the last 48 hours. You can add leads manually in Editorial Queue or search older coverage in Story Feed & Archive.'
                  : 'Try switching to All Beats, checking Story Feed & Archive for older coverage, or adding leads manually in Editorial Queue.'
              }
              actionLabel="Show All Beats"
              onAction={() => {
                setSelectedCategory('ALL');
                setSearchQuery('');
              }}
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {displayedStories.map(({ story, assessment }) => {
                const isQueued = queuedStoryIds.has(story.story_id);
                return (
                  <article
                    key={story.story_id}
                    className="p-4 sm:p-5 space-y-2 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span
                            className={
                              assessment.tier === 'HIGH'
                                ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                : assessment.tier === 'MODERATE'
                                ? 'font-semibold text-indigo-700 dark:text-indigo-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }
                          >
                            {assessment.tierLabel}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {assessment.primaryCategory}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatUtcTimestamp(story.last_seen_at)}</span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenStory(story.story_id)}
                          className="text-left block w-full"
                        >
                          <h4 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 leading-snug break-words">
                            {story.headline}
                          </h4>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onQuickSaveStory(story, assessment)}
                        aria-label={isQueued ? 'Saved in Editorial Queue' : 'Save to Editorial Queue'}
                        className="p-2 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                      >
                        {isQueued ? (
                          <BookmarkCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Bookmark className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {assessment.explanation}
                    </p>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs">
                      <span className="text-slate-500 dark:text-slate-400 min-w-0 break-words sm:truncate">
                        Sources ({story.outlet_count}):{' '}
                        {story.outlet.map((code) => outletNameMap.get(code) || code).join(', ')}
                      </span>
                      <div className="flex items-center gap-3 shrink-0">
                        {story.outlet_count >= 2 && (
                          <button
                            type="button"
                            onClick={() => onOpenComparison(story.story_id)}
                            className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400"
                          >
                            <Columns2 className="w-3.5 h-3.5" />
                            <span>Compare</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenStory(story.story_id)}
                          className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          Open Research View
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
      </section>

      {assessedStandaloneArticles.length > 0 && (
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Additional Unclustered Articles
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Single-outlet articles not yet grouped into the stories above.
              </p>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {assessedStandaloneArticles.length}
            </span>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {assessedStandaloneArticles.slice(0, 10).map(({ article, assessment }) => {
              const isQueued = queuedArticleIds.has(article.article_id);
              return (
                <div key={article.article_id} className="p-4 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={article.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 inline-flex items-start gap-1.5 leading-snug"
                    >
                      <span>{article.title}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onQuickSaveArticle(article, assessment)}
                      aria-label={isQueued ? 'Saved in queue' : 'Save article to queue'}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
                    >
                      {isQueued ? (
                        <BookmarkCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Bookmark className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {outletNameMap.get(article.outlet_code) || article.outlet_code}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span>{assessment.primaryCategory}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{formatUtcTimestamp(article.published_at)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <DataAttributionFooter
        source="GET /v1/story/recent & /v1/article/recent"
        timeRange={lastSyncAt ? `Synchronized ${formatUtcTimestamp(lastSyncAt)}` : undefined}
        withheldRowCount={withheldRowCount}
      />
    </div>
  );
}
