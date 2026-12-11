import type {
  BookmarkedStory,
  ResearchCollection,
  ResearchNote,
  ResearchStatus,
  SavedOutlet,
} from '../types/biasd';
import type { EditorialQueueItem } from '../types/editorial';

const STORAGE_KEY = 'media_intel_workspace_v1';

export interface WorkspaceState {
  collections: ResearchCollection[];
  bookmarkedStories: BookmarkedStory[];
  savedOutlets: SavedOutlet[];
  notes: ResearchNote[];
  editorialQueue: EditorialQueueItem[];
}

const DEFAULT_STATE: WorkspaceState = {
  collections: [
    {
      id: 'col-general',
      name: 'General Monitoring',
      description: 'Default collection for exploratory stories, outlets, and observations.',
      createdAt: new Date().toISOString(),
    },
  ],
  bookmarkedStories: [],
  savedOutlets: [],
  notes: [],
  editorialQueue: [],
};

export function loadWorkspace(): WorkspaceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;

    const bookmarkedStories = Array.isArray(parsed.bookmarkedStories) ? parsed.bookmarkedStories : [];
    let editorialQueue = Array.isArray(parsed.editorialQueue) ? parsed.editorialQueue : [];

    // Migrate any earlier bookmarked stories seamlessly if editorialQueue is empty
    if (editorialQueue.length === 0 && bookmarkedStories.length > 0) {
      editorialQueue = bookmarkedStories.map((b) => ({
        id: createId('ed'),
        kind: 'story' as const,
        storyId: b.storyId,
        articleId: null,
        headline: b.headline,
        primarySourceName: b.outlets[0] || 'Multiple outlets',
        outlets: b.outlets,
        publishedAt: b.lastSeenAt,
        originalUrl: '',
        categories: ['Policy'],
        status: b.status === 'archived' ? 'Archived' : b.status === 'drafting' ? 'For Writing' : b.status === 'verifying' ? 'For Research' : 'Discovered',
        relevanceTier: 'MODERATE',
        relevanceReason: 'Migrated from earlier Research Workspace bookmark.',
        editorialNotes: '',
        referenceLinks: [],
        savedAt: b.savedAt,
        updatedAt: b.savedAt,
      }));
    }

    return {
      collections: Array.isArray(parsed.collections) && parsed.collections.length > 0
        ? parsed.collections
        : DEFAULT_STATE.collections,
      bookmarkedStories,
      savedOutlets: Array.isArray(parsed.savedOutlets) ? parsed.savedOutlets : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      editorialQueue,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function saveWorkspace(state: WorkspaceState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}`;
}

export const RESEARCH_STATUS_LABELS: Record<ResearchStatus, string> = {
  exploring: 'Exploring',
  verifying: 'Verifying Sources',
  drafting: 'Drafting Brief',
  archived: 'Archived',
};
