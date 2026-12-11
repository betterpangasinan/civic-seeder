import React, { useMemo, useState } from 'react';
import { Download, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { createId, type WorkspaceState } from '../services/workspaceStore';
import {
  CIVIC_CATEGORIES,
  EDITORIAL_STATUSES,
  type CivicCategory,
  type EditorialQueueItem,
  type EditorialStatus,
} from '../types/editorial';
import { formatUtcTimestamp } from '../utils/format';
import { EmptyState } from './StateViews';

interface EditorialQueueModuleProps {
  workspace: WorkspaceState;
  onUpdateWorkspace: (next: WorkspaceState) => void;
  onOpenStory: (storyId: string) => void;
}

export function EditorialQueueModule({
  workspace,
  onUpdateWorkspace,
  onOpenStory,
}: EditorialQueueModuleProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | EditorialStatus>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | CivicCategory>('ALL');

  // Manual pitch / reference entry
  const [manualHeadline, setManualHeadline] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [manualSource, setManualSource] = useState('');
  const [manualCategory, setManualCategory] = useState<CivicCategory>('Policy');

  // Per-item new reference link draft state
  const [refDrafts, setRefDrafts] = useState<Record<string, { label: string; url: string }>>({});

  const statusCounts = useMemo(() => {
    const map = new Map<EditorialStatus, number>();
    for (const s of EDITORIAL_STATUSES) map.set(s, 0);
    for (const item of workspace.editorialQueue) {
      map.set(item.status, (map.get(item.status) ?? 0) + 1);
    }
    return map;
  }, [workspace.editorialQueue]);

  const filteredItems = useMemo(() => {
    return workspace.editorialQueue.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (categoryFilter !== 'ALL' && !item.categories.includes(categoryFilter)) return false;
      return true;
    });
  }, [workspace.editorialQueue, statusFilter, categoryFilter]);

  const updateItem = (id: string, patch: Partial<EditorialQueueItem>) => {
    onUpdateWorkspace({
      ...workspace,
      editorialQueue: workspace.editorialQueue.map((item) =>
        item.id === id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item
      ),
    });
  };

  const removeItem = (id: string) => {
    onUpdateWorkspace({
      ...workspace,
      editorialQueue: workspace.editorialQueue.filter((item) => item.id !== id),
    });
  };

  const handleAddManualItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualHeadline.trim()) return;
    const now = new Date().toISOString();
    const nextItem: EditorialQueueItem = {
      id: createId('ed'),
      kind: 'article',
      storyId: null,
      articleId: null,
      headline: manualHeadline.trim(),
      primarySourceName: manualSource.trim() || 'Manual entry',
      outlets: manualSource.trim() ? [manualSource.trim()] : [],
      publishedAt: now,
      originalUrl: manualUrl.trim(),
      categories: [manualCategory],
      status: 'Discovered',
      relevanceTier: 'HIGH',
      relevanceReason: 'Added directly by editorial team.',
      editorialNotes: '',
      referenceLinks: [],
      savedAt: now,
      updatedAt: now,
    };
    onUpdateWorkspace({
      ...workspace,
      editorialQueue: [nextItem, ...workspace.editorialQueue],
    });
    setManualHeadline('');
    setManualUrl('');
    setManualSource('');
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(workspace.editorialQueue, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `civic-tech-ph-editorial-queue-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Editorial Research & Publishing Queue
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Track discovered stories from initial lead through research, drafting, review, and
              publication. Stored locally in your browser.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap self-start sm:self-auto"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Queue JSON</span>
          </button>
        </div>

        {/* Status Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors tabular-nums ${
                statusFilter === 'ALL'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              All ({workspace.editorialQueue.length})
            </button>
            {EDITORIAL_STATUSES.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors tabular-nums ${
                  statusFilter === status
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {status} ({statusCounts.get(status) ?? 0})
              </button>
            ))}
          </div>

          <select
            aria-label="Filter queue by Civic Tech PH category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | CivicCategory)}
            className="w-full sm:w-auto px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          >
            <option value="ALL">All Categories</option>
            {CIVIC_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Lightweight Manual Add Form */}
      <form
        onSubmit={handleAddManualItem}
        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row gap-2.5"
      >
        <input
          type="text"
          value={manualHeadline}
          onChange={(e) => setManualHeadline(e.target.value)}
          placeholder="Add a lead manually (headline or topic)..."
          className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
        />
        <input
          type="text"
          value={manualSource}
          onChange={(e) => setManualSource(e.target.value)}
          placeholder="Source / Agency"
          className="lg:w-40 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
        />
        <input
          type="url"
          value={manualUrl}
          onChange={(e) => setManualUrl(e.target.value)}
          placeholder="https://source-url..."
          className="lg:w-56 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
        />
        <select
          aria-label="Manual lead category"
          value={manualCategory}
          onChange={(e) => setManualCategory(e.target.value as CivicCategory)}
          className="lg:w-36 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
        >
          {CIVIC_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Lead</span>
        </button>
      </form>

      {/* Queue List */}
      {filteredItems.length === 0 ? (
        <EmptyState
          title="Editorial queue is empty for this filter"
          description="Save relevant stories from Editorial Discovery or Story Feed & Archive, or add a manual lead above."
        />
      ) : (
        <div className="space-y-4">
          {filteredItems.map((item) => {
            const draft = refDrafts[item.id] || { label: '', url: '' };
            return (
              <article
                key={item.id}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{item.primarySourceName}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{formatUtcTimestamp(item.publishedAt)}</span>
                      <span aria-hidden="true"> · </span>
                      <span>Saved {formatUtcTimestamp(item.savedAt)}</span>
                    </div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      {item.headline}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {item.relevanceReason}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label="Workflow status"
                      value={item.status}
                      onChange={(e) =>
                        updateItem(item.id, { status: e.target.value as EditorialStatus })
                      }
                      className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    >
                      {EDITORIAL_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>

                    {item.storyId && (
                      <button
                        type="button"
                        onClick={() => onOpenStory(item.storyId!)}
                        className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        Research View
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      aria-label="Remove from queue"
                      className="p-1.5 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Categories */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {CIVIC_CATEGORIES.map((cat) => {
                    const active = item.categories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          const nextCats = active
                            ? item.categories.filter((c) => c !== cat)
                            : [...item.categories, cat];
                          updateItem(item.id, {
                            categories: nextCats.length > 0 ? nextCats : [cat],
                          });
                        }}
                        className={`px-2 py-0.5 text-[11px] rounded border transition-colors ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-950 dark:border-slate-100 font-medium'
                            : 'text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                {/* Editorial Notes */}
                <div>
                  <label
                    htmlFor={`notes-${item.id}`}
                    className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
                  >
                    Editorial Notes
                  </label>
                  <textarea
                    id={`notes-${item.id}`}
                    rows={2}
                    value={item.editorialNotes}
                    onChange={(e) => updateItem(item.id, { editorialNotes: e.target.value })}
                    placeholder="Record pitch angle, claims to check, or FOIA/document links..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>

                {/* Source & Additional References */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    {item.originalUrl && (
                      <a
                        href={item.originalUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        <span>Original Source</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {item.referenceLinks.map((ref, idx) => (
                      <span key={idx} className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
                        <a
                          href={ref.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 underline hover:text-indigo-600 break-all"
                        >
                          <span>{ref.label}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(item.id, {
                              referenceLinks: item.referenceLinks.filter((_, i) => i !== idx),
                            })
                          }
                          className="text-slate-400 hover:text-red-600"
                          aria-label="Remove reference"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={draft.label}
                      onChange={(e) =>
                        setRefDrafts({ ...refDrafts, [item.id]: { ...draft, label: e.target.value } })
                      }
                      placeholder="Reference label (e.g., COA Report)"
                      className="sm:w-48 px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                    <input
                      type="url"
                      value={draft.url}
                      onChange={(e) =>
                        setRefDrafts({ ...refDrafts, [item.id]: { ...draft, url: e.target.value } })
                      }
                      placeholder="https://additional-reference..."
                      className="flex-1 px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!draft.url.trim()) return;
                        updateItem(item.id, {
                          referenceLinks: [
                            ...item.referenceLinks,
                            {
                              label: draft.label.trim() || draft.url.trim(),
                              url: draft.url.trim(),
                            },
                          ],
                        });
                        setRefDrafts({ ...refDrafts, [item.id]: { label: '', url: '' } });
                      }}
                      className="px-3 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      Add Reference
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
