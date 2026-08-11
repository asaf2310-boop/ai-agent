/**
 * Collect freelance / project opportunities from up to 3 reliable APIs.
 * Sources are prefixed `fl-*` so they never collide with employee job sync.
 */

import { FREELANCE_REMOTIVE_SEARCHES } from "@/lib/freelance-search-queries";
import {
  isWithinFreshnessDays,
  matchesFreelanceQuery,
  shouldRejectFreelance,
} from "@/lib/freelance-score";

export type CollectedFreelance = {
  source: string;
  external_id: string;
  title: string;
  company: string | null;
  location: string | null;
  url: string | null;
  description: string;
  posted_at: string | null;
  post_kind: "freelance";
  channel: string;
  is_social: false;
  is_remote: boolean;
  budget: string | null;
  contact_url: string | null;
  apply_email: string | null;
};

const UA = "ai-agent-freelance-scanner/1.0";

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function extractBudget(text: string): string | null {
  const m =
    text.match(/\$\s?\d[\d,]*(?:\s*-\s*\$?\s?\d[\d,]*)?(?:\s*\/\s*(?:hr|hour|project))?/i) ||
    text.match(/\b\d[\d,]*\s*(?:USD|EUR|ILS|₪)\b/i);
  return m ? m[0] : null;
}

function extractEmail(text: string): string | null {
  const m = text.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
  return m ? m[0] : null;
}

function looksFreelanceOrProject(text: string, jobType?: string): boolean {
  const blob = `${jobType || ""} ${text}`;
  if (
    /\b(freelance|freelancer|contract|contractor|gig|project-based|פרילנס|פרויקט)\b/i.test(
      blob,
    )
  ) {
    return true;
  }
  // Strong buyer-intent project language even without explicit freelance tag
  if (
    /\b(need\s+(a\s+)?(developer|freelancer)|looking\s+for\s+(a\s+)?freelancer|צריך\s+מפתח|מחפש\s+פרילנסר)\b/i.test(
      blob,
    )
  ) {
    return true;
  }
  return false;
}

function pushUnique(
  rows: CollectedFreelance[],
  seen: Set<string>,
  row: CollectedFreelance,
) {
  const key = `${row.source}:${row.external_id}`;
  if (seen.has(key)) return;
  if (!row.title?.trim()) return;
  if (!isWithinFreshnessDays(row.posted_at, 14)) return; // collect window; UI defaults to 7
  if (!matchesFreelanceQuery(`${row.title}\n${row.description}`)) return;
  if (!looksFreelanceOrProject(row.description, row.title)) {
    // Still allow strong keyword matches that aren't pure FT employee ads
    if (
      /\b(full[- ]?time\s+employee|permanent\s+role|משרה\s*מלאה)\b/i.test(
        `${row.title} ${row.description}`,
      )
    ) {
      return;
    }
  }
  const rejected = shouldRejectFreelance(row);
  if (rejected.reject) return;
  seen.add(key);
  rows.push(row);
}

async function collectRemoteOk(): Promise<CollectedFreelance[]> {
  const rows: CollectedFreelance[] = [];
  const seen = new Set<string>();
  try {
    const res = await fetch("https://remoteok.com/api", {
      headers: { "User-Agent": UA },
      next: { revalidate: 0 },
    });
    if (!res.ok) return rows;
    const data = (await res.json()) as Array<Record<string, unknown>>;
    for (const item of data) {
      if (!item?.id || !item?.position) continue;
      const description = stripHtml(String(item.description || "")).slice(0, 4000);
      const title = String(item.position);
      const company = String(item.company || "") || null;
      const location = String(item.location || "") || "Remote";
      const tags = Array.isArray(item.tags) ? item.tags.map(String).join(" ") : "";
      const text = `${title} ${description} ${tags}`;
      if (!matchesFreelanceQuery(text)) continue;
      if (
        !looksFreelanceOrProject(text) &&
        !/\b(automation|chatbot|crm|whatsapp|supabase|mvp)\b/i.test(text)
      ) {
        continue;
      }
      const url =
        (item.url as string) || `https://remoteok.com/remote-jobs/${item.id}`;
      pushUnique(rows, seen, {
        source: "fl-remoteok",
        external_id: String(item.id),
        title,
        company,
        location,
        url,
        description,
        posted_at: item.epoch
          ? new Date(Number(item.epoch) * 1000).toISOString()
          : new Date().toISOString(),
        post_kind: "freelance",
        channel: "remoteok",
        is_social: false,
        is_remote: true,
        budget: extractBudget(description),
        contact_url: url,
        apply_email: extractEmail(description),
      });
    }
  } catch {
    // optional network source
  }
  return rows;
}

