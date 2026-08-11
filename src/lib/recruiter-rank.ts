/**
 * LLM recruiter rerank — Top-N only, after lexical scoreMatch.
 * Uses existing Groq → Gemini → OpenAI chain. Falls back to lexical score.
 */

import { createHash } from "crypto";
import type { CareerProfile } from "@/lib/career-profile";
import type { Job } from "@/lib/types";

export const RERANK_TOP_N = 30;
export const POOL_FINAL_SCORE_MIN = 0.7;

export type RecruiterEval = {
  recruiterScore: number;
  interviewProbability: "low" | "medium" | "high" | "very_high";
  strongMatches: string[];
  gaps: string[];
  dealBreakers: string[];
  reason: string;
  usedAi: boolean;
  provider: "groq" | "gemini" | "openai" | "none";
};

export function jobDescriptionHash(job: {
  title?: string | null;
  company?: string | null;
  description?: string | null;
}): string {
  const raw = `${job.title || ""}\n${job.company || ""}\n${job.description || ""}`;
  return createHash("sha256").update(raw).digest("hex").slice(0, 24);
}

export function recruiterCacheKey(
  profileVersion: string,
  job: { title?: string | null; company?: string | null; description?: string | null },
): string {
  return `${profileVersion}:${jobDescriptionHash(job)}`;
}

export function combineFinalScore(
  lexicalScore: number,
  recruiterScore: number | null | undefined,
): number {
  if (recruiterScore == null || Number.isNaN(recruiterScore)) {
    return Number(lexicalScore.toFixed(4));
  }
  const r = Math.max(0, Math.min(100, recruiterScore)) / 100;
  return Number((lexicalScore * 0.6 + r * 0.4).toFixed(4));
}

export function recruiterBand(recruiterScore: number): string {
  if (recruiterScore >= 90) return "Excellent";
  if (recruiterScore >= 80) return "Strong";
  if (recruiterScore >= 70) return "Possible";
  return "Below bar";
}

function compactProfile(profile: CareerProfile) {
  return {
    profileVersion: profile.profileVersion,
    primaryFamilies: profile.roleFamilies.primary,
    secondaryFamilies: profile.roleFamilies.secondary,
    targetRoles: profile.targetRoles.filter((r) => r.tier <= 2).map((r) => r.title).slice(0, 12),
    primaryExperience: profile.primaryExperience.slice(0, 12),
    secondaryExperience: profile.secondaryExperience.slice(0, 10),
    skills: profile.skills.slice(0, 16),
    industriesHigh: profile.industries.high,
    management: profile.management,
    employers: profile.resumeFacts.employers?.slice(0, 8) || [],
    years: profile.resumeFacts.yearsExperience,
    seniority: profile.resumeFacts.seniority,
  };
}

const SYSTEM_PROMPT = `Act as a senior recruiter for Israel tech/service roles.
Evaluate whether this candidate would realistically receive a first interview.
Do not require exact title match.
Value transferable experience in: customer service management, call center management, customer operations, support operations, customer experience, service operations, fintech/payments, AI implementation, automation, SaaS.
Do not overvalue technical keywords if secondary to an operations/management role.
Penalize: pure software engineering, ML research, junior/intern roles, pure sales, roles clearly above the candidate.
Return JSON only:
{"recruiterScore":0-100,"interviewProbability":"low|medium|high|very_high","strongMatches":[],"gaps":[],"dealBreakers":[],"reason":""}`;

function parseEval(raw: string): RecruiterEval | null {
  try {
    const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const j = JSON.parse(cleaned) as Partial<RecruiterEval>;
    const score = Number(j.recruiterScore);
    if (!Number.isFinite(score)) return null;
    const prob = j.interviewProbability;
    const interviewProbability =
      prob === "low" || prob === "medium" || prob === "high" || prob === "very_high"
        ? prob
        : score >= 85
          ? "very_high"
          : score >= 70
            ? "high"
            : score >= 50
              ? "medium"
              : "low";
    return {
      recruiterScore: Math.max(0, Math.min(100, score)),
      interviewProbability,
      strongMatches: Array.isArray(j.strongMatches)
        ? j.strongMatches.map(String).slice(0, 6)
        : [],
      gaps: Array.isArray(j.gaps) ? j.gaps.map(String).slice(0, 6) : [],
      dealBreakers: Array.isArray(j.dealBreakers)
        ? j.dealBreakers.map(String).slice(0, 4)
        : [],
      reason: String(j.reason || "").slice(0, 400),
      usedAi: true,
      provider: "none",
    };
  } catch {
    return null;
  }
}

async function callChatJson(input: {
  url: string;
  apiKey: string;
  model: string;
  userPrompt: string;
}): Promise<RecruiterEval | null> {
  const res = await fetch(input.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: input.model,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: input.userPrompt },
      ],
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return parseEval(data.choices?.[0]?.message?.content || "{}");
}

