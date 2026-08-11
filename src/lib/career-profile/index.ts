export type {
  CareerProfile,
  CareerProfileRow,
  EmploymentType,
  ExcludedRolesConfig,
  ManagementProfile,
  TargetRole,
  TransferableRule,
} from "@/lib/career-profile/types";
export { CAREER_PROFILE_VERSION } from "@/lib/career-profile/types";
export {
  buildCandidateProfile,
  careerProfileToRow,
  matchingFamiliesFromProfile,
  upsertCandidateProfile,
} from "@/lib/career-profile/build";
export {
  PRIMARY_ROLE_FAMILIES,
  SECONDARY_ROLE_FAMILIES,
  TARGET_ROLES,
} from "@/lib/career-profile/preferences";
