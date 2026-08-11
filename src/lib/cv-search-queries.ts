/**
 * Board / LinkedIn query expansion from career profile (service + ops first).
 * Product / AI-PM bias removed — product queries are tier-4 only and omitted by default.
 */

import {
  buildCandidateProfile,
  type CareerProfile,
} from "@/lib/career-profile";
import type { ResumeSignals } from "@/lib/resume-extract";

/** Tier 1 — service / support / CX / call center */
export const SERVICE_OPERATIONS_QUERIES = [
  "Customer Operations Manager",
  "Service Operations Manager",
  "Service Delivery Manager",
  "מנהל מערך שירות",
  "מנהל שירות ותפעול",
];

export const SUPPORT_QUERIES = [
  "Support Operations Manager",
  "Customer Support Manager",
  "Customer Service Manager",
  "Head of Support",
  "Head of Customer Support",
  "Head of Customer Service",
  "Technical Support Manager",
  "מנהל תמיכה",
  "מנהל תמיכה טכנית",
  "מנהל שירות לקוחות",
  "מנהל שירות",
];

export const CX_QUERIES = [
  "Customer Experience Manager",
  "CX Manager",
  "מנהל חווית לקוח",
];

export const CALL_CENTER_QUERIES = [
  "Call Center Manager",
  "Contact Center Manager",
  "Digital Call Center Manager",
  "מנהל מוקד",
  "מנהל מוקד שירות",
];

export const GENERAL_OPERATIONS_QUERIES = [
  "Operations Manager",
  "Digital Operations Manager",
  "Business Operations Manager",
  "Operational Excellence Manager",
  "Process Improvement Manager",
  "מנהל תפעול",
  "מנהל אופרציה",
  "מנהל פעילות",
  "מנהל מערך דיגיטלי",
];

/** Tier 2 — AI ops / automation (separate queries, NOT "AI AND Operations") */
export const AI_OPERATIONS_QUERIES = [
  "AI Operations Manager",
  "AI Solutions Consultant",
  "Innovation Manager",
  "Digital Transformation Manager",
  "מנהל חדשנות",
  "מנהל טרנספורמציה דיגיטלית",
];

export const AI_IMPLEMENTATION_QUERIES = [
  "AI Implementation Manager",
  "Automation Manager",
  "Implementation Manager",
  "מנהל הטמעת AI",
  "מנהל פרויקטי AI",
  "מנהל אוטומציה",
];

export const DEFAULT_IL_BOARD_QUERIES = [
  ...SERVICE_OPERATIONS_QUERIES.slice(0, 3),
  ...SUPPORT_QUERIES.slice(0, 4),
  ...CX_QUERIES.slice(0, 2),
  ...CALL_CENTER_QUERIES.slice(0, 3),
  ...GENERAL_OPERATIONS_QUERIES.slice(0, 3),
  ...AI_OPERATIONS_QUERIES.slice(0, 3),
  ...AI_IMPLEMENTATION_QUERIES.slice(0, 3),
];

/** @deprecated product-centric helper removed — kept for import safety */
export function resumeIsAiLeaning(signals: ResumeSignals): boolean {
  const blob = [
    ...signals.titles,
    ...signals.skills,
    ...signals.domains,
  ].join(" ");
  return /ai|llm|בינה|automation|chatbot|prompt/i.test(blob);
}

/**
 * Families used for matching — prefer career profile primary+secondary,
 * fall back to resume-detected service/ops families (never invent product as primary).
 */
export function strongResumeFamilies(signals: ResumeSignals): ReturnType<
  typeof buildCandidateProfile
>["roleFamilies"]["primary"] {
  const profile = buildCandidateProfile(null, signals);
  const fromResume = signals.families.filter((f) =>
    [...profile.roleFamilies.primary, ...profile.roleFamilies.secondary].includes(
      f,
    ),
  );
  if (fromResume.length) {
    return [
      ...new Set([...fromResume, ...profile.roleFamilies.primary]),
    ] as typeof profile.roleFamilies.primary;
  }
  return [...profile.roleFamilies.primary, ...profile.roleFamilies.secondary];
}

