import React, { useEffect, useMemo, useState } from 'react';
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
import { Info } from 'lucide-react';
import { biasdClient } from '../services/biasdClient';
import type { FramingTopicRow, FramingTrendRow, OutletDirectoryEntry } from '../types/biasd';
import { formatCodeLabel, formatNumber, formatUtcTimestamp } from '../utils/format';
import { DataAttributionFooter, EmptyState, ErrorNotice, LoadingRows } from './StateViews';

interface FramingAnalysisModuleProps {
  framingTopics: FramingTopicRow[];
  outlets: OutletDirectoryEntry[];
  loadingInitial: boolean;
  refreshSignal: number;
}

export function FramingAnalysisModule({
  framingTopics,
  outlets,
  loadingInitial,
  refreshSignal,
}: FramingAnalysisModuleProps) {
  const [selectedTopic, setSelectedTopic] = useState<string>('');
  const [selectedOutlet, setSelectedOutlet] = useState<string>('');
  const [sinceDay, setSinceDay] = useState<string>('');

  const [trendRows, setTrendRows] = useState<FramingTrendRow[]>([]);
  const [trendMeta, setTrendMeta] = useState<{
    totalCount: number | null;
    generatedAt?: string;
    windowStart?: string;
    windowEnd?: string;
    methodologyVersion?: string;
  }>({ totalCount: null });
  const [loadingTrends, setLoadingTrends] = useState(true);
  const [trendError, setTrendError] = useState<string | null>(null);

  const outletNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of outlets) map.set(o.outlet_code, o.name);
    return map;
  }, [outlets]);

  const availableTopics = useMemo(() => {
    const map = new Map<string, { topic: string; articles: number; matches: number; stances: Set<string> }>();
    for (const row of framingTopics) {
      const existing = map.get(row.topic_code) || {
        topic: row.topic_code,
        articles: 0,
        matches: 0,
        stances: new Set<string>(),
      };
      existing.articles += row.article_count;
      existing.matches += row.match_count;
      existing.stances.add(row.stance);
      map.set(row.topic_code, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.matches - a.matches);
  }, [framingTopics]);

  useEffect(() => {
    let cancelled = false;
    async function loadTrends() {
      setLoadingTrends(true);
      setTrendError(null);
      try {
        const parsedSinceDay = sinceDay ? Number(sinceDay) : undefined;
        const res = await biasdClient.getFramingTrends(
          {
            topic: selectedTopic || undefined,
            outlet: selectedOutlet || undefined,
            since_day: parsedSinceDay,
            limit: 300,
            offset: 0,
          },
          refreshSignal > 0
        );
        if (cancelled) return;
        setTrendRows(res.data.row || []);
        setTrendMeta({
          totalCount: res.data.total_count,
          generatedAt: res.data.generated_at,
          windowStart: res.data.window_start,
          windowEnd: res.data.window_end,
          methodologyVersion: res.data.methodology_version,
        });
      } catch (err) {
        if (!cancelled) {
          setTrendError(err instanceof Error ? err.message : 'Unable to fetch framing trends.');
        }
      } finally {
        if (!cancelled) setLoadingTrends(false);
      }
    }
    loadTrends();
    return () => {
      cancelled = true;
    };
  }, [selectedTopic, selectedOutlet, sinceDay, refreshSignal]);

  const filteredTopicRows = useMemo(() => {
    return framingTopics.filter((row) => {
      if (selectedTopic && row.topic_code !== selectedTopic) return false;
      if (selectedOutlet && row.outlet_code !== selectedOutlet) return false;
      return true;
    });
  }, [framingTopics, selectedTopic, selectedOutlet]);

  const stanceBreakdownChart = useMemo(() => {
    const map = new Map<string, { stance: string; articles: number; matches: number }>();
    for (const row of filteredTopicRows) {
      const entry = map.get(row.stance) || { stance: row.stance, articles: 0, matches: 0 };
      entry.articles += row.article_count;
      entry.matches += row.match_count;
      map.set(row.stance, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.matches - a.matches);
  }, [filteredTopicRows]);

  const weeklyTrendChart = useMemo(() => {
    const map = new Map<string, { week_start: string; articles: number; matches: number }>();
    for (const row of trendRows) {
      const entry = map.get(row.week_start) || {
        week_start: row.week_start,
        articles: 0,
        matches: 0,
      };
      entry.articles += row.article_count;
      entry.matches += row.match_count;
      map.set(row.week_start, entry);
    }
    return Array.from(map.values()).sort((a, b) => a.week_start.localeCompare(b.week_start));
  }, [trendRows]);

  if (loadingInitial && framingTopics.length === 0) {
    return <LoadingRows rows={6} />;
  }

  return (
    <div className="space-y-6">
      {/* Safeguard Notice */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
        <p>
          Framing data preserves the original <code className="font-mono">topic_code</code> and{' '}
          <code className="font-mono">stance</code> labels reported by biasd.news (for example{' '}
          <code className="font-mono">admin_friendly</code>,{' '}
          <code className="font-mono">critical_framing</code>,{' '}
          <code className="font-mono">neutral</code>). Lexicon match counts indicate how frequently
          tracked framing terms appear—not accusations of political bias or misinformation.
        </p>
      </div>

      {/* Filters */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label
            htmlFor="framing-topic-select"
            className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
          >
            Framing Topic ({availableTopics.length})
          </label>
          <select
            id="framing-topic-select"
            value={selectedTopic}
            onChange={(e) => setSelectedTopic(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value="">All framing topics</option>
            {availableTopics.map((t) => (
              <option key={t.topic} value={t.topic}>
                {formatCodeLabel(t.topic)} ({formatNumber(t.matches)} matches)
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="framing-outlet-select"
            className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
          >
            Outlet Filter
          </label>
          <select
            id="framing-outlet-select"
            value={selectedOutlet}
            onChange={(e) => setSelectedOutlet(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <option value="">All outlets</option>
            {outlets.map((o) => (
              <option key={o.outlet_code} value={o.outlet_code}>
                {o.name} ({o.outlet_code})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="framing-since-day"
            className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
          >
            Lookback Window (since_day)
          </label>
          <div className="flex items-center gap-2">
            <select
              id="framing-since-day"
              value={sinceDay}
              onChange={(e) => setSinceDay(e.target.value)}
              className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="">Default API window</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="180">Last 180 days</option>
              <option value="365">Last 365 days</option>
            </select>
            {(selectedTopic || selectedOutlet || sinceDay) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedTopic('');
                  setSelectedOutlet('');
                  setSinceDay('');
                }}
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </section>

      {trendError && <ErrorNotice message={trendError} />}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="min-w-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Weekly Framing Trend Over Time
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Weekly <code className="font-mono">match_count</code> and{' '}
            <code className="font-mono">article_count</code> for current filters.
          </p>
          <div className="h-64 w-full">
            {loadingTrends ? (
              <LoadingRows rows={4} />
            ) : weeklyTrendChart.length === 0 ? (
              <EmptyState
                title="No weekly trend data"
                description="No framing trend rows were returned for the selected topic, outlet, and date."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={weeklyTrendChart} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="week_start" tick={{ fontSize: 11, fill: '#64748b' }} />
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
                    name="Match Count"
                    stroke="#4f46e5"
                    fill="#4f46e5"
                    fillOpacity={0.16}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="articles"
                    name="Article Count"
                    stroke="#0f766e"
                    fill="#0f766e"
                    fillOpacity={0.12}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
          <DataAttributionFooter
            source="GET /v1/framing/trend"
            timeRange={
              trendMeta.windowStart && trendMeta.windowEnd
                ? `${trendMeta.windowStart.slice(0, 10)} to ${trendMeta.windowEnd.slice(0, 10)}`
                : undefined
            }
            methodologyVersion={trendMeta.methodologyVersion}
          />
        </section>

        <section className="min-w-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Framing Labels Breakdown (API Terminology)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Aggregated counts across original <code className="font-mono">stance</code> labels for
            current topic and outlet selection.
          </p>
          <div className="h-64 w-full">
            {stanceBreakdownChart.length === 0 ? (
              <EmptyState
                title="No topic breakdown"
                description="No framing topic rows match the selected filters."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stanceBreakdownChart} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                  <XAxis dataKey="stance" tick={{ fontSize: 11, fill: '#64748b' }} />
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
                  <Bar dataKey="matches" name="Match Count" fill="#d97706" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="articles" name="Article Count" fill="#334155" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
          <DataAttributionFooter
            source="GET /v1/framing/topic"
            timeRange={trendMeta.generatedAt ? `Generated ${formatUtcTimestamp(trendMeta.generatedAt)}` : undefined}
            methodologyVersion={trendMeta.methodologyVersion}
          />
        </section>
      </div>

      {/* Topic-Stance-Outlet Table */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            Topic & Stance Records ({formatNumber(filteredTopicRows.length)})
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            Showing top 100 rows by match count
          </span>
        </div>
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/90 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-medium">topic_code</th>
                <th className="py-2.5 px-3 font-medium">stance</th>
                <th className="py-2.5 px-3 font-medium">Outlet</th>
                <th className="py-2.5 px-3 font-medium text-right">article_count</th>
                <th className="py-2.5 px-4 font-medium text-right">match_count</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {[...filteredTopicRows]
                .sort((a, b) => b.match_count - a.match_count)
                .slice(0, 100)
                .map((row, idx) => (
                  <tr key={`${row.topic_code}-${row.stance}-${row.outlet_code}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-4 font-mono text-slate-800 dark:text-slate-200">
                      {row.topic_code}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-300">
                      {row.stance}
                    </td>
                    <td className="py-2 px-3 text-slate-700 dark:text-slate-300">
                      {outletNameMap.get(row.outlet_code) || row.outlet_code}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums">
                      {formatNumber(row.article_count)}
                    </td>
                    <td className="py-2 px-4 text-right tabular-nums font-medium">
                      {formatNumber(row.match_count)}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
