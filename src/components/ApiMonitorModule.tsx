import React, { useEffect, useState } from 'react';
import { RefreshCw, Trash2 } from 'lucide-react';
import { biasdClient } from '../services/biasdClient';
import type { EndpointTelemetry } from '../types/biasd';
import { formatNumber, formatUtcTimestamp } from '../utils/format';

export function ApiMonitorModule() {
  const [telemetry, setTelemetry] = useState<EndpointTelemetry[]>(() =>
    biasdClient.getTelemetrySnapshot()
  );
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(() => biasdClient.getLastSyncAt());
  const [probing, setProbing] = useState(false);

  useEffect(() => {
    const refreshView = () => {
      setTelemetry(biasdClient.getTelemetrySnapshot());
      setLastSyncAt(biasdClient.getLastSyncAt());
    };
    refreshView();
    return biasdClient.subscribe(refreshView);
  }, []);

  const handleControlledProbe = async () => {
    setProbing(true);
    try {
      await Promise.allSettled([
        biasdClient.getOutletStats(true),
        biasdClient.getRecentStories({ limit: 5 }, true),
        biasdClient.getRecentArticles({ limit: 5 }, true),
        biasdClient.getOutletsBasic(true),
        biasdClient.getOutletRatingHistory({ limit: 5 }, true),
        biasdClient.getFramingTopics(true),
        biasdClient.getFramingTrends({ limit: 10 }, true),
        biasdClient.getBlindSpots({ limit: 5 }, true),
      ]);
    } finally {
      setProbing(false);
    }
  };

  const handleClearCache = () => {
    biasdClient.clearCache();
    setTelemetry(biasdClient.getTelemetrySnapshot());
  };

  const rateLimit = biasdClient.getLatestRateLimit();
  const maxWithheld = telemetry.reduce<number | null>((acc, item) => {
    if (item.withheldRowCount === null) return acc;
    return acc === null ? item.withheldRowCount : Math.max(acc, item.withheldRowCount);
  }, null);

  return (
    <div className="space-y-6">
      {/* Control Bar & Summary */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            API Endpoint Health & Rate-Limit Telemetry
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Recorded on demand from live client/proxy requests. No automatic continuous polling is
            performed.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleClearCache}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Cache</span>
          </button>
          <button
            type="button"
            disabled={probing}
            onClick={handleControlledProbe}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${probing ? 'animate-spin' : ''}`} />
            <span>{probing ? 'Probing...' : 'Verify Endpoints'}</span>
          </button>
        </div>
      </section>

      {/* Rate-Limit & Redistribution Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Rate Limit Window</div>
          <div className="mt-1.5 font-display text-xl font-bold tabular-nums">
            {rateLimit.remaining !== null && rateLimit.limit !== null
              ? `${rateLimit.remaining} / ${rateLimit.limit}`
              : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Remaining requests in current quota
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Rate-Limit Reset</div>
          <div className="mt-1.5 font-display text-xl font-bold tabular-nums">
            {rateLimit.resetSeconds !== null ? `${rateLimit.resetSeconds}s` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
            {rateLimit.resetAtIso ? formatUtcTimestamp(rateLimit.resetAtIso) : 'Waiting for header'}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Withheld Row Count
          </div>
          <div className="mt-1.5 font-display text-xl font-bold tabular-nums">
            {maxWithheld !== null ? formatNumber(maxWithheld) : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
            x-corpus-withheld-row-count
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Last Synchronization</div>
          <div className="mt-1.5 text-sm font-semibold tabular-nums">
            {formatUtcTimestamp(lastSyncAt)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
            Proxy: {biasdClient.getBaseUrl()}
          </div>
        </div>
      </div>

      {/* Per-Endpoint Table */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/90 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-medium">Endpoint</th>
                <th className="py-2.5 px-3 font-medium">Availability</th>
                <th className="py-2.5 px-3 font-medium text-right">HTTP</th>
                <th className="py-2.5 px-3 font-medium text-right">Latency</th>
                <th className="py-2.5 px-3 font-medium text-right">Failures</th>
                <th className="py-2.5 px-3 font-medium text-right">Withheld</th>
                <th className="py-2.5 px-4 font-medium">Last Success (UTC)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {telemetry.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-500">
                    No endpoint telemetry captured yet. Click &ldquo;Verify Endpoints&rdquo; above.
                  </td>
                </tr>
              ) : (
                telemetry.map((item) => (
                  <tr key={item.endpoint} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-mono text-slate-900 dark:text-slate-100">
                      <div>{item.endpoint}</div>
                      {item.lastError && (
                        <div className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                          {item.lastError}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-medium whitespace-nowrap">
                      <span
                        className={
                          item.status === 'healthy'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : item.status === 'degraded'
                            ? 'text-amber-700 dark:text-amber-400'
                            : item.status === 'error'
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-slate-500'
                        }
                      >
                        {item.status === 'healthy'
                          ? 'Available'
                          : item.status === 'degraded'
                          ? 'Degraded'
                          : item.status === 'error'
                          ? 'Unavailable'
                          : 'Idle'}
                      </span>
                      {item.cacheHit && (
                        <span className="ml-1.5 text-[11px] text-slate-400">(cached)</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {item.lastHttpCode ?? '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {item.lastDurationMs !== null ? `${item.lastDurationMs} ms` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{item.failureCount}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {item.withheldRowCount !== null ? item.withheldRowCount : '—'}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatUtcTimestamp(item.lastSuccessAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
