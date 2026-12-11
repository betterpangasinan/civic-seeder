import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownUp,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ExternalLink,
  Info,
  Search,
} from 'lucide-react';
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

type OutletFilterMode = 'all' | 'active' | 'panel_rated' | 'saved';
type OutletSortField = 'articles' | 'stories' | 'name';
type DetailTab = 'all' | 'articles' | 'history';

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
  const [filterMode, setFilterMode] = useState<OutletFilterMode>('all');
  const [sortBy, setSortBy] = useState<OutletSortField>('articles');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<'list' | 'detail'>('list');
  const [detailTab, setDetailTab] = useState<DetailTab>('all');

  const [historyRows, setHistoryRows] = useState<OutletRatingHistoryRow[]>([]);
  const [outletArticles, setOutletArticles] = useState<RecentArticle[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const detailPanelRef = useRef<HTMLDivElement | null>(null);

  const savedCount = useMemo(
    () => outlets.filter((o) => savedOutletCodes.has(o.outlet_code)).length,
    [outlets, savedOutletCodes]
  );

  const filteredOutlets = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = outlets.filter((o) => {
      if (filterMode === 'active' && !o.is_active) return false;
      if (filterMode === 'panel_rated' && !o.bias_data?.bias?.is_panel_rated) return false;
      if (filterMode === 'saved' && !savedOutletCodes.has(o.outlet_code)) return false;
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.outlet_code.toLowerCase().includes(q) ||
        (o.bias_data?.type || []).some((t) => t.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') {
        cmp = a.name.localeCompare(b.name);
      } else if (sortBy === 'stories') {
        cmp = (a.stat?.story_count ?? 0) - (b.stat?.story_count ?? 0);
      } else {
        cmp = (a.stat?.article_count ?? 0) - (b.stat?.article_count ?? 0);
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [outlets, search, filterMode, savedOutletCodes, sortBy, sortAsc]);

  const activeOutlet = useMemo(() => {
    if (selectedCode) {
      return outlets.find((o) => o.outlet_code === selectedCode) || filteredOutlets[0] || null;
    }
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
          biasdClient.getRecentArticles({ outlet: activeOutlet!.outlet_code, limit: 25 }, refreshSignal > 0),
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

  const handleSelectOutlet = (code: string, fromMobileList = false) => {
    setSelectedCode(code);
    if (fromMobileList) {
      setMobileView('detail');
    }
    if (window.innerWidth < 1024) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (detailPanelRef.current) {
      const rect = detailPanelRef.current.getBoundingClientRect();
      // If user scrolled deep into previous outlet's articles, snap detail panel top back under sticky header
      if (rect.top < 64) {
        detailPanelRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const handleToggleSort = (field: OutletSortField) => {
    if (sortBy === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(field);
      setSortAsc(field === 'name');
    }
  };

  if (loading && outlets.length === 0) {
    return <LoadingRows rows={6} />;
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {error && <ErrorNotice message={error} onRetry={onRetry} />}

      {/* Safeguard Notice */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
        <p>
          Outlet stance annotations reflect curated human judgments on specific Philippine issues under draft methodology. They do not measure factual accuracy, truthfulness, or journalistic credibility.
        </p>
      </div>

      {/* Persistent Split Master-Detail Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Sticky Left Column: Search, Filters & Persistent Outlet Directory */}
        <aside
          aria-label="Outlet directory list"
          className={`lg:col-span-5 min-w-0 lg:sticky lg:top-[4.5rem] rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col lg:max-h-[calc(100vh-5.5rem)] ${
            mobileView === 'detail' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Directory Search & Filter Header */}
          <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search outlets by name, code, or type..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(
                [
                  { id: 'all', label: `All (${outlets.length})` },
                  { id: 'active', label: 'Active' },
                  { id: 'panel_rated', label: 'Rated' },
                  { id: 'saved', label: `Saved (${savedCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`flex-1 text-center px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                    filterMode === tab.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Independently Scrollable Outlet Table */}
          <div className="min-h-0 overflow-y-auto overflow-x-auto flex-1 max-h-[65vh] lg:max-h-none">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2 px-3.5 font-medium">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('name')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"
                    >
                      <span>Outlet</span>
                      {sortBy === 'name' && <ArrowDownUp className="w-3 h-3" />}
                    </button>
                  </th>
                  <th className="py-2 px-2.5 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('articles')}
                      className="inline-flex items-center justify-end gap-1 hover:text-slate-900 dark:hover:text-slate-100 ml-auto"
                    >
                      <span>Articles</span>
                      {sortBy === 'articles' && <ArrowDownUp className="w-3 h-3" />}
                    </button>
                  </th>
                  <th className="py-2 px-2.5 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => handleToggleSort('stories')}
                      className="inline-flex items-center justify-end gap-1 hover:text-slate-900 dark:hover:text-slate-100 ml-auto"
                    >
                      <span>Stories</span>
                      {sortBy === 'stories' && <ArrowDownUp className="w-3 h-3" />}
                    </button>
                  </th>
                  <th className="py-2 px-3 font-medium">Rating</th>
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
                    const isSaved = savedOutletCodes.has(o.outlet_code);
                    return (
                      <tr
                        key={o.outlet_code}
                        onClick={() => handleSelectOutlet(o.outlet_code, true)}
                        className={`cursor-pointer transition-colors ${
                          selected
                            ? 'bg-indigo-50/80 dark:bg-indigo-950/40'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <td className="py-2.5 px-3.5 min-w-0">
                          <div className="flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                            <span className="truncate">{o.name}</span>
                            {isSaved && (
                              <BookmarkCheck className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                            )}
                          </div>
                          <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                            {o.outlet_code}
                            {!o.is_active ? ' · inactive' : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300 text-xs">
                          {formatNumber(o.stat?.article_count)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right tabular-nums text-slate-700 dark:text-slate-300 text-xs">
                          {formatNumber(o.stat?.story_count)}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {o.bias_data?.bias?.is_panel_rated ? 'Panel rated' : 'Seed'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="px-3.5 py-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0 flex items-center justify-between gap-2">
            <span>
              Showing {filteredOutlets.length} of {outlets.length} outlets
            </span>
            <span className="hidden sm:inline font-mono">GET /v1/outlet & /v1/stat</span>
          </div>
        </aside>

        {/* Right Column: Outlet Detail Panel */}
        <div
          id="outlet-detail-panel"
          ref={detailPanelRef}
          className={`lg:col-span-7 min-w-0 scroll-mt-20 space-y-3 ${
            mobileView === 'list' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Mobile Quick Switcher Bar (switch outlets without scrolling back to directory) */}
          <div className="lg:hidden flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
            <button
              type="button"
              onClick={() => setMobileView('list')}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 whitespace-nowrap"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Directory</span>
            </button>
            <select
              aria-label="Switch outlet"
              value={activeOutlet?.outlet_code || ''}
              onChange={(e) => handleSelectOutlet(e.target.value, false)}
              className="flex-1 min-w-0 px-2.5 py-2 text-sm font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {filteredOutlets.map((o) => (
                <option key={o.outlet_code} value={o.outlet_code}>
                  {o.name} ({formatNumber(o.stat?.article_count)})
                </option>
              ))}
            </select>
          </div>

          {!activeOutlet ? (
            <EmptyState
              title="Select an outlet"
              description="Choose an outlet from the directory to view its metadata, corpus volume, rating history, and recent articles."
            />
          ) : (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-5">
              {/* Outlet Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
                <div className="min-w-0">
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {activeOutlet.outlet_code} · {activeOutlet.is_active ? 'Active' : 'Inactive'} ·{' '}
                    {activeOutlet.bias_data?.bias?.is_panel_rated ? 'Panel rated' : 'Seed / unrated'}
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
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 self-start shrink-0 whitespace-nowrap"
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

              {/* Detail View Mode Switcher */}
              <div className="flex flex-nowrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(
                  [
                    { id: 'all', label: 'All Details', mobileLabel: 'Overview' },
                    {
                      id: 'articles',
                      label: `Recent Articles (${outletArticles.length})`,
                      mobileLabel: `Articles (${outletArticles.length})`,
                    },
                    {
                      id: 'history',
                      label: `Rating History (${historyRows.length})`,
                      mobileLabel: `History (${historyRows.length})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDetailTab(tab.id)}
                    className={`flex-1 text-center px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                      detailTab === tab.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <span className="sm:hidden">{tab.mobileLabel}</span>
                    <span className="hidden sm:inline">{tab.label}</span>
                  </button>
                ))}
              </div>

              {detailTab === 'all' && (
                <>
                  {/* Quick Corpus Stat Strip */}
                  {activeOutlet.stat && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-slate-200 dark:border-slate-800 tabular-nums">
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Articles</div>
                        <div className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          {formatNumber(activeOutlet.stat.article_count)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Text Bodies</div>
                        <div className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          {formatNumber(activeOutlet.stat.body_count)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Scored</div>
                        <div className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          {formatNumber(activeOutlet.stat.score_count)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Stories</div>
                        <div className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          {formatNumber(activeOutlet.stat.story_count)}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Outlet Metadata */}
                  {activeOutlet.bias_data && (
                    <div className="space-y-2.5 text-xs border-b border-slate-200 dark:border-slate-800 pb-4">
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
                </>
              )}

              {/* Rating History */}
              {(detailTab === 'all' || detailTab === 'history') && (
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
                          {(detailTab === 'history' ? historyRows : historyRows.slice(0, 14)).map((h) => (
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
              )}

              {/* Recent Articles by this Outlet */}
              {(detailTab === 'all' || detailTab === 'articles') && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    Recent Articles by {activeOutlet.name} ({outletArticles.length})
                  </h3>
                  {detailError && detailTab === 'articles' && <ErrorNotice message={detailError} />}
                  {loadingDetail ? (
                    <LoadingRows rows={4} />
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
                            className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 inline-flex items-start gap-1.5 leading-snug"
                          >
                            <span>{art.title}</span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                          </a>
                          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatUtcTimestamp(art.published_at)}
                            {art.word_count !== null ? ` · ${formatNumber(art.word_count)} words` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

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
