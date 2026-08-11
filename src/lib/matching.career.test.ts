/**
 * Phase 2 matching cases — service/ops career profile.
 * Run: npx tsx src/lib/matching.career.test.ts
 */

import { buildCandidateProfile } from "@/lib/career-profile";
import { buildIlBoardSearchQueries } from "@/lib/cv-search-queries";
import { scoreMatch, shouldExcludeJob } from "@/lib/matching";
import { extractResumeSignals } from "@/lib/resume-extract";

const CV = `
Asaf — Customer Service & Operations Manager
15+ years managing call centers and customer operations (~20 agents).
Digital Call Center Manager, Support Operations, Customer Experience.
KPI management, process improvement, Zendesk, Salesforce, Jira.
AI implementation, business automation, chatbots, prompt engineering.
Payments / fintech: Pelecard, UPAY, HYP. Logistics: GetPackage.
`;

const signals = extractResumeSignals(CV, [
  "zendesk",
  "salesforce",
  "kpi",
  "automation",
]);
const profile = buildCandidateProfile(
  { extracted_text: CV, skills: signals.skills, filename: "cv.txt" },
  signals,
);

function band(score: number): "REJECT" | "LOW" | "MEDIUM" | "HIGH" | "VERY_HIGH" {
  if (score < 0.2) return "REJECT";
  if (score < 0.4) return "LOW";
  if (score < 0.55) return "MEDIUM";
  if (score < 0.72) return "HIGH";
  return "VERY_HIGH";
}

type Case = {
  name: string;
  job: {
    title: string;
    description: string;
    company?: string | null;
    location?: string | null;
  };
  expect: "REJECT" | "LOW" | "MEDIUM" | "HIGH" | "VERY_HIGH" | Array<"LOW" | "MEDIUM">;
};

const cases: Case[] = [
  {
    name: "CASE 1 Support Ops + Zendesk/KPI",
    job: {
      title: "Customer Support Operations Manager",
      description:
        "Lead support operations. Zendesk, KPI ownership, automation of workflows, team leadership of agents.",
      company: "SaaS Co",
      location: "Tel Aviv",
    },
    expect: "HIGH",
  },
  {
    name: "CASE 2 Head of Customer Service 20-person",
    job: {
      title: "Head of Customer Service",
      description:
        "Own a 20-person support organization. Service levels, coaching, digital channels, customer experience.",
      location: "Israel",
    },
    expect: "VERY_HIGH",
  },
  {
    name: "CASE 3 AI Implementation Manager",
    job: {
      title: "AI Implementation Manager",
      description:
        "Business process automation and customer-facing AI projects. Chatbots, knowledge systems, change management.",
      company: "AI Startup",
    },
    expect: "HIGH",
  },
  {
    name: "CASE 4 Senior ML Engineer",
    job: {
      title: "Senior Machine Learning Engineer",
      description:
        "Python, PyTorch, model training, MLOps pipelines. Build and deploy production models.",
    },
    expect: "REJECT",
  },
  {
    name: "CASE 5 Pure AI Product Manager",
    job: {
      title: "AI Product Manager",
      description:
        "Own roadmap, product discovery, PRDs, product strategy. Work with engineering on feature prioritization.",
    },
    expect: ["LOW", "MEDIUM"],
  },
  {
    name: "CASE 6 Ops Manager at payments",
    job: {
      title: "Operations Manager",
      description:
        "Customer operations, process improvement, KPI dashboards for a payments / fintech company.",
      company: "Fintech Payments IL",
      location: "Tel Aviv",
    },
    expect: "VERY_HIGH",
  },
  {
    name: "CASE 7 Call Center Manager",
    job: {
      title: "Call Center Manager",
      description:
        "Service center with 20 agents. KPI, digital channels, quality, workforce management.",
      location: "Israel",
    },
    expect: "VERY_HIGH",
  },
];

let failed = 0;
console.log("profile families", profile.roleFamilies);
console.log(
  "sample queries",
  buildIlBoardSearchQueries(signals, 8, profile).slice(0, 8),
);

for (const c of cases) {
  const excluded = shouldExcludeJob(c.job, profile);
  const job = {
    title: c.job.title,
    description: c.job.description,
    company: c.job.company ?? null,
    location: c.job.location ?? null,
  };
  const result = scoreMatch(CV, signals.skills, job, signals, profile);
  const score = excluded || result.reject ? 0 : result.score;
  const got = excluded || result.reject ? "REJECT" : band(score);
  const ok = Array.isArray(c.expect)
    ? c.expect.includes(got as "LOW" | "MEDIUM")
    : got === c.expect ||
      (c.expect === "HIGH" && (got === "HIGH" || got === "VERY_HIGH")) ||
      (c.expect === "VERY_HIGH" && got === "VERY_HIGH");

  if (!ok) failed += 1;
  console.log(
    `${ok ? "PASS" : "FAIL"} ${c.name}: score=${score.toFixed(3)} band=${got} expect=${Array.isArray(c.expect) ? c.expect.join("|") : c.expect}`,
    result.reasons.slice(0, 3),
  );
}

if (failed) {
  console.error(`\n${failed} case(s) failed`);
  process.exit(1);
}
console.log("\nAll Phase 2 matching cases passed");
