import type { RecentArticle, StoryDetail, StorySummary } from '../types/biasd';
import type {
  CivicCategory,
  EditorialResearchBriefScaffold,
  RelevanceAssessment,
  RelevanceTier,
} from '../types/editorial';

interface SignalRule {
  label: string;
  weight: number;
  category: CivicCategory;
  patterns: RegExp[];
  questionPrompt: string;
  verificationPrompt: string;
}

const SPAM_OR_PROMO_PATTERNS: RegExp[] = [
  /\bcasino\b|\bslots?\b|\bjackpot\b|\blotto\b|\bilmaiskierroksia\b|\breichtum\b/i,
  /\b12\.12\b|\bpamasko sale\b|\bdeals of up to\b|\bshop gifts\b|\bholiday fest\b/i,
  /\bsuper vulcaseal\b|\bgrabmall\b|\blights sky\b|\bparade of parols\b|\bsalesforce\b|\bcanva\b|\bmaxicare\b|\bbigseller\b/i,
  /\bpba\b|\bnba\b|\buaap\b|\bncaa\b|\bpvl\b|\bgilas\b|\bboxing\b|\btennis\b|\bgolf\b|\bfifa\b|\bolympic|\bcesafi\b|\bsports illustrated\b|\bhonda talent cup\b|\besports\b/i,
  /\bshowbiz\b|\bcelebrity\b|\bactress\b|\bactor\b|\bconcert\b|\balbum\b|\bmovie\b|\bteleserye\b|\bmiss universe\b|\bprincess diana\b|\bmusic video industry\b/i,
  /\byou are being redirected\b|\bis under maintenance\b|\bford workshop\b|\bvideo game/i,
];

