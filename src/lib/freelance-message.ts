/**
 * Build a short outreach draft — never auto-sent.
 * Does not invent experience or past projects.
 */

import type { BuyerIntent } from "@/lib/freelance-score";

export function prepareFreelanceMessage(input: {
  title?: string | null;
  whatClientNeeds?: string | null;
  company?: string | null;
  lang?: "he" | "en";
}): string {
  const need =
    (input.whatClientNeeds || "").trim() ||
    (input.title || "").trim() ||
    "the project";
  const he =
    input.lang === "he" ||
    /[\u0590-\u05FF]/.test(`${input.title || ""} ${input.whatClientNeeds || ""}`);

  if (he) {
    return [
      `שלום${input.company ? ` ${input.company}` : ""},`,
      "",
      `ראיתי שאתם מחפשים עזרה ב־${need}.`,
      "אני בונה אוטומציות AI ומערכות תפעול לעסקים (צ׳אטבוטים, וואטסאפ, CRM וזרימות עבודה).",
      "אשמח לשיחה קצרה כדי להבין את הצורך ולבדוק אם זה מתאים.",
    ].join("\n");
  }

  return [
    `Hi${input.company ? ` ${input.company}` : ""},`,
    "",
    `I saw you're looking for help with ${need}.`,
    "I build AI automation and business operations systems (chatbots, WhatsApp flows, CRM, workflows).",
    "Happy to hop on a short call to understand the need and see if it's a fit.",
  ].join("\n");
}

export function intentLabel(intent: BuyerIntent): string {
  switch (intent) {
    case "very_high":
      return "VERY HIGH";
    case "high":
      return "HIGH";
    case "medium":
      return "MEDIUM";
    default:
      return "LOW";
  }
}
