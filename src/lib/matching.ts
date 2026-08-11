/**
 * Matching — service / operations / support / CX first.
 * Uses CareerProfile as source of truth; product is low priority; pure IC eng rejected.
 */

import { buildCandidateProfile, type CareerProfile } from "@/lib/career-profile";
import { strongResumeFamilies } from "@/lib/cv-search-queries";
import {
  extractResumeSignals,
  type RoleFamily,
  type ResumeSignals,
  type Seniority,
} from "@/lib/resume-extract";
import type { Job } from "@/lib/types";

const PRODUCT_MANAGER_TITLE_RE =
  /\b(?:ai\s+)?product\s*managers?\b|\b(?:ai\s+)?product\s*owners?\b|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*מוצר|בעל(?:י|ת)?\s*מוצר|\bpm\b|head of product|vp\s*product/i;

/** Pure IC engineering / ML / DS titles — hard exclude. */
const PURE_IC_ENG_RE =
  /\b(?:machine\s*learning|ml|ai)\s*(?:engineer|researcher)s?\b|\bdata\s*scientists?\b|\b(?:backend|frontend|front.?end|full.?stack|fullstack|software|devops|algorithm)\s*(?:engineer|developer)s?\b|\b(?:engineer|developer)s?\s*(?:software|backend|frontend|full.?stack)\b|מפתח(?:\s*\/\s*ת)?(?:ת)?\s*תוכנה|מדען(?:\s*\/\s*ת)?(?:ית)?\s*נתונים|מהנדס(?:\s*\/\s*ת)?(?:ת)?\s*(?:תוכנה|AI|ML)/i;

const JUNIOR_TITLE_RE =
  /\b(?:intern|internship|student|junior|entry[-\s]?level)\b|סטודנט|מתמחה|ג['׳']וניור/i;

const SENIOR_SIGNAL_RE =
  /\b(?:senior|lead|head|director|manager|מנהל|בכיר|סניור)\b/i;

const HEBREW_CHAR_RE = /[\u0590-\u05FF]/g;

const STOPWORDS = new Set([
  "the","and","for","with","you","your","our","are","this","that","from","will",
  "have","has","was","were","been","job","role","team","work","working","experience",
  "years","year","israel","ישראל","remote","hybrid","full","time","חלק","משרה",
  "דרוש","דרושה","looking","company","about","ability","strong","good","plus",
]);

const FAMILY_PATTERNS: Array<{ family: RoleFamily; re: RegExp }> = [
  {
    family: "call_center",
    re: /call\s*center|contact\s*center|מוקד(?:\s*שירות)?|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*מוקד/i,
  },
  {
    family: "support",
    re: /(?:customer\s*)?support\s*(?:operations\s*)?manager|head of support|customer\s*service\s*manager|technical\s*support|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*תמיכה|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*שירות(?:\s*לקוחות)?/i,
  },
  {
    family: "cx",
    re: /customer\s*experience|\bcx\s*manager\b|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*חווית?\s*לקוח/i,
  },
  {
    family: "service_ops",
    re: /customer\s*operations|service\s*operations|service\s*delivery|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*מערך\s*שירות|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*שירות\s*ותפעול/i,
  },
  {
    family: "ops_mgmt",
    re: /(?:digital\s*)?operations\s*manager|operational\s*excellence|process\s*improvement|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*תפעול|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*אופרציה|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*פעילות/i,
  },
  {
    family: "ai_ops",
    re: /ai\s*operations|ai\s*implementation|digital\s*transformation|ai\s*solutions|innovation\s*manager|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*(?:הטמעת\s*ai|פרויקטי\s*ai|חדשנות|טרנספורמציה)/i,
  },
  {
    family: "automation",
    re: /automation\s*manager|business\s*automation|workflow\s*automation|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*אוטומציה/i,
  },
  {
    family: "implementation",
    re: /implementation\s*manager|customer\s*implementation|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*הטמעה/i,
  },
  {
    family: "business_ops",
    re: /business\s*operations|customer\s*success\s*operations|customer\s*success\s*manager/i,
  },
  {
    family: "product",
    re: /product\s*manager|product\s*owner|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*מוצר|\bpm\b|product\s*analyst|roadmap|prd/i,
  },
  {
    family: "data_ai",
    re: /machine\s*learning\s*engineer|data\s*scientist|ai\s*researcher|pytorch|model\s*training/i,
  },
  {
    family: "engineering",
    re: /software\s*engineer|full\s*stack|fullstack|backend|frontend|devops\s*engineer|מפתח(?:\s*\/\s*ת)?(?:ת)?|מהנדס(?:\s*\/\s*ת)?(?:ת)?\s*תוכנה|\bdeveloper\b/i,
  },
  {
    family: "sales",
    re: /account\s*executive|\bsdr\b|\bbdr\b|quota|נציג\s*מכירות|sales\s*development/i,
  },
  {
    family: "finance",
    re: /fp&a|financial\s*analyst|controller|חשב(?:\s*\/\s*ת)?(?:ת)?/i,
  },
  {
    family: "marketing",
    re: /marketing\s*manager|growth\s*manager|שיווק/i,
  },
  {
    family: "design",
    re: /product\s*designer|ux\s*designer|ui\/ux/i,
  },
  {
    family: "hr",
    re: /recruiter|talent\s*acquisition|משאבי\s*אנוש/i,
  },
];

