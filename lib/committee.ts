import { baselineEvidenceIntelligence, buildEvidenceIntelligence, evidenceCoverage } from "@/lib/evidence-intelligence";
import { chairPacket, crossExaminationPacket, specialistPacket, type SpecialistRole } from "@/lib/committee-context";
import { ReasoningError, reason } from "@/lib/reasoner";
import type {
  ChairVerdict,
  CommitteeConsensus,
  CommitteeStatement,
  Confidence,
  CoverageItem,
  DecisionTrace,
  EvidenceIntelligence,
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

const ROLES = Object.keys(ROLE_INSTRUCTIONS) as SpecialistRole[];
const STANCES = ["Supportive", "Cautious", "Critical", "Undetermined"] as const;

export interface CommitteeProgress {
  onIntelligenceReady?: (intelligence: EvidenceIntelligence) => void;
  onReviewComplete?: (review: SpecialistReview) => void;
  onTraceComplete?: (trace: DecisionTrace) => void;
  onTraceUnavailable?: () => void;
  onChairStart?: () => void;
}

function text(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function stringList(value: unknown, limit = 4): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, limit) : [];
}

function statement(value: unknown, allowedIds: Set<string>, fallback: string): CommitteeStatement {
  const raw = (value ?? {}) as Record<string, unknown>;
  const candidateType = raw.type;
  const type: StatementType = candidateType === "evidence" || candidateType === "inference" || candidateType === "assumption"
    ? candidateType
    : "assumption";
  const evidenceIds = stringList(raw.evidenceIds).filter((id) => allowedIds.has(id));
  const content = text(raw.text, fallback);
  if (type === "assumption") return { text: content, type, evidenceIds: [] };
  return evidenceIds.length === 0
    ? { text: `Assumption: ${content}`, type: "assumption", evidenceIds: [] }
    : { text: content, type, evidenceIds };
}

function normalizeReview(raw: Record<string, unknown>, role: SpecialistRole, allowedIds: Set<string>): SpecialistReview {
  const points = Array.isArray(raw.supportingPoints) ? raw.supportingPoints : [];
  const stance = STANCES.includes(raw.stance as (typeof STANCES)[number]) ? raw.stance as SpecialistReview["stance"] : "Undetermined";
  return {
    role,
    stance,
    position: statement(raw.position, allowedIds, "Public evidence is insufficient for a reliable position."),
    supportingPoints: points.slice(0, 3).map((item) => statement(item, allowedIds, "No validated supporting point was returned.")),
    openQuestions: stringList(raw.openQuestions),
  };
}

function insufficientCustomerDiscussion(): SpecialistReview {
  return {
    role: "Customer Voice Analyst",
    stance: "Undetermined",
    position: { text: "Insufficient customer discussion.", type: "assumption", evidenceIds: [] },
    supportingPoints: [],
    openQuestions: ["What attributable customer discussions or reviews support the problem statement?"],
  };
}

function insufficientEvidenceReview(role: SpecialistRole): SpecialistReview {
  const responsibility = ROLE_INSTRUCTIONS[role].split(". ")[0].toLowerCase();
  return {
    role,
    stance: "Undetermined",
    position: { text: `No evidence-backed claim was verified for ${responsibility}.`, type: "assumption", evidenceIds: [] },
    supportingPoints: [],
    openQuestions: ["Which attributable sources directly answer this specialist's research questions?"],
  };
}