function pushUnique(out: string[], seen: Set<string>, q: string) {
  const t = q.trim();
  if (!t) return;
  if (/^(ai|ml|a\.i\.)$/i.test(t)) return;
  const key = t.toLowerCase();
  if (seen.has(key)) return;
  seen.add(key);
  out.push(t);
}

/**
 * Wide query expansion for IL boards — separate title queries, HE + EN.
 * Does NOT require "AI AND Operations" in a single string.
 */
export function buildIlBoardSearchQueries(
  signals?: ResumeSignals | null,
  limit = 16,
  profile?: CareerProfile | null,
): string[] {
  const career = profile || buildCandidateProfile(null, signals || null);
  const out: string[] = [];
  const seen = new Set<string>();

  // Tier 1 first
  for (const q of [
    ...SERVICE_OPERATIONS_QUERIES,
    ...SUPPORT_QUERIES,
    ...CX_QUERIES,
    ...CALL_CENTER_QUERIES,
    ...GENERAL_OPERATIONS_QUERIES,
  ]) {
    pushUnique(out, seen, q);
  }

  // Tier 2
  for (const q of [...AI_OPERATIONS_QUERIES, ...AI_IMPLEMENTATION_QUERIES]) {
    pushUnique(out, seen, q);
  }

  // Resume fact titles that look ops-related
  for (const t of career.resumeFacts.titles.slice(0, 4)) {
    pushUnique(out, seen, t);
  }

  // Explicit target roles from profile (tiers 1–3 only — skip product tier 4)
  for (const role of career.targetRoles) {
    if (role.tier <= 3) pushUnique(out, seen, role.title);
  }

  if (!out.length) {
    for (const q of DEFAULT_IL_BOARD_QUERIES) pushUnique(out, seen, q);
  }

  return out.slice(0, limit);
}

/** LinkedIn boolean / phrase searches — still separate OR groups, not AI∧Ops. */
export function buildLinkedInSearchQueries(
  signals?: ResumeSignals | null,
  limit = 6,
  profile?: CareerProfile | null,
): string[] {
  const career = profile || buildCandidateProfile(null, signals || null);
  void career;
  const queries = [
    '"Customer Operations Manager" OR "Support Operations Manager" OR "Service Operations Manager"',
    '"Head of Support" OR "Customer Support Manager" OR "Customer Service Manager"',
    '"Customer Experience Manager" OR "CX Manager" OR "Service Delivery Manager"',
    '"Call Center Manager" OR "Contact Center Manager" OR "מנהל מוקד"',
    '"Operations Manager" OR "מנהל תפעול" OR "מנהל שירות"',
    '"AI Operations Manager" OR "AI Implementation Manager" OR "Automation Manager"',
    '"Digital Transformation Manager" OR "מנהל הטמעת AI" OR "מנהל אוטומציה"',
  ];
  return queries.slice(0, limit);
}

/** Soft filter: job text should hit at least one query token loosely. */
export function matchesSearchQueries(
  text: string,
  queries: string[],
): boolean {
  if (!queries.length) return true;
  const hay = text.toLowerCase();
  return queries.some((q) => {
    const parts = q
      .replace(/[""]/g, "")
      .split(/\s+OR\s+/i)
      .map((p) => p.trim().toLowerCase())
      .filter(Boolean);
    return parts.some((p) => {
      const tokens = p.split(/\s+/).filter((t) => t.length > 2);
      if (!tokens.length) return hay.includes(p);
      // Require most tokens (allows partial Hebrew/English titles)
      const hits = tokens.filter((t) => hay.includes(t.replace(/^"|"$/g, "")));
      return hits.length >= Math.min(2, tokens.length);
    });
  });
}