async function callGeminiJson(input: {
  apiKey: string;
  model: string;
  userPrompt: string;
}): Promise<RecruiterEval | null> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${input.model}:generateContent?key=${input.apiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `${SYSTEM_PROMPT}\n\n${input.userPrompt}` }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return parseEval(data.candidates?.[0]?.content?.parts?.[0]?.text || "{}");
}

/**
 * Deterministic stand-in for tests / offline — mirrors recruiter priorities.
 * Not used in production pipeline when LLM fails (then we keep lexical only).
 */
export function heuristicRecruiterEval(job: {
  title?: string | null;
  description?: string | null;
  company?: string | null;
}): RecruiterEval {
  const title = (job.title || "").toLowerCase();
  const desc = `${job.title || ""} ${job.company || ""} ${job.description || ""}`.toLowerCase();

  if (
    /machine\s*learning\s*engineer|data\s*scientist|software\s*engineer|backend\s*developer|מפתח\s*תוכנה/.test(
      title,
    )
  ) {
    return {
      recruiterScore: 8,
      interviewProbability: "low",
      strongMatches: [],
      gaps: ["Pure IC engineering / ML"],
      dealBreakers: ["Wrong career track"],
      reason: "Pure technical IC role — not a fit for service/ops leadership.",
      usedAi: false,
      provider: "none",
    };
  }

  if (
    /product\s*manager|product\s*owner|מנהל\s*מוצר/.test(title) &&
    !/operations|implementation|support|service|customer/.test(desc)
  ) {
    return {
      recruiterScore: 42,
      interviewProbability: "medium",
      strongMatches: ["Some AI domain exposure"],
      gaps: ["Pure product discovery/roadmap focus"],
      dealBreakers: [],
      reason: "Pure product role — transferable AI ops only partially relevant.",
      usedAi: false,
      provider: "none",
    };
  }

  let score = 55;
  const strong: string[] = [];
  if (/head of customer service|head of support|head of customer support/.test(title)) {
    score = 94;
    strong.push("Head of service/support leadership");
  } else if (
    /support\s*operations|customer\s*support\s*operations|customer\s*operations/.test(title)
  ) {
    score = 90;
    strong.push("Support/customer operations title");
  } else if (/call\s*center|מנהל\s*מוקד/.test(title)) {
    score = 92;
    strong.push("Call center management");
  } else if (/ai\s*implementation|automation\s*manager|ai\s*operations/.test(title)) {
    score = 86;
    strong.push("AI implementation / automation leadership");
  } else if (/operations\s*manager|מנהל\s*תפעול/.test(title)) {
    score = 84;
    strong.push("Operations management");
  } else if (/customer\s*experience|מנהל\s*חווית|service\s*operations/.test(title)) {
    score = 88;
    strong.push("CX / service operations");
  }

  if (/zendesk|kpi|sla/.test(desc)) {
    score = Math.min(100, score + 4);
    strong.push("Zendesk/KPI toolkit");
  }
  if (/payment|fintech|סליקה|pelecard|upay/.test(desc)) {
    score = Math.min(100, score + 6);
    strong.push("Payments / fintech domain");
  }
  if (/20[-\s]?person|20\s*agent|~?\s*20\s*employee/.test(desc)) {
    score = Math.min(100, score + 3);
    strong.push("Team size alignment");
  }

  return {
    recruiterScore: score,
    interviewProbability:
      score >= 90 ? "very_high" : score >= 80 ? "high" : score >= 60 ? "medium" : "low",
    strongMatches: strong.slice(0, 5),
    gaps: [],
    dealBreakers: [],
    reason: strong.join("; ") || "Partial ops fit",
    usedAi: false,
    provider: "none",
  };
}

export async function evaluateJobAsRecruiter(input: {
  profile: CareerProfile;
  job: Pick<Job, "title" | "company" | "description">;
  lexicalScore: number;
  /** Injected for tests — skip live LLM */
  evaluateOverride?: (job: typeof input.job) => RecruiterEval;
}): Promise<RecruiterEval> {
  if (input.evaluateOverride) {
    return input.evaluateOverride(input.job);
  }

  const userPrompt = JSON.stringify({
    candidate: compactProfile(input.profile),
    job: {
      title: input.job.title,
      company: input.job.company,
      description: (input.job.description || "").slice(0, 3500),
    },
    lexicalScore: input.lexicalScore,
  });

  try {
    const groqKey = process.env.GROQ_API_KEY;
    if (groqKey) {
      const parsed = await callChatJson({
        url: "https://api.groq.com/openai/v1/chat/completions",
        apiKey: groqKey,
        model: process.env.GROQ_MODEL || "llama-3.1-8b-instant",
        userPrompt,
      });
      if (parsed) return { ...parsed, usedAi: true, provider: "groq" };
    }

    const geminiKey =
      process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    if (geminiKey) {
      const parsed = await callGeminiJson({
        apiKey: geminiKey,
        model: process.env.GEMINI_MODEL || "gemini-2.0-flash",
        userPrompt,
      });
      if (parsed) return { ...parsed, usedAi: true, provider: "gemini" };
    }

    const openaiKey = process.env.OPENAI_API_KEY;
    if (openaiKey) {
      const parsed = await callChatJson({
        url: "https://api.openai.com/v1/chat/completions",
        apiKey: openaiKey,
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        userPrompt,
      });
      if (parsed) return { ...parsed, usedAi: true, provider: "openai" };
    }
  } catch (err) {
    console.warn("recruiter LLM failed:", err);
  }

  // Fallback: no AI — caller should treat as lexical-only final_score
  return {
    recruiterScore: Math.round(input.lexicalScore * 100),
    interviewProbability: "medium",
    strongMatches: [],
    gaps: ["LLM unavailable"],
    dealBreakers: [],
    reason: "Fallback to lexical score",
    usedAi: false,
    provider: "none",
  };
}