async function specialistReview(role: SpecialistRole, research: ResearchResult, intelligence: EvidenceIntelligence, allowedIds: Set<string>): Promise<SpecialistReview> {
  if (role === "Customer Voice Analyst" && research.customerVoiceStatus === "Insufficient") return insufficientCustomerDiscussion();
  if (intelligence.claims.length === 0) return insufficientEvidenceReview(role);
  const prompt = [
    `You are the ${role} in Venture Jury. ${ROLE_INSTRUCTIONS[role]}`,
    "Use only the supplied role-specific evidence packet and verified claim map. Weight corroborated, high-confidence, diverse, and recent evidence more heavily. Discount single-source, anecdotal, conflicted, and assumption-based claims. Category evidence may support market or problem existence; technical evidence may support feasibility; customer evidence may support pain. None of those may establish startup traction, product-market fit, customers, revenue, funding, or pricing without Company-level evidence.",
    "If the packet lacks evidence for your responsibility, return an Undetermined stance and explicitly state that evidence is insufficient rather than generalizing from unrelated evidence.",
    "Do not use outside knowledge or invent citations. Every evidence or inference statement requires valid evidence IDs; assumptions require none.",
    "Return JSON only: { stance: Supportive|Cautious|Critical|Undetermined, position: { text, type, evidenceIds }, supportingPoints: [{ text, type, evidenceIds }], openQuestions: [string] }.",
    `Role-specific evidence packet: ${specialistPacket(role, research, intelligence)}`,
  ].join("\n\n");
  return normalizeReview(await reason(prompt, 350), role, allowedIds);
}

function selectClaimant(reviews: SpecialistReview[]): SpecialistReview | undefined {
  return reviews.find((review) => review.role !== "Risk Partner" && review.position.type !== "assumption" && review.position.evidenceIds.length > 0);
}

function traceEvidenceReview(claim: CommitteeStatement, challenge: CommitteeStatement, response: CommitteeStatement, intelligence: EvidenceIntelligence): Pick<DecisionTrace, "evidenceReview" | "outcome" | "verdictEffect"> {
  const conflict = intelligence.conflicts.some((item) => item.supportingEvidenceIds.some((id) => claim.evidenceIds.includes(id)) && item.contradictingEvidenceIds.some((id) => challenge.evidenceIds.includes(id)));
  const responseAddsEvidence = response.evidenceIds.some((id) => !claim.evidenceIds.includes(id));
  const challengeCitesEvidence = challenge.evidenceIds.length > 0;
  if (conflict && !responseAddsEvidence) return {
    evidenceReview: `The challenge cites evidence that conflicts with the original claim, and the response did not add new attributable support.`,
    outcome: "Accepted",
    verdictEffect: "Weakens",
  };
  if (response.type === "assumption" || response.evidenceIds.length === 0) return {
    evidenceReview: `The response did not provide attributable evidence beyond the challenged claim${challengeCitesEvidence ? "; the challenge remains material" : ""}.`,
    outcome: "Accepted",
    verdictEffect: "Weakens",
  };
  if (challengeCitesEvidence && responseAddsEvidence) return {
    evidenceReview: "Both the challenge and response cite attributable evidence; the original claim remains qualified rather than settled.",
    outcome: "Modified",
    verdictEffect: "Unchanged",
  };
  return {
    evidenceReview: "The challenge did not introduce an attributable contradiction, while the response retained evidence-linked support.",
    outcome: "Modified",
    verdictEffect: "Strengthens",
  };
}

async function crossExamine(research: ResearchResult, intelligence: EvidenceIntelligence, reviews: SpecialistReview[], allowedIds: Set<string>): Promise<DecisionTrace> {
  const claimantReview = selectClaimant(reviews);
  if (!claimantReview) throw new Error("No non-risk specialist position is available for cross-examination.");
  const claim = claimantReview.position;
  const evidencePacket = crossExaminationPacket(research, intelligence, claim.evidenceIds);
  const challengePrompt = [
    "You are the Risk Partner in Venture Jury. Independently challenge the supplied specialist claim using only attributable evidence in the claim evidence packet.",
    "Do not write a response for the claimant. Return JSON only: { challenge: { text, type, evidenceIds } }. Evidence and inference require valid evidence IDs.",
    `Claimant: ${claimantReview.role}`,
    `Claim under challenge: ${JSON.stringify(claim)}`,
    `Claim evidence packet: ${evidencePacket}`,
  ].join("\n\n");
  const riskRaw = await reason(challengePrompt, 180);
  const challenge = statement(riskRaw.challenge, allowedIds, "Assumption: The evidence set is incomplete.");
  const responsePrompt = [
    `You are the ${claimantReview.role} in Venture Jury. Respond only to the Risk Partner's challenge of your existing claim.`,
    "You may cite stronger evidence, narrow the claim, concede, or request more research. Do not invent evidence or write the Risk Partner's perspective.",
    "Return JSON only: { response: { text, type, evidenceIds } }. Evidence and inference require valid evidence IDs.",
    `Your original claim: ${JSON.stringify(claim)}`,
    `Risk Partner challenge: ${JSON.stringify(challenge)}`,
    `Claim evidence packet: ${evidencePacket}`,
  ].join("\n\n");
  const responseRaw = await reason(responsePrompt, 180);
  const response = statement(responseRaw.response, allowedIds, "Assumption: More research is required.");
  return {
    claim,
    claimant: claimantReview.role,
    challenge,
    challenger: "Risk Partner",
    response,
    responder: claimantReview.role,
    ...traceEvidenceReview(claim, challenge, response, intelligence),
  };
}

