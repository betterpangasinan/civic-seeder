import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Info } from 'lucide-react';
import { BiasdApiError, biasdClient } from '../services/biasdClient';
import type { OutletDirectoryEntry, StoryDetail, StorySummary } from '../types/biasd';
import { formatCodeLabel, formatNumber, formatUtcTimestamp } from '../utils/format';
import { DataAttributionFooter, EmptyState, ErrorNotice, LoadingRows } from './StateViews';

interface CoverageComparisonModuleProps {
  recentStories: StorySummary[];
  outlets: OutletDirectoryEntry[];
  selectedStoryId: string | null;
  onSelectStoryId: (id: string) => void;
  refreshSignal: number;
}

export function CoverageComparisonModule({
  recentStories,
  outlets,
  selectedStoryId,
  onSelectStoryId,
  refreshSignal,
}: CoverageComparisonModuleProps) {
  const multiOutletStories = useMemo(
    () => recentStories.filter((s) => s.outlet_count >= 2),
    [recentStories]
  );

  const activeStoryId = selectedStoryId || multiOutletStories[0]?.story_id || null;

  const [detail, setDetail] = useState<StoryDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualIdInput, setManualIdInput] = useState('');

  const outletLookup = useMemo(() => {
    const map = new Map<string, OutletDirectoryEntry>();
    for (const o of outlets) map.set(o.outlet_code, o);
    return map;
  }, [outlets]);

  useEffect(() => {
    if (!activeStoryId) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await biasdClient.getStoryDetail(activeStoryId!, refreshSignal > 0);
        if (!cancelled) setDetail(res.data);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof BiasdApiError && err.status === 404) {
          setError(
            'Story not found (HTTP 404). It may have been merged into another story cluster.'
          );
        } else {
          setError(err instanceof Error ? err.message : 'Unable to load story comparison.');
        }
        setDetail(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [activeStoryId, refreshSignal]);

  return (
    <div className="space-y-6">
      {/* Selector & Safeguard Notice */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex-1 min-w-0">
            <label
              htmlFor="comparison-story-select"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
            >
              Select Multi-Outlet Story Cluster
            </label>
            <select
              id="comparison-story-select"
              value={activeStoryId || ''}
              onChange={(e) => {
                if (e.target.value) onSelectStoryId(e.target.value);
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {multiOutletStories.length === 0 && (
                <option value="">No multi-outlet stories in current batch</option>
              )}
              {multiOutletStories.map((s) => (
                <option key={s.story_id} value={s.story_id}>
                  [{s.outlet_count} outlets] {s.headline}
                </option>
              ))}
              {activeStoryId &&
                !multiOutletStories.some((s) => s.story_id === activeStoryId) &&
                detail && (
                  <option value={activeStoryId}>
                    [{detail.outlet_count} outlets] {detail.headline}
                  </option>
                )}
            </select>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (manualIdInput.trim()) {
                onSelectStoryId(manualIdInput.trim());
                setManualIdInput('');
              }
            }}
            className="flex items-end gap-2 w-full lg:w-auto"
          >
            <div className="flex-1 lg:flex-initial min-w-0">
              <label
                htmlFor="manual-story-id"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
              >
                Load by Story ID
              </label>
              <input
                id="manual-story-id"
                type="text"
                value={manualIdInput}
                onChange={(e) => setManualIdInput(e.target.value)}
                placeholder="UUID..."
                className="w-full lg:w-48 px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 shrink-0"
            >
              Load
            </button>
          </form>
        </div>

        <div className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
          <p>
            Comparison presents headlines, timestamps, excerpts, and curated stance metadata side by
            side for investigative review. Stance labels represent human judgments toward named
            positions—never automatic truth verdicts or left/right classifications.
          </p>
        </div>
      </section>

      {error && <ErrorNotice message={error} onRetry={() => activeStoryId && onSelectStoryId(activeStoryId)} />}

      {loading ? (
        <LoadingRows rows={5} />
      ) : !detail ? (
        <EmptyState
          title="No story selected for comparison"
          description="Select a multi-outlet story cluster from the dropdown above or pick one in Story Explorer."
        />
      ) : (
        <div className="space-y-6">
          {/* Cluster Summary Header */}
          <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {formatCodeLabel(detail.category_code)} · {detail.outlet_count} participating outlets ·{' '}
              {detail.article_count} articles · Window: {formatUtcTimestamp(detail.first_seen_at)} to{' '}
              {formatUtcTimestamp(detail.last_seen_at)}
            </div>
            <h2 className="mt-1.5 font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              {detail.headline}
            </h2>
            {detail.axis_topic_code && (
              <div className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                Associated issue axis: <span className="font-medium">{formatCodeLabel(detail.axis_topic_code)}</span>
              </div>
            )}
          </section>

          {/* Side-by-Side Comparison Cards */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {detail.article.map((art) => {
              const outletEntry = outletLookup.get(art.outlet_code);
              const axisKey = detail.axis_topic_code || detail.dominant_topic || '';
              const outletIssueStance =
                axisKey && outletEntry?.bias_data?.bias?.issue
                  ? outletEntry.bias_data.bias.issue[axisKey]
                  : undefined;

              return (
                <article
                  key={art.article_id}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {outletEntry?.name || art.outlet_code}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatUtcTimestamp(art.published_at)}
                          {art.word_count !== null ? ` · ${formatNumber(art.word_count)} words` : ''}
                        </div>
                      </div>
                      <a
                        href={art.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                      >
                        <span>Original</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>

                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {art.title}
                    </h3>

                    {art.body_excerpt ? (
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        “{art.body_excerpt}”
                      </p>
                    ) : (
                      <p className="text-xs text-slate-400 dark:text-slate-500 italic">
                        Excerpt unavailable in API response (biasd.news does not redistribute full
                        article bodies).
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                    {outletIssueStance && (
                      <div>
                        Outlet curated stance on {formatCodeLabel(axisKey)}:{' '}
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {formatCodeLabel(outletIssueStance)}
                        </span>{' '}
                        (confidence: {outletEntry?.bias_data?.bias?.confidence || 'unrecorded'})
                      </div>
                    )}
                    {art.framing && art.framing.length > 0 ? (
                      <div>
                        Detected framing terms:{' '}
                        <span className="text-slate-700 dark:text-slate-300">
                          {art.framing
                            .map((f) => `${f.term} [${f.stance}, ×${f.count}]`)
                            .join(', ')}
                        </span>
                      </div>
                    ) : (
                      <div>No framing lexicon matches recorded for this article.</div>
                    )}
                  </div>
                </article>
              );
            })}
          </section>

          <DataAttributionFooter
            source={`GET /v1/story/${detail.story_id}`}
            timeRange={`${formatUtcTimestamp(detail.first_seen_at)} – ${formatUtcTimestamp(detail.last_seen_at)}`}
          />
        </div>
      )}
    </div>
  );
}
