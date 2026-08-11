/**
 * Search queries for freelance / project opportunity discovery.
 * Kept separate from employee job CV search queries.
 */

export const FREELANCE_QUERIES_EN = [
  "AI automation freelancer",
  "AI automation project",
  "business automation freelancer",
  "AI chatbot developer",
  "customer service automation",
  "WhatsApp automation developer",
  "CRM automation",
  "workflow automation freelancer",
  "Supabase developer freelance",
  "SaaS MVP developer",
  "internal tools developer",
  "booking system developer",
  "AI implementation consultant",
] as const;

export const FREELANCE_QUERIES_HE = [
  "פרילנסר AI",
  "מחפש מפתח AI",
  "מחפש מפתח אוטומציות",
  "פרויקט אוטומציה",
  "אוטומציה לעסק",
  "מחפש מפתח מערכת",
  "פיתוח מערכת לעסק",
  "בניית מערכת ניהול",
  "בניית CRM",
  "מערכת תורים",
  "אוטומציה לוואטסאפ",
  "בניית צ׳אטבוט",
  "הטמעת AI",
  "ייעוץ AI לעסקים",
] as const;

export const FREELANCE_QUERIES = [
  ...FREELANCE_QUERIES_EN,
  ...FREELANCE_QUERIES_HE,
] as const;

/** Remotive API search strings (limited to avoid rate pressure). */
export const FREELANCE_REMOTIVE_SEARCHES = [
  "AI automation",
  "chatbot freelance",
  "CRM automation",
  "workflow automation",
  "WhatsApp",
  "Supabase freelance",
  "SaaS MVP",
  "business automation",
] as const;
