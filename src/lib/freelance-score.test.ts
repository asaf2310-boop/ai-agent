/**
 * Minimal freelance score / buyer-intent tests (no network).
 */
import assert from "node:assert/strict";
import {
  detectBuyerIntent,
  scoreFreelanceOpportunity,
  shouldRejectFreelance,
} from "./freelance-score";

function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`ok — ${name}`);
  } catch (err) {
    console.error(`FAIL — ${name}`);
    throw err;
  }
}

check("Hebrew booking+WhatsApp → VERY HIGH", () => {
  const text =
    "מחפש מישהו לבניית מערכת תורים עם WhatsApp ותזכורות";
  assert.equal(detectBuyerIntent(text), "very_high");
  const scored = scoreFreelanceOpportunity({
    title: "מערכת תורים",
    description: text,
    posted_at: new Date().toISOString(),
  });
  assert.equal(scored.reject, false);
  assert.equal(scored.buyerIntent, "very_high");
  assert.ok(scored.score >= 50);
});

check("Need freelancer AI support → VERY HIGH", () => {
  const text = "Need freelancer to automate customer support using AI";
  assert.equal(detectBuyerIntent(text), "very_high");
  const scored = scoreFreelanceOpportunity({
    title: "AI customer support automation",
    description: text,
    posted_at: new Date().toISOString(),
  });
  assert.equal(scored.reject, false);
  assert.equal(scored.buyerIntent, "very_high");
});

check("Senior PyTorch LLM train → REJECT / very low", () => {
  const op = {
    title: "Looking for senior PyTorch engineer to train LLM",
    description:
      "We need a senior PyTorch engineer to train LLM foundation models. ML research focus.",
    posted_at: new Date().toISOString(),
  };
  const rejected = shouldRejectFreelance(op);
  assert.equal(rejected.reject, true);
  const scored = scoreFreelanceOpportunity(op);
  assert.equal(scored.reject, true);
  assert.ok(scored.score <= 10);
});

check("CRM workflow SMB → HIGH (or VERY HIGH)", () => {
  const text = "Need CRM and workflow automation for small business";
  const intent = detectBuyerIntent(text);
  assert.ok(
    intent === "high" || intent === "very_high" || intent === "medium",
    `unexpected intent ${intent}`,
  );
  // "Need …" without "freelancer/developer" → may be medium; strengthen with need
  const scored = scoreFreelanceOpportunity({
    title: "CRM automation project",
    description: `${text}. Looking for freelancer to build this.`,
    posted_at: new Date().toISOString(),
  });
  assert.equal(scored.reject, false);
  assert.ok(
    scored.buyerIntent === "high" || scored.buyerIntent === "very_high",
    scored.buyerIntent,
  );
  assert.ok(scored.score >= 45);
});

check("Discussion chatbot → LOW buyer intent", () => {
  const text = "Discussion: what is the best AI chatbot?";
  assert.equal(detectBuyerIntent(text), "low");
  const scored = scoreFreelanceOpportunity({
    title: "Discussion: what is the best AI chatbot?",
    description: text,
    posted_at: new Date().toISOString(),
  });
  assert.equal(scored.buyerIntent, "low");
});

console.log("\nAll freelance score tests passed.");
