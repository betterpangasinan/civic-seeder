import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiMonitorModule } from './components/ApiMonitorModule';
import { CoverageComparisonModule } from './components/CoverageComparisonModule';
import { CoverageGapsModule } from './components/CoverageGapsModule';
import { EditorialDiscoveryModule } from './components/EditorialDiscoveryModule';
import { EditorialQueueModule } from './components/EditorialQueueModule';
import { FramingAnalysisModule } from './components/FramingAnalysisModule';
import { LayoutShell, type NavSection } from './components/LayoutShell';
import { OutletExplorerModule } from './components/OutletExplorerModule';
import { StoryExplorerModule } from './components/StoryExplorerModule';
import { biasdClient } from './services/biasdClient';
import { assessStorySummary } from './services/editorialRelevance';
import {
  createId,
  loadWorkspace,
  saveWorkspace,
  type WorkspaceState,
} from './services/workspaceStore';
import type {
  FramingTopicRow,
  OutletDirectoryEntry,
  RecentArticle,
  StoryDetail,
  StorySummary,
} from './types/biasd';
import type {
  CivicCategory,
  EditorialQueueItem,
  EditorialStatus,
  RelevanceAssessment,
} from './types/editorial';

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('discovery');
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('media_intel_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [workspace, setWorkspace] = useState<WorkspaceState>(() => loadWorkspace());
  const [selectedStoryId, setSelectedStoryId] = useState<string | null>(null);
  const [comparisonStoryId, setComparisonStoryId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshSignal, setRefreshSignal] = useState(0);

  const [recentStories, setRecentStories] = useState<StorySummary[]>([]);
  const [multiOutletStories, setMultiOutletStories] = useState<StorySummary[]>([]);
  const [recentArticles, setRecentArticles] = useState<RecentArticle[]>([]);
  const [outlets, setOutlets] = useState<OutletDirectoryEntry[]>([]);
  const [framingTopics, setFramingTopics] = useState<FramingTopicRow[]>([]);
  const [withheldRowCount, setWithheldRowCount] = useState<number | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('media_intel_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage failure
    }
  }, [isDark]);

  const handleUpdateWorkspace = useCallback((next: WorkspaceState) => {
    setWorkspace(next);
    saveWorkspace(next);
  }, []);

  const loadCoreData = useCallback(async (bypassCache = false) => {
    setLoading(true);
    setError(null);

    const cutoff48h = Date.now() - 48 * 3600 * 1000;
    const initialOffsets = [0, 100, 200, 300, 400, 500, 600, 700];

    const [initialBatches, articlesRes, outletsRes, topicsRes] = await Promise.all([
      Promise.allSettled(
        initialOffsets.map((offset) =>
          biasdClient.getRecentStories({ limit: 100, offset, sort: 'recent' }, bypassCache)
        )
      ),
      biasdClient.getRecentArticles({ limit: 100 }, bypassCache).then(
        (value) => ({ status: 'fulfilled' as const, value }),
        (reason) => ({ status: 'rejected' as const, reason })
      ),
      biasdClient.getOutletDirectory(bypassCache).then(
        (value) => ({ status: 'fulfilled' as const, value }),
        (reason) => ({ status: 'rejected' as const, reason })
      ),
      biasdClient.getFramingTopics(bypassCache).then(
        (value) => ({ status: 'fulfilled' as const, value }),
        (reason) => ({ status: 'rejected' as const, reason })
      ),
    ]);

    const errors: string[] = [];
    const withheldList: number[] = [];

    const storyMap = new Map<string, StorySummary>();
    let fulfilledBatches = 0;
    let oldestSeenMs = Date.now();

    for (const res of initialBatches) {
      if (res.status === 'fulfilled') {
        fulfilledBatches += 1;
        const rows = res.value.data.row || [];
        for (const row of rows) {
          const ts = Date.parse(row.last_seen_at);
          if (!Number.isNaN(ts) && ts < oldestSeenMs) {
            oldestSeenMs = ts;
          }
          if (!storyMap.has(row.story_id)) {
            storyMap.set(row.story_id, row);
          }
        }
        if (res.value.withheldRowCount !== null) {
          withheldList.push(res.value.withheldRowCount);
        }
      }
    }

    // If high-volume news pushed the 48-hour mark past offset 700, fetch additional pages up to offset 1100
    if (fulfilledBatches > 0 && oldestSeenMs >= cutoff48h) {
      const extraOffsets = [800, 900, 1000, 1100];
      const extraBatches = await Promise.allSettled(
        extraOffsets.map((offset) =>
          biasdClient.getRecentStories({ limit: 100, offset, sort: 'recent' }, bypassCache)
        )
      );
      for (const res of extraBatches) {
        if (res.status === 'fulfilled') {
          for (const row of res.value.data.row || []) {
            if (!storyMap.has(row.story_id)) {
              storyMap.set(row.story_id, row);
            }
          }
        }
      }
    }

    if (fulfilledBatches === 0) {
      const firstRejected = initialBatches.find((r) => r.status === 'rejected');
      const msg =
        firstRejected && firstRejected.status === 'rejected'
          ? firstRejected.reason?.message
          : 'failed';
      errors.push(`Stories: ${msg || 'failed'}`);
    } else {
      const mergedStories = Array.from(storyMap.values())
        .filter((s) => {
          const ts = Date.parse(s.last_seen_at);
          return Number.isNaN(ts) || ts >= cutoff48h;
        })
        .sort((a, b) => b.last_seen_at.localeCompare(a.last_seen_at));
      setRecentStories(mergedStories);
      setMultiOutletStories(mergedStories.filter((s) => s.outlet_count >= 2));
    }

    if (articlesRes.status === 'fulfilled') {
      const freshArticles = (articlesRes.value.data.row || []).filter((a) => {
        const ts = Date.parse(a.published_at);
        return Number.isNaN(ts) || ts >= cutoff48h;
      });
      setRecentArticles(freshArticles);
      if (articlesRes.value.withheldRowCount !== null) {
        withheldList.push(articlesRes.value.withheldRowCount);
      }
    } else {
      errors.push(`Articles: ${articlesRes.reason?.message || 'failed'}`);
    }

    if (outletsRes.status === 'fulfilled') {
      setOutlets(outletsRes.value.outlets);
      if (outletsRes.value.withheldRowCount !== null) {
        withheldList.push(outletsRes.value.withheldRowCount);
      }
    } else {
      errors.push(`Outlets: ${outletsRes.reason?.message || 'failed'}`);
    }

    if (topicsRes.status === 'fulfilled') {
      setFramingTopics(topicsRes.value.data.row || []);
    }

    setWithheldRowCount(withheldList.length > 0 ? Math.max(...withheldList) : null);
    setLastSyncAt(biasdClient.getLastSyncAt());

    if (errors.length > 0 && errors.length >= 2) {
      setError(`Unable to reach biasd.news endpoints (${errors[0]}).`);
    } else if (errors.length > 0) {
      setError(`Partial sync warning: ${errors.join(' · ')}`);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadCoreData(false);
  }, [loadCoreData]);

  const handleRefreshAll = async () => {
    setRefreshSignal((s) => s + 1);
    await loadCoreData(true);
  };

  const outletNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of outlets) map.set(o.outlet_code, o.name);
    return map;
  }, [outlets]);

  const queuedStoryIds = useMemo(
    () =>
      new Set(
        workspace.editorialQueue.map((item) => item.storyId).filter((id): id is string => Boolean(id))
      ),
    [workspace.editorialQueue]
  );

  const queuedArticleIds = useMemo(
    () =>
      new Set(
        workspace.editorialQueue
          .map((item) => item.articleId)
          .filter((id): id is string => Boolean(id))
      ),
    [workspace.editorialQueue]
  );

  const savedOutletCodes = useMemo(
    () => new Set(workspace.savedOutlets.map((o) => o.outletCode)),
    [workspace.savedOutlets]
  );

  const getQueueStatus = useCallback(
    (storyId: string): EditorialStatus | undefined => {
      return workspace.editorialQueue.find((q) => q.storyId === storyId)?.status;
    },
    [workspace.editorialQueue]
  );

  const handleQuickSaveStory = (story: StorySummary, assessment?: RelevanceAssessment) => {
    const exists = queuedStoryIds.has(story.story_id);
    if (exists) {
      handleUpdateWorkspace({
        ...workspace,
        editorialQueue: workspace.editorialQueue.filter((q) => q.storyId !== story.story_id),
      });
      return;
    }

    const evalResult = assessment || assessStorySummary(story);
    const now = new Date().toISOString();
    const outletNames = story.outlet.map((c) => outletNameMap.get(c) || c);
    const newItem: EditorialQueueItem = {
      id: createId('ed'),
      kind: 'story',
      storyId: story.story_id,
      articleId: null,
      headline: story.headline,
      primarySourceName: outletNames[0] || 'Multiple outlets',
      outlets: outletNames,
      publishedAt: story.last_seen_at,
      originalUrl: '',
      categories: evalResult.suggestedCategories,
      status: 'Discovered',
      relevanceTier: evalResult.tier,
      relevanceReason: evalResult.explanation,
      editorialNotes: '',
      referenceLinks: [],
      savedAt: now,
      updatedAt: now,
    };
    handleUpdateWorkspace({
      ...workspace,
      editorialQueue: [newItem, ...workspace.editorialQueue],
    });
  };

  const handleQuickSaveArticle = (article: RecentArticle, assessment: RelevanceAssessment) => {
    const exists = queuedArticleIds.has(article.article_id);
    if (exists) {
      handleUpdateWorkspace({
        ...workspace,
        editorialQueue: workspace.editorialQueue.filter((q) => q.articleId !== article.article_id),
      });
      return;
    }

    const now = new Date().toISOString();
    const pubName = outletNameMap.get(article.outlet_code) || article.outlet_code;
    const newItem: EditorialQueueItem = {
      id: createId('ed'),
      kind: 'article',
      storyId: article.story_id,
      articleId: article.article_id,
      headline: article.title,
      primarySourceName: pubName,
      outlets: [pubName],
      publishedAt: article.published_at,
      originalUrl: article.url,
      categories: assessment.suggestedCategories,
      status: 'Discovered',
      relevanceTier: assessment.tier,
      relevanceReason: assessment.explanation,
      editorialNotes: '',
      referenceLinks: [],
      savedAt: now,
      updatedAt: now,
    };
    handleUpdateWorkspace({
      ...workspace,
      editorialQueue: [newItem, ...workspace.editorialQueue],
    });
  };

  const handleSaveDetailToQueue = ({
    story,
    categories,
    status,
    notes,
  }: {
    story: StoryDetail;
    categories: CivicCategory[];
    status: EditorialStatus;
    notes: string;
  }) => {
    const existing = workspace.editorialQueue.find((q) => q.storyId === story.story_id);
    const evalResult = assessStorySummary({
      story_id: story.story_id,
      headline: story.headline,
      article_count: story.article_count,
      outlet_count: story.outlet_count,
      first_seen_at: story.first_seen_at,
      last_seen_at: story.last_seen_at,
      outlet: story.outlet,
      category_code: story.category_code,
      image_url: story.image_url,
      image_outlet_code: story.image_outlet_code,
      entity: story.entity,
      entity_label: story.entity_label,
      axis_topic_code: story.axis_topic_code,
    });
    const now = new Date().toISOString();
    const outletNames = story.outlet.map((c) => outletNameMap.get(c) || c);
    const primaryUrl = story.article[0]?.url || '';
    const extraRefs = story.article.slice(1).map((a) => ({
      label: outletNameMap.get(a.outlet_code) || a.outlet_code,
      url: a.url,
    }));

    if (existing) {
      handleUpdateWorkspace({
        ...workspace,
        editorialQueue: workspace.editorialQueue.map((q) =>
          q.id === existing.id
            ? {
                ...q,
                categories,
                status,
                editorialNotes: notes.trim() ? notes.trim() : q.editorialNotes,
                originalUrl: q.originalUrl || primaryUrl,
                updatedAt: now,
              }
            : q
        ),
      });
    } else {
      const newItem: EditorialQueueItem = {
        id: createId('ed'),
        kind: 'story',
        storyId: story.story_id,
        articleId: null,
        headline: story.headline,
        primarySourceName: outletNames[0] || 'Multiple outlets',
        outlets: outletNames,
        publishedAt: story.last_seen_at,
        originalUrl: primaryUrl,
        categories,
        status,
        relevanceTier: evalResult.tier,
        relevanceReason: evalResult.explanation,
        editorialNotes: notes.trim(),
        referenceLinks: extraRefs,
        savedAt: now,
        updatedAt: now,
      };
      handleUpdateWorkspace({
        ...workspace,
        editorialQueue: [newItem, ...workspace.editorialQueue],
      });
    }
  };

  const handleToggleSaveOutlet = (outlet: OutletDirectoryEntry) => {
    const exists = savedOutletCodes.has(outlet.outlet_code);
    if (exists) {
      handleUpdateWorkspace({
        ...workspace,
        savedOutlets: workspace.savedOutlets.filter((o) => o.outletCode !== outlet.outlet_code),
      });
    } else {
      handleUpdateWorkspace({
        ...workspace,
        savedOutlets: [
          {
            outletCode: outlet.outlet_code,
            name: outlet.name,
            url: outlet.url,
            savedAt: new Date().toISOString(),
            collectionId: workspace.collections[0]?.id || null,
            note: '',
          },
          ...workspace.savedOutlets,
        ],
      });
    }
  };

  const handleOpenStory = (storyId: string) => {
    setSelectedStoryId(storyId);
    setActiveSection('stories');
  };

  const handleOpenComparison = (storyId: string) => {
    setComparisonStoryId(storyId);
    setActiveSection('comparison');
  };

  return (
    <LayoutShell
      activeSection={activeSection}
      onNavigate={setActiveSection}
      isDark={isDark}
      onToggleTheme={() => setIsDark((d) => !d)}
      onRefresh={handleRefreshAll}
      isRefreshing={loading}
      lastSyncAt={lastSyncAt}
      queueCount={workspace.editorialQueue.length}
    >
      {activeSection === 'discovery' && (
        <EditorialDiscoveryModule
          loading={loading}
          error={error}
          onRetry={() => loadCoreData(true)}
          recentStories={recentStories}
          multiOutletStories={multiOutletStories}
          recentArticles={recentArticles}
          outlets={outlets}
          queuedStoryIds={queuedStoryIds}
          queuedArticleIds={queuedArticleIds}
          onOpenStory={handleOpenStory}
          onQuickSaveStory={(st, assessment) => handleQuickSaveStory(st, assessment)}
          onQuickSaveArticle={handleQuickSaveArticle}
          onOpenComparison={handleOpenComparison}
          lastSyncAt={lastSyncAt}
          withheldRowCount={withheldRowCount}
        />
      )}

      {activeSection === 'stories' && (
        <StoryExplorerModule
          outlets={outlets}
          selectedStoryId={selectedStoryId}
          onSelectStoryId={setSelectedStoryId}
          onOpenComparison={handleOpenComparison}
          bookmarkedStoryIds={queuedStoryIds}
          getQueueStatus={getQueueStatus}
          onToggleBookmarkStory={(st) => handleQuickSaveStory(st)}
          onSaveToQueue={handleSaveDetailToQueue}
          refreshSignal={refreshSignal}
        />
      )}

      {activeSection === 'queue' && (
        <EditorialQueueModule
          workspace={workspace}
          onUpdateWorkspace={handleUpdateWorkspace}
          onOpenStory={handleOpenStory}
        />
      )}

      {activeSection === 'comparison' && (
        <CoverageComparisonModule
          recentStories={multiOutletStories.length > 0 ? multiOutletStories : recentStories}
          outlets={outlets}
          selectedStoryId={comparisonStoryId || selectedStoryId}
          onSelectStoryId={setComparisonStoryId}
          refreshSignal={refreshSignal}
        />
      )}

      {activeSection === 'outlets' && (
        <OutletExplorerModule
          outlets={outlets}
          loading={loading}
          error={error}
          onRetry={() => loadCoreData(true)}
          savedOutletCodes={savedOutletCodes}
          onToggleSaveOutlet={handleToggleSaveOutlet}
          refreshSignal={refreshSignal}
        />
      )}

      {activeSection === 'framing' && (
        <FramingAnalysisModule
          framingTopics={framingTopics}
          outlets={outlets}
          loadingInitial={loading}
          refreshSignal={refreshSignal}
        />
      )}

      {activeSection === 'gaps' && (
        <CoverageGapsModule
          recentStories={recentStories}
          onOpenStory={handleOpenStory}
          refreshSignal={refreshSignal}
        />
      )}

      {activeSection === 'monitor' && <ApiMonitorModule />}
    </LayoutShell>
  );
}
