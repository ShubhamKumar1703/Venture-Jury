import { reason } from "@/lib/reasoner";
import type {
  CommitteeStatement,
  Confidence,
  CoverageItem,
  CustomerVoiceSignal,
  EvidenceConflict,
  EvidenceLevel,
  EvidenceIntelligence,
  EvidenceItem,
  EvidenceQuality,
  ProviderAgreement,
  ResearchResult,
  StatementType,
  VerificationStatus,
  VerifiedClaim,
} from "@/lib/types";

const CATEGORIES = ["Company", "Market", "Competition", "Customer voice", "Technology", "Other"] as const;

function text(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function ids(value: unknown, allowed: Set<string>): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === "string" && allowed.has(item)))];
}

function statement(value: unknown, allowed: Set<string>, fallback: string): CommitteeStatement {
  const raw = (value ?? {}) as Record<string, unknown>;
  const candidateType = raw.type;
  const type: StatementType = candidateType === "evidence" || candidateType === "inference" || candidateType === "assumption"
    ? candidateType
    : "assumption";
  const evidenceIds = ids(raw.evidenceIds, allowed);
  const content = text(raw.text, fallback);
  if (type === "assumption") return { text: content, type, evidenceIds: [] };
  return evidenceIds.length === 0
    ? { text: `Assumption: ${content}`, type: "assumption", evidenceIds: [] }
    : { text: content, type, evidenceIds };
}

function providers(items: EvidenceItem[]): Set<string> {
  return new Set(items.flatMap((item) => item.supportingProviders ?? [item.provider]));
}

function sourceCount(items: EvidenceItem[]): number {
  return items.reduce((count, item) => count + (item.mergedSourceCount ?? 1), 0);
}

function averageConfidence(items: EvidenceItem[]): number | null {
  if (items.length === 0) return null;
  return Math.round((items.reduce((sum, item) => sum + item.confidence, 0) / items.length) * 100) / 100;
}

function freshness(items: EvidenceItem[]): EvidenceQuality["freshness"] {
  const dated = items.flatMap((item) => item.publishedDate && !Number.isNaN(Date.parse(item.publishedDate)) ? [item] : []);
  if (dated.length === 0) return "Unknown";
  const fresh = dated.filter((item) => (Date.now() - Date.parse(item.publishedDate!)) / 86_400_000 <= 90).length;
  if (fresh / dated.length >= 0.6) return "High";
  if (fresh / dated.length >= 0.3) return "Medium";
  return "Low";
}

function confidenceCeiling(research: ResearchResult, quality: Omit<EvidenceQuality, "confidenceCeiling">): Confidence {
  if (research.status === "Unavailable" || quality.evidenceCount === 0) return "Unavailable";
  if (research.status === "Limited" || quality.evidenceCount < 3 || (quality.averageConfidence ?? 0) < 0.65) return "Low";
  if (quality.conflictCount > 0 || quality.providerCount < 2 || quality.independentSourceCount === 0) return "Medium";
  return "High";
}

function customerVoice(items: EvidenceItem[]): CustomerVoiceSignal {
  const customer = items.filter((item) => item.category === "Customer voice");
  const joined = customer.map((item) => `${item.title} ${item.groundedClaim}`).join(" ").toLowerCase();
  const positive = (joined.match(/\b(love|great|useful|helpful|recommend|happy|works?)\b/g) ?? []).length;
  const negative = (joined.match(/\b(problem|pain|complain|frustrat|hate|bad|expensive|difficult|workaround)\w*/g) ?? []).length;
  const status: CustomerVoiceSignal["status"] = customer.length === 0
    ? "Absent"
    : customer.length < 2 ? "Sparse"
      : positive >= 2 && negative >= 2 ? "Polarized"
        : positive > 0 && negative > 0 ? "Mixed"
          : positive > 0 ? "Positive"
            : negative > 0 ? "Negative"
              : "Neutral";
  return {
    status,
    discussionCount: customer.length,
    providerCount: providers(customer).size,
    averageConfidence: averageConfidence(customer),
    evidenceIds: customer.map((item) => item.id),
  };
}

function quality(research: ResearchResult, conflictCount = 0): EvidenceQuality {
  const evidence = research.evidence;
  const value = {
    evidenceCount: evidence.length,
    sourceCount: sourceCount(evidence),
    providerCount: providers(evidence).size,
    averageConfidence: averageConfidence(evidence) ?? 0,
    independentSourceCount: evidence.filter((item) => item.sourceType === "News" || item.sourceType === "Market research" || item.sourceType === "Academic").length,
    conflictCount,
    freshness: freshness(evidence),
  };
  return { ...value, confidenceCeiling: confidenceCeiling(research, value) };
}

function claimWeight(items: EvidenceItem[]): number {
  if (items.length === 0) return 0;
  const confidence = averageConfidence(items) ?? 0;
  const diversity = Math.min(0.2, Math.max(0, providers(items).size - 1) * 0.1);
  const quantity = Math.min(0.15, Math.max(0, sourceCount(items) - 1) * 0.05);
  return Math.round(Math.min(1, confidence * 0.65 + diversity + quantity) * 100) / 100;
}

