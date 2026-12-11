export const CIVIC_CATEGORIES = [
  'Open Data',
  'Budget',
  'Elections',
  'Policy',
  'Digital Services',
  'Tools',
  'Opinion',
  'Community',
  'Videos',
  'Events',
] as const;

export type CivicCategory = (typeof CIVIC_CATEGORIES)[number];

export const EDITORIAL_STATUSES = [
  'Discovered',
  'For Research',
  'For Writing',
  'For Review',
  'Published',
  'Archived',
] as const;

export type EditorialStatus = (typeof EDITORIAL_STATUSES)[number];

export type RelevanceTier = 'HIGH' | 'MODERATE' | 'LOW' | 'NONE';

export interface RelevanceAssessment {
  tier: RelevanceTier;
  tierLabel: string;
  score: number;
  explanation: string;
  matchedSignals: string[];
  primaryCategory: CivicCategory;
  suggestedCategories: CivicCategory[];
  researchQuestions: string[];
  verificationChecklist: string[];
}

export interface EditorialQueueItem {
  id: string;
  kind: 'story' | 'article';
  storyId: string | null;
  articleId: string | null;
  headline: string;
  primarySourceName: string;
  outlets: string[];
  publishedAt: string;
  originalUrl: string;
  categories: CivicCategory[];
  status: EditorialStatus;
  relevanceTier: RelevanceTier;
  relevanceReason: string;
  editorialNotes: string;
  referenceLinks: Array<{ label: string; url: string }>;
  savedAt: string;
  updatedAt: string;
}

export interface EditorialResearchBriefScaffold {
  status: 'template_ready';
  verifiedInformation: string[];
  sourceReportedClaims: string[];
  editorialInterpretationPrompt: string;
  requiresVerification: string[];
}
