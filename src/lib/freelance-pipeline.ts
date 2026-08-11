/**
 * Freelance discovery pipeline:
 * collect → normalize/upsert → filter+score → AI Top-15 → job_matches
 * Does NOT touch employee matching or auto-apply.
 */

import { CAREER_PROFILE_VERSION } from "@/lib/career-profile";
import {
  collectFreelanceOpportunities,
  type CollectedFreelance,
} from "@/lib/freelance-collect";
import {
  FREELANCE_AI_TOP_N,
  blendFreelanceScore,
  evaluateFreelanceWithAi,
  freelanceAiCacheKey,
  parseFreelanceAiMeta,
  serializeFreelanceAiMeta,
} from "@/lib/freelance-ai";
import {
  isWithinFreshnessDays,
  scoreFreelanceOpportunity,
  type BuyerIntent,
} from "@/lib/freelance-score";
import type { Job, JobMatch, Resume } from "@/lib/types";

type DbClient = {
  from: (table: string) => any;
};

export type FreelancePipelineResult = {
  collected: number;
  scored: number;
  shown: number;
  aiCalls: number;
  aiCached: number;
  stats: { remoteok: number; remotive: number; arbeitnow: number; total: number };
};

function buildReasons(input: {
  buyerIntent: BuyerIntent;
  whatClientNeeds: string;
  whyFit: string;
  action?: string;
  marked?: string;
}): string[] {
  const reasons = [
    `intent:${input.buyerIntent}`,
    `need:${input.whatClientNeeds}`.slice(0, 180),
    `fit:${input.whyFit}`.slice(0, 180),
  ];
  if (input.action) reasons.push(`action:${input.action}`);
  if (input.marked) reasons.push(`marked:${input.marked}`);
  return reasons;
}

export function parseIntentFromReasons(reasons: string[] | null | undefined): BuyerIntent {
  const raw = (reasons || []).find((r) => r.startsWith("intent:"));
  const v = raw?.slice("intent:".length);
  if (v === "very_high" || v === "high" || v === "medium" || v === "low") return v;
  return "medium";
}

export function parseNeedFromReasons(reasons: string[] | null | undefined): string {
  const raw = (reasons || []).find((r) => r.startsWith("need:"));
  return raw?.slice("need:".length) || "";
}

export function parseFitFromReasons(reasons: string[] | null | undefined): string {
  const raw = (reasons || []).find((r) => r.startsWith("fit:"));
  return raw?.slice("fit:".length) || "";
}

async function upsertFreelanceJobs(
  supabase: DbClient,
  rows: CollectedFreelance[],
): Promise<Job[]> {
  if (!rows.length) return [];
  const now = new Date().toISOString();
  const payload = rows.map((j) => ({
    ...j,
    scraped_at: now,
    posted_at: j.posted_at || now,
  }));

  let { data, error } = await supabase
    .from("jobs")
    .upsert(payload, { onConflict: "source,external_id" })
    .select("*");

  // Migration 008 not applied — retry without budget/contact_url/is_remote
  if (error && /budget|contact_url|is_remote/i.test(error.message)) {
    const stripped = payload.map((j) => {
      const {
        budget: _b,
        contact_url: _c,
        is_remote: _r,
        ...rest
      } = j as CollectedFreelance;
      return rest;
    });
    ({ data, error } = await supabase
      .from("jobs")
      .upsert(stripped, { onConflict: "source,external_id" })
      .select("*"));
  }

  if (error) throw new Error(error.message);
  return (data || []) as Job[];
}