function consensus(reviews: SpecialistReview[]): CommitteeConsensus {
  const counts = { Supportive: 0, Cautious: 0, Critical: 0, Undetermined: 0 };
  const substantive = reviews.filter((review) => review.position.type !== "assumption" && review.position.evidenceIds.length > 0);
  if (substantive.length === 0) return { agreement: 0, hasSubstantivePositions: false, supportive: 0, cautious: 0, critical: 0, undetermined: reviews.length, primaryTension: "No substantive disagreement was recorded because no verified claims were available." };
  substantive.forEach((review) => { counts[review.stance ?? "Undetermined"] += 1; });
  const total = substantive.length;
  const agreement = Math.round((Math.max(...Object.values(counts)) / total) * 100);
  const primaryTension = counts.Supportive > 0 && counts.Critical > 0
    ? "Supportive and critical specialist positions are both present."
    : counts.Critical > 0 ? "Critical evidence-bound concerns remain material."
      : counts.Cautious > 0 ? "The committee is cautious because material questions remain open."
        : "No material specialist disagreement was recorded.";
  return { agreement, hasSubstantivePositions: true, supportive: counts.Supportive, cautious: counts.Cautious, critical: counts.Critical, undetermined: counts.Undetermined, primaryTension };
}

function capConfidence(value: Confidence, ceiling: Confidence): Confidence {
  const rank: Record<Confidence, number> = { Unavailable: 0, Low: 1, Medium: 2, High: 3 };
  return rank[value] > rank[ceiling] ? ceiling : value;
}

export function evidenceVerdictSummary(research: ResearchResult): { supportedFindings: CommitteeStatement[]; missingEvidence: string[] } {
  const byLevel = (level: string) => research.evidence.filter((item) => item.evidenceLevels?.includes(level as never)).map((item) => item.id);
  const supportedFindings: CommitteeStatement[] = [
    ["Category", "The dossier supports that the relevant market or problem category exists."],
    ["Technical", "The dossier supports that elements of the proposed technical approach are documented in the category."],
    ["Customer", "The dossier contains attributable customer discussion or review evidence."],
    ["Commercial", "The dossier contains attributable commercial evidence in the relevant category."],
    ["Company", "The dossier contains public evidence directly describing the submitted startup."],
  ].flatMap(([level, text]) => {
    const evidenceIds = byLevel(level);
    return evidenceIds.length ? [{ text, type: "evidence" as const, evidenceIds }] : [];
  });
  const hasQuestion = (id: string) => research.evidence.some((item) => item.researchQuestionIds?.includes(id as never));
  const missingEvidence = [
    byLevel("Customer").length === 0 ? "Customer validation" : "",
    !hasQuestion("competition") ? "Competitor comparison" : "",
    byLevel("Commercial").length === 0 ? "Commercial validation and pricing" : "",
    !hasQuestion("regulatory") ? "Regulatory evidence" : "",
    byLevel("Company").length === 0 ? "Company-specific traction, customers, revenue, or funding" : "",
  ].filter(Boolean);
  return { supportedFindings, missingEvidence };
}