const FAMILY_LABEL: Partial<Record<RoleFamily, string>> = {
  service_ops: "תפעול שירות",
  support: "תמיכה / שירות",
  cx: "חווית לקוח",
  call_center: "מוקד",
  ops_mgmt: "תפעול",
  ai_ops: "AI Operations",
  automation: "אוטומציה",
  implementation: "הטמעה",
  business_ops: "Business Ops",
  product: "מוצר",
  engineering: "פיתוח",
  data_ai: "Data/ML",
  sales: "מכירות",
  finance: "פיננסים",
  other: "כללי",
};

const SENIORITY_RANK: Record<Seniority, number> = {
  junior: 1,
  mid: 2,
  senior: 3,
  lead: 4,
  exec: 5,
};

/** Service/ops cluster adjacency. */
const ADJACENT: Partial<Record<RoleFamily, RoleFamily[]>> = {
  service_ops: ["support", "cx", "call_center", "ops_mgmt", "business_ops"],
  support: ["service_ops", "cx", "call_center", "ops_mgmt"],
  cx: ["service_ops", "support", "call_center"],
  call_center: ["support", "service_ops", "cx"],
  ops_mgmt: ["service_ops", "business_ops", "support", "automation"],
  ai_ops: ["automation", "implementation", "business_ops"],
  automation: ["ai_ops", "implementation", "ops_mgmt"],
  implementation: ["ai_ops", "automation", "business_ops"],
  business_ops: ["ops_mgmt", "service_ops", "implementation", "support"],
};