function verification(items: EvidenceItem[], contradicting: string[]): VerificationStatus {
  if (items.length === 0) return "Insufficient";
  if (contradicting.length > 0) return "Conflicted";
  if (items.length >= 2 && providers(items).size >= 2) return "Corroborated";
  return "Verified";
}

function agreement(items: EvidenceItem[]): ProviderAgreement {
  if (items.length === 0) return "None";
  return providers(items).size >= 2 ? "Multi-provider" : "Single-provider";
}

function normalizeClaims(raw: unknown, evidence: EvidenceItem[]): VerifiedClaim[] {
  const allowed = new Set(evidence.map((item) => item.id));
  const index = new Map(evidence.map((item) => [item.id, item]));
  const entries = Array.isArray((raw as { claims?: unknown[] })?.claims) ? (raw as { claims: unknown[] }).claims : [];
  return entries.slice(0, 6).flatMap((entry, position) => {
    const item = (entry ?? {}) as Record<string, unknown>;
    const claim = statement(item.claim, allowed, "No attributable claim was returned.");
    const supportingEvidenceIds = ids(item.supportingEvidenceIds, allowed).filter((id) => claim.evidenceIds.includes(id));
    if (supportingEvidenceIds.length === 0 || claim.type === "assumption") return [];
    const contradictingEvidenceIds = ids(item.contradictingEvidenceIds, allowed).filter((id) => !supportingEvidenceIds.includes(id));
    const supporting = supportingEvidenceIds.flatMap((id) => index.get(id) ?? []);
    const category = CATEGORIES.includes(item.category as (typeof CATEGORIES)[number]) ? item.category as (typeof CATEGORIES)[number] : "Other";
    return [{
      id: `C${position + 1}`,
      category,
      claim,
      businessImplication: statement(item.businessImplication, allowed, "Assumption: The business implication requires additional evidence."),
      investmentImplication: statement(item.investmentImplication, allowed, "Assumption: The investment implication requires additional evidence."),
      supportingEvidenceIds,
      contradictingEvidenceIds,
      verification: verification(supporting, contradictingEvidenceIds),
      evidenceWeight: claimWeight(supporting),
      providerAgreement: agreement(supporting),
    }];
  });
}

function conflicts(claims: VerifiedClaim[]): EvidenceConflict[] {
  return claims.flatMap((claim) => claim.contradictingEvidenceIds.length > 0 ? [{
    claimId: claim.id,
    claim: claim.claim.text,
    supportingEvidenceIds: claim.supportingEvidenceIds,
    contradictingEvidenceIds: claim.contradictingEvidenceIds,
  }] : []);
}

const SEMANTIC_CLAIMS: Array<{ level: EvidenceLevel; category: VerifiedClaim["category"]; text: string; business: string; investment: string }> = [
  { level: "Category", category: "Market", text: "The dossier contains attributable evidence that the relevant market or problem category exists.", business: "This supports category relevance, not demand for the submitted startup.", investment: "The category merits further diligence, but does not establish startup viability." },
  { level: "Technical", category: "Technology", text: "The dossier contains attributable evidence that elements of the proposed technical approach are documented in the category.", business: "Technical possibility does not establish a deployable product or adoption.", investment: "Technical feasibility alone is not evidence of product-market fit." },
  { level: "Customer", category: "Customer voice", text: "Attributable public customer evidence documents relevant pain, discussion, or usage themes.", business: "Customer discussion is directional evidence, not proof of paid adoption.", investment: "Customer signal requires validation against the submitted startup's target segment." },
  { level: "Commercial", category: "Company", text: "The dossier contains attributable commercial evidence in the relevant category.", business: "Category commercial activity does not prove traction, revenue, or pricing for the submitted startup.", investment: "Company-specific commercial diligence remains required." },
  { level: "Company", category: "Company", text: "Public sources directly describe the submitted startup or its official offering.", business: "Company evidence can support diligence of the startup's stated offering, subject to source quality.", investment: "Direct company evidence should be assessed alongside independent validation." },
];

function levels(item: EvidenceItem): EvidenceLevel[] {
  if (item.evidenceLevels?.length) return item.evidenceLevels;
  if (item.sourceType === "Customer voice" || item.sourceType === "Review") return ["Customer"];
  if (item.sourceType === "Official") return ["Company"];
  if (item.sourceType === "Academic") return ["Category", "Technical"];
  if (item.sourceType === "Market research" || item.sourceType === "News") return ["Category"];
  return [];
}

function semanticClaims(evidence: EvidenceItem[]): VerifiedClaim[] {
  return SEMANTIC_CLAIMS.flatMap((definition, index) => {
    const supporting = evidence.filter((item) => levels(item).includes(definition.level));
    if (supporting.length === 0) return [];
    const supportingEvidenceIds = supporting.map((item) => item.id);
    return [{
      id: `S${index + 1}`,
      category: definition.category,
      claim: { text: definition.text, type: "evidence" as const, evidenceIds: supportingEvidenceIds },
      businessImplication: { text: definition.business, type: "inference" as const, evidenceIds: supportingEvidenceIds },
      investmentImplication: { text: definition.investment, type: "inference" as const, evidenceIds: supportingEvidenceIds },
      supportingEvidenceIds,
      contradictingEvidenceIds: [],
      verification: verification(supporting, []),
      evidenceWeight: claimWeight(supporting),
      providerAgreement: agreement(supporting),
    }];
  });
}