async function chairVerdict(
  research: ResearchResult,
  intelligence: EvidenceIntelligence,
  reviews: SpecialistReview[],
  trace: DecisionTrace | null,
  evidenceCoverage: CoverageItem[],
  committeeConsensus: CommitteeConsensus,
  allowedIds: Set<string>,
): Promise<ChairVerdict> {
  const prompt = [
    "You are the Committee Chair for Venture Jury. Issue an evidence-bound investment-committee decision.",
    "Use only the Chair evidence packet below. It contains verified claims, traceable evidence metadata, specialist positions, cross-examination, coverage, and consensus; it intentionally excludes raw source summaries. Do not introduce facts. The evidence quality confidence ceiling is binding.",
    "Explain the decision through evidence strength, specialist consensus, and remaining uncertainty. Preserve meaningful dissent and choose Insufficient evidence whenever the record is too thin.",
    "Return JSON only: { verdict, confidence, confidenceRationale, rationale: [{ text, type, evidenceIds }], supportedFindings: [{ text, type, evidenceIds }], missingEvidence: [string], dissent, nextQuestions, decisionBasis: { evidenceStrength, specialistConsensus, remainingUncertainty } }.",
    `Chair evidence packet: ${chairPacket(research, intelligence, reviews, trace, evidenceCoverage, committeeConsensus)}`,
  ].join("\n\n");
  const raw = await reason(prompt, 400);
  const verdicts: Verdict[] = ["Invest", "Watch", "Pass", "Insufficient evidence"];
  const confidences: Confidence[] = ["High", "Medium", "Low", "Unavailable"];
  const rationale = Array.isArray(raw.rationale) ? raw.rationale : [];
  const verdict = verdicts.includes(raw.verdict as Verdict) ? raw.verdict as Verdict : "Insufficient evidence";
  const requested = confidences.includes(raw.confidence as Confidence) ? raw.confidence as Confidence : "Low";
  const confidence = capConfidence(verdict === "Insufficient evidence" && requested === "High" ? "Low" : requested, intelligence.quality.confidenceCeiling);
  const basis = (raw.decisionBasis ?? {}) as Record<string, unknown>;
  const semantic = evidenceVerdictSummary(research);
  return {
    verdict,
    confidence,
    confidenceRationale: text(raw.confidenceRationale, "Confidence is limited by the available public evidence."),
    rationale: rationale.slice(0, 3).map((item) => statement(item, allowedIds, "No validated rationale was returned.")),
    supportedFindings: Array.isArray(raw.supportedFindings)
      ? raw.supportedFindings.slice(0, 5).map((item) => statement(item, allowedIds, "No validated supported finding was returned."))
      : semantic.supportedFindings,
    missingEvidence: stringList(raw.missingEvidence, 6).length > 0 ? stringList(raw.missingEvidence, 6) : semantic.missingEvidence,
    dissent: text(raw.dissent, "No further dissent was recorded."),
    nextQuestions: stringList(raw.nextQuestions, 4),
    decisionBasis: {
      evidenceStrength: text(basis.evidenceStrength, `${intelligence.quality.evidenceCount} evidence items with a ${intelligence.quality.confidenceCeiling.toLowerCase()} confidence ceiling.`),
      specialistConsensus: text(basis.specialistConsensus, `${committeeConsensus.agreement}% of completed specialist positions share the leading stance.`),
      remainingUncertainty: text(basis.remainingUncertainty, intelligence.conflicts.length > 0 ? "Conflicting evidence remains unresolved." : "Open questions remain in the public record."),
    },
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
    dissent: `Committee synthesis unavailable: ${detail}`,
    nextQuestions: ["Retry the committee once the reasoning provider is available.", "Review the live evidence dossier directly."],
    decisionBasis: { evidenceStrength: "The Chair synthesis was unavailable.", specialistConsensus: "No reliable final consensus could be calculated.", remainingUncertainty: "The decision remains unresolved." },
  };
}

