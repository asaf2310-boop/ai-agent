/**
 * Build the structured career profile: user preferences + resume facts.
 * Preferences survive resume swaps; resumeFacts refresh from the CV text.
 */

import {
  CAREER_PROFILE_VERSION,
  type CareerProfile,
  type CareerProfileRow,
} from "@/lib/career-profile/types";
import {
  DEFAULT_MANAGEMENT,
  DEFAULT_TARGET_EMPLOYMENT,
  DEFAULT_TARGET_SENIORITY,
  DOMAIN_EXPERIENCE,
  EXCLUDED_ROLES,
  INDUSTRIES_HIGH,
  INDUSTRIES_MEDIUM,
  PREFERRED_SKILLS,
  PRIMARY_EXPERIENCE,
  PRIMARY_ROLE_FAMILIES,
  SECONDARY_EXPERIENCE,
  SECONDARY_ROLE_FAMILIES,
  TARGET_ROLES,
  TRANSFERABLE_RULES,
} from "@/lib/career-profile/preferences";
import {
  extractResumeSignals,
  type ResumeSignals,
} from "@/lib/resume-extract";
import type { Resume } from "@/lib/types";

function mergeSkills(
  preferred: string[],
  fromResume: string[],
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const s of [...preferred, ...fromResume]) {
    const k = s.trim().toLowerCase();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(s.trim());
  }
  return out;
}

/**
 * Structured candidate profile for matching / queries.
 * Does not invent employers or titles that are neither in preferences nor resume.
 */
export function buildCandidateProfile(
  resume?: Pick<Resume, "extracted_text" | "skills" | "filename"> | null,
  signals?: ResumeSignals | null,
): CareerProfile {
  const resumeText =
    resume?.extracted_text ||
    (resume?.skills || []).join(" ") ||
    resume?.filename ||
    "";
  const extracted =
    signals ||
    extractResumeSignals(resumeText, resume?.skills || []);

  // Only keep resume-detected titles that look managerial / ops (facts)
  const resumeTitles = extracted.titles.filter((t) =>
    /manager|operations|support|service|מוקד|תפעול|שירות|תמיכה|lead|head|director|call center/i.test(
      t,
    ),
  );

  const lower = resumeText.toLowerCase();
  const employers = DOMAIN_EXPERIENCE.filter(
    (d) => d.length >= 3 && lower.includes(d.toLowerCase()),
  );

  const managementSignals: string[] = [];
  if (
    extracted.yearsExperience != null &&
    extracted.yearsExperience >= 10
  ) {
    managementSignals.push(`${extracted.yearsExperience}+ years service/operations`);
  }
  if (/approximatel?y\s*20|~\s*20|כ[- ]?20|20\s*(?:employees|agents|עובד|נציג)/i.test(resumeText)) {
    managementSignals.push("managed ~20 employees");
  }
  if (/people\s*management|team\s*management|ניהול\s*עובד|ניהול\s*צוות/i.test(resumeText)) {
    managementSignals.push("people management");
  }
  if (/ai\s*implementation|business\s*automation|workflow\s*automation|הטמעת\s*ai|אוטומציה/i.test(resumeText)) {
    managementSignals.push("AI implementation / automation");
  }
  if (/call\s*center|מוקד|digital\s*call\s*center/i.test(resumeText)) {
    managementSignals.push("call center management");
  }
  if (/customer\s*service|operations\s*management|מנהל\s*שירות|מנהל\s*תפעול/i.test(resumeText)) {
    managementSignals.push("customer service / operations management");
  }

  return {
    profileVersion: CAREER_PROFILE_VERSION,
    targetEmploymentTypes: [...DEFAULT_TARGET_EMPLOYMENT],
    targetSeniority: [...DEFAULT_TARGET_SENIORITY],
    roleFamilies: {
      primary: [...PRIMARY_ROLE_FAMILIES],
      secondary: [...SECONDARY_ROLE_FAMILIES],
    },
    targetRoles: TARGET_ROLES.map((r) => ({ ...r, families: [...r.families] })),
    primaryExperience: [...PRIMARY_EXPERIENCE],
    secondaryExperience: [...SECONDARY_EXPERIENCE],
    skills: mergeSkills(PREFERRED_SKILLS, extracted.skills),
    industries: {
      high: [...INDUSTRIES_HIGH],
      medium: [...INDUSTRIES_MEDIUM],
    },
    domainExperience: [...DOMAIN_EXPERIENCE],
    management: { ...DEFAULT_MANAGEMENT },
    transferableRules: TRANSFERABLE_RULES.map((r) => ({
      ...r,
      fromLabels: [...r.fromLabels],
      toTitlePatterns: [...r.toTitlePatterns],
    })),
    excludedRoles: {
      hardTitlePatterns: [...EXCLUDED_ROLES.hardTitlePatterns],
      juniorPatterns: [...EXCLUDED_ROLES.juniorPatterns],
      salesPenaltyPatterns: [...EXCLUDED_ROLES.salesPenaltyPatterns],
    },
    preferences: {
      preferHebrewJd: true,
      productRolesPriority: "low",
      allowTechAsSecondaryRequirement: true,
    },
    resumeFacts: {
      titles: resumeTitles,
      skills: extracted.skills,
      seniority: extracted.seniority,
      yearsExperience: extracted.yearsExperience,
      familiesDetected: extracted.families,
      employers,
      managementSignals,
    },
  };
}

/** Map profile → DB row shape for candidate_profiles upsert. */
export function careerProfileToRow(
  profile: CareerProfile,
  userId: string,
  resumeId: string | null,
): CareerProfileRow {
  return {
    user_id: userId,
    resume_id: resumeId,
    profile_version: profile.profileVersion,
    target_roles: profile.targetRoles,
    role_families: profile.roleFamilies,
    primary_experience: profile.primaryExperience,
    secondary_experience: profile.secondaryExperience,
    skills: profile.skills,
    industries: profile.industries,
    management_profile: profile.management,
    transferable_rules: profile.transferableRules,
    excluded_roles: profile.excludedRoles,
    preferences: {
      ...profile.preferences,
      targetEmploymentTypes: profile.targetEmploymentTypes,
      targetSeniority: profile.targetSeniority,
      domainExperience: profile.domainExperience,
      resumeFacts: profile.resumeFacts,
    },
    is_active: true,
  };
}

/** Persist profile for the single active user (best-effort if migration pending). */
export async function upsertCandidateProfile(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: { from: (t: string) => any },
  userId: string,
  resumeId: string | null,
  profile: CareerProfile,
): Promise<boolean> {
  try {
    const row = careerProfileToRow(profile, userId, resumeId);
    const { error } = await supabase.from("candidate_profiles").upsert(
      { ...row, updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
    if (error) {
      console.warn("candidate_profiles upsert skipped:", error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("candidate_profiles upsert failed:", err);
    return false;
  }
}

export function matchingFamiliesFromProfile(profile: CareerProfile): string[] {
  return [...profile.roleFamilies.primary, ...profile.roleFamilies.secondary];
}
