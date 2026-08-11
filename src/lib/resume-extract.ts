const KNOWN_SKILLS = [
  "python",
  "javascript",
  "typescript",
  "react",
  "next.js",
  "nextjs",
  "node",
  "nodejs",
  "fastapi",
  "django",
  "sql",
  "postgres",
  "postgresql",
  "supabase",
  "aws",
  "azure",
  "gcp",
  "docker",
  "kubernetes",
  "git",
  "linux",
  "java",
  "c#",
  "go",
  "rust",
  "html",
  "css",
  "tailwind",
  "redis",
  "mongodb",
  "graphql",
  "rest",
  "ci/cd",
  "agile",
  "scrum",
  "excel",
  "powerpoint",
  "salesforce",
  "hubspot",
  "figma",
  "jira",
  "notion",
  "tableau",
  "power bi",
  "pytorch",
  "tensorflow",
  "langchain",
  "openai",
  "llm",
  "machine learning",
  "deep learning",
  "nlp",
  "rag",
  "prompt engineering",
  "product management",
  "product owner",
  "product manager",
  "roadmap",
  "backlog",
  "user research",
  "a/b testing",
  "fp&a",
  "ifrs",
  "sap",
  "priority",
  "quickbooks",
  "netsuite",
  "stakeholder management",
  "go-to-market",
  "gtm",
  "seo",
  "sem",
  "copywriting",
  "devops",
  "mlops",
  "data analysis",
  "data science",
  "business analysis",
  "project management",
  "pmp",
  "kanban",
  "vue",
  "angular",
  "flutter",
  "swift",
  "kotlin",
  "spark",
  "airflow",
  "dbt",
  "snowflake",
  "bigquery",
  "looker",
  "amplitude",
  "mixpanel",
  "hebrew",
  "english",
  "zendesk",
  "monday.com",
  "kpi",
  "sla",
  "chatbots",
  "ai chatbots",
  "chatgpt",
  "cursor",
  "cursor ai",
  "github",
  "vercel",
  "customer experience",
  "customer operations",
  "call center",
  "service operations",
  "support operations",
];

/**
 * Coarse role families for matching / queries.
 * Primary cluster: service_ops, support, cx, call_center, ops_mgmt
 * Secondary: ai_ops, automation, implementation, business_ops
 */
export type RoleFamily =
  | "service_ops"
  | "support"
  | "cx"
  | "call_center"
  | "ops_mgmt"
  | "ai_ops"
  | "automation"
  | "implementation"
  | "business_ops"
  | "engineering"
  | "product"
  | "data_ai"
  | "finance"
  | "sales"
  | "marketing"
  | "design"
  | "hr"
  | "other";

export type Seniority = "junior" | "mid" | "senior" | "lead" | "exec";

export type ResumeSignals = {
  skills: string[];
  domains: string[];
  families: RoleFamily[];
  titles: string[];
  seniority: Seniority | null;
  yearsExperience: number | null;
};

