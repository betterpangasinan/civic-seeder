import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Columns2,
  ExternalLink,
  FileText,
  HelpCircle,
  Info,
  ShieldCheck,
} from 'lucide-react';
import {
  assessStorySummary,
  buildResearchBriefScaffold,
} from '../services/editorialRelevance';
import type { OutletDirectoryEntry, StoryDetail } from '../types/biasd';
import {
  CIVIC_CATEGORIES,
  EDITORIAL_STATUSES,
  type CivicCategory,
  type EditorialStatus,
} from '../types/editorial';
import { formatNumber, formatUtcTimestamp } from '../utils/format';
import { DataAttributionFooter } from './StateViews';

interface StoryResearchViewProps {
  story: StoryDetail;
  outlets: OutletDirectoryEntry[];
  isQueued: boolean;
  existingStatus?: EditorialStatus;
  onSaveToQueue: (payload: {
    story: StoryDetail;
    categories: CivicCategory[];
    status: EditorialStatus;
    notes: string;
  }) => void;
  onOpenComparison: (storyId: string) => void;
}

export function StoryResearchView({
  story,
  outlets,
  isQueued,
  existingStatus,
  onSaveToQueue,
  onOpenComparison,
}: StoryResearchViewProps) {
  const outletNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of outlets) map.set(o.outlet_code, o.name);
    return map;
  }, [outlets]);

  const assessment = useMemo(
    () =>
      assessStorySummary({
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
      }),
    [story]
  );

  const briefScaffold = useMemo(
    () => buildResearchBriefScaffold(story, assessment, outletNameMap),
    [story, assessment, outletNameMap]
  );

  const [selectedCategories, setSelectedCategories] = useState<CivicCategory[]>(
    assessment.suggestedCategories
  );
  const [selectedStatus, setSelectedStatus] = useState<EditorialStatus>(
    existingStatus || 'For Research'
  );
  const [notes, setNotes] = useState('');
  const [showBriefScaffold, setShowBriefScaffold] = useState(false);

  const toggleCategory = (cat: CivicCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const primaryArticle = story.article[0];

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-6">
      {/* Header & Primary Attribution */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          <span>
            <strong
              className={
                assessment.tier === 'HIGH'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : assessment.tier === 'MODERATE'
                  ? 'text-indigo-700 dark:text-indigo-400'
                  : 'text-slate-600 dark:text-slate-400'
              }
            >
              {assessment.tierLabel}
            </strong>
            <span aria-hidden="true"> · </span>
            <span>{assessment.primaryCategory}</span>
            <span aria-hidden="true"> · </span>
            <span>
              {story.outlet_count} {story.outlet_count === 1 ? 'publication' : 'publications'}
            </span>
            <span aria-hidden="true"> · </span>
            <span>{formatUtcTimestamp(story.last_seen_at)}</span>
          </span>
          {story.article.length > 1 && (
            <button
              type="button"
              onClick={() => onOpenComparison(story.story_id)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Compare {story.article.length} articles</span>
            </button>
          )}
        </div>

        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 leading-snug">
          {story.headline}
        </h2>

        <div className="text-xs text-slate-600 dark:text-slate-300">
          Publications:{' '}
          {story.outlet.map((code) => outletNameMap.get(code) || code).join(', ')}
          {story.entity_label.length > 0 && (
            <>
              {' '}
              <span aria-hidden="true">·</span> Entities: {story.entity_label.join(', ')}
            </>
          )}
        </div>

        {primaryArticle && (
          <div className="pt-1">
            <a
              href={primaryArticle.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-400 hover:underline"
            >
              <span>
                Read original article at{' '}
                {outletNameMap.get(primaryArticle.outlet_code) || primaryArticle.outlet_code}
              </span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </div>

      {/* Editorial Relevance Explanation */}
      <section className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
          <Info className="w-4 h-4 text-slate-500 shrink-0" />
          <span>Why this matters to Civic Tech PH ({assessment.tierLabel})</span>
        </div>
        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          {assessment.explanation}
        </p>
      </section>

      {/* Excerpt & Source Articles */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Related Articles & Available Excerpts ({story.article.length})
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Full article text is not redistributed by biasd.news—follow original links to read in full.
          </span>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md">
          {story.article.map((art) => (
            <article key={art.article_id} className="p-4 space-y-1.5">
              <div className="flex items-start justify-between gap-3">
                <a
                  href={art.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 inline-flex items-start gap-1.5 min-w-0 break-words"
                >
                  <span>{art.title}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-1 text-slate-400" />
                </a>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {outletNameMap.get(art.outlet_code) || art.outlet_code}
                </span>
                <span aria-hidden="true"> · </span>
                <span>{formatUtcTimestamp(art.published_at)}</span>
                {art.word_count !== null && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span>{formatNumber(art.word_count)} words</span>
                  </>
                )}
              </div>
              {art.body_excerpt ? (
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
                  “{art.body_excerpt}”
                </p>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 italic pt-0.5">
                  Excerpt unavailable via API.{' '}
                  <a
                    href={art.url}
                    target="_blank"
                    rel="noreferrer"
                    className="underline hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    Open original article
                  </a>
                </p>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* Research Questions & Verification Checklist */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-md border border-slate-200 dark:border-slate-800 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <HelpCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>Suggested Research Questions</span>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
            {assessment.researchQuestions.map((q, i) => (
              <li key={i} className="leading-relaxed">
                {q}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-md border border-slate-200 dark:border-slate-800 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Verification Checklist</span>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
            {assessment.verificationChecklist.map((v, i) => (
              <li key={i} className="leading-relaxed">
                {v}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Future AI-Assisted Research Brief Structure (Source-Grounded Scaffold) */}
      <section className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
        <button
          type="button"
          onClick={() => setShowBriefScaffold((s) => !s)}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>
            {showBriefScaffold ? 'Hide' : 'Preview'} Structured Research Brief Template
          </span>
        </button>

        {showBriefScaffold && (
          <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3 text-xs">
            <div className="text-slate-500 dark:text-slate-400">
              Source-grounded brief template separating observed metadata, reported claims,
              editorial angle, and verification tasks (ready for optional AI synthesis).
            </div>
            <div>
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                1. Verified Cluster Metadata
              </div>
              <ul className="list-disc pl-4 mt-1 space-y-0.5 text-slate-600 dark:text-slate-300">
                {briefScaffold.verifiedInformation.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                2. Source-Reported Claims & Excerpts
              </div>
              <ul className="list-disc pl-4 mt-1 space-y-0.5 text-slate-600 dark:text-slate-300">
                {briefScaffold.sourceReportedClaims.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                3. Editorial Framing Prompt
              </div>
              <p className="mt-1 text-slate-600 dark:text-slate-300">
                {briefScaffold.editorialInterpretationPrompt}
              </p>
            </div>
            <div>
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                4. Requires Independent Verification
              </div>
              <ul className="list-disc pl-4 mt-1 space-y-0.5 text-slate-600 dark:text-slate-300">
                {briefScaffold.requiresVerification.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>

      {/* Save to Editorial Queue Box */}
      <section className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {isQueued ? 'Saved in Editorial Queue' : 'Add to Civic Tech PH Editorial Queue'}
          </div>
          {isQueued && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Queued ({existingStatus})</span>
            </span>
          )}
        </div>

        <div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            Assign Editorial Categories (select one or more)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CIVIC_CATEGORIES.map((cat) => {
              const active = selectedCategories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleCategory(cat)}
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-950 dark:border-slate-100 font-medium'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="queue-status-select"
              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              Workflow Status
            </label>
            <select
              id="queue-status-select"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as EditorialStatus)}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              {EDITORIAL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor="queue-initial-note"
              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              Editorial Note (optional)
            </label>
            <input
              id="queue-initial-note"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Angle, documents to request, or pitch note..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() =>
              onSaveToQueue({
                story,
                categories: selectedCategories.length > 0 ? selectedCategories : ['Policy'],
                status: selectedStatus,
                notes,
              })
            }
            className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors"
          >
            {isQueued ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
            <span>{isQueued ? 'Update in Editorial Queue' : 'Save to Editorial Queue'}</span>
          </button>
        </div>
      </section>

      <DataAttributionFooter source={`GET /v1/story/${story.story_id}`} />
    </div>
  );
}
