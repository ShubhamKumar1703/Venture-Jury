import { ReasoningError, reason } from "@/lib/reasoner";
import type {
  ChairVerdict,
  CommitteeStatement,
  Confidence,
  CoverageItem,
  DecisionTrace,
  EvidenceItem,
  ResearchResult,
  SpecialistReview,
  StatementType,
  TraceOutcome,
  Verdict,
} from "@/lib/types";

const ROLE_INSTRUCTIONS = {
  "Market Analyst": "Assess market structure, demand signals, category dynamics, and competition. Do not claim market size without direct evidence.",
  "Customer Voice Analyst": "Assess recurring public customer pain, alternatives, objections, and language. Treat individual posts as anecdotal, never representative proof.",
  "Business Analyst": "Assess monetization, go-to-market, public traction claims, and commercial dependencies. Identify missing commercial proof.",
  "Risk Partner": "Attack weak evidence, stale sources, execution constraints, competition, and unproven assumptions. Prefer a candid limitation to a polished claim.",
} as const;

type SpecialistRole = keyof typeof ROLE_INSTRUCTIONS;
const ROLES = Object.keys(ROLE_INSTRUCTIONS) as SpecialistRole[];

export interface CommitteeProgress {
  onReviewComplete?: (review: SpecialistReview) => void;
  onTraceComplete?: (trace: DecisionTrace) => void;
  onTraceUnavailable?: () => void;
  onChairStart?: () => void;
}

function dossier(research: ResearchResult): string {
  return JSON.stringify({
    entity: research.entityLabel,
    evidenceStatus: research.status,
    evidence: research.evidence.slice(0, 6).map(({ id, title, sourceType, strength, groundedClaim }) => ({
      id,
      title,
      sourceType,
      strength,
      groundedClaim: groundedClaim.slice(0, 180),
    })),
  });
}

function text(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function stringList(value: unknown, limit = 4): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, limit);
}

function statement(value: unknown, allowedIds: Set<string>, fallback: string): CommitteeStatement {
  const raw = (value ?? {}) as Record<string, unknown>;
  const candidateType = raw.type;
  const type: StatementType = candidateType === "evidence" || candidateType === "inference" || candidateType === "assumption"
    ? candidateType
    : "assumption";
  const evidenceIds = stringList(raw.evidenceIds).filter((id) => allowedIds.has(id));
  const content = text(raw.text, fallback);

  if (type !== "assumption" && evidenceIds.length === 0) {
    return { text: `Assumption: ${content}`, type: "assumption", evidenceIds: [] };
  }
  return { text: content, type, evidenceIds };
}

function normalizeReview(raw: Record<string, unknown>, role: SpecialistRole, allowedIds: Set<string>): SpecialistReview {
  const points = Array.isArray(raw.supportingPoints) ? raw.supportingPoints : [];
  return {
    role,
    position: statement(raw.position, allowedIds, "Public evidence is insufficient for a reliable position."),
    supportingPoints: points.slice(0, 3).map((item) => statement(item, allowedIds, "No validated supporting point was returned.")),
    openQuestions: stringList(raw.openQuestions),
  };
}

function coverage(research: ResearchResult): CoverageItem[] {
  const sourceTypes = research.evidence.map((item) => item.sourceType);
  const combined = research.evidence.map((item) => `${item.title} ${item.groundedClaim}`.toLowerCase()).join(" ");
  const hasOfficial = sourceTypes.includes("Official");
  const hasCustomerVoice = sourceTypes.includes("Customer voice") || sourceTypes.includes("Review");
  const hasIndependent = sourceTypes.includes("News") || sourceTypes.includes("Market research");
  const hasFinancial = /(revenue|funding|arr|profit|financial|valuation)/.test(combined);
  const hasLegal = /(regulat|compliance|legal|law|privacy|license)/.test(combined);

  return [
    { area: "Market", status: hasIndependent ? "Covered" : research.evidence.length ? "Limited" : "Missing", rationale: hasIndependent ? "Independent market or news context was retrieved." : "No dedicated independent market source was retrieved." },
    { area: "Customer voice", status: hasCustomerVoice ? "Covered" : "Missing", rationale: hasCustomerVoice ? "Public review or community signals were retrieved." : "No attributable customer-voice source was retrieved." },
    { area: "Business", status: hasOfficial ? "Covered" : research.evidence.length ? "Limited" : "Missing", rationale: hasOfficial ? "A primary company source was retrieved." : "No primary company source was retrieved." },
    { area: "Competition", status: hasIndependent && research.evidence.length >= 3 ? "Covered" : research.evidence.length ? "Limited" : "Missing", rationale: research.evidence.length >= 3 ? "Multiple sources allow a preliminary competitive read." : "Evidence is too thin for a competitive assessment." },
    { area: "Financial", status: hasFinancial ? "Limited" : "Missing", rationale: hasFinancial ? "Public financial language was retrieved but requires verification." : "No public financial evidence was retrieved." },
    { area: "Legal / regulatory", status: hasLegal ? "Limited" : "Missing", rationale: hasLegal ? "Potential legal or regulatory context was retrieved." : "No targeted legal or regulatory evidence was retrieved." },
  ];
}