const ROLE_PATTERNS: Array<{ family: RoleFamily; re: RegExp; title?: string }> = [
  {
    family: "call_center",
    re: /call\s*center|contact\s*center|מוקד(?:\s*שירות)?|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*מוקד/i,
    title: "call center manager",
  },
  {
    family: "support",
    re: /(?:customer\s*)?support\s*(?:operations\s*)?manager|head of support|head of customer support|customer\s*service\s*manager|technical\s*support\s*manager|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*תמיכה|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*שירות(?:\s*לקוחות)?/i,
    title: "support / service manager",
  },
  {
    family: "cx",
    re: /customer\s*experience|\bcx\s*manager\b|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*חווית?\s*לקוח/i,
    title: "customer experience manager",
  },
  {
    family: "service_ops",
    re: /customer\s*operations|service\s*operations|service\s*delivery|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*מערך\s*שירות|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*שירות\s*ותפעול/i,
    title: "customer / service operations",
  },
  {
    family: "ops_mgmt",
    re: /(?:digital\s*)?operations\s*manager|operational\s*excellence|process\s*improvement\s*manager|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*תפעול|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*אופרציה|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*פעילות|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*מערך\s*דיגיטלי/i,
    title: "operations manager",
  },
  {
    family: "ai_ops",
    re: /ai\s*operations|ai\s*implementation|digital\s*transformation|ai\s*solutions|innovation\s*manager|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*הטמעת\s*ai|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*פרויקטי\s*ai|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*חדשנות|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*טרנספורמציה/i,
    title: "ai operations / transformation",
  },
  {
    family: "automation",
    re: /automation\s*manager|business\s*automation|workflow\s*automation|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*אוטומציה/i,
    title: "automation manager",
  },
  {
    family: "implementation",
    re: /implementation\s*manager|customer\s*implementation|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*הטמעה/i,
    title: "implementation manager",
  },
  {
    family: "business_ops",
    re: /business\s*operations|customer\s*success\s*operations|program\s*manager\s*[-–]?\s*operations/i,
    title: "business operations",
  },
  {
    family: "product",
    re: /product\s*manager|product\s*owner|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*מוצר|בעלי?\s*מוצר|\bpm\b|head of product|vp product|product\s*analyst/i,
    title: "product manager",
  },
  {
    family: "data_ai",
    re: /machine\s*learning\s*engineer|data\s*scientist|ai\s*researcher|מדען(?:\s*\/\s*ית)?(?:ית)?\s*נתונים|ml\s*engineer|nlp\s*engineer/i,
    title: "data scientist / ml",
  },
  {
    family: "engineering",
    re: /software\s*engineer|full\s*stack|fullstack|backend engineer|frontend engineer|devops\s*engineer|מפתח(?:\s*\/\s*ת)?(?:ת)?\s*תוכנה|מהנדס(?:\s*\/\s*ת)?(?:ת)?\s*תוכנה/i,
    title: "software engineer",
  },
  {
    family: "finance",
    re: /fp&a|financial\s*analyst|controller|חשב(?:\s*\/\s*ת)?(?:ת)?|כלכל(?:ן|נית)|accountant|רואה חשבון/i,
    title: "finance",
  },
  {
    family: "sales",
    re: /account\s*executive|sales\s*manager|\bbdr\b|\bsdr\b|quota.?based|נציג\s*מכירות/i,
    title: "sales",
  },
  {
    family: "marketing",
    re: /marketing manager|growth\s*manager|שיווק דיגיטלי|demand gen|content marketing|brand manager/i,
    title: "marketing",
  },
  {
    family: "design",
    re: /product\s*designer|ux designer|ui\/ux|graphic designer|מעצב(?:\s*\/\s*ת)?(?:ת)?\s*מוצר/i,
    title: "design",
  },
  {
    family: "hr",
    re: /recruiter|talent acquisition|hr business|משאבי אנוש|גיוס/i,
    title: "hr",
  },
];

/** Normalize Hebrew gender-slash titles so מנהל/ת matches patterns. */
export function normalizeHebrewRoleText(text: string): string {
  return text
    .replace(/מנהל\s*\/\s*ת/gi, "מנהל/ת")
    .replace(/מנהל\/ת/gi, "מנהלת")
    .replace(/מפתח\s*\/\s*ת/gi, "מפתח/ת")
    .replace(/מפתח\/ת/gi, "מפתחת")
    .replace(/מהנדס\s*\/\s*ת/gi, "מהנדס/ת")
    .replace(/מהנדס\/ת/gi, "מהנדסת")
    .replace(/אנליסט\s*\/\s*ית/gi, "אנליסט/ית")
    .replace(/אנליסט\/ית/gi, "אנליסטית")
    .replace(/חשב\s*\/\s*ת/gi, "חשב/ת")
    .replace(/חשב\/ת/gi, "חשבת")
    .replace(/מעצב\s*\/\s*ת/gi, "מעצב/ת")
    .replace(/מעצב\/ת/gi, "מעצבת");
}

function normalizeSkill(s: string): string {
  const t = s.trim().toLowerCase();
  if (t === "nextjs") return "next.js";
  if (t === "nodejs" || t === "node.js") return "node";
  if (t === "postgresql") return "postgres";
  return t;
}

export function extractSkills(text: string): string[] {
  const lower = normalizeHebrewRoleText(text).toLowerCase();
  const found = KNOWN_SKILLS.filter((skill) => lower.includes(skill.trim()));
  const domains: string[] = [];
  if (/ai|llm|machine learning|בינה מלאכותית|chatbot|automation|prompt/i.test(text)) {
    domains.push("ai");
  }
  if (
    /customer\s*operations|support\s*operations|call\s*center|מוקד|שירות\s*לקוחות|customer\s*experience|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*תפעול|service\s*operations/i.test(
      text,
    )
  ) {
    domains.push("service_ops");
  }
  if (/finance|פיננס|חשב|תקציב|fp&a|אשראי|fintech|payments|סליקה|ifrs/i.test(text)) {
    domains.push("finance");
  }
  if (
    /operations manager|מנהל(?:\s*\/\s*ת)?(?:ת)?\s*תפעול|team lead|ראש צוות|process improvement/i.test(
      text,
    )
  ) {
    domains.push("operations");
  }
  if (/marketing|שיווק|growth manager|demand gen/i.test(text)) {
    domains.push("marketing");
  }
  if (
    /\b(?:account executive|sdr|bdr)\b|נציג\s*מכירות|quota/i.test(text) &&
    !/salesforce/i.test(text)
  ) {
    domains.push("sales");
  }
  if (
    /software engineer|developer|מפתח(?:\s*\/\s*ת)?(?:ת)?\s*תוכנה|fullstack|full stack|backend engineer|frontend engineer|devops engineer/i.test(
      text,
    )
  ) {
    domains.push("tech");
  }

  return [
    ...new Set([...found, ...domains].map(normalizeSkill).filter(Boolean)),
  ];
}

