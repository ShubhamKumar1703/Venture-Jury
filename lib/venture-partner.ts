import { reason } from "@/lib/reasoner";
import type { ExpertStatement, FirstPrinciplesAssessment, StartupInput } from "@/lib/types";

const POTENTIAL = ["High", "Medium", "Low", "Unclear"] as const;

function statements(value: unknown, type: ExpertStatement["type"]): ExpertStatement[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, 3).map((text) => ({ text: text.trim(), type }))
    : [];
}

export function normalizeFirstPrinciplesAssessment(raw: Record<string, unknown>): FirstPrinciplesAssessment {
  const potential = POTENTIAL.includes(raw.potential as (typeof POTENTIAL)[number]) ? raw.potential as FirstPrinciplesAssessment["potential"] : "Unclear";
  return {
    potential,
    rationale: typeof raw.rationale === "string" && raw.rationale.trim() ? raw.rationale.trim() : "The Venture Partner could not form a reliable first-principles assessment.",
    inferences: statements(raw.inferences, "inference"),
    risks: statements(raw.risks, "risk"),
    recommendations: statements(raw.recommendations, "recommendation"),
    limitation: typeof raw.limitation === "string" && raw.limitation.trim() ? raw.limitation.trim() : "This is a hypothetical expert assessment, not evidence of startup traction or demand.",
  };
}

export async function assessFirstPrinciples(input: StartupInput): Promise<FirstPrinciplesAssessment> {
  const prompt = [
    "You are Venture Jury's Venture Partner, evaluating an early-stage startup idea from first principles.",
    "This is a hypothetical expert assessment, separate from the evidence-based diligence record. Do not claim facts about the submitted startup, traction, customers, revenue, funding, pricing, or product-market fit. Do not cite public evidence. Frame every point as a first-principles inference, risk, or recommendation.",
    "Assess problem attractiveness, likely buyer, technical plausibility, and execution risks only to the extent the submitted concept supports hypothetical reasoning.",
    "Return JSON only: { potential: High|Medium|Low|Unclear, rationale: string, inferences: [string], risks: [string], recommendations: [string], limitation: string }.",
    `Startup or concept: ${input.startup}`,
    input.context ? `Founder-provided context: ${input.context}` : "",
  ].filter(Boolean).join("\n\n");
  return normalizeFirstPrinciplesAssessment(await reason(prompt, 360));
}
