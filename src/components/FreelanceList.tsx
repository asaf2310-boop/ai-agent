"use client";

import { useMemo, useState } from "react";
import type { JobMatch } from "@/lib/types";
import { safeJobOpenUrl } from "@/lib/linkedin-url";
import { intentLabel } from "@/lib/freelance-message";
import type { BuyerIntent } from "@/lib/freelance-score";
import { formatPostedLabel } from "@/lib/match-pool";

export type FreelanceMatch = JobMatch & {
  buyerIntent?: BuyerIntent;
  whatClientNeeds?: string;
  whyIAmFit?: string;
  potentialSolution?: string;
  recommendedAction?: string;
  freelanceScore?: number;
};

type Props = {
  matches: FreelanceMatch[];
  loading: boolean;
  syncBusy?: boolean;
  onSync?: () => void;
  onNotRelevant?: (jobId: string, matchId: string) => void;
  onRelevant?: (jobId: string, matchId: string) => void;
  dismissBusyId?: string | null;
};

function sourceLabel(job: JobMatch["jobs"]) {
  if (!job) return "מקור";
  const s = (job.source || "").toLowerCase();
  if (s.includes("remoteok")) return "RemoteOK";
  if (s.includes("remotive")) return "Remotive";
  if (s.includes("arbeitnow")) return "Arbeitnow";
  return job.company || job.source || "מקור";
}

export function FreelanceList({
  matches,
  loading,
  syncBusy = false,
  onSync,
  onNotRelevant,
  onRelevant,
  dismissBusyId = null,
}: Props) {
  const [messageDraft, setMessageDraft] = useState<{
    matchId: string;
    text: string;
  } | null>(null);
  const [msgBusyId, setMsgBusyId] = useState<string | null>(null);
  const [relevantIds, setRelevantIds] = useState<Set<string>>(() => new Set());

  const sorted = useMemo(
    () =>
      [...matches].sort(
        (a, b) =>
          (b.freelanceScore ?? Math.round((b.final_score ?? b.score) * 100)) -
          (a.freelanceScore ?? Math.round((a.final_score ?? a.score) * 100)),
      ),
    [matches],
  );

  async function prepareMessage(match: FreelanceMatch) {
    setMsgBusyId(match.id);
    try {
      const res = await fetch("/api/freelance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "prepareMessage",
          matchId: match.id,
          jobId: match.job_id,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "הכנת הודעה נכשלה");
      setMessageDraft({ matchId: match.id, text: String(json.message || "") });
    } catch {
      setMessageDraft({
        matchId: match.id,
        text: "לא הצלחתי להכין הודעה — נסה שוב.",
      });
    } finally {
      setMsgBusyId(null);
    }
  }

  if (loading) {
    return (
      <p className="text-sm text-[var(--muted)]">טוען הזדמנויות פרילנס…</p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-2xl tracking-tight">
            פרילנס
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            פרויקטים ואוטומציות AI · 7 ימים אחרונים · ללא כוונת רכישה נמוכה
          </p>
        </div>
        {onSync && (
          <button
            type="button"
            onClick={onSync}
            disabled={syncBusy}
            className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {syncBusy ? "סורק…" : "סרוק הזדמנויות"}
          </button>
        )}
      </div>

      {!sorted.length && (
        <p className="rounded-xl border border-[var(--border)] bg-white/50 px-3 py-4 text-sm text-[var(--muted)]">
          אין הזדמנויות עדיין — לחץ «סרוק הזדמנויות». מקורות: RemoteOK,
          Remotive, Arbeitnow.
        </p>
      )}

      <ul className="space-y-3">
        {sorted.map((match) => {
          const job = match.jobs;
          const jobId = job?.id || match.job_id;
          const score =
            match.freelanceScore ??
            Math.round((match.final_score ?? match.score) * 100);
          const intent = (match.buyerIntent || "medium") as BuyerIntent;
          const need = match.whatClientNeeds || "";
          const fit = match.whyIAmFit || "";
          const openUrl = safeJobOpenUrl({
            url: job?.url,
            title: job?.title,
            source: job?.source,
            channel: job?.channel,
            external_id: job?.external_id,
          });
          const busy = dismissBusyId === jobId;
          const isRelevant = relevantIds.has(match.id);

          return (
            <li
              key={match.id}
              className="rounded-2xl border border-[var(--border)] bg-white/65 px-4 py-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-medium leading-snug text-[var(--ink)]">
                    {job?.title || "הזדמנות"}
                  </p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {sourceLabel(job)}
                    {job?.company ? ` · ${job.company}` : ""}
                    {job?.posted_at
                      ? ` · ${formatPostedLabel(job)}`
                      : ""}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 text-xs">
                  <span className="rounded-lg bg-[var(--accent)]/15 px-2 py-1 font-semibold text-[var(--accent)]">
                    {score}
                  </span>
                  <span className="text-[var(--muted)]">
                    {intentLabel(intent)}
                  </span>
                </div>
              </div>

              {need && (
                <p className="mt-3 text-sm text-[var(--ink-soft)]">
                  <span className="text-[var(--muted)]">צריך: </span>
                  {need}
                </p>
              )}
              {fit && (
                <p className="mt-1 text-sm text-[var(--ink-soft)]">
                  <span className="text-[var(--muted)]">למה מתאים: </span>
                  {fit}
                </p>
              )}

              {messageDraft?.matchId === match.id && (
                <pre className="mt-3 whitespace-pre-wrap rounded-xl border border-[var(--border)] bg-white/80 p-3 text-xs leading-relaxed text-[var(--ink-soft)]">
                  {messageDraft.text}
                </pre>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                {openUrl && (
                  <a
                    href={openUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-xl border border-[var(--border)] bg-white/80 px-3 py-1.5 text-xs font-medium hover:bg-white"
                  >
                    View
                  </a>
                )}
                <button
                  type="button"
                  disabled={busy || isRelevant}
                  onClick={() => {
                    setRelevantIds((prev) => new Set(prev).add(match.id));
                    onRelevant?.(jobId, match.id);
                  }}
                  className="rounded-xl border border-[var(--border)] bg-white/80 px-3 py-1.5 text-xs font-medium hover:bg-white disabled:opacity-50"
                >
                  {isRelevant ? "Relevant ✓" : "Relevant"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onNotRelevant?.(jobId, match.id)}
                  className="rounded-xl border border-[var(--border)] bg-white/80 px-3 py-1.5 text-xs font-medium hover:bg-white disabled:opacity-50"
                >
                  Not Relevant
                </button>
                <button
                  type="button"
                  disabled={msgBusyId === match.id}
                  onClick={() => void prepareMessage(match)}
                  className="rounded-xl border border-[var(--border)] bg-white/80 px-3 py-1.5 text-xs font-medium hover:bg-white disabled:opacity-50"
                >
                  {msgBusyId === match.id ? "…" : "Prepare Message"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