export function tokenize(text: string): Set<string> {
  const tokens = text.toLowerCase().match(/[a-zA-Z+#.\u0590-\u05FF]{2,}/g) ?? [];
  return new Set(
    tokens.filter((t) => t.length > 2 && !STOPWORDS.has(t) && !/^\d+$/.test(t)),
  );
}

export function isProductManagerTitle(title: string | null | undefined): boolean {
  if (!title) return false;
  return PRODUCT_MANAGER_TITLE_RE.test(title);
}

export function isDeveloperTitle(title: string | null | undefined): boolean {
  if (!title) return false;
  if (isProductManagerTitle(title)) return false;
  // Managerial support/ops titles are not developers even if "technical" appears
  if (
    /manager|head of|director|מנהל|operations|support|service|מוקד|תפעול/i.test(
      title,
    )
  ) {
    return false;
  }
  return PURE_IC_ENG_RE.test(title);
}

/** Kept for callers; project/implementation managers are NOT hard-excluded anymore. */
export function isProjectManagerTitle(title: string | null | undefined): boolean {
  if (!title) return false;
  if (PRODUCT_MANAGER_TITLE_RE.test(title) && !/project\s*manager|מנהל(?:ת)?\s*פרויקט/i.test(title)) {
    return false;
  }
  return /\b(?:project|program|delivery)\s*managers?\b|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*פרויקט/i.test(
    title,
  );
}

export function isAiRelatedJob(job: {
  title?: string | null;
  description?: string | null;
}): boolean {
  return /\b(?:ai|a\.i\.|llm|gen(?:erative)?\s*ai|machine\s*learning|בינה\s*מלאכותית)\b/i.test(
    `${job.title || ""} ${job.description || ""}`,
  );
}

/**
 * Hard exclude: pure IC eng/ML/DS, or junior/intern titles (unless senior signals dominate).
 * Does NOT exclude for Python/SQL/API mentions in an ops/managerial JD.
 * Does NOT hard-exclude Product Manager (scored low instead).
 */
export function shouldExcludeJob(
  job: { title?: string | null; description?: string | null },
  _profile?: CareerProfile | null,
): boolean {
  const title = job.title || "";
  const desc = job.description || "";
  const blob = `${title} ${desc}`;

  if (isDeveloperTitle(title) || PURE_IC_ENG_RE.test(title)) {
    // Allow if clearly managerial ops with tech as secondary
    if (
      /manager|head of|director|מנהל/i.test(title) &&
      /operations|support|service|implementation|customer|תפעול|שירות|תמיכה/i.test(
        blob,
      )
    ) {
      return false;
    }
    return true;
  }

  if (JUNIOR_TITLE_RE.test(title) && !SENIOR_SIGNAL_RE.test(blob)) {
    return true;
  }

  return false;
}

export function detectJobFamilies(haystack: string): RoleFamily[] {
  const found = new Set<RoleFamily>();
  for (const { family, re } of FAMILY_PATTERNS) {
    if (re.test(haystack)) found.add(family);
  }
  return [...found];
}

export function isFamilyMismatchForResume(
  job: { title?: string | null; description?: string | null },
  signals: ResumeSignals,
  profile?: CareerProfile | null,
): boolean {
  const career = profile || buildCandidateProfile(null, signals);
  const resumeFamilies = [
    ...career.roleFamilies.primary,
    ...career.roleFamilies.secondary,
  ];
  const titleFamilies = detectJobFamilies(job.title || "");
  const jobFamilies =
    titleFamilies.length > 0
      ? titleFamilies
      : detectJobFamilies(
          `${job.title || ""} ${job.description || ""}`.slice(0, 800),
        );
  if (!jobFamilies.length) return false;
  // Product-only jobs are not a hard mismatch — they score low
  if (jobFamilies.every((f) => f === "product")) return false;
  return familiesCompatible(resumeFamilies, jobFamilies).length === 0;
}

export function hebrewTextRatio(text: string | null | undefined): number {
  if (!text) return 0;
  const letters = text.match(/[A-Za-z\u0590-\u05FF]/g);
  if (!letters?.length) return 0;
  return (text.match(HEBREW_CHAR_RE)?.length || 0) / letters.length;
}

export function hasHebrewRequirements(job: {
  title?: string | null;
  description?: string | null;
}): boolean {
  const desc = job.description || "";
  const title = job.title || "";
  if (desc.trim().length >= 40) return hebrewTextRatio(desc) >= 0.25;
  return hebrewTextRatio(`${title} ${desc}`) >= 0.35;
}

function familiesCompatible(
  resumeFamilies: RoleFamily[],
  jobFamilies: RoleFamily[],
): RoleFamily[] {
  const shared = jobFamilies.filter((f) => resumeFamilies.includes(f));
  if (shared.length) return shared;
  const adjacent: RoleFamily[] = [];
  for (const rf of resumeFamilies) {
    for (const adj of ADJACENT[rf] || []) {
      if (jobFamilies.includes(adj)) adjacent.push(adj);
    }
  }
  return adjacent;
}

function familyOverlapScore(
  resumeFamilies: RoleFamily[],
  jobFamilies: RoleFamily[],
): { score: number; shared: RoleFamily[]; primaryHit: boolean } {
  if (!jobFamilies.length) {
    return { score: 0.2, shared: [], primaryHit: false };
  }
  const exact = jobFamilies.filter((f) => resumeFamilies.includes(f));
  const primary = resumeFamilies.slice(0, 5);
  const primaryHit = exact.some((f) => primary.includes(f));
  if (exact.length) {
    const ratio = exact.length / Math.max(jobFamilies.length, 1);
    return {
      score: Math.min(1, (primaryHit ? 0.62 : 0.48) + ratio * 0.4),
      shared: exact,
      primaryHit,
    };
  }
  const adjacent = familiesCompatible(resumeFamilies, jobFamilies);
  if (adjacent.length) {
    return { score: 0.55, shared: adjacent, primaryHit: false };
  }
  if (jobFamilies.includes("product")) {
    return { score: 0.15, shared: [], primaryHit: false };
  }
  return { score: 0.04, shared: [], primaryHit: false };
}

function detectJobSeniority(haystack: string): Seniority | null {
  if (/chief|\bceo\b|\bcto\b|\bvp\b|vice president|סמנכ/i.test(haystack)) {
    return "exec";
  }
  if (/head of|director|מנהל(?:ת)? אגף/i.test(haystack)) return "lead";
  if (/team lead|group lead|ראש צוות/i.test(haystack)) return "lead";
  if (/senior|סניור|בכיר/i.test(haystack)) return "senior";
  if (/junior|entry.?level|מתחיל|intern|סטודנט/i.test(haystack)) return "junior";
  if (/manager|מנהל/i.test(haystack)) return "senior";
  return null;
}

function seniorityScore(resume: Seniority | null, job: Seniority | null): number {
  if (!resume || !job) return 0.55;
  const diff = Math.abs(SENIORITY_RANK[resume] - SENIORITY_RANK[job]);
  if (diff === 0) return 1;
  if (diff === 1) return 0.8;
  if (diff === 2) return 0.45;
  return 0.2;
}

function industryBonus(
  profile: CareerProfile,
  job: Pick<Job, "title" | "description" | "company">,
): number {
  const hay = `${job.title || ""} ${job.company || ""} ${job.description || ""}`.toLowerCase();
  for (const ind of profile.industries.high) {
    if (hay.includes(ind.toLowerCase())) return 0.1;
  }
  // domain employers / payments
  for (const d of profile.domainExperience) {
    if (d.length >= 3 && hay.includes(d.toLowerCase())) return 0.1;
  }
  for (const ind of profile.industries.medium) {
    if (hay.includes(ind.toLowerCase())) return 0.05;
  }
  return 0;
}

function titleTierBoost(
  profile: CareerProfile,
  title: string,
): { boost: number; label: string | null } {
  const lower = title.toLowerCase();
  for (const role of profile.targetRoles) {
    const rt = role.title.toLowerCase();
    if (lower.includes(rt) || rt.split(/\s+/).every((t) => t.length < 3 || lower.includes(t))) {
      if (role.tier === 1) return { boost: 0.16, label: role.title };
      if (role.tier === 2) return { boost: 0.1, label: role.title };
      if (role.tier === 3) return { boost: 0.05, label: role.title };
      if (role.tier === 4) return { boost: -0.05, label: role.title };
    }
  }
  // Fuzzy HE/EN service titles
  if (
    /customer\s*operations|support\s*operations|customer\s*experience|head of support|call\s*center|service\s*operations|מנהל\s*מוקד|מנהל\s*שירות|מנהל\s*תפעול|מנהל\s*תמיכה|מנהל\s*חווית/i.test(
      title,
    )
  ) {
    return { boost: 0.14, label: "service/ops title" };
  }
  return { boost: 0, label: null };
}

function transferableBoost(
  profile: CareerProfile,
  title: string,
): number {
  const lower = title.toLowerCase();
  let boost = 0;
  for (const rule of profile.transferableRules) {
    if (!rule.toTitlePatterns.length) continue;
    if (rule.toTitlePatterns.some((p) => lower.includes(p.toLowerCase()))) {
      boost = Math.max(boost, rule.boost);
    }
  }
  return boost;
}

function salesPenalty(profile: CareerProfile, title: string, desc: string): number {
  const hay = `${title} ${desc}`.toLowerCase();
  // Don't penalize Customer Success Ops
  if (/customer\s*success\s*operations|support|service\s*operations/i.test(hay)) {
    return 0;
  }
  for (const p of profile.excludedRoles.salesPenaltyPatterns) {
    if (hay.includes(p.toLowerCase().trim())) return -0.25;
  }
  if (/\b(?:sdr|bdr|account executive)\b/i.test(title)) return -0.3;
  return 0;
}

function isOpsOrientedProduct(job: {
  title?: string | null;
  description?: string | null;
}): boolean {
  const blob = `${job.title || ""} ${job.description || ""}`;
  return (
    isProductManagerTitle(job.title) &&
    /operations|implementation|customer|process|support|service|הטמעה|תפעול|שירות/i.test(
      blob,
    )
  );
}

export function scoreMatch(
  resumeText: string,
  skills: string[],
  job: Pick<Job, "title" | "description" | "company" | "location">,
  signals?: ResumeSignals,
  profile?: CareerProfile | null,
): { score: number; reasons: string[]; reject?: boolean } {
  const extracted = signals || extractResumeSignals(resumeText, skills);
  const career = profile || buildCandidateProfile(
    { extracted_text: resumeText, skills, filename: "" },
    extracted,
  );

  const haystack = [job.title, job.description, job.company, job.location]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const titleLower = (job.title || "").toLowerCase();
  const reasons: string[] = [];

  if (shouldExcludeJob(job, career)) {
    return { score: 0, reasons: ["נפסל — תפקיד טכני/זוטר טהור"], reject: true };
  }

  const titleFamilies = detectJobFamilies(titleLower);
  const jobFamilies =
    titleFamilies.length > 0
      ? titleFamilies
      : detectJobFamilies(`${titleLower} ${haystack}`.slice(0, 900));

  const resumeFamilies = [
    ...career.roleFamilies.primary,
    ...career.roleFamilies.secondary,
  ];
  // Prefer profile families; merge strong resume detections that are in-cluster
  for (const f of strongResumeFamilies(extracted)) {
    if (!resumeFamilies.includes(f)) resumeFamilies.push(f);
  }

  const { score: roleScore, shared, primaryHit } = familyOverlapScore(
    resumeFamilies,
    jobFamilies,
  );
  if (shared.length) {
    reasons.push(
      `תפקיד: ${shared.map((f) => FAMILY_LABEL[f] || f).join(", ")}`,
    );
  } else if (jobFamilies.includes("product")) {
    reasons.push("מוצר — עדיפות נמוכה לפרופיל");
  }

  const skillList = career.skills.filter((s) => s.length >= 2);
  const skillHits = skillList.filter((s) => haystack.includes(s.toLowerCase()));
  if (skillHits.length) {
    reasons.push(`כישורים: ${skillHits.slice(0, 6).join(", ")}`);
  }

  const expHits = [
    ...career.primaryExperience,
    ...career.secondaryExperience,
  ].filter((e) => haystack.includes(e.toLowerCase()));
  if (expHits.length) {
    reasons.push(`ניסיון: ${expHits.slice(0, 4).join(", ")}`);
  }

  const resumeTokens = tokenize(
    `${resumeText} ${career.skills.join(" ")} ${career.primaryExperience.join(" ")}`,
  );
  const jobTokens = tokenize(haystack);
  const overlap = [...resumeTokens].filter((t) => jobTokens.has(t));
  const titleTokens = tokenize(job.title || "");
  const titleHits = [...titleTokens].filter((t) => resumeTokens.has(t));

  const jobSeniority = detectJobSeniority(`${titleLower} ${haystack}`);
  const targetSen = career.targetSeniority[0] || extracted.seniority || "senior";
  const senScore = seniorityScore(targetSen, jobSeniority);

  const skillScore = Math.min(1, skillHits.length / 4);
  const expScore = Math.min(1, expHits.length / 3);
  const overlapScore = Math.min(1, overlap.length / 10);
  const titleScore = Math.min(1, titleHits.length / 3);

  let score = Number(
    (
      0.5 * roleScore +
      0.16 * skillScore +
      0.12 * expScore +
      0.08 * titleScore +
      0.06 * overlapScore +
      0.08 * senScore
    ).toFixed(4),
  );

  const tier = titleTierBoost(career, job.title || "");
  if (tier.boost) {
    score = Math.min(1, Number((score + tier.boost).toFixed(4)));
    if (tier.label) reasons.push(`כותרת יעד: ${tier.label}`);
  }

  const xfer = transferableBoost(career, job.title || "");
  if (xfer) {
    score = Math.min(1, Number((score + xfer).toFixed(4)));
    reasons.push("ניסיון transferable");
  }

  const ind = industryBonus(career, job);
  if (ind) {
    score = Math.min(1, Number((score + ind).toFixed(4)));
    reasons.push("תעשייה מועדפת");
  }

  score = Math.max(0, Number((score + salesPenalty(career, job.title || "", job.description || "")).toFixed(4)));

  // Pure product strategy → keep low/medium
  if (isProductManagerTitle(job.title) && !isOpsOrientedProduct(job)) {
    score = Math.min(score, 0.38);
    reasons.push("Product טהור — לא בעדיפות");
  } else if (isOpsOrientedProduct(job)) {
    score = Math.min(1, Number((score + 0.06).toFixed(4)));
    reasons.push("Product מוטה operations/implementation");
  }

  // Soft floors for strong primary fits
  if (primaryHit && (skillHits.length >= 1 || titleHits.length >= 1) && score < 0.55) {
    score = 0.55;
  }
  if (
    primaryHit &&
    skillHits.length >= 2 &&
    /manager|head|מנהל|מוקד/i.test(job.title || "") &&
    score < 0.72
  ) {
    score = Math.max(score, 0.72);
  }

  if (resumeFamilies.length && jobFamilies.length && !shared.length && !jobFamilies.includes("product")) {
    score = Math.min(score, 0.22);
  }

  if (hasHebrewRequirements(job) && shared.length) {
    score = Math.min(1, Number((score + 0.04).toFixed(4)));
  }

  if (!reasons.length) {
    reasons.push(score >= 0.5 ? "התאמה לפרופיל שירות/תפעול" : "התאמה חלקית");
  }

  return { score: Math.min(1, score), reasons: reasons.slice(0, 6) };
}