export function evidenceCoverage(research: ResearchResult, qualitySummary: EvidenceQuality): CoverageItem[] {
  const areas: Array<{ area: CoverageItem["area"]; matches: (item: EvidenceItem) => boolean }> = [
    { area: "Market", matches: (item) => levels(item).includes("Category") && (item.researchQuestionIds?.includes("market") || item.category === "Market") },
    { area: "Customer voice", matches: (item) => levels(item).includes("Customer") },
    { area: "Business", matches: (item) => levels(item).some((level) => level === "Commercial" || level === "Company") },
    { area: "Competition", matches: (item) => item.researchQuestionIds?.includes("competition") || item.category === "Competition" },
    { area: "Financial", matches: (item) => levels(item).includes("Commercial") && (item.researchQuestionIds?.includes("commercial") || /(revenue|funding|arr|profit|financial|valuation)/i.test(`${item.title} ${item.groundedClaim}`)) },
    { area: "Legal / regulatory", matches: (item) => item.researchQuestionIds?.includes("regulatory") || /(regulat|compliance|legal|law|privacy|license)/i.test(`${item.title} ${item.groundedClaim}`) },
  ];
  return areas.map(({ area, matches }) => {
    const evidence = research.evidence.filter(matches);
    const metrics = { evidenceCount: evidence.length, sourceCount: sourceCount(evidence), providerCount: providers(evidence).size, averageConfidence: averageConfidence(evidence) };
    const status: CoverageItem["status"] = evidence.length === 0
      ? "Missing"
      : metrics.sourceCount >= 2 && (metrics.averageConfidence ?? 0) >= 0.65 ? "Covered"
        : "Limited";
    const rationale = evidence.length === 0
      ? "No attributable evidence was retrieved for this area."
      : `${metrics.sourceCount} source${metrics.sourceCount === 1 ? "" : "s"}, ${metrics.providerCount} provider${metrics.providerCount === 1 ? "" : "s"}, and ${Math.round((metrics.averageConfidence ?? 0) * 100)}% average confidence.${qualitySummary.conflictCount > 0 ? " The dossier also contains unresolved evidence conflicts." : ""}`;
    return { area, status, rationale, metrics };
  });
}

function fullDossier(research: ResearchResult): string {
  return JSON.stringify({
    entity: research.entityLabel,
    evidenceStatus: research.status,
    evidence: research.evidence.map((item) => ({
      id: item.id,
      title: item.title,
      summary: item.summary,
      groundedClaim: item.groundedClaim,
      url: item.url,
      sourceType: item.sourceType,
      category: item.category,
      publishedDate: item.publishedDate,
      confidence: item.confidence,
      strength: item.strength,
      provider: item.provider,
      supportingProviders: item.supportingProviders ?? [item.provider],
      relatedUrls: item.relatedUrls ?? [],
      researchQuestionIds: item.researchQuestionIds ?? [],
      evidenceLevels: levels(item),
    })),
  });
}

export function baselineEvidenceIntelligence(research: ResearchResult, warnings: string[] = []): EvidenceIntelligence {
  return { claims: [], conflicts: [], quality: quality(research), customerVoice: customerVoice(research.evidence), warnings };
}

export async function buildEvidenceIntelligence(research: ResearchResult): Promise<EvidenceIntelligence> {
  const baseline = baselineEvidenceIntelligence(research);
  if (research.evidence.length === 0) return baseline;
  const prompt = [
    "You are Venture Jury's Evidence Verifier. Build a claim map only from the supplied full evidence dossier.",
    "Extract at most six material claims. Each claim, business implication, and investment implication must be a typed statement with valid evidence IDs. Do not create a claim unless directly supported by its cited sources.",
    "For each claim, identify contradictory evidence IDs only when sources materially conflict. Do not treat missing information as contradiction. Category and technical evidence may verify category-level claims, but may never verify startup traction, customers, revenue, funding, or product-market fit without Company-level evidence.",
    "Return JSON only: { claims: [{ category, claim: { text, type, evidenceIds }, businessImplication: { text, type, evidenceIds }, investmentImplication: { text, type, evidenceIds }, supportingEvidenceIds: [string], contradictingEvidenceIds: [string] }] }.",
    `Full evidence dossier: ${fullDossier(research)}`,
  ].join("\n\n");
  const modelClaims = normalizeClaims(await reason(prompt, 450), research.evidence);
  const claims = modelClaims.length > 0 ? modelClaims : semanticClaims(research.evidence);
  const detectedConflicts = conflicts(claims);
  return {
    claims,
    conflicts: detectedConflicts,
    quality: quality(research, detectedConflicts.length),
    customerVoice: baseline.customerVoice,
    warnings: claims.length === 0 ? ["No evidence-backed semantic claims could be verified from the current dossier."] : [],
  };
}
