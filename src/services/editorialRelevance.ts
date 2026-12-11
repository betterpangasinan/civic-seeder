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
  // Commercial PR, vendor marketing, financial market ops, and routine lifestyle/weather bulletins
  /\b(fortinet|accenture|palo alto|crowdstrike|cisco|oracle|sap|snowflake)\b.*(:|\bsees\b|\breport\b|\bsurvey\b)/i,
  /\bcoal bidding\b|\bmega industrial zone\b|\bwater losses\b|\bbond pricing shift\b|\bmulti-purpose loan\b/i,
  /\bheat index\b|\bpagasa issues\b|\bdengue epidemic\b|\borgan donors?\b|\bchristmas celebrations?\b|\bemergency response program\b/i,
  /\bu\.s\. embassy\b|\bchinese embassy\b|\bchangi airport\b|\bavert holiday shutdown\b/i,
  /\bhazing\b|\bbasti.{0,5}s death\b|\bkinaroroonan ni ex-doe\b/i,
];

const PH_LOCAL_CONTEXT_PATTERN: RegExp =
  /\b(philippines?|philippine|\bph\b|pinoy|filipino|manila|quezon|cebu|davao|bulacan|cavite|laguna|mindanao|visayas|luzon|marcos|pbbm|duterte|sara|robredo|senate|senado|congress|kongreso|comelec|ombudsman|sandiganbayan|dict|dbm|coa|dpwh|doh|deped|dswd|dilg|doj|dfa|bsp|nbi|denr|bir|lto|philhealth|pag-ibig|philsys|arta|lgu|lgus|barangay|icc)\b/i;

const FOREIGN_DOMESTIC_PATTERN: RegExp =
  /\b(singapore|changi|united states|washington|u\.s\. congress|pentagon|white house|trump|biden|ukraine|russia|gaza|israel|iran|china|beijing|taiwan|japan|japanese|korea|korean|india|indian|london|britain|british|france|french|germany|german|canada|canadian|tokyo|seoul|malaysia|indonesia|thailand|vietnam|australia|brazil|mexico|european union)\b/i;

const HORSERACE_POLITICS_PATTERN: RegExp =
  /\b(dissatisfaction rating|satisfaction rating|approval rating|trust rating|wr numero|pulse asia|sws survey|rules out 2028 bid|quit .* post .* politics|to run for)\b/i;