function guessYears(text: string): number | null {
  const m =
    text.match(/(\d{1,2})\+?\s*(?:years?|שנ(?:ות|ה)|yrs?)/i) ||
    text.match(/(?:ניסיון|experience)[^\d]{0,20}(\d{1,2})/i);
  if (!m) return null;
  const n = Number(m[1]);
  return n > 0 && n < 50 ? n : null;
}

function guessSeniority(text: string, years: number | null): Seniority | null {
  if (/chief|c-level|\bceo\b|\bcto\b|\bcfo\b|\bcoo\b|vp\b|vice president|סמנכ/i.test(text)) {
    return "exec";
  }
  if (/head of|director|מנהל(?:ת)? אגף|מנהל(?:ת)? מחלקה/i.test(text)) {
    return "lead";
  }
  if (/principal|staff engineer|team lead|group lead|ראש צוות/i.test(text)) {
    return "lead";
  }
  if (/senior|סניור|בכיר/i.test(text)) return "senior";
  if (/junior|entry.?level|מתחיל|סטודנט|intern|internship/i.test(text)) {
    return "junior";
  }
  if (years != null) {
    if (years >= 10) return "lead";
    if (years >= 5) return "senior";
    if (years >= 2) return "mid";
    return "junior";
  }
  return null;
}

/** Rich signals from CV text for matching (roles, seniority, skills, domains). */
export function extractResumeSignals(
  text: string | null | undefined,
  existingSkills: string[] = [],
): ResumeSignals {
  const raw = normalizeHebrewRoleText((text || "").trim());
  // Prefer the top of the CV (headline / recent roles) for title detection
  const head = raw.slice(0, 1200);
  const skills = [
    ...new Set([
      ...existingSkills.map(normalizeSkill),
      ...(raw ? extractSkills(raw) : []),
    ]),
  ];
  const families = new Set<RoleFamily>();
  const titles: string[] = [];

  for (const pattern of ROLE_PATTERNS) {
    const inHead = pattern.re.test(head);
    const inBody = !inHead && pattern.re.test(raw);
    const inSkills = skills.some((s) => pattern.re.test(s));
    if (inHead || inBody) {
      families.add(pattern.family);
      if (pattern.title) titles.push(pattern.title);
    } else if (inSkills && pattern.family !== "engineering") {
      families.add(pattern.family);
      if (pattern.title && pattern.family === "product") {
        titles.push(pattern.title);
      }
    }
  }

  // Soft AI/automation skills → ai_ops (not IC data science) when service/ops present
  if (
    /ai\s*implementation|ai\s*operations|business\s*automation|chatbot|prompt\s*engineering|הטמעת\s*ai|אוטומציה/i.test(
      raw,
    )
  ) {
    families.add("ai_ops");
    families.add("automation");
  }

  if (skills.includes("finance") || skills.includes("fp&a") || /fintech|payments|סליקה/i.test(raw)) {
    // industry signal only — do not force finance family as primary role
  }

  // Languages alone (python/react) do not make an engineering CV
  if (
    /software\s*engineer|full\s*stack|fullstack|backend engineer|frontend engineer|devops engineer|מפתח(?:ת)?\s*תוכנה|מהנדס(?:ת)?\s*תוכנה/i.test(
      raw,
    )
  ) {
    families.add("engineering");
  }

  const domains = skills.filter((s) =>
    [
      "ai",
      "service_ops",
      "operations",
      "finance",
      "marketing",
      "sales",
      "tech",
      "product",
    ].includes(s),
  );
  const years = guessYears(raw);
  const seniority = guessSeniority(raw, years);

  return {
    skills,
    domains,
    families: [...families],
    titles: [...new Set(titles)].slice(0, 8),
    seniority,
    yearsExperience: years,
  };
}

export async function extractResumeText(
  bytes: Buffer,
  filename: string,
  mimeType: string,
): Promise<string | null> {
  const lower = filename.toLowerCase();

  if (mimeType === "text/plain" || lower.endsWith(".txt")) {
    return bytes.toString("utf-8");
  }

  if (
    mimeType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    lower.endsWith(".docx")
  ) {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer: bytes });
    return result.value?.trim() || null;
  }

  // .doc / pdf: store raw best-effort text sniff
  if (lower.endsWith(".pdf") || mimeType === "application/pdf") {
    const asLatin = bytes.toString("latin1");
    const strings = asLatin.match(/[\x20-\x7E\u0590-\u05FF]{4,}/g);
    if (strings && strings.length > 5) {
      return strings.slice(0, 400).join(" ");
    }
  }

  return null;
}
