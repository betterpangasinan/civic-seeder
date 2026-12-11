import React, { useEffect, useState } from 'react';
import { AlertTriangle, ExternalLink } from 'lucide-react';
import { biasdClient } from '../services/biasdClient';
import type { BlindSpotCandidate, StoryDetail, StorySummary } from '../types/biasd';
import { formatCodeLabel, formatUtcTimestamp } from '../utils/format';
import { DataAttributionFooter, ErrorNotice, LoadingRows } from './StateViews';

interface CoverageGapsModuleProps {
  recentStories: StorySummary[];
  onOpenStory: (storyId: string) => void;
  refreshSignal: number;
}

export function CoverageGapsModule({
  recentStories,
  onOpenStory,
  refreshSignal,
}: CoverageGapsModuleProps) {
  const [candidates, setCandidates] = useState<BlindSpotCandidate[]>([]);
  const [reason, setReason] = useState<string | null>(null);
  const [generatedAt, setGeneratedAt] = useState<string>('');
  const [methodologyVersion, setMethodologyVersion] = useState<string>('');
  const [withheldRowCount, setWithheldRowCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Exploratory audit inspection on a real story cluster
  const [selectedAuditStoryId, setSelectedAuditStoryId] = useState<string>('');
  const [auditStoryDetail, setAuditStoryDetail] = useState<StoryDetail | null>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadBlindSpots() {
      setLoading(true);
      setError(null);
      try {
        const res = await biasdClient.getBlindSpots({ limit: 50, offset: 0 }, refreshSignal > 0);
        if (cancelled) return;
        setCandidates(res.data.row || []);
        setReason(res.data.reason || null);
        setGeneratedAt(res.data.generated_at);
        setMethodologyVersion(res.data.methodology_version);
        setWithheldRowCount(res.withheldRowCount);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to fetch blind-spot candidates.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadBlindSpots();
    return () => {
      cancelled = true;
    };
  }, [refreshSignal]);

  const multiStories = recentStories.filter((s) => s.outlet_count >= 2);
  const activeAuditId = selectedAuditStoryId || multiStories[0]?.story_id || '';

  useEffect(() => {
    if (!activeAuditId) return;
    let cancelled = false;
    async function loadAudit() {
      setLoadingAudit(true);
      try {
        const res = await biasdClient.getStoryDetail(activeAuditId);
        if (!cancelled) setAuditStoryDetail(res.data);
      } catch {
        if (!cancelled) setAuditStoryDetail(null);
      } finally {
        if (!cancelled) setLoadingAudit(false);
      }
    }
    loadAudit();
    return () => {
      cancelled = true;
    };
  }, [activeAuditId]);

  return (
    <div className="space-y-6">
      {/* Mandatory Experimental Label */}
      <div className="rounded-lg border border-amber-300 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/30 p-4 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
        <div>
          <h2 className="font-display text-sm font-bold text-amber-950 dark:text-amber-200">
            Experimental research leads – not validated findings.
          </h2>
          <p className="mt-1 text-xs text-amber-900/90 dark:text-amber-300 leading-relaxed">
            Per biasd.news API specifications, coverage-gap and story-grouping methodologies have
            not passed their validation gate. Absence of an article in this corpus can stem from
            scraper limits, feed coverage, paywalls, editorial focus, or clustering thresholds—never
            automatically conclude that an outlet deliberately ignored, suppressed, or censored a
            story.
          </p>
        </div>
      </div>

      {error && <ErrorNotice message={error} />}

      {/* Blind-Spot Endpoint Results */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              API Blind-Spot Candidates (<code className="font-mono">/v1/blind-spot</code>)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Direct output from the public coverage-gap candidate endpoint.
            </p>
          </div>
          {methodologyVersion && (
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {methodologyVersion}
            </span>
          )}
        </div>

        {loading ? (
          <LoadingRows rows={3} />
        ) : candidates.length === 0 ? (
          <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-5 text-sm text-slate-700 dark:text-slate-300 space-y-2">
            <div className="font-medium">No blind-spot candidates returned by the API</div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              The live <code className="font-mono">/v1/blind-spot</code> endpoint returned an empty
              row array
              {reason ? (
                <>
                  {' '}
                  with API reason code:{' '}
                  <code className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {reason}
                  </code>
                </>
              ) : (
                '.'
              )}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              This dashboard never fabricates coverage-gap records when the upstream endpoint
              withholds or returns zero candidates.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {candidates.map((cand, idx) => (
              <div key={cand.story_id || idx} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {cand.headline || `Candidate ${cand.story_id || idx + 1}`}
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {cand.topic_code ? `Topic: ${formatCodeLabel(cand.topic_code)} · ` : ''}
                      {cand.last_seen_at ? formatUtcTimestamp(cand.last_seen_at) : ''}
                    </div>
                  </div>
                  {cand.story_id && (
                    <button
                      type="button"
                      onClick={() => onOpenStory(cand.story_id!)}
                      className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
                    >
                      Inspect story
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <DataAttributionFooter
          source="GET /v1/blind-spot"
          timeRange={generatedAt ? `Generated ${formatUtcTimestamp(generatedAt)}` : undefined}
          methodologyVersion={methodologyVersion}
          withheldRowCount={withheldRowCount}
        />
      </section>

      {/* Story-Level Audit Metadata Inspector */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Story-Level Audit Roster Inspection (Unvalidated Metadata)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Inspect the raw <code className="font-mono">audit</code> metadata attached to
              individual multi-outlet story clusters.
            </p>
          </div>
          {multiStories.length > 0 && (
            <select
              aria-label="Select story for audit inspection"
              value={activeAuditId}
              onChange={(e) => setSelectedAuditStoryId(e.target.value)}
              className="w-full sm:w-80 max-w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              {multiStories.slice(0, 15).map((s) => (
                <option key={s.story_id} value={s.story_id}>
                  {s.headline}
                </option>
              ))}
            </select>
          )}
        </div>

        {loadingAudit ? (
          <LoadingRows rows={3} />
        ) : auditStoryDetail?.audit ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
              <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <div className="text-slate-500 dark:text-slate-400">Audit Confidence</div>
                <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                  {auditStoryDetail.audit.confidence}
                </div>
              </div>
              <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <div className="text-slate-500 dark:text-slate-400">Covered Outlets</div>
                <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                  {auditStoryDetail.audit.covered_outlet.length}
                </div>
              </div>
              <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <div className="text-slate-500 dark:text-slate-400">Roster Missing Count</div>
                <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                  {auditStoryDetail.audit.missing_outlet.length}
                </div>
              </div>
              <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <div className="text-slate-500 dark:text-slate-400">Blind-Spot Flagged</div>
                <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                  {auditStoryDetail.audit.is_blind_spot ? 'Yes' : 'No'}
                </div>
              </div>
            </div>

            {auditStoryDetail.audit.missing_outlet.length > 0 && (
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-2 px-3 font-medium">outlet_code</th>
                      <th className="py-2 px-3 font-medium">stance_bucket</th>
                      <th className="py-2 px-3 font-medium text-right">bucket_coverage_share</th>
                      <th className="py-2 px-3 font-medium">split_significant</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {auditStoryDetail.audit.missing_outlet.map((m) => (
                      <tr key={m.outlet_code}>
                        <td className="py-2 px-3 font-mono">{m.outlet_code}</td>
                        <td className="py-2 px-3">{m.stance_bucket}</td>
                        <td className="py-2 px-3 text-right tabular-nums">
                          {m.bucket_coverage_share}
                        </td>
                        <td className="py-2 px-3">
                          {m.is_split_significant ? 'true' : 'false'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => onOpenStory(auditStoryDetail.story_id)}
                className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Inspect original sources in Story Explorer</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select a multi-outlet story above to inspect its raw audit metadata.
          </p>
        )}

        <DataAttributionFooter
          source={activeAuditId ? `GET /v1/story/${activeAuditId}` : 'GET /v1/story/{story_id}'}
        />
      </section>
    </div>
  );
}
