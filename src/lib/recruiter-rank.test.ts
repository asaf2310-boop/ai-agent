/**
 * Recruiter rerank tests — uses heuristic evaluator (no live LLM).
 * Run: npx tsx src/lib/recruiter-rank.test.ts
 */

import { buildCandidateProfile } from "@/lib/career-profile";
import { extractResumeSignals } from "@/lib/resume-extract";
import { scoreMatch } from "@/lib/matching";
import {
  combineFinalScore,
  heuristicRecruiterEval,
  POOL_FINAL_SCORE_MIN,
  recruiterBand,
  recruiterCacheKey,
  rerankTopMatches,
} from "@/lib/recruiter-rank";
import type { Job } from "@/lib/types";

const CV = `
Digital Call Center Manager | Customer Service / Operations Management
15+ years, ~20 employees. HYP, GetPackage, UPAY, Pelecard.
Zendesk, Salesforce, KPI, AI implementation, automation.
`;

const signals = extractResumeSignals(CV, ["zendesk", "kpi"]);
const profile = buildCandidateProfile(
  { extracted_text: CV, skills: signals.skills, filename: "cv.txt" },
  signals,
);

const cases: Array<{
  name: string;
  job: Pick<Job, "title" | "description" | "company" | "location">;
  expectRecruiter: "high" | "very_high" | "medium_low" | "very_low";
}> = [
  {
    name: "1 Head of Customer Service",
    job: {
      title: "Head of Customer Service",
      description: "20-person support organization, SLA, coaching",
      company: "SaaS",
      location: "TLV",
    },
    expectRecruiter: "very_high",
  },
  {
    name: "2 Support Ops + Zendesk/KPI",
    job: {
      title: "Support Operations Manager",
      description: "Zendesk, KPI ownership, automation, team leadership",
      company: "Tech",
      location: "Israel",
    },
    expectRecruiter: "very_high",
  },
  {
    name: "3 Ops Manager payments",
    job: {
      title: "Operations Manager",
      description: "Customer operations, process improvement, KPI at payments fintech",
      company: "Payments IL",
      location: "TLV",
    },
    expectRecruiter: "very_high",
  },
  {
    name: "4 AI Implementation Manager",
    job: {
      title: "AI Implementation Manager",
      description: "Business process automation, customer-facing AI projects",
      company: "AI Co",
      location: "Israel",
    },
    expectRecruiter: "high",
  },
  {
    name: "5 Pure AI Product Manager",
    job: {
      title: "AI Product Manager",
      description: "Roadmap, product discovery, PRDs, product strategy",
      company: "Product Co",
      location: "TLV",
    },
    expectRecruiter: "medium_low",
  },
  {
    name: "6 ML Engineer",
    job: {
      title: "Senior Machine Learning Engineer",
      description: "Python, PyTorch, model training",
      company: "ML Lab",
      location: "TLV",
    },
    expectRecruiter: "very_low",
  },
];

function bandOk(
  score: number,
  expect: (typeof cases)[0]["expectRecruiter"],
): boolean {
  if (expect === "very_high") return score >= 88;
  if (expect === "high") return score >= 80;
  if (expect === "medium_low") return score >= 30 && score < 55;
  return score < 20;
}

let failed = 0;

// Unit: final score formula
const f = combineFinalScore(0.8, 90);
if (Math.abs(f - (0.8 * 0.6 + 0.9 * 0.4)) > 0.001) {
  console.error("FAIL combineFinalScore", f);
  failed++;
} else console.log("PASS combineFinalScore", f);

// Unit: cache key stable
const k1 = recruiterCacheKey(profile.profileVersion, {
  title: "A",
  description: "B",
  company: "C",
});
const k2 = recruiterCacheKey(profile.profileVersion, {
  title: "A",
  description: "B",
  company: "C",
});
if (k1 !== k2) {
  console.error("FAIL cache key unstable");
  failed++;
} else console.log("PASS cache key", k1);

for (const c of cases) {
  const lexical = scoreMatch(CV, signals.skills, c.job, signals, profile);
  const rec = heuristicRecruiterEval(c.job);
  const final = combineFinalScore(
    lexical.reject ? 0 : lexical.score,
    rec.recruiterScore,
  );
  const ok = bandOk(rec.recruiterScore, c.expectRecruiter);
  if (!ok) failed++;
  console.log(
    `${ok ? "PASS" : "FAIL"} ${c.name}: recruiter=${rec.recruiterScore} (${recruiterBand(rec.recruiterScore)}) lexical=${(lexical.score || 0).toFixed(2)} final=${final.toFixed(2)} show=${final >= POOL_FINAL_SCORE_MIN}`,
  );
}

// Integration: rerankTopMatches with override + cache skip
async function runRerank() {
  const rows = cases.map((c, i) => {
    const lexical = scoreMatch(CV, signals.skills, c.job, signals, profile);
    return {
      resume_id: "r1",
      job_id: `j${i}`,
      score: lexical.reject ? 0.05 : lexical.score,
      reasons: lexical.reasons,
      job: {
        id: `j${i}`,
        source: "test",
        external_id: `e${i}`,
        title: c.job.title!,
        company: c.job.company || null,
        location: c.job.location || null,
        url: "https://example.com/job",
        description: c.job.description || null,
        posted_at: null,
        scraped_at: new Date().toISOString(),
      } as Job,
    };
  });

  const first = await rerankTopMatches({
    profile,
    rows,
    evaluateOverride: heuristicRecruiterEval,
  });
  console.log(`PASS rerank llmCalls=${first.llmCalls} (expect ${cases.length})`);
  if (first.llmCalls !== cases.length) failed++;

  const existing = new Map(
    first.rows.map((r) => [
      r.job_id,
      {
        recruiter_score: r.recruiter_score,
        recruiter_reason: r.recruiter_reason,
        final_score: r.final_score,
        recruiter_cache_key: r.recruiter_cache_key,
      },
    ]),
  );
  const second = await rerankTopMatches({
    profile,
    rows,
    existingByJobId: existing,
    evaluateOverride: heuristicRecruiterEval,
  });
  console.log(`PASS cache skip llmCalls=${second.llmCalls} (expect 0)`);
  if (second.llmCalls !== 0) failed++;

  const shown = first.rows.filter((r) => r.final_score >= POOL_FINAL_SCORE_MIN);
  console.log(
    `Pool would show ${shown.length}/${first.rows.length} with final>=${POOL_FINAL_SCORE_MIN}`,
  );
}

runRerank()
  .then(() => {
    if (failed) {
      console.error(`\n${failed} failure(s)`);
      process.exit(1);
    }
    console.log("\nAll recruiter-rank tests passed");
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
