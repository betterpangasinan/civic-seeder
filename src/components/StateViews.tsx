import React from 'react';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';

export function LoadingRows({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading data">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-14 rounded-lg bg-slate-200/70 dark:bg-slate-800/60 animate-pulse"
        />
      ))}
    </div>
  );
}

export function ErrorNotice({
  title = 'Unable to retrieve data',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
        <div>
          <h3 className="text-sm font-semibold text-red-900 dark:text-red-200">{title}</h3>
          <p className="mt-1 text-sm text-red-700 dark:text-red-300">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 text-red-800 dark:text-red-200 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
      <Inbox className="w-8 h-8 mx-auto text-slate-400 dark:text-slate-500" />
      <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function DataAttributionFooter({
  source,
  timeRange,
  methodologyVersion,
  withheldRowCount,
}: {
  source: string;
  timeRange?: string;
  methodologyVersion?: string;
  withheldRowCount?: number | null;
}) {
  return (
    <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
      <span>Source: {source}</span>
      {timeRange && (
        <>
          <span aria-hidden="true">·</span>
          <span>Window: {timeRange}</span>
        </>
      )}
      {methodologyVersion && (
        <>
          <span aria-hidden="true">·</span>
          <span>Methodology {methodologyVersion}</span>
        </>
      )}
      {withheldRowCount !== null && withheldRowCount !== undefined && (
        <>
          <span aria-hidden="true">·</span>
          <span>Withheld records: {withheldRowCount}</span>
        </>
      )}
    </div>
  );
}
