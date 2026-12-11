import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Search,
} from 'lucide-react';
import { BiasdApiError, biasdClient } from '../services/biasdClient';
import { assessStorySummary } from '../services/editorialRelevance';
import type { OutletDirectoryEntry, StoryDetail, StorySummary } from '../types/biasd';
import type { CivicCategory, EditorialStatus } from '../types/editorial';
import { formatCodeLabel, formatNumber, formatUtcTimestamp } from '../utils/format';
import { DataAttributionFooter, EmptyState, ErrorNotice, LoadingRows } from './StateViews';
import { StoryResearchView } from './StoryResearchView';

const STORY_CATEGORIES = [
  { value: '', label: 'All categories' },
  { value: 'politics', label: 'Politics' },
  { value: 'nation', label: 'Nation' },
  { value: 'business', label: 'Business' },
  { value: 'region', label: 'Region' },
  { value: 'world', label: 'World' },
  { value: 'crime', label: 'Crime' },
  { value: 'disaster', label: 'Disaster' },
  { value: 'entertainment', label: 'Entertainment' },
  { value: 'education', label: 'Education' },
  { value: 'technology', label: 'Technology' },
  { value: 'transport', label: 'Transport' },
  { value: 'defense', label: 'Defense' },
  { value: 'health', label: 'Health' },
  { value: 'lifestyle', label: 'Lifestyle' },
  { value: 'opinion', label: 'Opinion' },
  { value: 'sports', label: 'Sports' },
];

interface StoryExplorerModuleProps {
  outlets: OutletDirectoryEntry[];
  selectedStoryId: string | null;
  onSelectStoryId: (id: string | null) => void;
  onOpenComparison: (storyId: string) => void;
  bookmarkedStoryIds: Set<string>;
  getQueueStatus: (storyId: string) => EditorialStatus | undefined;
  onToggleBookmarkStory: (story: StorySummary) => void;
  onSaveToQueue: (payload: {
    story: StoryDetail;
    categories: CivicCategory[];
    status: EditorialStatus;
    notes: string;
  }) => void;
  refreshSignal: number;
}

