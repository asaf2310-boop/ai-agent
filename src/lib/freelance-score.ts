/**
 * Freelance opportunity filter + score (rules only).
 * Separate from employee job matching.
 */

export type BuyerIntent = "low" | "medium" | "high" | "very_high";

export type FreelanceOpportunityInput = {
  title?: string | null;
  description?: string | null;
  company?: string | null;
  location?: string | null;
  source?: string | null;
  posted_at?: string | null;
  job_type?: string | null;
};

export type FreelanceScoreResult = {
  reject: boolean;
  rejectReason?: string;
  score: number;
  buyerIntent: BuyerIntent;
  skillsFit: number;
  businessFit: number;
  projectFeasibility: number;
  buyerIntentScore: number;
  freshnessScore: number;
  whatClientNeeds: string;
  whyFit: string;
  bonuses: string[];
};

const REJECT_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  {
    re: /\b(ml\s*research|research\s*scientist|pytorch|tensorflow|train(ing)?\s+(an?\s+)?llm|foundation\s*model|phd\s+in\s+(ml|ai)|computer\s*vision\s*research)\b/i,
    reason: "pure_ml_research",
  },
  {
    re: /\b(blockchain|solidity|web3|crypto\s*trading|nft\s*marketplace|defi\s*protocol)\b/i,
    reason: "blockchain_crypto",
  },
  {
    re: /\b(graphic\s*design|logo\s*design|brand\s*identity|photoshop\s*only|illustrator\s*only|motion\s*designer)\b/i,
    reason: "pure_graphic_design",
  },
  {
    re: /\b(content\s*writ(er|ing)|copywrit(er|ing)|blog\s*writer|ghostwrit)\b/i,
    reason: "content_writing",
  },
  {
    re: /\b(seo|search\s*engine\s*optimization|link\s*building)\b/i,
    reason: "seo",
  },
  {
    re: /\b(unpaid|no\s*pay|for\s*exposure|volunteer\s*only|equity\s*only|pro\s*bono\s*only)\b/i,
    reason: "unpaid",
  },
  {
    re: /\b(full[- ]?time\s+(employee|only|role|position)|permanent\s+employee)\b|שכיר\s*מלא|משרה\s*מלאה\s*בלבד/i,
    reason: "full_time_employee_only",
  },
  {
    re: /\b(senior\s+(software|backend|frontend|full[- ]?stack)\s*engineer|staff\s*engineer|principal\s*engineer)\b|מפתח\s*תוכנה\s*בכיר/i,
    reason: "deep_swe_stack",
  },
];