export async function runFreelanceDiscovery(
  supabase: DbClient,
  resume: Resume,
  userId?: string,
): Promise<FreelancePipelineResult> {
  const ownerId = userId || resume.user_id || undefined;
  const profileVersion = CAREER_PROFILE_VERSION;

  const { rows: collected, stats } = await collectFreelanceOpportunities();
  const jobs = await upsertFreelanceJobs(supabase, collected);

  // Load existing match cache for AI keys
  const existingByJobId = new Map<
    string,
    {
      recruiter_score?: number | null;
      recruiter_reason?: string | null;
      final_score?: number | null;
      recruiter_cache_key?: string | null;
      reasons?: string[] | null;
      score?: number | null;
    }
  >();
  try {
    let q = supabase
      .from("job_matches")
      .select(
        "job_id, score, reasons, recruiter_score, recruiter_reason, final_score, recruiter_cache_key",
      )
      .eq("resume_id", resume.id)
      .limit(300);
    if (ownerId) q = q.eq("user_id", ownerId);
    const { data: cached } = await q;
    for (const row of cached || []) {
      existingByJobId.set(row.job_id, row);
    }
  } catch {
    // best-effort
  }

  type ScoredRow = {
    job: Job;
    rulesScore: number;
    buyerIntent: BuyerIntent;
    whatClientNeeds: string;
    whyFit: string;
  };

  const scored: ScoredRow[] = [];
  for (const job of jobs) {
    if (!isWithinFreshnessDays(job.posted_at, 7)) continue;
    const result = scoreFreelanceOpportunity({
      title: job.title,
      description: job.description,
      company: job.company,
      location: job.location,
      source: job.source,
      posted_at: job.posted_at,
    });
    if (result.reject) continue;
    if (result.buyerIntent === "low") continue;
    if (result.score < 35) continue;
    scored.push({
      job,
      rulesScore: result.score,
      buyerIntent: result.buyerIntent,
      whatClientNeeds: result.whatClientNeeds,
      whyFit: result.whyFit,
    });
  }

  scored.sort((a, b) => b.rulesScore - a.rulesScore);

  let aiCalls = 0;
  let aiCached = 0;
  const matchRows: Array<Record<string, unknown>> = [];

  for (let i = 0; i < scored.length; i++) {
    const row = scored[i];
    const cacheKey = freelanceAiCacheKey(profileVersion, {
      description: row.job.description,
      source: row.job.source,
    });
    const prev = existingByJobId.get(row.job.id);

    let finalScore100 = row.rulesScore;
    let intent = row.buyerIntent;
    let need = row.whatClientNeeds;
    let fit = row.whyFit;
    let action = "message";
    let recruiterReason: string | null = null;
    let recruiterScore: number | null = null;

    if (i < FREELANCE_AI_TOP_N) {
      if (prev?.recruiter_cache_key === cacheKey && prev.recruiter_reason) {
        const meta = parseFreelanceAiMeta(prev.recruiter_reason);
        if (meta?.score != null) {
          aiCached += 1;
          recruiterScore = meta.score;
          recruiterReason = prev.recruiter_reason;
          finalScore100 = blendFreelanceScore(row.rulesScore, meta.score);
          if (meta.buyerIntent) intent = meta.buyerIntent as BuyerIntent;
          if (meta.whatClientNeeds) need = meta.whatClientNeeds;
          if (meta.whyIAmFit) fit = meta.whyIAmFit;
          if (meta.recommendedAction) action = meta.recommendedAction;
        }
      } else {
        const ai = await evaluateFreelanceWithAi({
          title: row.job.title,
          company: row.job.company,
          description: row.job.description,
          source: row.job.source,
          rulesScore: row.rulesScore,
          rulesIntent: row.buyerIntent,
          whatClientNeeds: row.whatClientNeeds,
          whyFit: row.whyFit,
          profileVersion,
        });
        if (ai.usedAi) aiCalls += 1;
        recruiterScore = ai.score;
        recruiterReason = serializeFreelanceAiMeta(ai);
        finalScore100 = blendFreelanceScore(row.rulesScore, ai.score);
        intent = ai.buyerIntent;
        need = ai.whatClientNeeds || need;
        fit = ai.whyIAmFit || fit;
        action = ai.recommendedAction;
        // Drop AI-marked LOW after evaluation
        if (intent === "low") continue;
      }
    }

    // Preserve "relevant" mark if present
    const marked = (prev?.reasons || [])
      .find((r) => r.startsWith("marked:"))
      ?.slice("marked:".length);

    const score01 = Number((finalScore100 / 100).toFixed(4));
    matchRows.push({
      resume_id: resume.id,
      job_id: row.job.id,
      score: score01,
      reasons: buildReasons({
        buyerIntent: intent,
        whatClientNeeds: need,
        whyFit: fit,
        action,
        marked,
      }),
      ...(ownerId ? { user_id: ownerId } : {}),
      recruiter_score: recruiterScore,
      recruiter_reason: recruiterReason,
      final_score: score01,
      recruiter_cache_key: cacheKey,
    });
  }

  if (matchRows.length) {
    let { error } = await supabase
      .from("job_matches")
      .upsert(matchRows, { onConflict: "resume_id,job_id" });

    if (
      error &&
      /recruiter_score|recruiter_reason|final_score|recruiter_cache_key/i.test(
        error.message,
      )
    ) {
      const stripped = matchRows.map((r) => {
        const {
          recruiter_score: _a,
          recruiter_reason: _b,
          final_score: _c,
          recruiter_cache_key: _d,
          ...rest
        } = r;
        return rest;
      });
      ({ error } = await supabase
        .from("job_matches")
        .upsert(stripped, { onConflict: "resume_id,job_id" }));
    }
    if (error) throw new Error(error.message);
  }

  return {
    collected: collected.length,
    scored: scored.length,
    shown: matchRows.length,
    aiCalls,
    aiCached,
    stats,
  };
}

export async function listFreelanceMatches(
  supabase: DbClient,
  input: { userId: string; resumeId?: string; maxDays?: number },
): Promise<JobMatch[]> {
  const maxDays = input.maxDays ?? 7;
  let q = supabase
    .from("job_matches")
    .select("*, jobs(*)")
    .eq("user_id", input.userId)
    .order("final_score", { ascending: false, nullsFirst: false })
    .limit(200);

  if (input.resumeId) q = q.eq("resume_id", input.resumeId);

  let { data, error } = await q;
  if (error && /final_score/i.test(error.message)) {
    ({ data, error } = await supabase
      .from("job_matches")
      .select("*, jobs(*)")
      .eq("user_id", input.userId)
      .order("score", { ascending: false })
      .limit(200));
  }
  if (error) throw new Error(error.message);

  const clearedJobIds = new Set<string>();
  try {
    const { data: apps } = await supabase
      .from("applications")
      .select("job_id, status, method")
      .eq("user_id", input.userId)
      .limit(500);
    for (const a of apps || []) {
      if (a.job_id) clearedJobIds.add(a.job_id);
    }
  } catch {
    // ignore
  }

  const rows = ((data || []) as JobMatch[]).filter((m) => {
    const job = m.jobs;
    if (!job) return false;
    const source = (job.source || "").toLowerCase();
    if (!source.startsWith("fl-") && job.post_kind !== "freelance") return false;
    if (clearedJobIds.has(m.job_id) || clearedJobIds.has(job.id)) return false;
    if (!isWithinFreshnessDays(job.posted_at, maxDays)) return false;
    const intent = parseIntentFromReasons(m.reasons);
    if (intent === "low") return false;
    return true;
  });

  rows.sort((a, b) => {
    const sa = a.final_score ?? a.score ?? 0;
    const sb = b.final_score ?? b.score ?? 0;
    return sb - sa;
  });

  return rows;
}