function unverifiedEvidenceVerdict(intelligence: EvidenceIntelligence): ChairVerdict {
  return {
    verdict: "Insufficient evidence",
    confidence: intelligence.quality.confidenceCeiling,
    confidenceRationale: "The dossier did not contain a verified, evidence-backed claim on which the committee could responsibly deliberate.",
    rationale: [{ text: "No evidence-backed semantic claims could be verified from the current dossier.", type: "assumption", evidenceIds: [] }],
    dissent: "No substantive disagreement was recorded because no claim met the evidence threshold for debate.",
    nextQuestions: ["Gather attributable sources that directly answer the planned market, competition, customer, commercial, technical, and regulatory questions."],
    decisionBasis: {
      evidenceStrength: `${intelligence.quality.evidenceCount} admitted sources, but no verified claim met the committee evidence threshold.`,
      specialistConsensus: "Specialists withheld substantive positions pending verified claims.",
      remainingUncertainty: "High",
    },
  };
}

export async function runCommittee(research: ResearchResult, progress?: CommitteeProgress) {
  const allowedIds = new Set(research.evidence.map((item) => item.id));
  let intelligence: EvidenceIntelligence;
  try {
    intelligence = await retryOnce(() => buildEvidenceIntelligence(research));
  } catch {
    intelligence = baselineEvidenceIntelligence(research, ["Evidence claim verification was unavailable; committee weighting uses the deterministic dossier quality summary."]);
  }
  progress?.onIntelligenceReady?.(intelligence);
  const settledReviews: PromiseSettledResult<SpecialistReview>[] = [];
  for (const role of ROLES) {
    try {
      const review = await retryOnce(() => specialistReview(role, research, intelligence, allowedIds));
      settledReviews.push({ status: "fulfilled", value: review });
      progress?.onReviewComplete?.(review);
    } catch (reasoningError) {
      settledReviews.push({ status: "rejected", reason: reasoningError });
    }
  }
  const reviews = settledReviews.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
  const warnings = [...intelligence.warnings, ...settledReviews.flatMap((result, index) => {
    if (result.status === "fulfilled") return [];
    const retryDetail = result.reason instanceof ReasoningError && result.reason.status === 429
      ? ` It was rate-limited and was not immediately retried${result.reason.retryAfterSeconds ? `; retry after about ${result.reason.retryAfterSeconds}s` : ""}.`
      : "";
    return [`${ROLES[index]} could not complete its review.${retryDetail}`];
  })];
  const coverageItems = evidenceCoverage(research, intelligence.quality);
  const committeeConsensus = consensus(reviews);
  let trace: DecisionTrace | null = null;
  if (reviews.length >= 2) {
    try {
      trace = await retryOnce(() => crossExamine(research, intelligence, reviews, allowedIds));
      progress?.onTraceComplete?.(trace);
    } catch (error) {
      progress?.onTraceUnavailable?.();
      const retryDetail = error instanceof ReasoningError && error.status === 429 ? " The provider was rate-limited and was not immediately retried." : "";
      warnings.push(`Cross-examination was unavailable; the Chair will disclose the missing debate stage.${retryDetail}`);
    }
  } else {
    progress?.onTraceUnavailable?.();
    warnings.push("Too few specialist reviews completed to conduct a valid cross-examination.");
  }
  try {
    progress?.onChairStart?.();
    const chair = intelligence.claims.length === 0
      ? unverifiedEvidenceVerdict(intelligence)
      : await retryOnce(() => chairVerdict(research, intelligence, reviews, trace, coverageItems, committeeConsensus, allowedIds));
    return { intelligence, reviews, trace, coverage: coverageItems, consensus: committeeConsensus, chair, warnings };
  } catch (error) {
    const retryDetail = error instanceof ReasoningError && error.status === 429 ? " The provider was rate-limited and was not immediately retried." : "";
    warnings.push(`The Chair could not complete a model synthesis.${retryDetail}`);
    return { intelligence, reviews, trace, coverage: coverageItems, consensus: committeeConsensus, chair: committeeFallback("The reasoning provider returned an invalid or unavailable response."), warnings };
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
    decisionBasis: { evidenceStrength: "No attributable public evidence was available.", specialistConsensus: "The committee was not convened.", remainingUncertainty: "The public record is unavailable." },
  };
}
