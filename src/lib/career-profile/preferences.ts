/**
 * User career preferences — stable across resume uploads.
 * Resume facts are merged separately in buildCandidateProfile().
 */

import type { RoleFamily } from "@/lib/resume-extract";
import type {
  EmploymentType,
  ExcludedRolesConfig,
  ManagementProfile,
  TargetRole,
  TransferableRule,
} from "@/lib/career-profile/types";
import type { Seniority } from "@/lib/resume-extract";

export const DEFAULT_TARGET_EMPLOYMENT: EmploymentType[] = [
  "full_time",
  "contract",
  // freelance later
];

export const DEFAULT_TARGET_SENIORITY: Seniority[] = [
  "senior",
  "lead",
  "exec",
];

/** Coarse families used by matching / queries (primary cluster). */
export const PRIMARY_ROLE_FAMILIES: RoleFamily[] = [
  "service_ops",
  "support",
  "cx",
  "call_center",
  "ops_mgmt",
];

/** Secondary / adjacent AI + transformation cluster. */
export const SECONDARY_ROLE_FAMILIES: RoleFamily[] = [
  "ai_ops",
  "automation",
  "implementation",
  "business_ops",
];

export const PRIMARY_EXPERIENCE = [
  "Customer Service Management",
  "Call Center Management",
  "Customer Operations",
  "Support Operations",
  "Customer Experience",
  "Digital Support",
  "Technical Support",
  "Operations Management",
  "Team Management",
  "Process Improvement",
  "KPI Management",
  "Service Optimization",
  "Performance Management",
  "Operational Dashboards",
];

export const SECONDARY_EXPERIENCE = [
  "AI implementation",
  "AI Operations",
  "Business Automation",
  "AI Chatbots",
  "AI Knowledge Systems",
  "SaaS development",
  "Workflow Automation",
  "Prompt Engineering",
  "Cursor AI",
  "ChatGPT",
  "GitHub",
  "Supabase",
  "Vercel",
  "Salesforce",
  "Zendesk",
  "Jira",
  "Monday.com",
];

export const PREFERRED_SKILLS = [
  "zendesk",
  "salesforce",
  "jira",
  "monday.com",
  "kpi",
  "sla",
  "automation",
  "chatbots",
  "prompt engineering",
  "supabase",
  "github",
  "vercel",
  "chatgpt",
  "cursor",
  "process improvement",
  "team leadership",
  "customer experience",
  "service operations",
];

export const INDUSTRIES_HIGH = [
  "fintech",
  "payments",
  "saas",
  "ai",
  "technology",
  "customer service technology",
];

export const INDUSTRIES_MEDIUM = [
  "logistics",
  "ecommerce",
  "cyber",
  "insurance",
  "financial services",
];

export const DOMAIN_EXPERIENCE = [
  "HYP",
  "Pelecard",
  "UPAY",
  "GetPackage",
  "payments",
  "clearing",
  "fintech",
  "customer support",
  "call centers",
  "logistics",
];

export const DEFAULT_MANAGEMENT: ManagementProfile = {
  yearsManagementAndOperations: 15,
  managedTeamSize: 20,
  peopleManagement: true,
  serviceManagement: true,
  supportManagement: true,
  operationalManagement: true,
};

export const TRANSFERABLE_RULES: TransferableRule[] = [
  {
    id: "call-center-to-ops",
    fromLabels: [
      "Digital Call Center Manager",
      "Call Center Manager",
      "מנהל מוקד",
      "מנהל מוקד שירות",
    ],
    toTitlePatterns: [
      "customer operations manager",
      "support operations manager",
      "customer experience manager",
      "service operations manager",
      "customer support manager",
      "head of support",
      "service delivery manager",
      "מנהל תפעול",
      "מנהל שירות",
      "מנהל חווית לקוח",
    ],
    boost: 0.12,
    note: "Call-center / service leadership transfers to ops / CX / support leadership",
  },
  {
    id: "ai-automation-to-ai-ops",
    fromLabels: [
      "AI implementation",
      "business automation",
      "AI Operations",
      "Workflow Automation",
    ],
    toTitlePatterns: [
      "ai operations manager",
      "ai implementation manager",
      "automation manager",
      "digital transformation manager",
      "ai solutions consultant",
      "innovation manager",
      "מנהל הטמעת AI",
      "מנהל אוטומציה",
      "מנהל טרנספורמציה דיגיטלית",
      "מנהל חדשנות",
    ],
    boost: 0.1,
    note: "AI implementation / automation experience transfers to AI ops roles",
  },
  {
    id: "payments-fintech-bonus",
    fromLabels: ["payments", "fintech", "Pelecard", "UPAY", "HYP", "clearing"],
    toTitlePatterns: [],
    boost: 0.08,
    note: "Payments / fintech domain bonus when employer industry matches",
  },
];

export const EXCLUDED_ROLES: ExcludedRolesConfig = {
  hardTitlePatterns: [
    "machine learning engineer",
    "ai researcher",
    "data scientist",
    "backend developer",
    "frontend developer",
    "full stack developer",
    "fullstack developer",
    "devops engineer",
    "software engineer",
    "algorithm developer",
    "מפתח תוכנה",
    "מדען נתונים",
  ],
  juniorPatterns: [
    "intern",
    "internship",
    "student",
    "junior",
    "entry level",
    "entry-level",
    "סטודנט",
    "מתמחה",
    "ג'וניור",
    "ג׳וניור",
  ],
  salesPenaltyPatterns: [
    "account executive",
    "sales development",
    "business development representative",
    "quota",
    "sdr",
    "bdr",
    "ae ",
    " pure sales",
    "מכירות יעד",
    "נציג מכירות",
  ],
};