const HIGH_VALUE_RULES: SignalRule[] = [
  {
    label: 'Public funds, national budget & fiscal transparency',
    weight: 4,
    category: 'Budget',
    patterns: [
      /\bbudget\b|\bbadyet\b/i,
      /\bgaa\b|\bappropriations?\b|\bpublic funds?\b|\bpondo\b/i,
      /\bbicam\b|\bbicameral\b/i,
      /\bcoa\b|\bcommission on audit\b|\baudit report\b/i,
      /\bdbm\b|\bdepartment of budget\b/i,
      /\bpork barrel\b|\bconfidential funds?\b|\bintelligence funds?\b|\bunprogrammed\b/i,
      /\bdisbursement\b|\btaxpayer\b|\bfiscal\b|\bbribery\b/i,
      /\bpag-ibig\b.*\b(loan|releases|members|₱|p)\b/i,
      /\b(philhealth|sss|gsis)\b.*\b(fund|contribution|benefit|budget|audit)\b/i,
    ],
    questionPrompt:
      'Which specific budget line items, agencies, or fiscal figures are involved, and are official DBM, GAA, or COA documents publicly downloadable?',
    verificationPrompt:
      'Cross-check figures against official DBM General Appropriations Act (GAA) documents, bicameral committee reports, or COA annual audit reports.',
  },
  {
    label: 'Public procurement, bidding & infrastructure spending',
    weight: 4,
    category: 'Budget',
    patterns: [
      /\bprocurement\b|\bphilgeps\b|\bbidding\b/i,
      /\bpublic-private partnership\b|\bppp\b|\bbcda\b/i,
      /\bflagship infrastructure\b|\bbuild better more\b|\bdpwh\b|\bflood control\b|\bpump stations?\b/i,
      /\boverpric|\banomalous contract\b|\bnotice of award\b|\bjob order\b/i,
      /\bcoal bidding\b|\bgovernment contract\b/i,
    ],
    questionPrompt:
      'Who are the procuring agencies, contractors, or bidders, and are contract notices published on PhilGEPS or agency transparency seals?',
    verificationPrompt:
      'Verify contract amounts, bid notices, and project milestones directly in PhilGEPS or agency procurement portals.',
  },
  {
    label: 'Elections, political transitions & electoral integrity',
    weight: 4,
    category: 'Elections',
    patterns: [
      /\bcomelec\b|\belection|\bhalalan\b|\beleksyon\b/i,
      /\bmidterm\b|\b2028\b.*\b(politics|poll|race|election|bid|nle|botante|aes)\b/i,
      /\bpartylist\b|\bparty-list\b|\bautomated counting\b|\bvoting machine\b/i,
      /\bballot\b|\bprecinct\b|\bvoter\b|\bbotante\b|\bcampaign finance\b|\bsoce\b|\bvote-buying\b|\bvote buying\b/i,
      /\bperpetual disqualification\b|\bbarangay and sk\b|\bbske\b|\bpoll body\b/i,
      /\bfor .* politics\b|\bquit .* post\b/i,
    ],
    questionPrompt:
      'What specific electoral rule, Comelec resolution, or candidacy timeline is affected, and how does it impact voter access or accountability?',
    verificationPrompt:
      'Locate the official Comelec resolution, minute order, or public filing referenced in the reporting.',
  },
  {
    label: 'Open data, public accountability & anti-corruption',
    weight: 4,
    category: 'Open Data',
    patterns: [
      /\bfreedom of information\b|\bfoi\b|\bopen data\b|\bopen to public\b|\btransparency\b/i,
      /\bsaln\b|\bpublic disclosure\b|\bpublic record/i,
      /\bdata privacy\b|\bnpc\b|\bopen government\b|\bogp\b|\btransparency seal\b/i,
      /\bwhistleblower\b|\bicc\b|\baccountability\b|\bombudsman\b|\bsandiganbayan\b/i,
      /\bplunder\b|\bgraft\b|\bcorruption\b|\bkatiwalian\b|\bimpeachment\b|\bconvict\b/i,
      /\bsacks .* mayor\b|\bordered .* charges\b/i,
    ],
    questionPrompt:
      'What public records, oversight proceedings, or disclosure mechanisms are involved, and is the underlying data open to the public?',
    verificationPrompt:
      'Verify court dockets, Ombudsman orders, Senate impeachment records, or official public disclosure portals.',
  },
  {
    label: 'Digital government services, AI & cybersecurity',
    weight: 4,
    category: 'Digital Services',
    patterns: [
      /\begov\b|\be-gov\b|\be-governance\b|\bdict\b|\bgovtech\b/i,
      /\bdigital government\b|\bdigital public\b|\bphilsys\b|\bnational id\b|\bcity digitalization\b/i,
      /\barta\b|\bease of doing business\b|\bonline portal\b|\bdigitalization\b|\bunified health\b/i,
      /\bdigital export clearance\b|\bnational registry\b|\bpassport/i,
      /\bcybersecurity\b|\bcybercrime\b|\bdata theft\b|\bdata breach\b|\bonline scam\b|\bdeepfake/i,
      /\b(philhealth|lto|dfa|bir|sss|pag-ibig|psa|bsp|sec|dole|da-bfar)\b.*\b(system|digital|portal|app|shift|online|outage|issues|ai)\b/i,
    ],
    questionPrompt:
      'Which public digital system, citizen service, or technology policy is affected, and how does it impact digital inclusion, security, or service delivery?',
    verificationPrompt:
      'Check official agency advisories (DICT, DFA, ARTA, BSP, NPC) and technical documentation or service portals directly.',
  },
  {
    label: 'Civic tech tools, websites & community apps built by students or civic orgs',
    weight: 5,
    category: 'Tools',
    patterns: [
      /\bcivic tech\b|\bbettergov\b|\bopen-source\b|\bopen source\b|\bgithub\b/i,
      /\b(students?|university|college|youth|volunteer|civic group|non-?profit|local org|community-led|developer)\b.*\b(built|created|developed|launched|made)\b.*\b(app|website|web app|portal|tool|tracker|dashboard|platform|map|chatbot)\b/i,
      /\b(built|created|developed|launched)\b.*\b(civic|community|public|transparency|budget|election|disaster|flood)\b.*\b(app|website|web app|portal|tool|tracker|dashboard|map)\b/i,
      /\b(civic|community)\s+(app|website|portal|tracker|dashboard|tool)\b/i,
      /\ball-in-one.*mobile app\b|\bmachine-readable\b.*\bportal\b/i,
    ],
    questionPrompt:
      'Who built and maintains this civic tool, website, or app (students, volunteers, or local org), is it open source, and how does it serve the community?',
    verificationPrompt:
      'Test the live tool or website directly, verify its repository/data sources, and confirm ownership or maintenance commitments.',
  },
  {
    label: 'Legislation, Supreme Court & national policy',
    weight: 3,
    category: 'Policy',
    patterns: [
      /\bsenate bill\b|\bhouse bill\b|\bbills? seek\b|\brepublic act\b|\bbatas\b/i,
      /\bcongress\b|\bsenate\b|\bsenado\b|\bkongreso\b|\bhouse of representatives\b/i,
      /\blegislation\b|\blawmakers?\b|\bsupreme court\b|\bsc upholds\b|\bsc rules\b|\bconstitutional\b/i,
      /\bexecutive order\b|\bimplementing rules\b|\birr\b|\bcharter change\b/i,
      /\bcommittee report\b|\bcabinet\b.*\bprograms\b/i,
      /\bpay hike\b|\btriple pay\b|\bminimum wage\b|\bdeposit coverage\b/i,
    ],
    questionPrompt:
      'What is the legislative or legal status of this measure, and what measurable impact does it have on citizens or public institutions?',
    verificationPrompt:
      'Check the Senate/House bill tracker, Official Gazette, or Supreme Court Public Information Office release.',
  },
  {
    label: 'Local government (LGU), public transit & citizen services',
    weight: 3,
    category: 'Community',
    patterns: [
      /\blgu\b|\blgus\b|\blocal government\b/i,
      /\bordinance\b|\bcity council\b|\bsangguniang\b|\bprovincial board\b/i,
      /\bmayor\b|\bgovernor\b|\bbarangay\b|\bdilg\b/i,
      /\bpublic consultation\b|\bpeople'?s council\b|\bcivil society\b|\bgroups call\b/i,
      /\be-bus\b|\be-buses\b|\bpublic transport\b|\bcommuter\b|\brehistro\b/i,
      /\b4ps\b|\bdswd\b|\bpwds?\b|\bkarapatan\b|\btraining centers\b|\bdmw\b/i,
    ],
    questionPrompt:
      'Which LGU or agency is implementing this initiative, and how are public funds, citizen rights, or local service delivery affected?',
    verificationPrompt:
      'Verify official LGU ordinances, council minutes, or agency implementation circulars.',
  },
];

