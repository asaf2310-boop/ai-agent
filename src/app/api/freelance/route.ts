import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prepareFreelanceMessage } from "@/lib/freelance-message";
import {
  listFreelanceMatches,
  parseFitFromReasons,
  parseIntentFromReasons,
  parseNeedFromReasons,
  runFreelanceDiscovery,
} from "@/lib/freelance-pipeline";
import { parseFreelanceAiMeta } from "@/lib/freelance-ai";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Resume } from "@/lib/types";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

async function loadResume(
  supabase: ReturnType<typeof createAdminClient>,
  userId: string,
  resumeId?: string | null,
): Promise<Resume | null> {
  if (resumeId) {
    const { data } = await supabase
      .from("resumes")
      .select("*")
      .eq("user_id", userId)
      .eq("id", resumeId)
      .limit(1);
    return (data?.[0] as Resume) || null;
  }
  const { data: active } = await supabase
    .from("resumes")
    .select("*")
    .eq("user_id", userId)
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1);
  if (active?.[0]) return active[0] as Resume;
  const { data: latest } = await supabase
    .from("resumes")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1);
  return (latest?.[0] as Resume) || null;
}

/** List scored freelance opportunities (default: last 7 days, no LOW intent). */
export async function GET(request: Request) {
  try {
    const { user, response } = await requireUser();
    if (!user || response) return response!;

    const { searchParams } = new URL(request.url);
    const resumeId = searchParams.get("resumeId");
    const maxDays = Number(searchParams.get("maxDays") || "7");

    const supabase = createAdminClient();
    const matches = await listFreelanceMatches(supabase, {
      userId: user.id,
      resumeId: resumeId || undefined,
      maxDays: Number.isFinite(maxDays) ? maxDays : 7,
    });

    const enriched = matches.map((m) => {
      const meta = parseFreelanceAiMeta(m.recruiter_reason);
      return {
        ...m,
        buyerIntent: meta?.buyerIntent || parseIntentFromReasons(m.reasons),
        whatClientNeeds: meta?.whatClientNeeds || parseNeedFromReasons(m.reasons),
        whyIAmFit: meta?.whyIAmFit || parseFitFromReasons(m.reasons),
        potentialSolution: meta?.potentialSolution || "",
        recommendedAction: meta?.recommendedAction || "message",
        freelanceScore: Math.round((m.final_score ?? m.score ?? 0) * 100),
      };
    });

    return NextResponse.json({ matches: enriched, count: enriched.length });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Load failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

/**
 * POST actions:
 * - sync (default): collect → score → AI top 15
 * - relevant: mark opportunity as relevant
 * - prepareMessage: return a short outreach draft (not sent)
 */
export async function POST(request: Request) {
  try {
    const { user, response } = await requireUser();
    if (!user || response) return response!;

    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      resumeId?: string;
      jobId?: string;
      matchId?: string;
    };

    const supabase = createAdminClient();
    const action = body.action || "sync";

    if (action === "prepareMessage") {
      if (!body.matchId && !body.jobId) {
        return NextResponse.json(
          { error: "Missing matchId or jobId" },
          { status: 400 },
        );
      }
      let matchQ = supabase
        .from("job_matches")
        .select("*, jobs(*)")
        .eq("user_id", user.id)
        .limit(1);
      if (body.matchId) matchQ = matchQ.eq("id", body.matchId);
      else matchQ = matchQ.eq("job_id", body.jobId!);
      const { data } = await matchQ;
      const match = data?.[0];
      if (!match) {
        return NextResponse.json({ error: "Match not found" }, { status: 404 });
      }
      const meta = parseFreelanceAiMeta(match.recruiter_reason);
      const message = prepareFreelanceMessage({
        title: match.jobs?.title,
        company: match.jobs?.company,
        whatClientNeeds:
          meta?.whatClientNeeds || parseNeedFromReasons(match.reasons),
      });
      return NextResponse.json({ message, sent: false });
    }

    if (action === "relevant") {
      if (!body.matchId && !body.jobId) {
        return NextResponse.json(
          { error: "Missing matchId or jobId" },
          { status: 400 },
        );
      }
      let matchQ = supabase
        .from("job_matches")
        .select("id, reasons")
        .eq("user_id", user.id)
        .limit(1);
      if (body.matchId) matchQ = matchQ.eq("id", body.matchId);
      else matchQ = matchQ.eq("job_id", body.jobId!);
      const { data } = await matchQ;
      const match = data?.[0];
      if (!match) {
        return NextResponse.json({ error: "Match not found" }, { status: 404 });
      }
      const reasons = Array.isArray(match.reasons) ? [...match.reasons] : [];
      const without = reasons.filter((r: string) => !r.startsWith("marked:"));
      without.push("marked:relevant");
      await supabase
        .from("job_matches")
        .update({ reasons: without })
        .eq("id", match.id);
      return NextResponse.json({ ok: true, marked: "relevant" });
    }

    // Default: sync discovery
    const resume = await loadResume(supabase, user.id, body.resumeId);
    if (!resume) {
      return NextResponse.json({ error: "No resume found" }, { status: 400 });
    }

    const result = await runFreelanceDiscovery(supabase, resume, user.id);
    const matches = await listFreelanceMatches(supabase, {
      userId: user.id,
      resumeId: resume.id,
      maxDays: 7,
    });

    return NextResponse.json({
      ok: true,
      ...result,
      matchesCount: matches.length,
      /** Max AI calls per scan = Top 15 unscached opportunities */
      aiCallsPerScanCap: 15,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Sync failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