/** High / medium target titles for query expansion + title boosts. */
export const TARGET_ROLES: TargetRole[] = [
  // Tier 1 — service / support / CX
  { title: "Customer Operations Manager", lang: "en", tier: 1, families: ["service_ops"] },
  { title: "Support Operations Manager", lang: "en", tier: 1, families: ["support"] },
  { title: "Customer Experience Manager", lang: "en", tier: 1, families: ["cx"] },
  { title: "Customer Service Manager", lang: "en", tier: 1, families: ["support"] },
  { title: "Customer Support Manager", lang: "en", tier: 1, families: ["support"] },
  { title: "Head of Support", lang: "en", tier: 1, families: ["support"] },
  { title: "Head of Customer Support", lang: "en", tier: 1, families: ["support"] },
  { title: "Head of Customer Service", lang: "en", tier: 1, families: ["support"] },
  { title: "Service Operations Manager", lang: "en", tier: 1, families: ["service_ops"] },
  { title: "Service Delivery Manager", lang: "en", tier: 1, families: ["service_ops"] },
  { title: "Digital Operations Manager", lang: "en", tier: 1, families: ["ops_mgmt"] },
  { title: "Operations Manager", lang: "en", tier: 1, families: ["ops_mgmt"] },
  { title: "Call Center Manager", lang: "en", tier: 1, families: ["call_center"] },
  { title: "מנהל מוקד", lang: "he", tier: 1, families: ["call_center"] },
  { title: "מנהל מוקד שירות", lang: "he", tier: 1, families: ["call_center"] },
  { title: "מנהל שירות", lang: "he", tier: 1, families: ["support"] },
  { title: "מנהל מערך שירות", lang: "he", tier: 1, families: ["service_ops"] },
  { title: "מנהל שירות לקוחות", lang: "he", tier: 1, families: ["support"] },
  { title: "מנהל תמיכה", lang: "he", tier: 1, families: ["support"] },
  { title: "מנהל תמיכה טכנית", lang: "he", tier: 1, families: ["support"] },
  { title: "מנהל חווית לקוח", lang: "he", tier: 1, families: ["cx"] },
  { title: "מנהל תפעול", lang: "he", tier: 1, families: ["ops_mgmt"] },
  { title: "מנהל שירות ותפעול", lang: "he", tier: 1, families: ["service_ops"] },
  { title: "מנהל פעילות", lang: "he", tier: 1, families: ["ops_mgmt"] },
  { title: "מנהל אופרציה", lang: "he", tier: 1, families: ["ops_mgmt"] },
  { title: "מנהל מערך דיגיטלי", lang: "he", tier: 1, families: ["ops_mgmt"] },

  // Tier 2 — AI ops / automation / CS ops
  {
    title: "Customer Success Operations Manager",
    lang: "en",
    tier: 2,
    families: ["business_ops"],
  },
  { title: "AI Operations Manager", lang: "en", tier: 2, families: ["ai_ops"] },
  { title: "AI Implementation Manager", lang: "en", tier: 2, families: ["ai_ops"] },
  { title: "Automation Manager", lang: "en", tier: 2, families: ["automation"] },
  {
    title: "Digital Transformation Manager",
    lang: "en",
    tier: 2,
    families: ["ai_ops"],
  },
  { title: "AI Solutions Consultant", lang: "en", tier: 2, families: ["ai_ops"] },
  { title: "Innovation Manager", lang: "en", tier: 2, families: ["ai_ops"] },
  { title: "מנהל חדשנות", lang: "he", tier: 2, families: ["ai_ops"] },
  {
    title: "מנהל טרנספורמציה דיגיטלית",
    lang: "he",
    tier: 2,
    families: ["ai_ops"],
  },
  { title: "מנהל הטמעת AI", lang: "he", tier: 2, families: ["ai_ops"] },
  { title: "מנהל פרויקטי AI", lang: "he", tier: 2, families: ["ai_ops"] },
  { title: "מנהל אוטומציה", lang: "he", tier: 2, families: ["automation"] },

  // Tier 3 — general ops / implementation
  { title: "Business Operations Manager", lang: "en", tier: 3, families: ["business_ops"] },
  { title: "Customer Success Manager", lang: "en", tier: 3, families: ["business_ops"] },
  { title: "Implementation Manager", lang: "en", tier: 3, families: ["implementation"] },
  {
    title: "Program Manager - Operations",
    lang: "en",
    tier: 3,
    families: ["ops_mgmt"],
  },
  {
    title: "Operational Excellence Manager",
    lang: "en",
    tier: 3,
    families: ["ops_mgmt"],
  },
  {
    title: "Process Improvement Manager",
    lang: "en",
    tier: 3,
    families: ["ops_mgmt"],
  },
  { title: "CX Manager", lang: "en", tier: 3, families: ["cx"] },
  { title: "Support Manager", lang: "en", tier: 3, families: ["support"] },
  { title: "Technical Support Manager", lang: "en", tier: 3, families: ["support"] },

  // Tier 4 — product (low priority, not default search)
  {
    title: "AI Product Manager",
    lang: "en",
    tier: 4,
    families: ["product"],
  },
];
