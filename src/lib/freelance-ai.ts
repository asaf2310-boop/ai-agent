/**
 * LLM evaluation for Top-N freelance opportunities only.
 * Provider chain: Groq → Gemini → OpenAI (same as recruiter/tailor).
 */

import { createHash } from "crypto";
import type { BuyerIntent } from "@/lib/freelance-score";

export const FREELANCE_AI_TOP_N = 15;

export type FreelanceAiEval = {
  score: number;
  buyerIntent: BuyerIntent;
  whatClientNeeds: string;
  whyIAmFit: string;
  potentialSolution: string;
  missingInformation: string[];
  recommendedAction: "apply" | "message" | "email" | "manual";
  usedAi: boolean;
  provider: "groq" | "gemini" | "openai" | "none";
};

export function freelanceDescriptionHash(input: {
  description?: string | null;
  source?: string | null;
}): string {
  const raw = `${input.source || ""}\n${input.description || ""}`;
  return createHash("sha256").update(raw).digest("hex").slice(0, 24);
}

export function freelanceAiCacheKey(
  profileVersion: string,
  input: { description?: string | null; source?: string | null },
): string {
  return `fl:${profileVersion}:${freelanceDescriptionHash(input)}`;
}

const SYSTEM_PROMPT = `You evaluate freelance / project opportunities for a solo operator who builds AI automation, business automation, chatbots, WhatsApp automation, CRM/workflow systems, booking systems, dashboards, Supabase apps, SaaS MVPs, and offers customer-service / call-center consulting.
Do NOT invent experience. Be concise.
Return JSON only:
{"score":0-100,"buyerIntent":"low|medium|high|very_high","whatClientNeeds":"","whyIAmFit":"","potentialSolution":"","missingInformation":[],"recommendedAction":"apply|message|email|manual"}`;

function parseEval(raw: string): FreelanceAiEval | null {
  try {
    const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const j = JSON.parse(cleaned) as Partial<FreelanceAiEval>;
    const score = Number(j.score);
    if (!Number.isFinite(score)) return null;
    const intent = j.buyerIntent;
    const buyerIntent: BuyerIntent =
      intent === "low" ||
      intent === "medium" ||
      intent === "high" ||
      intent === "very_high"
        ? intent
        : score >= 85
          ? "very_high"
          : score >= 70
            ? "high"
            : score >= 45
              ? "medium"
              : "low";
    const action = j.recommendedAction;
    const recommendedAction =
      action === "apply" ||
      action === "message" ||
      action === "email" ||
      action === "manual"
        ? action
        : "message";
    return {
      score: Math.max(0, Math.min(100, score)),
      buyerIntent,
      whatClientNeeds: String(j.whatClientNeeds || "").slice(0, 280),
      whyIAmFit: String(j.whyIAmFit || "").slice(0, 280),
      potentialSolution: String(j.potentialSolution || "").slice(0, 280),
      missingInformation: Array.isArray(j.missingInformation)
        ? j.missingInformation.map(String).slice(0, 6)
        : [],
      recommendedAction,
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
}): Promise<FreelanceAiEval | null> {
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
}): Promise<FreelanceAiEval | null> {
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

export async function evaluateFreelanceWithAi(input: {
  title: string;
  company?: string | null;
  description?: string | null;
  source?: string | null;
  rulesScore: number;
  rulesIntent: BuyerIntent;
  whatClientNeeds: string;
  whyFit: string;
  profileVersion: string;
}): Promise<FreelanceAiEval> {
  const userPrompt = JSON.stringify({
    title: input.title,
    company: input.company,
    source: input.source,
    rulesScore: input.rulesScore,
    rulesIntent: input.rulesIntent,
    rulesNeed: input.whatClientNeeds,
    rulesFit: input.whyFit,
    description: (input.description || "").slice(0, 3500),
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
      if (parsed) return { ...parsed, provider: "groq" };
    }

    const geminiKey =
      process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    if (geminiKey) {
      const parsed = await callGeminiJson({
        apiKey: geminiKey,
        model: process.env.GEMINI_MODEL || "gemini-2.0-flash",
        userPrompt,
      });
      if (parsed) return { ...parsed, provider: "gemini" };
    }

    const openaiKey = process.env.OPENAI_API_KEY;
    if (openaiKey) {
      const parsed = await callChatJson({
        url: "https://api.openai.com/v1/chat/completions",
        apiKey: openaiKey,
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        userPrompt,
      });
      if (parsed) return { ...parsed, provider: "openai" };
    }
  } catch {
    // fall through
  }

  return {
    score: input.rulesScore,
    buyerIntent: input.rulesIntent,
    whatClientNeeds: input.whatClientNeeds,
    whyIAmFit: input.whyFit,
    potentialSolution: "",
    missingInformation: [],
    recommendedAction: "manual",
    usedAi: false,
    provider: "none",
  };
}

export function blendFreelanceScore(
  rulesScore: number,
  aiScore: number | null | undefined,
): number {
  if (aiScore == null || Number.isNaN(aiScore)) {
    return Math.max(0, Math.min(100, Math.round(rulesScore)));
  }
  const a = Math.max(0, Math.min(100, aiScore));
  return Math.round(rulesScore * 0.55 + a * 0.45);
}

export function serializeFreelanceAiMeta(evalResult: FreelanceAiEval): string {
  return JSON.stringify({
    kind: "freelance_ai",
    score: evalResult.score,
    buyerIntent: evalResult.buyerIntent,
    whatClientNeeds: evalResult.whatClientNeeds,
    whyIAmFit: evalResult.whyIAmFit,
    potentialSolution: evalResult.potentialSolution,
    missingInformation: evalResult.missingInformation,
    recommendedAction: evalResult.recommendedAction,
    provider: evalResult.provider,
  });
}

export function parseFreelanceAiMeta(
  raw: string | null | undefined,
): Partial<FreelanceAiEval> | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as Partial<FreelanceAiEval> & { kind?: string };
    if (j.kind && j.kind !== "freelance_ai") return null;
    return j;
  } catch {
    return null;
  }
}