// Note: avoid \b around Hebrew — JS word boundaries are ASCII-only.
const SKILLS_PATTERNS: Array<{ re: RegExp; w: number }> = [
  { re: /\b(ai\s*automation|automation|n8n|zapier|make\.com|workflow)\b|אוטומצ/i, w: 12 },
  { re: /\b(chatbot|conversational\s*ai)\b|צ['׳]?אטבוט/i, w: 10 },
  { re: /\bwhatsapp\b|וואטסאפ|ווטסאפ/i, w: 10 },
  { re: /\b(crm|hubspot|salesforce)\b|מערכת\s*ניהול\s*לקוחות/i, w: 9 },
  { re: /\b(supabase|postgres|sql|api\s*integration)\b/i, w: 8 },
  { re: /\b(saas|mvp|dashboard)\b|לוח\s*בקרה/i, w: 8 },
  { re: /\b(booking|appointment)\b|תורים|הזמנות/i, w: 9 },
  { re: /\b(javascript|typescript|react|next\.?js|node)\b/i, w: 5 },
  { re: /\b(knowledge\s*base|rag|llm|openai|gemini)\b/i, w: 8 },
  { re: /\b(customer\s*service|call\s*center)\b|מוקד|שירות\s*לקוחות/i, w: 9 },
];

const BUSINESS_PATTERNS: Array<{ re: RegExp; w: number }> = [
  { re: /\b(small\s*business|sme|smb)\b|עסק\s*קטן|לעסק/i, w: 10 },
  { re: /\b(customer\s*service|support\s*automation)\b|שירות\s*לקוחות/i, w: 9 },
  { re: /\bcall\s*center\b|מוקד/i, w: 9 },
  { re: /\b(appointment|booking)\b|תורים/i, w: 8 },
  { re: /\b(crm|workflow|payments)\b|סליקה|תשלומים/i, w: 8 },
  { re: /\bwhatsapp\b|וואטסאפ/i, w: 8 },
  { re: /\b(saas|dashboard|internal\s*tool)\b|מערכת\s*פנימית/i, w: 7 },
  { re: /\bai\s*implementation\b|הטמעת\s*ai|ייעוץ\s*ai/i, w: 9 },
];

const FEASIBILITY_PATTERNS: Array<{ re: RegExp; w: number }> = [
  { re: /\b(project|mvp|prototype|pilot)\b|פרויקט|הטמעה/i, w: 12 },
  { re: /\b(freelance|freelancer|contract)\b|פרילנס|עצמאי/i, w: 14 },
  { re: /\b(build|developer)\b|בניית|לבניית|לפתח|מפתח|מחפש\s+מישהו/i, w: 14 },
  { re: /\b(integration|automation|chatbot|crm)\b|אוטומצ|מערכת\s*תורים|מערכת\s*ניהול/i, w: 10 },
  { re: /\b(weeks?|retainer)\b|חודש|שבוע/i, w: 6 },
];

const BONUS_PATTERNS: Array<{ re: RegExp; label: string; pts: number }> = [
  { re: /\b(small\s*business|sme|smb|medium\s*business)\b|עסק\s*קטן/i, label: "smb", pts: 4 },
  { re: /\bcustomer\s*service\b|שירות\s*לקוחות/i, label: "customer_service", pts: 4 },
  { re: /\bcall\s*center\b|מוקד/i, label: "call_center", pts: 4 },
  { re: /\b(appointment|booking)\b|תורים|הזמנות/i, label: "appointments", pts: 3 },
  { re: /\bcrm\b|בניית\s*crm/i, label: "crm", pts: 3 },
  { re: /\bwhatsapp\b|וואטסאפ/i, label: "whatsapp", pts: 4 },
  { re: /\b(payment|payments|stripe)\b|סליקה/i, label: "payments", pts: 3 },
  { re: /\b(saas|mvp)\b/i, label: "saas", pts: 3 },
  { re: /\bai\s*automation\b|אוטומצ.*ai|הטמעת\s*ai/i, label: "ai_automation", pts: 5 },
  { re: /\bdashboard\b|לוח\s*בקרה/i, label: "dashboards", pts: 3 },
];

const VERY_HIGH_INTENT: RegExp[] = [
  /\blooking\s+for\s+someone\b/i,
  /\bneed\s+a\s+developer\b/i,
  /\bneed\s+this\s+built\b/i,
  /\bsend\s+(a\s+)?proposal\b/i,
  /\blooking\s+for\s+(a\s+)?freelancer\b/i,
  /\bneed\s+freelancer\b/i,
  /\bhire\s+(a\s+)?freelancer\b/i,
  /צריך\s+מפתח/,
  /מחפש\s+מישהו/,
  /אשמח\s+להצעת\s+מחיר/,
  /מחפש\s+פרילנסר/,
  /מחפש(?:ת)?\s+מפתח/,
];

const HIGH_INTENT: RegExp[] = [
  /\blooking\s+for\s+recommendations?\s+for\s+a\s+developer\b/i,
  /\brecommend(ation)?\s+.*(developer|freelancer|agency)\b/i,
  /מחפש\s+המלצה\s+על\s+(מפתח|ספק)/,
  /ממליצים\s+על\s+מפתח/,
  // Direct purchase need for a system/automation (no explicit "freelancer" word)
  /\bneed\s+(crm|workflow|automation|chatbot|whatsapp|booking|dashboard|saas|mvp)\b/i,
  /\bneed\s+.{0,40}\b(automation|crm|chatbot|workflow)\b/i,
  /צריך\s+(מערכת|אוטומצ|crm|צ['׳]?אטבוט)/,
];

const MEDIUM_INTENT: RegExp[] = [
  /\bexploring\s+a\s+solution\b/i,
  /\binterested\s+in\s+(a\s+)?(system|automation|chatbot|crm)\b/i,
  /מתעניין\s+במערכת/,
  /בודקים\s+אפשרויות/,
];

const LOW_INTENT: RegExp[] = [
  /\bdiscussion\s*:/i,
  /\bwhat\s+is\s+the\s+best\b/i,
  /\bhow\s+does\s+.*\s+work\b/i,
  /דיון\s+כללי/,
  /מה\s+עדיף/,
  /\banyone\s+know\s+what\b/i,
];

function blobOf(op: FreelanceOpportunityInput): string {
  return [
    op.title || "",
    op.company || "",
    op.description || "",
    op.location || "",
    op.job_type || "",
  ].join("\n");
}

function clamp(n: number, lo = 0, hi = 100): number {
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

function sumPatternHits(
  text: string,
  patterns: Array<{ re: RegExp; w: number }>,
  cap: number,
): number {
  let total = 0;
  for (const { re, w } of patterns) {
    if (re.test(text)) total += w;
  }
  return clamp(total, 0, cap);
}

export function freshnessScoreFromDate(
  postedAt: string | null | undefined,
  now = Date.now(),
): number {
  if (!postedAt) return 40;
  const t = Date.parse(postedAt);
  if (!Number.isFinite(t)) return 40;
  const days = Math.max(0, (now - t) / (1000 * 60 * 60 * 24));
  if (days <= 1) return 100;
  if (days <= 3) return 90;
  if (days <= 7) return 70;
  if (days <= 14) return 40;
  return 10;
}

export function isWithinFreshnessDays(
  postedAt: string | null | undefined,
  maxDays = 7,
  now = Date.now(),
): boolean {
  if (!postedAt) return true;
  const t = Date.parse(postedAt);
  if (!Number.isFinite(t)) return true;
  const days = (now - t) / (1000 * 60 * 60 * 24);
  return days <= maxDays;
}

export function detectBuyerIntent(text: string): BuyerIntent {
  for (const re of VERY_HIGH_INTENT) {
    if (re.test(text)) return "very_high";
  }
  for (const re of HIGH_INTENT) {
    if (re.test(text)) return "high";
  }
  for (const re of LOW_INTENT) {
    if (re.test(text)) return "low";
  }
  for (const re of MEDIUM_INTENT) {
    if (re.test(text)) return "medium";
  }
  // Project/freelance listing without explicit buyer language → medium
  if (/\b(freelance|freelancer|contract|project|פרילנס|פרויקט)\b/i.test(text)) {
    return "medium";
  }
  return "low";
}

function buyerIntentToScore(intent: BuyerIntent): number {
  switch (intent) {
    case "very_high":
      return 100;
    case "high":
      return 80;
    case "medium":
      return 55;
    default:
      return 20;
  }
}

function inferWhatTheyNeed(text: string): string {
  const bits: string[] = [];
  if (/whatsapp|וואטסאפ/i.test(text)) bits.push("WhatsApp automation");
  if (/chatbot|צ['׳]?אטבוט/i.test(text)) bits.push("AI chatbot");
  if (/crm/i.test(text)) bits.push("CRM");
  if (/תורים|booking|appointment/i.test(text)) bits.push("booking / appointments");
  if (/customer\s*service|שירות\s*לקוחות|call\s*center|מוקד/i.test(text)) {
    bits.push("customer service automation");
  }
  if (/workflow|אוטומצ/i.test(text)) bits.push("workflow automation");
  if (/saas|mvp/i.test(text)) bits.push("SaaS / MVP");
  if (/dashboard|לוח\s*בקרה/i.test(text)) bits.push("dashboard");
  if (/supabase/i.test(text)) bits.push("Supabase system");
  if (/הטמעת\s*ai|ai\s*implementation|ייעוץ\s*ai/i.test(text)) {
    bits.push("AI implementation / consulting");
  }
  if (!bits.length && /ai|automation|אוטומצ/i.test(text)) {
    bits.push("AI / business automation");
  }
  return bits.slice(0, 4).join(", ") || "Business / AI automation project";
}

function inferWhyFit(text: string, bonuses: string[]): string {
  const parts: string[] = [];
  if (bonuses.includes("ai_automation") || /ai|automation|אוטומצ/i.test(text)) {
    parts.push("AI / automation focus");
  }
  if (bonuses.includes("customer_service") || bonuses.includes("call_center")) {
    parts.push("customer service / call-center domain");
  }
  if (bonuses.includes("whatsapp") || bonuses.includes("crm") || bonuses.includes("appointments")) {
    parts.push("ops systems (CRM / WhatsApp / bookings)");
  }
  if (bonuses.includes("saas") || /supabase|mvp|dashboard/i.test(text)) {
    parts.push("product / internal tools build");
  }
  return parts.slice(0, 3).join("; ") || "Overlaps automation and business systems";
}

export function shouldRejectFreelance(
  op: FreelanceOpportunityInput,
): { reject: boolean; reason?: string } {
  const text = blobOf(op);
  for (const { re, reason } of REJECT_PATTERNS) {
    if (re.test(text)) return { reject: true, reason };
  }
  // Full-time only without freelance/contract/project framing
  const ftOnly =
    /\b(full[- ]?time)\b/i.test(text) &&
    !/\b(freelance|freelancer|contract|gig|project|part[- ]?time|פרילנס|פרויקט)\b/i.test(
      text,
    );
  if (ftOnly && /\b(hiring|employee|שכיר|משרה)\b/i.test(text)) {
    return { reject: true, reason: "full_time_employee_only" };
  }
  return { reject: false };
}

/**
 * Score 0–100 with fixed weights:
 * skills 30, business 25, feasibility 20, buyer_intent 15, freshness 10
 */
export function scoreFreelanceOpportunity(
  op: FreelanceOpportunityInput,
  now = Date.now(),
): FreelanceScoreResult {
  const text = blobOf(op);
  const rejected = shouldRejectFreelance(op);
  if (rejected.reject) {
    return {
      reject: true,
      rejectReason: rejected.reason,
      score: 0,
      buyerIntent: "low",
      skillsFit: 0,
      businessFit: 0,
      projectFeasibility: 0,
      buyerIntentScore: 0,
      freshnessScore: freshnessScoreFromDate(op.posted_at, now),
      whatClientNeeds: "",
      whyFit: "",
      bonuses: [],
    };
  }

  const skillsFit = sumPatternHits(text, SKILLS_PATTERNS, 100);
  const businessFit = sumPatternHits(text, BUSINESS_PATTERNS, 100);
  const projectFeasibility = sumPatternHits(text, FEASIBILITY_PATTERNS, 100);
  const buyerIntent = detectBuyerIntent(text);
  const buyerIntentScore = buyerIntentToScore(buyerIntent);
  const freshnessScore = freshnessScoreFromDate(op.posted_at, now);

  const bonuses: string[] = [];
  let bonusPts = 0;
  for (const b of BONUS_PATTERNS) {
    if (b.re.test(text)) {
      bonuses.push(b.label);
      bonusPts += b.pts;
    }
  }

  const weighted =
    skillsFit * 0.3 +
    businessFit * 0.25 +
    projectFeasibility * 0.2 +
    buyerIntentScore * 0.15 +
    freshnessScore * 0.1 +
    Math.min(12, bonusPts);

  // Strong buyer language + domain fit should clear the mid bar
  let score = clamp(weighted);
  if (buyerIntent === "very_high" && skillsFit >= 10 && businessFit >= 8) {
    score = Math.max(score, 55);
  } else if (buyerIntent === "high" && skillsFit >= 10) {
    score = Math.max(score, 48);
  }

  return {
    reject: false,
    score,
    buyerIntent,
    skillsFit,
    businessFit,
    projectFeasibility,
    buyerIntentScore,
    freshnessScore,
    whatClientNeeds: inferWhatTheyNeed(text),
    whyFit: inferWhyFit(text, bonuses),
    bonuses,
  };
}

/** Matches text against any freelance search query (EN/HE). */
export function matchesFreelanceQuery(text: string): boolean {
  const lower = text.toLowerCase();
  const needles = [
    "ai automation",
    "business automation",
    "chatbot",
    "customer service automation",
    "whatsapp",
    "crm",
    "workflow automation",
    "supabase",
    "saas mvp",
    "internal tool",
    "booking",
    "appointment",
    "ai implementation",
    "freelancer",
    "freelance",
    "אוטומצ",
    "צאטבוט",
    "צ׳אטבוט",
    "וואטסאפ",
    "מערכת תורים",
    "בניית crm",
    "הטמעת ai",
    "פרילנס",
    "מפתח ai",
    "מערכת ניהול",
    "ייעוץ ai",
    "מוקד",
    "שירות לקוחות",
  ];
  return needles.some((n) => lower.includes(n.toLowerCase()));
}