const HIGH_VALUE_RULES: SignalRule[] = [
  {
    label: 'Public funds, national budget & fiscal transparency',
    weight: 4,
    category: 'Budget',
    patterns: [
      /\bnational budget\b|\b202\d budget\b|\bbudget talks\b|\bbudget voting\b|\btransparent budget\b|\bbadyet\b/i,
      /\bgaa\b|\bappropriations?\b|\bpublic funds?\b|\bpondo\b/i,
      /\bbicam\b|\bbicameral\b/i,
      /\bcoa\b|\bcommission on audit\b|\baudit report\b/i,
      /\bdbm\b|\bdepartment of budget\b/i,
      /\bpork barrel\b|\bconfidential funds?\b|\bintelligence funds?\b|\bunprogrammed\b/i,
      /\bdisbursement\b|\btaxpayer\b|\bfiscal transparency\b|\b3b bribery\b|\bp3b bribery\b/i,
      /\b(philhealth|sss|gsis|deped)\b.*\b(fund|pondo|budget|audit|malversation)\b/i,
    ],
    questionPrompt:
      'Which specific budget line items, agencies, or fiscal figures are involved, and are official DBM, GAA, or COA documents publicly downloadable?',
    verificationPrompt:
      'Cross-check figures against official DBM General Appropriations Act (GAA) documents, bicameral committee reports, or COA annual audit reports.',
  },
  {
    label: 'Public procurement, bidding & infrastructure accountability',
    weight: 4,
    category: 'Budget',
    patterns: [
      /\bprocurement\b|\bphilgeps\b|\bpublic bidding\b/i,
      /\bpublic-private partnership\b|\bppp\b/i,
      /\bflagship infrastructure\b|\bbuild better more\b|\bdpwh\b.*\b(flood|bridge|road|project|budget|contract)\b/i,
      /\bflood control\b.*\b(case|cases|probe|graft|audit|budget|pump)\b|\bpump stations?\b/i,
      /\boverpric|\banomalous contract\b|\bnotice of award\b|\bjob order\b/i,
    ],
    questionPrompt:
      'Who are the procuring agencies, contractors, or bidders, and are contract notices published on PhilGEPS or agency transparency seals?',
    verificationPrompt:
      'Verify contract amounts, bid notices, and project milestones directly in PhilGEPS or agency procurement portals.',
  },
  {
    label: 'Elections, campaign finance & electoral integrity',
    weight: 4,
    category: 'Elections',
    patterns: [
      /\bcomelec\b|\bautomated counting\b|\bvoting machine\b|\bautomated election\b/i,
      /\belection\b.*\b(law|reform|integrity|fraud|system|protest|disqualification|commission)\b|\bhalalan\b|\beleksyon\b/i,
      /\bpartylist\b|\bparty-list\b|\bballot\b|\bprecinct\b|\bvoter\b|\bbotante\b/i,
      /\bcampaign finance\b|\bsoce\b|\bvote-buying\b|\bvote buying\b|\banti-dynasty\b/i,
      /\bperpetual disqualification\b|\bbarangay and sk\b|\bbske\b|\bpoll body\b/i,
    ],
    questionPrompt:
      'What specific electoral rule, Comelec resolution, or campaign disclosure filing is affected, and how does it impact voter access or accountability?',
    verificationPrompt:
      'Locate the official Comelec resolution, SOCE filing, or public order referenced in the reporting.',
  },
  {
    label: 'Open data, public accountability & anti-corruption',
    weight: 4,
    category: 'Open Data',
    patterns: [
      /\bfreedom of information\b|\bfoi\b|\bopen data\b|\bopen to public\b|\bfull transparency\b/i,
      /\bsaln\b|\bpublic disclosure\b|\bpublic record/i,
      /\bdata privacy\b|\bnational privacy commission\b|\bopen government\b|\bogp\b|\btransparency seal\b/i,
      /\bwhistleblower\b|\bicc\b.*\b(duterte|trial|prosecut|evidence|witness|drug war)\b|\baccountability\b|\bombudsman\b|\bsandiganbayan\b/i,
      /\bplunder\b|\bgraft\b|\bcorruption\b|\bkatiwalian\b|\bimpeachment\b/i,
      /\bsacks .* mayor\b|\border.* graft\b/i,
    ],
    questionPrompt:
      'What public records, oversight proceedings, or disclosure mechanisms are involved, and is the underlying data open to the public?',
    verificationPrompt:
      'Verify court dockets, Ombudsman orders, Senate impeachment records, or official public disclosure portals.',
  },
  {
    label: 'Digital government services, public registries & citizen cybersecurity',
    weight: 4,
    category: 'Digital Services',
    patterns: [
      /\begov\b|\be-gov\b|\be-governance\b|\bdict\b|\bgovtech\b/i,
      /\bdigital government\b|\bdigital public\b|\bphilsys\b|\bnational id\b|\bcity digitalization\b/i,
      /\barta\b|\bease of doing business\b|\bgov.*online portal\b|\bunified health system\b/i,
      /\bdigital export clearance\b|\bnational registry\b|\bdf[a]\b.*\bpassport/i,
      /\b(philhealth|lto|dfa|bir|sss|pag-ibig|psa|nbi|denr|dict)\b.*\b(system|digital|portal|app|online|outage|registry|cybercrime|passport)\b/i,
      /\b(nbi|pnp|dict|npc)\b.*\bcybercrime\b|\bonline scam\b.*\b(pinoy|ph|billion|120-b)\b|\bgov.*data breach\b/i,
    ],
    questionPrompt:
      'Which public digital system, citizen service, or data protection policy is affected, and how does it impact digital inclusion, security, or service delivery?',
    verificationPrompt:
      'Check official agency advisories (DICT, DFA, ARTA, NPC, NBI) and technical documentation or service portals directly.',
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
    label: 'Philippine legislation, Supreme Court & national policy',
    weight: 3,
    category: 'Policy',
    patterns: [
      /\bsenate bill\b|\bhouse bill\b|\bbills? seek\b|\brepublic act\b|\bbatas\b/i,
      /\bcongress\b.*\b(bill|law|pass|approve|budget|probe)\b|\bsenado\b|\bkongreso\b|\bhouse of representatives\b/i,
      /\blegislation\b|\blawmakers?\b|\bsupreme court\b|\bsc upholds\b|\bsc rules\b|\bsc, ibinasura\b|\bconstitutional\b/i,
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
    label: 'Local government (LGU), public transit & social protection',
    weight: 3,
    category: 'Community',
    patterns: [
      /\blgu\b|\blgus\b|\blocal government\b/i,
      /\bordinance\b|\bcity council\b|\bsangguniang\b|\bprovincial board\b/i,
      /\bdilg\b.*\b(lgu|mayor|governor|order|policy|barangay)\b|\bpublic consultation\b|\bpeople'?s council\b/i,
      /\be-bus\b|\be-buses\b|\bpublic transport\b|\bcommuter hotline\b|\bway rehistro\b/i,
      /\b4ps\b|\bwalang gutom\b|\bkarapatan ng pwds\b|\bkarapatan\b.*\brights violation\b|\bdmw closes\b/i,
    ],
    questionPrompt:
      'Which LGU or agency is implementing this initiative, and how are public funds, citizen rights, or local service delivery affected?',
    verificationPrompt:
      'Verify official LGU ordinances, council minutes, or agency implementation circulars.',
  },
];

const MODERATE_CIVIC_RULES: SignalRule[] = [
  {
    label: 'Public utilities regulation, energy & civic public services',
    weight: 2,
    category: 'Policy',
    patterns: [
      /\bpower capacity\b|\bpower rate\b|\bbrownouts?\b|\berc\b|\bclean energy\b.*\bre leaders\b/i,
      /\bfood security\b|\bdeposit coverage in crises\b|\bpublic school\b.*\b(budget|laptop|reform)\b|\bdeped\b.*\b(laptop|personnel|career progression)\b/i,
      /\bcarbon market rules\b|\bnational carbon\b/i,
    ],
    questionPrompt:
      'What public agency decision, regulatory target, or service gap is reported, and are official performance statistics public?',
    verificationPrompt:
      'Confirm agency statements, regulatory filings (DOE, ERC, DepEd, DENR), and regional implementation details.',
  },
  {
    label: 'Civic events, public hearings, forums & hackathons',
    weight: 4,
    category: 'Events',
    patterns: [
      /\b(civic|open data|govtech|transparency|budget|policy)\s+(summit|forum|hackathon|town hall|conference)\b/i,
      /\bpublic hearing\b|\bcommittee hearing\b|\bbicam convenes\b|\bfull members.{0,3} meeting\b/i,
    ],
    questionPrompt:
      'Who is convening this event or hearing, what datasets or policy outputs will be released, and is participation open to the public?',
    verificationPrompt:
      'Verify official organizer announcements, schedules, and registration or livestream links.',
  },
  {
    label: 'Civic governance commentary & fact-checks',
    weight: 2,
    category: 'Opinion',
    patterns: [
      /\b(editorial|opinion|commentary|fact check)\b.*\b(budget|impeachment|corruption|icc|election|comelec|governance|transparency|foi|legislation|bill|civic|public funds)\b/i,
      /\baccountability journalists\b/i,
    ],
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
  /\b(fact check|senate|house|comelec|philhealth|budget|bicam)\b.*\bvideo\b|\bvideo\b.*\b(fact check|hearing|senate|comelec|budget|bicam)\b/i,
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

  const isForeignNonPh =
    (apiCat === 'world' || FOREIGN_DOMESTIC_PATTERN.test(combinedText)) &&
    !PH_LOCAL_CONTEXT_PATTERN.test(combinedText);

  if (
    isForeignNonPh ||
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
      explanation: 'Non-civic or non-Philippine content (commercial PR, weather/lifestyle, sports, foreign domestic, or ordinary crime).',
      matchedSignals: [],
      primaryCategory: 'Community',
      suggestedCategories: ['Community'],
      researchQuestions: [
        'No Philippine civic governance or civic tech angle detected; verify only if an unexpected public-interest issue is involved.',
      ],
      verificationChecklist: ['Skip unless directly tied to Philippine public funds, records, or civic policy.'],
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

  // Video / broadcast civic coverage check (requires an existing civic signal)
  const matchesVideoFormat = VIDEO_FORMAT_PATTERNS.some((re) => re.test(input.headline || ''));
  if (matchesVideoFormat && score >= 2) {
    score = Math.max(score + 2, 4);
    matchedSignals.push('Broadcast / video civic reporting');
    categoryScores.set('Videos', (categoryScores.get('Videos') ?? 0) + 6);
    questions.push(
      'What primary statements, footage, or official records are presented in the broadcast/video?'
    );
    verifications.push(
      'Review the full broadcast clip and verify quotes against official transcripts or public filings.'
    );
  }

  // Opinion columns only qualify as Civic Relevant if they carry actual civic/policy signals
  if (apiCat === 'opinion') {
    if (score >= 2) {
      if (!matchedSignals.some((s) => s.toLowerCase().includes('opinion'))) {
        matchedSignals.push('Civic governance opinion & commentary');
      }
      categoryScores.set('Opinion', (categoryScores.get('Opinion') ?? 0) + 6);
      questions.push(
        'Which verifiable public records or policy proposals underpin the commentary, and what primary sources should be cited separately?'
      );
      verifications.push(
        'Separate opinion arguments from underlying factual claims and locate original source documents.'
      );
    } else {
      score = Math.min(score, 1);
      categoryScores.set('Opinion', 1);
    }
  } else if (apiCat === 'politics' && score > 0) {
    score += 1;
  }

  // Demote pure horserace political gossip unless tied to electoral systems or governance
  if (HORSERACE_POLITICS_PATTERN.test(combinedText) && score < 5) {
    score = Math.min(score, 1);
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
