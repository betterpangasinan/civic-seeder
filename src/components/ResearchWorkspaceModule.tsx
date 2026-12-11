import React, { useState } from 'react';
import { Download, ExternalLink, FolderPlus, Plus, Trash2 } from 'lucide-react';
import {
  RESEARCH_STATUS_LABELS,
  createId,
  type WorkspaceState,
} from '../services/workspaceStore';
import type { ResearchNote, ResearchStatus } from '../types/biasd';
import { formatUtcTimestamp } from '../utils/format';
import { EmptyState } from './StateViews';

interface ResearchWorkspaceModuleProps {
  workspace: WorkspaceState;
  onUpdateWorkspace: (next: WorkspaceState) => void;
  onOpenStory: (storyId: string) => void;
}

export function ResearchWorkspaceModule({
  workspace,
  onUpdateWorkspace,
  onOpenStory,
}: ResearchWorkspaceModuleProps) {
  const [activeCollectionId, setActiveCollectionId] = useState<string>('all');
  const [newCollectionName, setNewCollectionName] = useState('');
  const [newCollectionDesc, setNewCollectionDesc] = useState('');

  // Note creation form
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteStatus, setNoteStatus] = useState<ResearchStatus>('exploring');
  const [noteCollectionId, setNoteCollectionId] = useState<string>(
    workspace.collections[0]?.id || 'col-general'
  );
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [pendingLinks, setPendingLinks] = useState<Array<{ label: string; url: string }>>([]);

  const handleAddCollection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCollectionName.trim()) return;
    const col = {
      id: createId('col'),
      name: newCollectionName.trim(),
      description: newCollectionDesc.trim(),
      createdAt: new Date().toISOString(),
    };
    onUpdateWorkspace({
      ...workspace,
      collections: [...workspace.collections, col],
    });
    setNewCollectionName('');
    setNewCollectionDesc('');
  };

  const handleAddPendingLink = () => {
    if (!linkUrl.trim()) return;
    setPendingLinks([
      ...pendingLinks,
      { label: linkLabel.trim() || linkUrl.trim(), url: linkUrl.trim() },
    ]);
    setLinkLabel('');
    setLinkUrl('');
  };

  const handleCreateNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() && !noteContent.trim()) return;
    const now = new Date().toISOString();
    const newNote: ResearchNote = {
      id: createId('note'),
      title: noteTitle.trim() || 'Untitled research note',
      content: noteContent.trim(),
      status: noteStatus,
      collectionId: noteCollectionId || null,
      sourceLinks: pendingLinks,
      createdAt: now,
      updatedAt: now,
    };
    onUpdateWorkspace({
      ...workspace,
      notes: [newNote, ...workspace.notes],
    });
    setNoteTitle('');
    setNoteContent('');
    setPendingLinks([]);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `media-intelligence-workspace-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredStories = workspace.bookmarkedStories.filter((s) =>
    activeCollectionId === 'all' ? true : s.collectionId === activeCollectionId
  );
  const filteredOutlets = workspace.savedOutlets.filter((o) =>
    activeCollectionId === 'all' ? true : o.collectionId === activeCollectionId
  );
  const filteredNotes = workspace.notes.filter((n) =>
    activeCollectionId === 'all' ? true : n.collectionId === activeCollectionId
  );

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Private Local Research Workspace
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Stored locally in your browser so saved stories, outlets, source links, and notes remain
            accessible even if the upstream API is unavailable.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportJson}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Workspace JSON</span>
        </button>
      </section>

      {/* Collection Tabs & Creation */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveCollectionId('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              activeCollectionId === 'all'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            All Collections
          </button>
          {workspace.collections.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveCollectionId(c.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                activeCollectionId === c.id
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <form onSubmit={handleAddCollection} className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <input
            type="text"
            value={newCollectionName}
            onChange={(e) => setNewCollectionName(e.target.value)}
            placeholder="New collection name..."
            className="sm:w-56 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
          <input
            type="text"
            value={newCollectionDesc}
            onChange={(e) => setNewCollectionDesc(e.target.value)}
            placeholder="Optional description..."
            className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Add Collection</span>
          </button>
        </form>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Create Note & Notes List */}
        <div className="lg:col-span-7 space-y-6">
          <form
            onSubmit={handleCreateNote}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              New Research Note
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note title..."
                className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
              <select
                value={noteStatus}
                onChange={(e) => setNoteStatus(e.target.value as ResearchStatus)}
                aria-label="Research status"
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                {Object.entries(RESEARCH_STATUS_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              rows={4}
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="Document observations, source discrepancies, or open verification questions..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Attach Source Links
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                  placeholder="Source label (e.g., Official gazette)"
                  className="sm:w-44 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
                <input
                  type="url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
                <button
                  type="button"
                  onClick={handleAddPendingLink}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Attach
                </button>
              </div>
              {pendingLinks.length > 0 && (
                <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1 pt-1">
                  {pendingLinks.map((lnk, i) => (
                    <li key={i} className="flex items-center justify-between">
                      <span className="truncate">
                        {lnk.label} — {lnk.url}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPendingLinks(pendingLinks.filter((_, idx) => idx !== i))}
                        className="text-red-600 ml-2"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <select
                value={noteCollectionId}
                onChange={(e) => setNoteCollectionId(e.target.value)}
                aria-label="Collection"
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                {workspace.collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    Collection: {c.name}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Save Note</span>
              </button>
            </div>
          </form>

          {/* Saved Notes */}
          <div className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Research Notes ({filteredNotes.length})
            </h3>
            {filteredNotes.length === 0 ? (
              <EmptyState
                title="No research notes in this view"
                description="Create a note above to document verified facts, open questions, and primary source URLs."
              />
            ) : (
              filteredNotes.map((note) => (
                <article
                  key={note.id}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {note.title}
                      </h4>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {RESEARCH_STATUS_LABELS[note.status]} · Updated{' '}
                        {formatUtcTimestamp(note.updatedAt)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Update note status"
                        value={note.status}
                        onChange={(e) => {
                          const nextStatus = e.target.value as ResearchStatus;
                          onUpdateWorkspace({
                            ...workspace,
                            notes: workspace.notes.map((n) =>
                              n.id === note.id
                                ? { ...n, status: nextStatus, updatedAt: new Date().toISOString() }
                                : n
                            ),
                          });
                        }}
                        className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      >
                        {Object.entries(RESEARCH_STATUS_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        aria-label="Delete note"
                        onClick={() =>
                          onUpdateWorkspace({
                            ...workspace,
                            notes: workspace.notes.filter((n) => n.id !== note.id),
                          })
                        }
                        className="p-1.5 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {note.content && (
                    <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {note.content}
                    </p>
                  )}
                  {note.sourceLinks.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                      {note.sourceLinks.map((lnk, i) => (
                        <a
                          key={i}
                          href={lnk.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          <span>{lnk.label}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        </div>

        {/* Right: Bookmarked Stories & Saved Outlets */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Bookmarked Stories ({filteredStories.length})
            </h3>
            {filteredStories.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Bookmark stories in Story Explorer to track them here offline.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredStories.map((st) => (
                  <div key={st.storyId} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenStory(st.storyId)}
                        className="text-left text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400"
                      >
                        {st.headline}
                      </button>
                      <button
                        type="button"
                        aria-label="Remove bookmark"
                        onClick={() =>
                          onUpdateWorkspace({
                            ...workspace,
                            bookmarkedStories: workspace.bookmarkedStories.filter(
                              (b) => b.storyId !== st.storyId
                            ),
                          })
                        }
                        className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <select
                        aria-label="Story research status"
                        value={st.status}
                        onChange={(e) =>
                          onUpdateWorkspace({
                            ...workspace,
                            bookmarkedStories: workspace.bookmarkedStories.map((b) =>
                              b.storyId === st.storyId
                                ? { ...b, status: e.target.value as ResearchStatus }
                                : b
                            ),
                          })
                        }
                        className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      >
                        {Object.entries(RESEARCH_STATUS_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Story collection"
                        value={st.collectionId || ''}
                        onChange={(e) =>
                          onUpdateWorkspace({
                            ...workspace,
                            bookmarkedStories: workspace.bookmarkedStories.map((b) =>
                              b.storyId === st.storyId
                                ? { ...b, collectionId: e.target.value || null }
                                : b
                            ),
                          })
                        }
                        className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      >
                        <option value="">No collection</option>
                        {workspace.collections.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Saved Outlets ({filteredOutlets.length})
            </h3>
            {filteredOutlets.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Save outlets from Outlet Explorer to organize monitoring targets.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredOutlets.map((outlet) => (
                  <div key={outlet.outletCode} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {outlet.name}
                        </div>
                        <a
                          href={outlet.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                        >
                          <span>{outlet.url}</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                      <button
                        type="button"
                        aria-label="Remove saved outlet"
                        onClick={() =>
                          onUpdateWorkspace({
                            ...workspace,
                            savedOutlets: workspace.savedOutlets.filter(
                              (o) => o.outletCode !== outlet.outletCode
                            ),
                          })
                        }
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={outlet.note}
                      onChange={(e) =>
                        onUpdateWorkspace({
                          ...workspace,
                          savedOutlets: workspace.savedOutlets.map((o) =>
                            o.outletCode === outlet.outletCode ? { ...o, note: e.target.value } : o
                          ),
                        })
                      }
                      placeholder="Add private monitoring note..."
                      className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