async function collectRemotive(): Promise<CollectedFreelance[]> {
  const rows: CollectedFreelance[] = [];
  const seen = new Set<string>();

  for (const q of FREELANCE_REMOTIVE_SEARCHES) {
    try {
      const endpoint = `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(q)}&limit=40`;
      const res = await fetch(endpoint, {
        headers: { "User-Agent": UA },
        next: { revalidate: 0 },
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        jobs?: Array<Record<string, unknown>>;
      };
      for (const item of data.jobs || []) {
        const description = stripHtml(String(item.description || "")).slice(
          0,
          4000,
        );
        const title = String(item.title || "Role");
        const jobType = String(item.job_type || "");
        const company = String(item.company_name || "") || null;
        const location =
          String(item.candidate_required_location || "") || "Remote";
        const url = String(item.url || "");
        if (!url) continue;
        const text = `${title} ${jobType} ${description}`;
        if (!matchesFreelanceQuery(text)) continue;
        // Prefer freelance/contract; allow project-like automation posts
        if (
          !looksFreelanceOrProject(text, jobType) &&
          jobType.toLowerCase() === "full_time" &&
          !/\b(automation|chatbot|crm|whatsapp|freelance)\b/i.test(text)
        ) {
          continue;
        }
        pushUnique(rows, seen, {
          source: "fl-remotive",
          external_id: String(item.id || url),
          title,
          company,
          location,
          url,
          description,
          posted_at: item.publication_date
            ? String(item.publication_date)
            : new Date().toISOString(),
          post_kind: "freelance",
          channel: "remotive",
          is_social: false,
          is_remote: true,
          budget: extractBudget(description),
          contact_url: url,
          apply_email: extractEmail(description),
        });
      }
    } catch {
      // optional
    }
  }
  return rows;
}

async function collectArbeitnow(): Promise<CollectedFreelance[]> {
  const rows: CollectedFreelance[] = [];
  const seen = new Set<string>();
  try {
    const res = await fetch("https://www.arbeitnow.com/api/job-board-api", {
      headers: { "User-Agent": UA },
      next: { revalidate: 0 },
    });
    if (!res.ok) return rows;
    const data = (await res.json()) as {
      data?: Array<Record<string, unknown>>;
    };
    for (const item of data.data || []) {
      const description = stripHtml(String(item.description || "")).slice(
        0,
        4000,
      );
      const title = String(item.title || "");
      const jobTypes = Array.isArray(item.job_types)
        ? item.job_types.map(String).join(" ")
        : "";
      const tags = Array.isArray(item.tags)
        ? item.tags.map(String).join(" ")
        : "";
      const text = `${title} ${jobTypes} ${tags} ${description}`;
      if (!matchesFreelanceQuery(text) && !looksFreelanceOrProject(text, jobTypes)) {
        continue;
      }
      if (!matchesFreelanceQuery(text)) continue;
      const url = String(item.url || "");
      if (!url) continue;
      const created = item.created_at
        ? new Date(Number(item.created_at) * 1000).toISOString()
        : new Date().toISOString();
      pushUnique(rows, seen, {
        source: "fl-arbeitnow",
        external_id: String(item.slug || url),
        title,
        company: String(item.company_name || "") || null,
        location: String(item.location || "") || (item.remote ? "Remote" : null),
        url,
        description,
        posted_at: created,
        post_kind: "freelance",
        channel: "arbeitnow",
        is_social: false,
        is_remote: Boolean(item.remote),
        budget: extractBudget(description),
        contact_url: url,
        apply_email: extractEmail(description),
      });
    }
  } catch {
    // optional
  }
  return rows;
}

export type CollectStats = {
  remoteok: number;
  remotive: number;
  arbeitnow: number;
  total: number;
};

export async function collectFreelanceOpportunities(): Promise<{
  rows: CollectedFreelance[];
  stats: CollectStats;
}> {
  const [remoteok, remotive, arbeitnow] = await Promise.all([
    collectRemoteOk(),
    collectRemotive(),
    collectArbeitnow(),
  ]);

  const seen = new Set<string>();
  const rows: CollectedFreelance[] = [];
  for (const row of [...remoteok, ...remotive, ...arbeitnow]) {
    const key = `${row.source}:${row.external_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(row);
  }

  return {
    rows,
    stats: {
      remoteok: remoteok.length,
      remotive: remotive.length,
      arbeitnow: arbeitnow.length,
      total: rows.length,
    },
  };
}