const MODERATE_CIVIC_RULES: SignalRule[] = [
  {
    label: 'Public utilities, health, education & regulatory decisions',
    weight: 2,
    category: 'Policy',
    patterns: [
      /\bphilhealth\b|\bdoh\b|\bdeped\b|\bched\b|\bdswd\b|\bdotr\b|\bdoe\b|\bdenr\b|\bdepdev\b/i,
      /\bpower capacity\b|\bpower rate\b|\bbrownouts?\b|\bwater losses\b|\berc\b|\bmanila water\b/i,
      /\bpublic hospital\b|\bpublic school\b|\beducation aid\b|\bhealth system\b/i,
      /\bpagasa\b|\bndrrmc\b|\bdisaster\b|\bfood security\b|\binflation\b.*\bpoor\b/i,
    ],
    questionPrompt:
      'What public agency decision, regulatory target, or service gap is reported, and are official performance statistics public?',
    verificationPrompt:
      'Confirm agency statements, regulatory filings (DOE, ERC, DepEd, DOH), and regional implementation details.',
  },
  {
    label: 'Civic events, summits, hearings & public forums',
    weight: 5,
    category: 'Events',
    patterns: [
      /\bsummit\b|\bforum\b|\bhackathon\b|\btown hall\b|\bsymposium\b|\bconvention\b/i,
      /\b(national|annual|press|civic|asean|asian)\s+(congress|conference)\b/i,
      /\bpublic hearing\b|\bbail hearing\b|\bcommittee hearing\b|\bfull members.{0,3} meeting\b|\bconvene\b/i,
    ],
    questionPrompt:
      'Who is convening this event or hearing, what datasets or policy outputs will be released, and is participation open to the public?',
    verificationPrompt:
      'Verify official organizer announcements, schedules, and registration or livestream links.',
  },
  {
    label: 'Editorial commentary & civic opinion',
    weight: 2,
    category: 'Opinion',
    patterns: [/\beditorial\b|\bopinion\b|\bcommentary\b|\bpart 1\b|\brejoinder\b|\bkuwentong\b/i],
    questionPrompt:
      'Which verifiable public records or policy proposals underpin the commentary, and what primary sources should be cited separately?',
    verificationPrompt:
      'Separate opinion arguments from underlying factual claims and locate original source documents.',
  },
];