export type RankedMatchRow = {
  resume_id: string;
  job_id: string;
  score: number;
  reasons: string[];
  user_id?: string;
  recruiter_score: number | null;
  recruiter_reason: string | null;
  final_score: number;
  recruiter_cache_key: string | null;
};

/**
 * Rerank Top-N lexical matches with recruiter LLM. Others keep lexical final_score.
 * Skips LLM when recruiter_cache_key unchanged.
 */
export async function rerankTopMatches(input: {
  profile: CareerProfile;
  rows: Array<{
    resume_id: string;
    job_id: string;
    score: number;
    reasons: string[];
    user_id?: string;
    job: Job;
  }>;
  /** Existing DB rows for cache lookup */
  existingByJobId?: Map<
    string,
    {
      recruiter_score?: number | null;
      recruiter_reason?: string | null;
      final_score?: number | null;
      recruiter_cache_key?: string | null;
    }
  >;
  topN?: number;
  evaluateOverride?: (job: Pick<Job, "title" | "company" | "description">) => RecruiterEval;
}): Promise<{ rows: RankedMatchRow[]; llmCalls: number }> {
  const topN = input.topN ?? RERANK_TOP_N;
  const sorted = [...input.rows].sort((a, b) => b.score - a.score);
  const top = sorted.slice(0, topN);
  const rest = sorted.slice(topN);
  const topIds = new Set(top.map((r) => r.job_id));

  let llmCalls = 0;
  const out: RankedMatchRow[] = [];

  for (const row of top) {
    const cacheKey = recruiterCacheKey(input.profile.profileVersion, row.job);
    const prev = input.existingByJobId?.get(row.job_id);
    if (
      prev?.recruiter_cache_key === cacheKey &&
      prev.recruiter_score != null &&
      Number.isFinite(Number(prev.recruiter_score))
    ) {
      const recruiterScore = Number(prev.recruiter_score);
      out.push({
        resume_id: row.resume_id,
        job_id: row.job_id,
        score: row.score,
        reasons: row.reasons,
        ...(row.user_id ? { user_id: row.user_id } : {}),
        recruiter_score: recruiterScore,
        recruiter_reason: prev.recruiter_reason || null,
        final_score: combineFinalScore(row.score, recruiterScore),
        recruiter_cache_key: cacheKey,
      });
      continue;
    }

    const evalResult = await evaluateJobAsRecruiter({
      profile: input.profile,
      job: row.job,
      lexicalScore: row.score,
      evaluateOverride: input.evaluateOverride,
    });
    if (evalResult.usedAi || input.evaluateOverride) llmCalls += 1;

    const usedLlm = evalResult.usedAi || Boolean(input.evaluateOverride);
    const recruiterScore = usedLlm ? evalResult.recruiterScore : null;
    const final = usedLlm
      ? combineFinalScore(row.score, evalResult.recruiterScore)
      : row.score;

    const reasons = [...row.reasons];
    if (usedLlm) {
      reasons.unshift(
        `Recruiter ${recruiterBand(evalResult.recruiterScore)} (${evalResult.recruiterScore})`,
      );
    }

    out.push({
      resume_id: row.resume_id,
      job_id: row.job_id,
      score: row.score,
      reasons: reasons.slice(0, 6),
      ...(row.user_id ? { user_id: row.user_id } : {}),
      recruiter_score: recruiterScore,
      recruiter_reason: usedLlm ? evalResult.reason : null,
      final_score: final,
      recruiter_cache_key: usedLlm ? cacheKey : null,
    });
  }

  for (const row of rest) {
    if (topIds.has(row.job_id)) continue;
    out.push({
      resume_id: row.resume_id,
      job_id: row.job_id,
      score: row.score,
      reasons: row.reasons,
      ...(row.user_id ? { user_id: row.user_id } : {}),
      recruiter_score: null,
      recruiter_reason: null,
      final_score: row.score,
      recruiter_cache_key: null,
    });
  }

  out.sort((a, b) => b.final_score - a.final_score);
  return { rows: out, llmCalls };
}
