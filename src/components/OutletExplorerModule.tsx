import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Bookmark, BookmarkCheck, ExternalLink, Info, Search } from 'lucide-react';
import { biasdClient } from '../services/biasdClient';
import type {
  OutletDirectoryEntry,
  OutletRatingHistoryRow,
  RecentArticle,
} from '../types/biasd';
import { formatCodeLabel, formatNumber, formatShortDate, formatUtcTimestamp } from '../utils/format';
import { DataAttributionFooter, EmptyState, ErrorNotice, LoadingRows } from './StateViews';

interface OutletExplorerModuleProps {
  outlets: OutletDirectoryEntry[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  savedOutletCodes: Set<string>;
  onToggleSaveOutlet: (outlet: OutletDirectoryEntry) => void;
  refreshSignal: number;
}

export function OutletExplorerModule({
  outlets,
  loading,
  error,
  onRetry,
  savedOutletCodes,
  onToggleSaveOutlet,
  refreshSignal,
}: OutletExplorerModuleProps) {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'active' | 'panel_rated'>('all');
  const [selectedCode, setSelectedCode] = useState<string | null>(null);

  const [historyRows, setHistoryRows] = useState<OutletRatingHistoryRow[]>([]);
  const [outletArticles, setOutletArticles] = useState<RecentArticle[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const filteredOutlets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return outlets.filter((o) => {
      if (filterMode === 'active' && !o.is_active) return false;
      if (filterMode === 'panel_rated' && !o.bias_data?.bias?.is_panel_rated) return false;
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.outlet_code.toLowerCase().includes(q) ||
        (o.bias_data?.type || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [outlets, search, filterMode]);

  const activeOutlet = useMemo(() => {
    if (selectedCode) return outlets.find((o) => o.outlet_code === selectedCode) || null;
    return filteredOutlets[0] || null;
  }, [selectedCode, outlets, filteredOutlets]);

  useEffect(() => {
    if (!activeOutlet) return;
    let cancelled = false;
    async function loadOutletDetails() {
      setLoadingDetail(true);
      setDetailError(null);
      try {
        const [histRes, artRes] = await Promise.all([
          biasdClient.getOutletRatingHistory({ outlet: activeOutlet!.outlet_code, limit: 50 }, refreshSignal > 0),
          biasdClient.getRecentArticles({ outlet: activeOutlet!.outlet_code, limit: 15 }, refreshSignal > 0),
        ]);
        if (cancelled) return;
        setHistoryRows(histRes.data.row || []);
        setOutletArticles(artRes.data.row || []);
      } catch (err) {
        if (!cancelled) {
          setDetailError(err instanceof Error ? err.message : 'Unable to load outlet history.');
        }
      } finally {
        if (!cancelled) setLoadingDetail(false);
      }
    }
    loadOutletDetails();
    return () => {
      cancelled = true;
    };
  }, [activeOutlet?.outlet_code, refreshSignal]);

  const statBreakdownChart = useMemo(() => {
    if (!activeOutlet?.stat) return [];
    return [
      { metric: 'Articles', value: activeOutlet.stat.article_count },
      { metric: 'Bodies', value: activeOutlet.stat.body_count },
      { metric: 'Scored', value: activeOutlet.stat.score_count },
      { metric: 'Stories', value: activeOutlet.stat.story_count },
    ];
  }, [activeOutlet]);

  if (loading && outlets.length === 0) {
    return <LoadingRows rows={6} />;
  }

  return (
    <div className="space-y-6">
      {error && <ErrorNotice message={error} onRetry={onRetry} />}

      {/* Search and Filter Bar */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search outlets by name, code, or type..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap sm:inline-flex w-full sm:w-auto items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start sm:self-auto">
          {(
            [
              { id: 'all', label: `All (${outlets.length})` },
              { id: 'active', label: 'Active Only' },
              { id: 'panel_rated', label: 'Panel Rated' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`flex-1 sm:flex-initial text-center px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filterMode === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Safeguard Callout */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
        <p>
          Outlet stance annotations reflect curated human judgments on specific Philippine issues
          under draft methodology. They do not measure factual accuracy, truthfulness, or
          journalistic credibility.
        </p>
      </div>

      {/* Directory Table + Detail Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 min-w-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto max-h-[680px]">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Outlet</th>
                  <th className="py-2.5 px-3 font-medium text-right">Articles</th>
                  <th className="py-2.5 px-3 font-medium text-right">Stories</th>
                  <th className="py-2.5 px-3 font-medium">Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredOutlets.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-xs text-slate-500">
                      No outlets match your filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredOutlets.map((o) => {
                    const selected = activeOutlet?.outlet_code === o.outlet_code;
                    return (
                      <tr
                        key={o.outlet_code}
                        onClick={() => {
                          setSelectedCode(o.outlet_code);
                          if (window.innerWidth < 1024) {
                            document
                              .getElementById('outlet-detail-panel')
                              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }
                        }}
                        className={`cursor-pointer transition-colors ${
                          selected
                            ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {o.name}
                          </div>
                          <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                            {o.outlet_code}
                            {!o.is_active ? ' · inactive' : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                          {formatNumber(o.stat?.article_count)}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                          {formatNumber(o.stat?.story_count)}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {o.bias_data?.bias?.is_panel_rated ? 'Panel rated' : 'Seed / unrated'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Showing {filteredOutlets.length} of {outlets.length} outlets · Source: GET /v1/outlet & /v1/stat
          </div>
        </div>

        {/* Outlet Detail View */}
        <div id="outlet-detail-panel" className="lg:col-span-6 min-w-0 scroll-mt-20">
          {!activeOutlet ? (
            <EmptyState
              title="Select an outlet"
              description="Choose an outlet from the directory to view its metadata, corpus volume, rating history, and recent articles."
            />
          ) : (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
                <div className="min-w-0">
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {activeOutlet.outlet_code} · {activeOutlet.is_active ? 'Active' : 'Inactive'}
                  </div>
                  <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                    {activeOutlet.name}
                  </h2>
                  <a
                    href={activeOutlet.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-xs text-indigo-600 dark:text-indigo-400 hover:underline break-all"
                  >
                    <span>{activeOutlet.url}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleSaveOutlet(activeOutlet)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 self-start shrink-0"
                >
                  {savedOutletCodes.has(activeOutlet.outlet_code) ? (
                    <>
                      <BookmarkCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <>
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>Save Outlet</span>
                    </>
                  )}
                </button>
              </div>

              {/* Outlet Metadata */}
              {activeOutlet.bias_data && (
                <div className="space-y-3 text-xs border-y border-slate-200 dark:border-slate-800 py-4">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-600 dark:text-slate-300">
                    {activeOutlet.bias_data.type && (
                      <span>Type: {activeOutlet.bias_data.type.join(', ')}</span>
                    )}
                    {activeOutlet.bias_data.language && (
                      <span>Languages: {activeOutlet.bias_data.language.join(', ')}</span>
                    )}
                    {activeOutlet.bias_data.bias?.last_reviewed && (
                      <span>Last reviewed: {activeOutlet.bias_data.bias.last_reviewed}</span>
                    )}
                    <span>
                      Confidence: {activeOutlet.bias_data.bias?.confidence || 'unspecified'}
                    </span>
                  </div>
                  {activeOutlet.bias_data.bias?.note && (
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      {activeOutlet.bias_data.bias.note}
                    </p>
                  )}
                </div>
              )}

              {/* Corpus Statistics Chart */}
              {statBreakdownChart.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
                    Corpus Indexing Statistics
                  </h3>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={statBreakdownChart} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                        <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#64748b' }} />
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
                        <Bar dataKey="value" name="Count" fill="#4f46e5" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Issue Stances */}
              {activeOutlet.bias_data?.bias?.issue && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    Issue-Specific Curated Stance Matrix
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {Object.entries(activeOutlet.bias_data.bias.issue).map(([issue, stance]) => (
                      <div
                        key={issue}
                        className="p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
                      >
                        <div className="text-slate-500 dark:text-slate-400">
                          {formatCodeLabel(issue)}
                        </div>
                        <div className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                          {formatCodeLabel(stance)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Rating History */}
              <div>
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Historical Rating Records ({historyRows.length})
                </h3>
                {detailError && <ErrorNotice message={detailError} />}
                {loadingDetail ? (
                  <LoadingRows rows={3} />
                ) : historyRows.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No rating history records returned for {activeOutlet.outlet_code}.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-md">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400">
                        <tr>
                          <th className="py-2 px-3 font-medium">Reviewed</th>
                          <th className="py-2 px-3 font-medium">Issue</th>
                          <th className="py-2 px-3 font-medium">Stance</th>
                          <th className="py-2 px-3 font-medium">Method</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                        {historyRows.slice(0, 14).map((h) => (
                          <tr key={h.outlet_rating_history_id}>
                            <td className="py-2 px-3 tabular-nums whitespace-nowrap">
                              {formatShortDate(h.reviewed_on)}
                            </td>
                            <td className="py-2 px-3">{formatCodeLabel(h.issue_code)}</td>
                            <td className="py-2 px-3 font-medium">{formatCodeLabel(h.stance)}</td>
                            <td className="py-2 px-3 text-slate-500 dark:text-slate-400">
                              {h.rating_method} ({h.confidence})
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Recent Articles by this Outlet */}
              <div>
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Recent Articles by {activeOutlet.name}
                </h3>
                {loadingDetail ? (
                  <LoadingRows rows={3} />
                ) : outletArticles.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No recent articles returned for this outlet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {outletArticles.map((art) => (
                      <div key={art.article_id} className="py-2.5 first:pt-0 last:pb-0">
                        <a
                          href={art.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-medium text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 inline-flex items-start gap-1.5"
                        >
                          <span>{art.title}</span>
                          <ExternalLink className="w-3 h-3 shrink-0 mt-0.5 text-slate-400" />
                        </a>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatUtcTimestamp(art.published_at)}
                          {art.word_count !== null ? ` · ${formatNumber(art.word_count)} words` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <DataAttributionFooter
                source="GET /v1/outlet, /v1/outlet/rating-history, /v1/article/recent"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