const VIDEO_FORMAT_PATTERNS: RegExp[] = [
  /^anc:\s/i,
  /^tv patrol:\s/i,
  /^watch:\s/i,
  /^video:\s/i,
  /\blivestream\b|\bpodcast\b|\bwebcast\b/i,
  /\b(tourism|fact check|senate|house|comelec|philhealth|viral)\b.*\bvideo\b|\bvideo\b.*\b(tourism|fact check|hearing|senate|comelec|duterte|cash aid)\b/i,
];

const NON_CIVIC_CATEGORIES = new Set(['sports', 'entertainment', 'lifestyle']);
const ORDINARY_CRIME_PATTERNS: RegExp =
  /\bnabbed\b|\bpatay\b|\bpamamaril\b|\bdrug sting\b|\btest positive for drugs\b|\bhazing\b|\bshooting\b|\bmurder\b|\bhomicide\b|\brobbery\b|\bsuspek\b|\bhinuli\b/i;
const HIGH_ACCOUNTABILITY_CRIME_OVERRIDE: RegExp =
  /\b(ombudsman|sandiganbayan|graft|plunder|corruption|impeachment|public funds|procurement|cybercrime|data breach|data theft)\b/i;

export function assessCivicRelevance(input: {
  headline: string;
  categoryCode?: string | null;
  axisTopicCode?: string | null;
  entityLabels?: string[];
  outletCount?: number;
}): RelevanceAssessment {
  const textParts = [
    input.headline || '',
    input.axisTopicCode ? input.axisTopicCode.replace(/_/g, ' ') : '',
    ...(input.entityLabels || []),
  ];
  const combinedText = textParts.join(' ');
  const apiCat = (input.categoryCode || '').toLowerCase();

  if (
    SPAM_OR_PROMO_PATTERNS.some((re) => re.test(combinedText)) ||
    NON_CIVIC_CATEGORIES.has(apiCat) ||
    (apiCat === 'crime' &&
      ORDINARY_CRIME_PATTERNS.test(combinedText) &&
      !HIGH_ACCOUNTABILITY_CRIME_OVERRIDE.test(combinedText))
  ) {
    return {
      tier: 'NONE',
      tierLabel: 'Not Relevant',
      score: 0,
      explanation: 'Non-civic content (commercial promotion, sports, entertainment, or ordinary crime).',
      matchedSignals: [],
      primaryCategory: 'Community',
      suggestedCategories: ['Community'],
      researchQuestions: [
        'No civic governance angle detected; verify only if an unexpected public-interest issue is involved.',
      ],
      verificationChecklist: ['Skip unless directly tied to public funds or policy.'],
    };
  }

  let score = 0;
  const matchedSignals: string[] = [];
  const categoryScores = new Map<CivicCategory, number>();
  const questions: string[] = [];
  const verifications: string[] = [];

  for (const rule of HIGH_VALUE_RULES) {
    if (rule.patterns.some((re) => re.test(combinedText))) {
      score += rule.weight;
      matchedSignals.push(rule.label);
      categoryScores.set(rule.category, (categoryScores.get(rule.category) ?? 0) + rule.weight);
      questions.push(rule.questionPrompt);
      verifications.push(rule.verificationPrompt);
    }
  }

  for (const rule of MODERATE_CIVIC_RULES) {
    if (rule.patterns.some((re) => re.test(combinedText))) {
      score += rule.weight;
      matchedSignals.push(rule.label);
      categoryScores.set(rule.category, (categoryScores.get(rule.category) ?? 0) + rule.weight);
      questions.push(rule.questionPrompt);
      verifications.push(rule.verificationPrompt);
    }
  }

  // Video / broadcast civic coverage check
  const matchesVideoFormat = VIDEO_FORMAT_PATTERNS.some((re) => re.test(input.headline || ''));
  if (
    matchesVideoFormat &&
    (score > 0 || apiCat === 'politics' || apiCat === 'technology' || apiCat === 'opinion')
  ) {
    score = Math.max(score + 2, 3);
    matchedSignals.push('Broadcast / video civic reporting');
    categoryScores.set('Videos', (categoryScores.get('Videos') ?? 0) + 6);
    questions.push(
      'What primary statements, footage, or official records are presented in the broadcast/video?'
    );
    verifications.push(
      'Review the full broadcast clip and verify quotes against official transcripts or public filings.'
    );
  }

  // Opinion section boost so real civic commentary appears under Opinion
  if (apiCat === 'opinion') {
    score = Math.max(score, 2);
    if (!matchedSignals.some((s) => s.toLowerCase().includes('opinion'))) {
      matchedSignals.push('Opinion column & public commentary');
    }
    categoryScores.set('Opinion', (categoryScores.get('Opinion') ?? 0) + 6);
    questions.push(
      'Which verifiable public records or policy proposals underpin the commentary, and what primary sources should be cited separately?'
    );
    verifications.push(
      'Separate opinion arguments from underlying factual claims and locate original source documents.'
    );
  } else if (apiCat === 'politics' && score > 0) {
    score += 1;
  }

  if (apiCat === 'crime' && matchedSignals.length === 0) {
    score = 0;
  }

  let tier: RelevanceTier;
  let tierLabel: string;
  if (score >= 4) {
    tier = 'HIGH';
    tierLabel = 'High Relevance';
  } else if (score >= 2) {
    tier = 'MODERATE';
    tierLabel = 'Moderate Relevance';
  } else if (score === 1) {
    tier = 'LOW';
    tierLabel = 'Low Relevance';
  } else {
    tier = 'NONE';
    tierLabel = 'Not Relevant';
  }

  const rankedCategories = Array.from(categoryScores.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([cat]) => cat);

  const primaryCategory: CivicCategory =
    rankedCategories[0] || (apiCat === 'opinion' ? 'Opinion' : 'Policy');

  // Keep secondary categories concise (at most 1 genuinely distinct secondary beat)
  const suggestedCategories =
    rankedCategories.length > 0 ? rankedCategories.slice(0, 2) : [primaryCategory];

  const explanation =
    matchedSignals.length > 0
      ? `Matched ${matchedSignals.join('; ')}.`
      : 'No direct connection found to government accountability, public spending, elections, legislation, or digital public services.';

  if (questions.length === 0) {
    questions.push(
      'Is there a specific public institution, budget allocation, or citizen impact behind this story worth documenting?',
      'Which primary government document or official dataset would confirm the core facts?'
    );
  }

  if (verifications.length === 0) {
    verifications.push(
      'Review the full original article at the source URL before drawing editorial conclusions.',
      'Confirm names, dates, and figures against official agency releases or public records.'
    );
  }

  return {
    tier,
    tierLabel,
    score,
    explanation,
    matchedSignals,
    primaryCategory,
    suggestedCategories,
    researchQuestions: Array.from(new Set(questions)).slice(0, 4),
    verificationChecklist: Array.from(new Set(verifications)).slice(0, 4),
  };
}