function insufficientCustomerDiscussion(): SpecialistReview {
  return {
    role: "Customer Voice Analyst",
    position: { text: "Insufficient customer discussion.", type: "assumption", evidenceIds: [] },
    supportingPoints: [],
    openQuestions: ["What attributable customer discussions or reviews support the problem statement?"],
  };
}

async function specialistReview(role: SpecialistRole, research: ResearchResult, allowedIds: Set<string>): Promise<SpecialistReview> {
  if (role === "Customer Voice Analyst" && research.customerVoiceStatus === "Insufficient") return insufficientCustomerDiscussion();
  const prompt = [
    `You are the ${role} in Venture Jury. ${ROLE_INSTRUCTIONS[role]}`,
    "Use only the supplied evidence dossier. Do not use outside knowledge or invent citations.",
    "Every statement must have type evidence, inference, or assumption. Evidence and inference require one or more valid evidence IDs; assumptions require none.",
    "Return JSON only: { position: { text, type, evidenceIds }, supportingPoints: [{ text, type, evidenceIds }], openQuestions: [string] }.",
    `Evidence dossier: ${dossier(research)}`,
  ].join("\n\n");
  return normalizeReview(await reason(prompt, 420), role, allowedIds);
}

async function crossExamine(research: ResearchResult, reviews: SpecialistReview[], allowedIds: Set<string>): Promise<DecisionTrace> {
  const prompt = [
    "You coordinate a Venture Jury cross-examination. Select one material, evidence-backed market or business claim and have the Risk Partner challenge it.",
    "The response must either cite stronger evidence, narrow the claim, concede, or request research. Do not invent evidence or dialogue.",
    "Return JSON only: { claim, claimant, challenge, challenger, response, responder, evidenceReview, outcome, verdictEffect }.",
    "claim, challenge, and response each have { text, type, evidenceIds }. outcome is Accepted, Modified, Rejected, or Unresolved. verdictEffect is Strengthens, Weakens, or Unchanged.",
    `Evidence dossier: ${dossier(research)}`,
    `Specialist reviews: ${JSON.stringify(reviews)}`,
  ].join("\n\n");
  const raw = await reason(prompt, 380);
  const outcomes: TraceOutcome[] = ["Accepted", "Modified", "Rejected", "Unresolved"];
  const effects: DecisionTrace["verdictEffect"][] = ["Strengthens", "Weakens", "Unchanged"];
  return {
    claim: statement(raw.claim, allowedIds, "No material claim could be validated."),
    claimant: text(raw.claimant, "Market Analyst"),
    challenge: statement(raw.challenge, allowedIds, "Assumption: The evidence set is incomplete."),
    challenger: text(raw.challenger, "Risk Partner"),
    response: statement(raw.response, allowedIds, "Assumption: More research is required."),
    responder: text(raw.responder, "Market Analyst"),
    evidenceReview: text(raw.evidenceReview, "The available evidence could not settle this issue."),
    outcome: outcomes.includes(raw.outcome as TraceOutcome) ? raw.outcome as TraceOutcome : "Unresolved",
    verdictEffect: effects.includes(raw.verdictEffect as DecisionTrace["verdictEffect"]) ? raw.verdictEffect as DecisionTrace["verdictEffect"] : "Unchanged",
  };
}

