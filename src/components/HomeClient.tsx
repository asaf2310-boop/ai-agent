"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppBottomNav,
  AppTopBar,
  type AppTab,
} from "@/components/AppShell";
import { ApplicationReport } from "@/components/ApplicationReport";
import { AutofillKit } from "@/components/AutofillKit";
import { InstallPrompt } from "@/components/InstallPrompt";
import { MatchList } from "@/components/MatchList";
import { FreelanceList, type FreelanceMatch } from "@/components/FreelanceList";
import { ResumeUpload } from "@/components/ResumeUpload";
import type { Application, JobMatch, Resume } from "@/lib/types";
import { safeJobOpenUrl } from "@/lib/linkedin-url";

type OpenReason = "dismiss" | "opened";
type PendingSiteOpen = { jobId: string; matchId?: string };

const PENDING_SITE_OPENS_KEY = "allin_pending_site_opens";

function readPendingSiteOpens(): PendingSiteOpen[] {
  try {
    const raw = sessionStorage.getItem(PENDING_SITE_OPENS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PendingSiteOpen[];
    return Array.isArray(parsed) ? parsed.filter((p) => p?.jobId) : [];
  } catch {
    return [];
  }
}

function writePendingSiteOpens(items: PendingSiteOpen[]) {
  try {
    if (!items.length) sessionStorage.removeItem(PENDING_SITE_OPENS_KEY);
    else sessionStorage.setItem(PENDING_SITE_OPENS_KEY, JSON.stringify(items));
  } catch {
    // ignore quota / private mode
  }
}

type Summary = {
  total: number;
  sent: number;
  opened?: number;
  notSent: number;
  prepared: number;
  skipped: number;
  failed: number;
  dailyAutoUsed?: number;
  dailyAutoQuota?: number;
  dailyAutoRemaining?: number;
};

type DailyQuota = {
  used: number;
  quota: number;
  remaining: number;
  dayKey?: string;
};

export function HomeClient({ email }: { email?: string | null }) {
  const [tab, setTab] = useState<AppTab>("home");
  const [resume, setResume] = useState<Resume | null>(null);
  const [matches, setMatches] = useState<JobMatch[]>([]);
  const [freelanceMatches, setFreelanceMatches] = useState<FreelanceMatch[]>(
    [],
  );
  const [applications, setApplications] = useState<Application[]>([]);
  const [summary, setSummary] = useState<Summary | undefined>();
  const [dailyQuota, setDailyQuota] = useState<DailyQuota | null>(null);
  const [loadingResume, setLoadingResume] = useState(true);
  const [loadingMatches, setLoadingMatches] = useState(true);
  const [loadingFreelance, setLoadingFreelance] = useState(false);
  const [freelanceSyncBusy, setFreelanceSyncBusy] = useState(false);
  const [loadingApps, setLoadingApps] = useState(true);
  const [pipelineBusy, setPipelineBusy] = useState(false);
  const [dismissBusyId, setDismissBusyId] = useState<string | null>(null);
  const [bulkDismissBusy, setBulkDismissBusy] = useState(false);
  const [dismissedJobIds, setDismissedJobIds] = useState<Set<string>>(() => {
    // Hide jobs already opened in this session until History flush completes
    return new Set(readPendingSiteOpens().map((p) => p.jobId));
  });
  const [restoreBusyId, setRestoreBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [showHomeCvUpload, setShowHomeCvUpload] = useState(false);
  /** Jobs opened via «פתח באתר» — finalize to History when user returns. */
  const pendingSiteOpens = useRef<PendingSiteOpen[]>(readPendingSiteOpens());
  const flushingSiteOpens = useRef(false);
  const [autofillJob, setAutofillJob] = useState<{
    jobId?: string;
    title?: string | null;
    company?: string | null;
    url?: string | null;
    tailoredCvText?: string | null;
  } | null>(null);

  const pendingCount = useMemo(() => 0, []);

  const poolShownCount = useMemo(
    () => Math.min(matches.length, 50),
    [matches.length],
  );

  const loadMatches = useCallback(
    async (resumeId?: string, opts?: { quiet?: boolean }) => {
      // quiet: refresh list without unmounting MatchList (keeps scroll position)
      if (!opts?.quiet) setLoadingMatches(true);
      try {
        const qs = resumeId ? `?resumeId=${encodeURIComponent(resumeId)}` : "";
        const res = await fetch(`/api/matches${qs}`);
        const json = await res.json().catch(() => ({}));
        if (res.ok) {
          const incoming = (json.matches ?? []) as JobMatch[];
          // Never re-show jobs dismissed in this browser session
          setMatches(
            incoming.filter(
              (m) =>
                !dismissedJobIds.has(m.job_id) &&
                !dismissedJobIds.has(m.jobs?.id || ""),
            ),
          );
          return incoming.length;
        }
        if (!opts?.quiet) {
          setMessage(
            typeof json.error === "string" && json.error.trim()
              ? json.error
              : "טעינת המשרות נכשלה — נסה רענון",
          );
        }
        return 0;
      } catch {
        if (!opts?.quiet) {
          setMessage("טעינת המשרות נכשלה — בדוק חיבור ונסה שוב");
        }
        return 0;
      } finally {
        if (!opts?.quiet) setLoadingMatches(false);
      }
    },
    [dismissedJobIds],
  );

  const loadFreelance = useCallback(
    async (resumeId?: string, opts?: { quiet?: boolean }) => {
      if (!opts?.quiet) setLoadingFreelance(true);
      try {
        const qs = resumeId ? `?resumeId=${encodeURIComponent(resumeId)}` : "";
        const res = await fetch(`/api/freelance${qs}`);
        const json = await res.json().catch(() => ({}));
        if (res.ok) {
          const incoming = (json.matches ?? []) as FreelanceMatch[];
          setFreelanceMatches(
            incoming.filter(
              (m) =>
                !dismissedJobIds.has(m.job_id) &&
                !dismissedJobIds.has(m.jobs?.id || ""),
            ),
          );
          return incoming.length;
        }
        return 0;
      } catch {
        return 0;
      } finally {
        if (!opts?.quiet) setLoadingFreelance(false);
      }
    },
    [dismissedJobIds],
  );

  const loadApplications = useCallback(
    async (resumeId?: string, opts?: { quiet?: boolean }) => {
      if (!opts?.quiet) setLoadingApps(true);
      try {
        const qs = resumeId ? `?resumeId=${encodeURIComponent(resumeId)}` : "";
        const res = await fetch(`/api/applications${qs}`);
        const json = await res.json();
        if (res.ok) {
          setApplications(json.applications ?? []);
          setSummary(json.summary);
          if (json.dailyQuota) {
            setDailyQuota(json.dailyQuota as DailyQuota);
          } else if (json.summary) {
            setDailyQuota({
              used: json.summary.dailyAutoUsed ?? 0,
              quota: json.summary.dailyAutoQuota ?? 20,
              remaining: json.summary.dailyAutoRemaining ?? 20,
            });
          }
        }
      } finally {
        if (!opts?.quiet) setLoadingApps(false);
      }
    },
    [],
  );

  const loadSavedResume = useCallback(async () => {
    setLoadingResume(true);
    setMessage(null);
    try {
      const res = await fetch("/api/resumes");
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.resume) {
        setResume(json.resume as Resume);
        const [matchCount] = await Promise.all([
          loadMatches(json.resume.id),
          loadApplications(json.resume.id),
        ]);
        if (matchCount === 0) {
          setMessage(
            "הפול ריק — לחץ «הפעל סריקה» כדי למצוא משרות חדשות לפי הקו״ח",
          );
        }
        return;
      }
      if (!res.ok) {
        setMessage(
          typeof json.error === "string" && json.error.trim()
            ? json.error
            : "טעינת הקו״ח נכשלה",
        );
      }
      await Promise.all([loadMatches(), loadApplications()]);
    } catch {
      setMessage("טעינה נכשלה — בדוק חיבור ונסה שוב");
      setLoadingMatches(false);
      setLoadingApps(false);
    } finally {
      setLoadingResume(false);
    }
  }, [loadMatches, loadApplications]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mount fetch for resume/matches
    void loadSavedResume();
  }, [loadSavedResume]);

  useEffect(() => {
    if (tab !== "freelance") return;
    void loadFreelance(resume?.id);
  }, [tab, resume?.id, loadFreelance]);

  const syncFreelance = useCallback(async () => {
    setFreelanceSyncBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/freelance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeId: resume?.id, action: "sync" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "סריקת פרילנס נכשלה");
      await loadFreelance(resume?.id);
      setMessage(
        `פרילנס: נאספו ${json.collected ?? 0} · הוצגו ${json.matchesCount ?? 0} · AI ${json.aiCalls ?? 0}/${json.aiCallsPerScanCap ?? 15}`,
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "סריקת פרילנס נכשלה");
    } finally {
      setFreelanceSyncBusy(false);
    }
  }, [resume?.id, loadFreelance]);

  const markFreelanceRelevant = useCallback(
    async (jobId: string, matchId: string) => {
      try {
        await fetch("/api/freelance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "relevant", jobId, matchId }),
        });
        setMessage("סומן כרלוונטי ✓");
      } catch {
        setMessage("סימון נכשל");
      }
    },
    [],
  );

  const clearJobFromPool = useCallback(
    async (
      jobId: string,
      matchId: string | undefined,
      reason: OpenReason,
      opts?: { quiet?: boolean; optimistic?: boolean },
    ) => {
      if (!jobId) {
        setMessage("חסר מזהה משרה — רענן את הפול ונסה שוב");
        return false;
      }
      if (!opts?.quiet) {
        setDismissBusyId(jobId);
        setMessage(null);
      }

      if (opts?.optimistic !== false) {
        setDismissedJobIds((prev) => {
          const next = new Set(prev);
          next.add(jobId);
          return next;
        });
        setMatches((prev) =>
          prev.filter((m) => m.job_id !== jobId && m.jobs?.id !== jobId),
        );
        setFreelanceMatches((prev) =>
          prev.filter((m) => m.job_id !== jobId && m.jobs?.id !== jobId),
        );
      }

      try {
        const res = await fetch("/api/applications/open", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jobId,
            matchId,
            resumeId: resume?.id,
            reason,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json.ok === false) {
          setDismissedJobIds((prev) => {
            const next = new Set(prev);
            next.delete(jobId);
            return next;
          });
          throw new Error(json.error || "סימון נכשל");
        }

        if (json.application) {
          setApplications((prev) => {
            const rest = prev.filter(
              (a) =>
                a.job_id !== jobId && a.id !== json.application?.id,
            );
            return [json.application, ...rest];
          });
        }
        if (!opts?.quiet) {
          setMessage(
            json.detail ||
              (reason === "opened"
                ? "נפתח באתר ✓ — המשרה בהיסטוריה"
                : "הוסר ✓ — לא יוצג שוב; המערכת תלמד לא להציע משרות דומות"),
          );
        }
        void loadApplications(resume?.id, { quiet: true });
        void loadMatches(resume?.id, { quiet: true });
        return true;
      } catch (err) {
        if (!opts?.quiet) {
          setMessage(err instanceof Error ? err.message : "הסרה נכשלה");
        }
        void loadMatches(resume?.id, { quiet: true });
        return false;
      } finally {
        if (!opts?.quiet) setDismissBusyId(null);
      }
    },
    [resume, loadMatches, loadApplications],
  );

  const flushPendingSiteOpens = useCallback(async () => {
    if (flushingSiteOpens.current) return;
    const pending = pendingSiteOpens.current.length
      ? pendingSiteOpens.current
      : readPendingSiteOpens();
    if (!pending.length) return;
    flushingSiteOpens.current = true;
    pendingSiteOpens.current = [];
    writePendingSiteOpens([]);
    try {
      let moved = 0;
      for (const item of pending) {
        const ok = await clearJobFromPool(item.jobId, item.matchId, "opened", {
          quiet: true,
          // Already removed from the list when the link was opened
          optimistic: false,
        });
        if (ok) moved += 1;
      }
      if (moved > 0) {
        setMessage(
          moved === 1
            ? "חזרת לאפליקציה ✓ — המשרה בהיסטוריה; ממשיכים מהבאה"
            : `חזרת לאפליקציה ✓ — ${moved} משרות בהיסטוריה; ממשיכים מהבאות`,
        );
        void loadApplications(resume?.id, { quiet: true });
        void loadMatches(resume?.id, { quiet: true });
      }
    } finally {
      flushingSiteOpens.current = false;
    }
  }, [clearJobFromPool, loadApplications, loadMatches, resume?.id]);

  useEffect(() => {
    // Flush any opens left from a previous session / backgrounded tab
    if (document.visibilityState === "visible") {
      void flushPendingSiteOpens();
    }
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void flushPendingSiteOpens();
      }
    };
    const onFocus = () => {
      void flushPendingSiteOpens();
    };
    const onPageShow = () => {
      void flushPendingSiteOpens();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [flushPendingSiteOpens]);

  const openSiteFromMatch = useCallback((match: JobMatch, url: string) => {
    const jobId = match.jobs?.id || match.job_id;
    if (!jobId || !url) return;

    // Open employer site first (mobile browsers need sync user gesture)
    window.open(url, "_blank", "noopener,noreferrer");

    // Queue finalize-to-history for when the user returns to the app
    const nextPending = [
      ...pendingSiteOpens.current.filter((p) => p.jobId !== jobId),
      { jobId, matchId: match.id },
    ];
    pendingSiteOpens.current = nextPending;
    writePendingSiteOpens(nextPending);

    // Advance the pool immediately so the next job is already in view
    setDismissedJobIds((prev) => {
      const next = new Set(prev);
      next.add(jobId);
      return next;
    });
    setMatches((prev) =>
      prev.filter((m) => m.job_id !== jobId && m.jobs?.id !== jobId),
    );
    setMessage("נפתח באתר — כשתחזור לאפליקציה המשרה תעבור להיסטוריה");
  }, []);

  const bulkDismissFromPool = useCallback(
    async (jobIds: string[]) => {
      const ids = [...new Set(jobIds.filter(Boolean))];
      if (!ids.length) return;
      setBulkDismissBusy(true);
      setMessage(null);

      setDismissedJobIds((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.add(id);
        return next;
      });
      setMatches((prev) =>
        prev.filter(
          (m) => !ids.includes(m.job_id) && !ids.includes(m.jobs?.id || ""),
        ),
      );

      try {
        const res = await fetch("/api/applications/dismiss-bulk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jobIds: ids,
            resumeId: resume?.id,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json.ok === false) {
          throw new Error(json.error || "מחיקה מרובה נכשלה");
        }
        setMessage(
          json.detail ||
            `הוסרו ${json.dismissed ?? ids.length} מהפול ✓ — אפשר לסרוק למשרות חדשות`,
        );
        void loadApplications(resume?.id, { quiet: true });
        void loadMatches(resume?.id, { quiet: true });
      } catch (err) {
        setMessage(err instanceof Error ? err.message : "מחיקה מרובה נכשלה");
        void loadMatches(resume?.id, { quiet: true });
      } finally {
        setBulkDismissBusy(false);
      }
    },
    [resume, loadMatches, loadApplications],
  );

  const restoreToPool = useCallback(
    async (app: Application) => {
      setRestoreBusyId(app.id);
      setMessage(null);
      try {
        const res = await fetch("/api/applications/restore", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            applicationId: app.id,
            jobId: app.job_id,
            resumeId: resume?.id || app.resume_id,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "החזרה לפול נכשלה");
        await Promise.all([
          loadMatches(resume?.id),
          loadApplications(resume?.id),
        ]);
        setMessage("המשרה חזרה לפול ✓");
        setTab("pool");
      } catch (err) {
        setMessage(err instanceof Error ? err.message : "החזרה לפול נכשלה");
      } finally {
        setRestoreBusyId(null);
      }
    },
    [resume, loadMatches, loadApplications],
  );

  function prepareApplyFromMatch(match: JobMatch) {
    const job = match.jobs;
    const app = applications.find(
      (a) => a.job_id === match.job_id || a.job_id === job?.id,
    );
    const openUrl = safeJobOpenUrl({
      url: job?.url,
      title: job?.title,
      source: job?.source,
      channel: job?.channel,
      external_id: job?.external_id,
    });
    setAutofillJob({
      jobId: job?.id || match.job_id,
      title: job?.title,
      company: job?.company,
      url: openUrl || job?.url,
      tailoredCvText: app?.tailored_cv_text,
    });
    setTab("cv");
    setMessage(
      "המשרה נשארת בפול — מלא פרטים והגש באתר, או לחץ ״לא מעוניין״ כדי להסיר וללמד את המערכת",
    );
  }

  async function handleUploaded(
    next: Resume,
    meta?: { matches?: JobMatch[]; applications?: Application[] },
  ) {
    setResume(next);
    setShowHomeCvUpload(false);
    if (meta?.applications) {
      setApplications(meta.applications as Application[]);
    }
    if (meta?.matches) {
      setMatches(
        (meta.matches as JobMatch[]).filter(
          (m) =>
            !dismissedJobIds.has(m.job_id) &&
            !dismissedJobIds.has(m.jobs?.id || ""),
        ),
      );
    } else {
      await Promise.all([loadMatches(next.id), loadApplications(next.id)]);
    }
    setMessage("הקו״ח עודכן — מריץ סריקה לפי הפרופיל החדש…");
    setTab("home");
    setPipelineBusy(true);
    try {
      const res = await fetch("/api/pipeline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeId: next.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        await Promise.all([loadMatches(next.id), loadApplications(next.id)]);
        const sent = json.sentCount ?? 0;
        setMessage(
          sent > 0
            ? `הקו״ח עודכן · נשלחו ${sent} משרות אוטומטית · בפול ${Math.min(json.matchesCount ?? 0, 50)}`
            : `הקו״ח עודכן · בפול ${Math.min(json.matchesCount ?? 0, 50)} משרות להגשה ידנית`,
        );
        if ((json.matchesCount ?? 0) > 0) setTab("pool");
      } else {
        setMessage(
          typeof json.error === "string"
            ? `הקו״ח נשמר, אך הסריקה נכשלה: ${json.error}`
            : "הקו״ח נשמר — לחץ סריקה ידנית",
        );
      }
    } catch {
      setMessage("הקו״ח נשמר — לחץ «הפעל סריקה» לרענון המשרות");
    } finally {
      setPipelineBusy(false);
    }
  }

  async function runPipeline() {
    setPipelineBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/pipeline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeId: resume?.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "הסריקה נכשלה");
      if (json.resume) setResume(json.resume as Resume);
      setApplications(json.applications ?? []);
      await Promise.all([
        loadMatches(json.resume?.id || resume?.id),
        loadApplications(json.resume?.id || resume?.id),
      ]);
      if (json.dailyQuota) {
        setDailyQuota(json.dailyQuota as DailyQuota);
      }
      const sent = json.sentCount ?? 0;
      const candidates = json.autoCandidates ?? 0;
      setMessage(
        sent > 0
          ? `סריקה הושלמה: נשלחו ${sent} משרות אוטומטית להיסטוריה` +
              (candidates ? ` (מתוך ${candidates} מועמדות)` : "") +
              ` · בפול ${Math.min(json.matchesCount ?? 0, 50)} להגשה ידנית`
          : `סריקה הושלמה: לא נשלח אוטומטית` +
              (candidates
                ? ` — נמצאו ${candidates} מועמדות אבל מייל/טופס ATS לא הצליח`
                : " — לא נמצאו משרות עם מייל מעסיק או טופס ATS") +
              (!json.resendConfigured
                ? " · חסר RESEND_API_KEY ב-Vercel לשליחת מייל"
                : "") +
              ` · בפול ${Math.min(json.matchesCount ?? 0, 50)} משרות`,
      );
      setTab(sent > 0 ? "history" : "pool");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "שגיאה בהרצת הסריקה");
    } finally {
      setPipelineBusy(false);
    }
  }

  const sentCount = summary?.sent ?? 0;
  const openedCount = summary?.opened ?? 0;
  const autoTodayUsed = dailyQuota?.used ?? summary?.dailyAutoUsed ?? 0;
  const autoTodayQuota = dailyQuota?.quota ?? summary?.dailyAutoQuota ?? 20;

  return (
    <div className="flex min-h-dvh flex-col">
      <AppTopBar email={email} />
      <InstallPrompt />

      <main className="app-bottom-pad mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6">
        {message && (
          <p className="animate-rise rounded-xl border border-[var(--border)] bg-white/55 px-3 py-2 text-sm text-[var(--muted)]">
            {message}
          </p>
        )}

        {tab === "home" && (
          <section className="space-y-8">
            <header className="animate-rise space-y-3 pt-2">
              <p className="font-[family-name:var(--font-display)] text-5xl leading-none tracking-tight text-[var(--ink)] sm:text-6xl">
                AllIn
              </p>
              <h1 className="max-w-md text-xl font-medium leading-snug text-[var(--ink-soft)] sm:text-2xl">
                סוכן המשרות שלך בישראל
              </h1>
              <p className="max-w-md text-sm leading-relaxed text-[var(--muted)]">
                סורק LinkedIn, דרושים ואתרי קריירה של חברות טק, פיננסים
                וסטארטאפים — מתאים לקו״ח, שולח אוטומטית עד {autoTodayQuota}{" "}
                ביום, והכל נשמר בהיסטוריה.
              </p>
            </header>

            {resume && (
              <p className="animate-rise text-sm text-[var(--muted)]">
                שליחות אוטומטיות היום:{" "}
                <span className="font-semibold text-[var(--ink)]">
                  {autoTodayUsed}/{autoTodayQuota}
                </span>
              </p>
            )}

            <div className="animate-rise-delay-1 grid grid-cols-3 gap-3 text-center">
              <button
                type="button"
                onClick={() => setTab("pool")}
                className="rounded-2xl border border-[var(--border)] bg-white/60 px-2 py-4 transition hover:bg-white/90"
              >
                <p className="text-2xl font-semibold text-[var(--accent)]">
                  {poolShownCount}
                </p>
                <p className="mt-1 text-xs text-[var(--muted)]">בפול</p>
              </button>
              <button
                type="button"
                onClick={() => setTab("history")}
                className="rounded-2xl border border-[var(--border)] bg-white/60 px-2 py-4 transition hover:bg-white/90"
              >
                <p className="text-2xl font-semibold text-[var(--accent)]">
                  {sentCount}
                </p>
                <p className="mt-1 text-xs text-[var(--muted)]">הוגש</p>
              </button>
              <button
                type="button"
                onClick={() => setTab("history")}
                className="rounded-2xl border border-[var(--border)] bg-white/60 px-2 py-4 transition hover:bg-white/90"
              >
                <p className="text-2xl font-semibold text-[var(--accent)]">
                  {openedCount}
                </p>
                <p className="mt-1 text-xs text-[var(--muted)]">הוסר</p>
              </button>
            </div>

            <div className="animate-rise-delay-2 space-y-3">
              <button
                type="button"
                onClick={() => void runPipeline()}
                disabled={pipelineBusy || !resume}
                className="flex w-full items-center justify-center rounded-2xl bg-[var(--ink)] px-4 py-4 text-base font-semibold text-white disabled:opacity-50"
              >
                {pipelineBusy
                  ? "רץ…"
                  : resume
                    ? "הפעל סריקה + הגשה אוטומטית"
                    : "העלה קו״ח כדי להתחיל"}
              </button>

              {!resume && (
                <div className="space-y-2 rounded-2xl border border-[var(--border)] bg-white/70 p-4">
                  <p className="text-sm font-medium text-[var(--ink)]">
                    העלאת קורות חיים
                  </p>
                  <ResumeUpload onUploaded={handleUploaded} />
                </div>
              )}

              {resume && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowHomeCvUpload((v) => !v)}
                      className="rounded-xl border border-[var(--border)] bg-white/80 px-4 py-2.5 text-sm font-semibold text-[var(--ink)]"
                    >
                      {showHomeCvUpload ? "סגור עדכון קו״ח" : "עדכון קו״ח"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab("cv")}
                      className="rounded-xl border border-transparent px-3 py-2.5 text-sm text-[var(--muted)] underline-offset-2 hover:underline"
                    >
                      פרטי מילוי אוטומטי
                    </button>
                  </div>
                  <p className="text-center text-xs text-[var(--muted)]">
                    קו״ח פעיל: {resume.filename}
                  </p>
                  {showHomeCvUpload && (
                    <div className="rounded-2xl border border-[var(--border)] bg-white/80 p-4">
                      <p className="mb-2 text-sm text-[var(--muted)]">
                        העלה קובץ חדש — נחליף את הקו״ח ונריץ סריקה מותאמת
                      </p>
                      <ResumeUpload onUploaded={handleUploaded} />
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        {tab === "pool" && (
          <section className="animate-rise space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-semibold tracking-tight">פול התאמות</h2>
                <p className="text-sm text-[var(--muted)]">
                  משרות מותאמות לקו״ח · אוטומטי היום {autoTodayUsed}/
                  {autoTodayQuota}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void runPipeline()}
                  disabled={pipelineBusy || !resume}
                  className="rounded-xl bg-[var(--accent)] px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
                >
                  {pipelineBusy ? "רץ…" : "סריקה"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void loadMatches(resume?.id);
                    void loadApplications(resume?.id);
                  }}
                  className="rounded-xl border border-[var(--border)] bg-white/60 px-3 py-2 text-sm"
                >
                  רענון
                </button>
              </div>
            </div>
            <MatchList
              matches={matches}
              loading={loadingMatches}
              onDismissFromPool={(jobId, matchId) => {
                void clearJobFromPool(jobId, matchId, "dismiss");
              }}
              onBulkDismiss={(jobIds) => bulkDismissFromPool(jobIds)}
              onOpenSite={openSiteFromMatch}
              onPrepareApply={prepareApplyFromMatch}
              dismissBusyId={dismissBusyId}
              bulkDismissBusy={bulkDismissBusy}
            />
          </section>
        )}

        {tab === "freelance" && (
          <section className="animate-rise">
            <FreelanceList
              matches={freelanceMatches}
              loading={loadingFreelance}
              syncBusy={freelanceSyncBusy}
              onSync={() => void syncFreelance()}
              onRelevant={(jobId, matchId) =>
                void markFreelanceRelevant(jobId, matchId)
              }
              onNotRelevant={(jobId, matchId) => {
                void clearJobFromPool(jobId, matchId, "dismiss");
              }}
              dismissBusyId={dismissBusyId}
            />
          </section>
        )}

        {tab === "history" && (
          <section className="animate-rise space-y-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">היסטוריה</h2>
                <p className="text-sm text-[var(--muted)]">
                  נשלח · נפתח באתר · הוסר מהפול (אפשר להחזיר)
                </p>
            </div>
            <ApplicationReport
              applications={applications}
              loading={loadingApps}
              resume={resume}
              summary={summary}
              onRestoreToPool={(app) => void restoreToPool(app)}
              restoreBusyId={restoreBusyId}
            />
          </section>
        )}

        {tab === "cv" && (
          <section className="animate-rise space-y-6">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">קו״ח ומילוי</h2>
              <p className="text-sm text-[var(--muted)]">
                העלאה, פרטי מילוי אוטומטי והורדת קובץ לצירוף
              </p>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-[var(--muted)]">קובץ קו״ח</h3>
              {loadingResume ? (
                <p className="text-sm text-[var(--muted)]">טוען…</p>
              ) : resume ? (
                <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-white/60 px-4 py-3">
                  <p className="text-sm">
                    שמור:{" "}
                    <span className="font-medium">{resume.filename}</span>
                    {resume.skills?.length > 0 && (
                      <> · {resume.skills.slice(0, 6).join(", ")}</>
                    )}
                  </p>
                  <ResumeUpload onUploaded={handleUploaded} />
                </div>
              ) : (
                <ResumeUpload onUploaded={handleUploaded} />
              )}
            </div>

            {resume && (
              <div id="autofill-section" className="space-y-3">
                <h3 className="text-sm font-semibold text-[var(--muted)]">
                  מילוי טפסים מהקו״ח
                  {autofillJob?.title ? ` · ${autofillJob.title}` : ""}
                </h3>
                <AutofillKit
                  resumeText={resume.extracted_text}
                  skills={resume.skills}
                  resumeId={resume.id}
                  jobTitle={autofillJob?.title}
                  jobCompany={autofillJob?.company}
                  jobUrl={autofillJob?.url}
                  tailoredCvText={autofillJob?.tailoredCvText}
                />
              </div>
            )}
          </section>
        )}
      </main>

      <AppBottomNav
        active={tab}
        onChange={setTab}
        poolCount={poolShownCount}
        freelanceCount={freelanceMatches.length}
        pendingCount={pendingCount}
      />
    </div>
  );
}