export function assessStorySummary(story: StorySummary): RelevanceAssessment {
  return assessCivicRelevance({
    headline: story.headline,
    categoryCode: story.category_code,
    axisTopicCode: story.axis_topic_code,
    entityLabels: story.entity_label,
    outletCount: story.outlet_count,
  });
}

export function assessRecentArticle(article: RecentArticle): RelevanceAssessment {
  return assessCivicRelevance({
    headline: article.title,
    categoryCode: null,
    axisTopicCode: null,
    entityLabels: [],
    outletCount: 1,
  });
}

export function buildResearchBriefScaffold(
  story: StoryDetail,
  assessment: RelevanceAssessment,
  outletNames: Map<string, string>
): EditorialResearchBriefScaffold {
  const verifiedInformation: string[] = [
    `Clustered headline: "${story.headline}" (${story.article_count} articles across ${story.outlet_count} outlets).`,
    `Observed coverage window: ${story.first_seen_at} to ${story.last_seen_at} (UTC).`,
    `Participating publications: ${story.outlet.map((code) => outletNames.get(code) || code).join(', ')}.`,
  ];

  const sourceReportedClaims: string[] = story.article.map((art) => {
    const pub = outletNames.get(art.outlet_code) || art.outlet_code;
    return art.body_excerpt
      ? `${pub} (${art.published_at}): "${art.body_excerpt}"`
      : `${pub} (${art.published_at}): "${art.title}" — full body unavailable via API; inspect original URL.`;
  });

  const requiresVerification = [
    ...assessment.verificationChecklist,
    'Full article bodies are not redistributed by biasd.news; read each original publication before quoting or publishing.',
  ];

  return {
    status: 'template_ready',
    verifiedInformation,
    sourceReportedClaims,
    editorialInterpretationPrompt: `Relevance classification (${assessment.tierLabel}): ${assessment.explanation} Primary Civic Tech PH beat: ${assessment.primaryCategory}.`,
    requiresVerification: Array.from(new Set(requiresVerification)),
  };
}