async function chairVerdict(
  research: ResearchResult,
  reviews: SpecialistReview[],
  trace: DecisionTrace | null,
  evidenceCoverage: CoverageItem[],
  allowedIds: Set<string>,
): Promise<ChairVerdict> {
  const prompt = [
    "You are the Committee Chair for Venture Jury. Summarize an evidence-bound investment-committee discussion.",
    "Use only the dossier, specialist reviews, trace, and coverage below. Do not introduce facts. Preserve meaningful dissent and choose Insufficient evidence whenever the public record is too thin.",
    "Return JSON only: { verdict, confidence, confidenceRationale, rationale: [{ text, type, evidenceIds }], dissent, nextQuestions }.",
    "verdict must be Invest, Watch, Pass, or Insufficient evidence. confidence must be High, Medium, Low, or Unavailable.",
    `Evidence dossier: ${dossier(research)}`,
    `Reviews: ${JSON.stringify(reviews)}`,
    `Decision trace: ${JSON.stringify(trace)}`,
    `Evidence coverage: ${JSON.stringify(evidenceCoverage)}`,
  ].join("\n\n");
  const raw = await reason(prompt, 460);
  const verdicts: Verdict[] = ["Invest", "Watch", "Pass", "Insufficient evidence"];
  const confidences: Confidence[] = ["High", "Medium", "Low", "Unavailable"];
  const rationale = Array.isArray(raw.rationale) ? raw.rationale : [];
  const verdict = verdicts.includes(raw.verdict as Verdict) ? raw.verdict as Verdict : "Insufficient evidence";
  const requestedConfidence = confidences.includes(raw.confidence as Confidence) ? raw.confidence as Confidence : "Low";
  const confidence = verdict === "Insufficient evidence" && requestedConfidence === "High" ? "Low" : requestedConfidence;
  return {
    verdict,
    confidence,
    confidenceRationale: text(raw.confidenceRationale, "Confidence is limited by the available public evidence."),
    rationale: rationale.slice(0, 3).map((item) => statement(item, allowedIds, "No validated rationale was returned.")),
    dissent: text(raw.dissent, "No further dissent was recorded."),
    nextQuestions: stringList(raw.nextQuestions, 4),
  };
}

async function retryOnce<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof ReasoningError && (error.status === 429 || (error.status !== undefined && error.status < 500))) throw error;
    return operation();
  }
}

function committeeFallback(detail: string): ChairVerdict {
  return {
    verdict: "Insufficient evidence",
    confidence: "Low",
    confidenceRationale: "The evidence dossier was retrieved, but the Chair could not complete a reliable synthesis.",
    rationale: [],
    dissent: "Committee synthesis unavailable: " + detail,
    nextQuestions: ["Retry the committee once the reasoning provider is available.", "Review the live evidence dossier directly."],
  };
}

export async function runCommittee(research: ResearchResult, progress?: CommitteeProgress) {
  const allowedIds = new Set(research.evidence.map((item) => item.id));
  const settledReviews: PromiseSettledResult<SpecialistReview>[] = [];
  for (const role of ROLES) {
    try {
      const review = await retryOnce(() => specialistReview(role, research, allowedIds));
      settledReviews.push({ status: "fulfilled", value: review });
      progress?.onReviewComplete?.(review);
    } catch (reasoningError) {
      settledReviews.push({ status: "rejected", reason: reasoningError });
    }
  }
  const reviews = settledReviews.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
  const warnings = settledReviews.flatMap((result, index) => {
    if (result.status === "fulfilled") return [];
    const retryDetail = result.reason instanceof ReasoningError && result.reason.status === 429
      ? ` It was rate-limited and was not immediately retried${result.reason.retryAfterSeconds ? `; retry after about ${result.reason.retryAfterSeconds}s` : ""}.`
      : "";
    return [`${ROLES[index]} could not complete its review.${retryDetail}`];
  });
  const evidenceCoverage = coverage(research);
  let trace: DecisionTrace | null = null;
  if (reviews.length >= 2) {
    try {
      trace = await retryOnce(() => crossExamine(research, reviews, allowedIds));
      progress?.onTraceComplete?.(trace);
    } catch (error) {
      progress?.onTraceUnavailable?.();
      const retryDetail = error instanceof ReasoningError && error.status === 429
        ? " The provider was rate-limited and was not immediately retried."
        : "";
      warnings.push(`Cross-examination was unavailable; the Chair will disclose the missing debate stage.${retryDetail}`);
    }
  } else {
    progress?.onTraceUnavailable?.();
    warnings.push("Too few specialist reviews completed to conduct a valid cross-examination.");
  }

  try {
    progress?.onChairStart?.();
    const chair = await retryOnce(() => chairVerdict(research, reviews, trace, evidenceCoverage, allowedIds));
    return { reviews, trace, coverage: evidenceCoverage, chair, warnings };
  } catch (error) {
    const retryDetail = error instanceof ReasoningError && error.status === 429
      ? " The provider was rate-limited and was not immediately retried."
      : "";
    warnings.push(`The Chair could not complete a model synthesis.${retryDetail}`);
    return { reviews, trace, coverage: evidenceCoverage, chair: committeeFallback("The reasoning provider returned an invalid or unavailable response."), warnings };
  }
}

export function unavailableVerdict(research: ResearchResult, detail: string): ChairVerdict {
  return {
    verdict: "Insufficient evidence",
    confidence: "Unavailable",
    confidenceRationale: detail,
    rationale: [{ text: `Assumption: ${detail}`, type: "assumption", evidenceIds: [] }],
    dissent: "The committee was not convened because live public research was unavailable.",
    nextQuestions: ["Provide a public company website or a more specific market description.", "Retry once live research is available."],
  };
}
