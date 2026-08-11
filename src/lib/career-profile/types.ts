/**
 * Career matching profile — structured source of truth for queries, filters, scoring.
 * Separate from contact autofill (`src/lib/candidate-profile.ts`).
 */

import type { RoleFamily, Seniority } from "@/lib/resume-extract";

export const CAREER_PROFILE_VERSION = "2.0.0-service-ops";

export type EmploymentType = "full_time" | "contract" | "freelance";

export type IndustryPriority = "high" | "medium" | "low";

export type TargetRoleTier = 1 | 2 | 3 | 4;

export type TargetRole = {
  title: string;
  lang: "en" | "he";
  tier: TargetRoleTier;
  families: RoleFamily[];
};

export type TransferableRule = {
  id: string;
  fromLabels: string[];
  toTitlePatterns: string[];
  boost: number;
  note: string;
};

export type ManagementProfile = {
  yearsManagementAndOperations: number | null;
  managedTeamSize: number | null;
  peopleManagement: boolean;
  serviceManagement: boolean;
  supportManagement: boolean;
  operationalManagement: boolean;
};

export type ExcludedRolesConfig = {
  hardTitlePatterns: string[];
  juniorPatterns: string[];
  salesPenaltyPatterns: string[];
};

/** Full structured profile persisted in candidate_profiles + used at match time. */
export type CareerProfile = {
  profileVersion: string;
  targetEmploymentTypes: EmploymentType[];
  targetSeniority: Seniority[];
  roleFamilies: {
    primary: RoleFamily[];
    secondary: RoleFamily[];
  };
  targetRoles: TargetRole[];
  primaryExperience: string[];
  secondaryExperience: string[];
  skills: string[];
  industries: {
    high: string[];
    medium: string[];
  };
  domainExperience: string[];
  management: ManagementProfile;
  transferableRules: TransferableRule[];
  excludedRoles: ExcludedRolesConfig;
  preferences: {
    preferHebrewJd: boolean;
    productRolesPriority: "low";
    allowTechAsSecondaryRequirement: boolean;
  };
  /** Facts detected from the current resume text (not user preferences). */
  resumeFacts: {
    titles: string[];
    skills: string[];
    seniority: Seniority | null;
    yearsExperience: number | null;
    familiesDetected: RoleFamily[];
    /** Employers / brands found in the CV text. */
    employers: string[];
    /** Short management signals detected in the CV. */
    managementSignals: string[];
  };
};

export type CareerProfileRow = {
  user_id: string;
  resume_id: string | null;
  profile_version: string;
  target_roles: TargetRole[];
  role_families: CareerProfile["roleFamilies"];
  primary_experience: string[];
  secondary_experience: string[];
  skills: string[];
  industries: CareerProfile["industries"];
  management_profile: ManagementProfile;
  transferable_rules: TransferableRule[];
  excluded_roles: ExcludedRolesConfig;
  preferences: CareerProfile["preferences"] & {
    targetEmploymentTypes: EmploymentType[];
    targetSeniority: Seniority[];
    domainExperience: string[];
    resumeFacts: CareerProfile["resumeFacts"];
  };
  is_active: boolean;
};