export function StoryExplorerModule({
  outlets,
  selectedStoryId,
  onSelectStoryId,
  onOpenComparison,
  bookmarkedStoryIds,
  getQueueStatus,
  onToggleBookmarkStory,
  onSaveToQueue,
  refreshSignal,
}: StoryExplorerModuleProps) {
  const [stories, setStories] = useState<StorySummary[]>([]);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [generatedAt, setGeneratedAt] = useState<string>('');
  const [methodologyVersion, setMethodologyVersion] = useState<string>('');
  const [withheldRowCount, setWithheldRowCount] = useState<number | null>(null);

  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // Filters & pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState('');
  const [outletFilter, setOutletFilter] = useState('');
  const [multiOutletOnly, setMultiOutletOnly] = useState(false);
  const [sortOrder, setSortOrder] = useState<'recent' | 'outlet_count'>('recent');
  const [limit] = useState(20);
  const [offset, setOffset] = useState(0);

  // Detail state
  const [storyDetail, setStoryDetail] = useState<StoryDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<{ message: string; isNotFound: boolean } | null>(null);

  const outletNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of outlets) {
      map.set(o.outlet_code, o.name);
    }
    return map;
  }, [outlets]);

  useEffect(() => {
    let cancelled = false;
    async function loadStories() {
      setLoadingList(true);
      setListError(null);
      try {
        const res = await biasdClient.getRecentStories(
          {
            limit,
            offset,
            category: category || undefined,
            outlet: outletFilter || undefined,
            is_multi_outlet: multiOutletOnly ? true : undefined,
            sort: sortOrder,
          },
          refreshSignal > 0
        );
        if (cancelled) return;
        setStories(res.data.row || []);
        setTotalCount(res.data.total_count);
        setGeneratedAt(res.data.generated_at);
        setMethodologyVersion(res.data.methodology_version);
        setWithheldRowCount(res.withheldRowCount);
      } catch (err) {
        if (cancelled) return;
        setListError(err instanceof Error ? err.message : 'Failed to load stories.');
      } finally {
        if (!cancelled) setLoadingList(false);
      }
    }
    loadStories();
    return () => {
      cancelled = true;
    };
  }, [limit, offset, category, outletFilter, multiOutletOnly, sortOrder, refreshSignal]);

  useEffect(() => {
    if (!selectedStoryId) {
      setStoryDetail(null);
      setDetailError(null);
      return;
    }
    let cancelled = false;
    async function loadDetail() {
      setLoadingDetail(true);
      setDetailError(null);
      try {
        const res = await biasdClient.getStoryDetail(selectedStoryId!, refreshSignal > 0);
        if (cancelled) return;
        setStoryDetail(res.data);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof BiasdApiError && err.status === 404) {
          setDetailError({
            message:
              'This story returned HTTP 404 from biasd.news. Per API documentation, a 404 on a story can indicate it was merged into another story cluster or removed.',
            isNotFound: true,
          });
        } else {
          setDetailError({
            message: err instanceof Error ? err.message : 'Unable to load story details.',
            isNotFound: false,
          });
        }
        setStoryDetail(null);
      } finally {
        if (!cancelled) setLoadingDetail(false);
      }
    }
    loadDetail();
    return () => {
      cancelled = true;
    };
  }, [selectedStoryId, refreshSignal]);

  const filteredStories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return stories;
    return stories.filter(
      (s) =>
        s.headline.toLowerCase().includes(q) ||
        s.outlet.some((o) => o.toLowerCase().includes(q)) ||
        s.entity_label.some((e) => e.toLowerCase().includes(q))
    );
  }, [stories, searchQuery]);

  const currentPage = Math.floor(offset / limit) + 1;
  const totalPages = totalCount !== null ? Math.max(1, Math.ceil(totalCount / limit)) : null;

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search headlines, entities, or outlets on this page..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setOffset(0);
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            >
              {STORY_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <select
              aria-label="Filter by outlet"
              value={outletFilter}
              onChange={(e) => {
                setOutletFilter(e.target.value);
                setOffset(0);
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            >
              <option value="">All outlets ({outlets.length})</option>
              {outlets.map((o) => (
                <option key={o.outlet_code} value={o.outlet_code}>
                  {o.name} ({o.outlet_code})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap sm:inline-flex w-full sm:w-auto items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMultiOutletOnly(false);
                setOffset(0);
              }}
              className={`flex-1 sm:flex-initial text-center px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                !multiOutletOnly
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              All Stories
            </button>
            <button
              type="button"
              onClick={() => {
                setMultiOutletOnly(true);
                setOffset(0);
              }}
              className={`flex-1 sm:flex-initial text-center px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                multiOutletOnly
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Multi-Outlet Only
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <label className="flex items-center gap-2">
              <span>Sort:</span>
              <select
                value={sortOrder}
                onChange={(e) => {
                  setSortOrder(e.target.value as 'recent' | 'outlet_count');
                  setOffset(0);
                }}
                className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="recent">Most recent</option>
                <option value="outlet_count">Most outlets</option>
              </select>
            </label>
            <span className="tabular-nums">
              {totalCount !== null ? `${formatNumber(totalCount)} matching clusters` : ''}
            </span>
          </div>
        </div>
      </section>

      {listError && (
        <ErrorNotice message={listError} onRetry={() => setOffset((prev) => prev)} />
      )}

      {/* Split Master-Detail Workspace (on mobile/tablet, selecting a story switches to detail view with a Back button) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Story Clusters List */}
        <div className={`lg:col-span-6 min-w-0 space-y-4 ${selectedStoryId ? 'hidden lg:block' : 'block'}`}>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
            <div className="px-4 py-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Story Clusters (Grouped Reporting)
              </span>
              <span className="tabular-nums">
                Page {currentPage}
                {totalPages ? ` of ${formatNumber(totalPages)}` : ''}
              </span>
            </div>

            {loadingList ? (
              <div className="p-4">
                <LoadingRows rows={6} />
              </div>
            ) : filteredStories.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No matching story clusters"
                  description="Try clearing your search query or adjusting the category or outlet filter."
                  actionLabel="Reset filters"
                  onAction={() => {
                    setSearchQuery('');
                    setCategory('');
                    setOutletFilter('');
                    setMultiOutletOnly(false);
                    setOffset(0);
                  }}
                />
              </div>
            ) : (
              filteredStories.map((story) => {
                const isSelected = story.story_id === selectedStoryId;
                const isBookmarked = bookmarkedStoryIds.has(story.story_id);
                const assessment = assessStorySummary(story);
                return (
                  <div
                    key={story.story_id}
                    className={`p-4 transition-colors ${
                      isSelected
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onSelectStoryId(story.story_id)}
                        className="text-left flex-1 min-w-0"
                      >
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mb-1">
                          <span
                            className={
                              assessment.tier === 'HIGH'
                                ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                : assessment.tier === 'MODERATE'
                                ? 'font-semibold text-indigo-700 dark:text-indigo-400'
                                : 'text-slate-500'
                            }
                          >
                            {assessment.tierLabel}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{assessment.primaryCategory}</span>
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                          {story.headline}
                        </h3>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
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
                        <div className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 truncate">
                          Outlets:{' '}
                          {story.outlet.map((code) => outletNameMap.get(code) || code).join(', ')}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleBookmarkStory(story)}
                        aria-label={isBookmarked ? 'Remove from Editorial Queue' : 'Save to Editorial Queue'}
                        className="p-1.5 rounded-md text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                      >
                        {isBookmarked ? (
                          <BookmarkCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Bookmark className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <button
              type="button"
              disabled={offset === 0 || loadingList}
              onClick={() => setOffset(Math.max(0, offset - limit))}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous</span>
            </button>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {stories.length > 0 ? offset + 1 : 0}–{offset + stories.length}
              {totalCount !== null ? ` of ${formatNumber(totalCount)}` : ''}
            </span>
            <button
              type="button"
              disabled={loadingList || (totalCount !== null && offset + limit >= totalCount) || stories.length < limit}
              onClick={() => setOffset(offset + limit)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <DataAttributionFooter
            source="GET /v1/story/recent"
            timeRange={generatedAt ? `Generated ${formatUtcTimestamp(generatedAt)}` : undefined}
            methodologyVersion={methodologyVersion}
            withheldRowCount={withheldRowCount}
          />
        </div>

        {/* Story Cluster Detail Panel */}
        <div className={`lg:col-span-6 min-w-0 lg:sticky lg:top-20 ${selectedStoryId ? 'block' : 'hidden lg:block'}`}>
          {selectedStoryId && (
            <button
              type="button"
              onClick={() => onSelectStoryId(null)}
              className="lg:hidden mb-3 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back to Story Clusters</span>
            </button>
          )}
          {!selectedStoryId ? (
            <EmptyState
              title="Select a story cluster"
              description="Choose any story on the left to inspect its full cluster metadata, participating outlets, individual source articles, and available stance or framing indicators."
            />
          ) : loadingDetail ? (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <LoadingRows rows={5} />
            </div>
          ) : detailError ? (
            <ErrorNotice
              title={detailError.isNotFound ? 'Story cluster not found (HTTP 404)' : 'Failed to load story detail'}
              message={detailError.message}
              onRetry={() => onSelectStoryId(selectedStoryId)}
            />
          ) : storyDetail ? (
            <StoryResearchView
              story={storyDetail}
              outlets={outlets}
              isQueued={bookmarkedStoryIds.has(storyDetail.story_id)}
              existingStatus={getQueueStatus(storyDetail.story_id)}
              onSaveToQueue={onSaveToQueue}
              onOpenComparison={onOpenComparison}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
