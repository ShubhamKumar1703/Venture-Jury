import type {
  CommitteeConsensus,
  CoverageItem,
  DecisionTrace,
  EvidenceConflict,
  EvidenceIntelligence,
  EvidenceItem,
  ResearchResult,
  SpecialistReview,
  VerifiedClaim,
} from "@/lib/types";

export type SpecialistRole = SpecialistReview["role"];

function detailedEvidence(items: EvidenceItem[]) {
  return items.map((item) => ({
    id: item.id,
    title: item.title,
    summary: item.summary,
    groundedClaim: item.groundedClaim,
    url: item.url,
    provider: item.provider,
    supportingProviders: item.supportingProviders ?? [item.provider],
    sourceType: item.sourceType,
    category: item.category,
    publishedDate: item.publishedDate,
    confidence: item.confidence,
    strength: item.strength,
    relatedUrls: item.relatedUrls ?? [],
    researchQuestionIds: item.researchQuestionIds ?? [],
    evidenceLevels: item.evidenceLevels ?? [],
  }));
}

function isStale(item: EvidenceItem): boolean {
  return Boolean(item.publishedDate && Date.now() - Date.parse(item.publishedDate) > 90 * 86_400_000);
}

function intersectingClaims(claims: VerifiedClaim[], ids: Set<string>): VerifiedClaim[] {
  return claims.filter((claim) => [...claim.supportingEvidenceIds, ...claim.contradictingEvidenceIds].some((id) => ids.has(id)));
}

function intersectingConflicts(conflicts: EvidenceConflict[], ids: Set<string>): EvidenceConflict[] {
  return conflicts.filter((conflict) => [...conflict.supportingEvidenceIds, ...conflict.contradictingEvidenceIds].some((id) => ids.has(id)));
}

function relevantEvidence(role: SpecialistRole, research: ResearchResult, intelligence: EvidenceIntelligence): EvidenceItem[] {
  if (role === "Market Analyst") return research.evidence.filter((item) => item.researchQuestionIds?.some((id) => id === "market" || id === "competition" || id === "technical") || item.category === "Market" || item.category === "Competition" || item.category === "Technology" || item.sourceType === "News" || item.sourceType === "Market research" || item.sourceType === "Academic");
  if (role === "Customer Voice Analyst") return research.evidence.filter((item) => item.researchQuestionIds?.includes("customer") || item.category === "Customer voice");
  if (role === "Business Analyst") return research.evidence.filter((item) => item.researchQuestionIds?.includes("commercial") || item.category === "Company" || item.sourceType === "Official" || /(revenue|funding|arr|profit|financial|valuation|pricing|customer|traction)/i.test(`${item.title} ${item.groundedClaim}`));

  const conflictedIds = new Set(intelligence.conflicts.flatMap((conflict) => [...conflict.supportingEvidenceIds, ...conflict.contradictingEvidenceIds]));
  return research.evidence.filter((item) => item.confidence < 0.7 || item.strength === "Low" || isStale(item) || (item.supportingProviders?.length ?? 1) < 2 || conflictedIds.has(item.id));
}

export function specialistPacket(role: SpecialistRole, research: ResearchResult, intelligence: EvidenceIntelligence): string {
  const evidence = relevantEvidence(role, research, intelligence);
  const evidenceIds = new Set(evidence.map((item) => item.id));
  return JSON.stringify({
    entity: research.entityLabel,
    evidenceStatus: research.status,
    evidenceQuality: intelligence.quality,
    customerVoice: intelligence.customerVoice,
    evidence: detailedEvidence(evidence),
    verifiedClaims: role === "Risk Partner" ? intelligence.claims : intersectingClaims(intelligence.claims, evidenceIds),
    conflicts: role === "Risk Partner" ? intelligence.conflicts : intersectingConflicts(intelligence.conflicts, evidenceIds),
  });
}

export function crossExaminationPacket(research: ResearchResult, intelligence: EvidenceIntelligence, claimEvidenceIds: string[]): string {
  const conflicts = intersectingConflicts(intelligence.conflicts, new Set(claimEvidenceIds));
  const evidenceIds = new Set([...claimEvidenceIds, ...conflicts.flatMap((conflict) => [...conflict.supportingEvidenceIds, ...conflict.contradictingEvidenceIds])]);
  return JSON.stringify({
    entity: research.entityLabel,
    evidenceQuality: intelligence.quality,
    evidence: detailedEvidence(research.evidence.filter((item) => evidenceIds.has(item.id))),
    verifiedClaims: intersectingClaims(intelligence.claims, evidenceIds),
    conflicts,
  });
}

export function chairPacket(
  research: ResearchResult,
  intelligence: EvidenceIntelligence,
  reviews: SpecialistReview[],
  trace: DecisionTrace | null,
  coverage: CoverageItem[],
  consensus: CommitteeConsensus,
): string {
  return JSON.stringify({
    entity: research.entityLabel,
    evidenceStatus: research.status,
    evidenceQuality: intelligence.quality,
    customerVoice: intelligence.customerVoice,
    verifiedClaims: intelligence.claims,
    conflicts: intelligence.conflicts,
    evidenceIndex: research.evidence.map((item) => ({
      id: item.id,
      title: item.title,
      category: item.category,
      sourceType: item.sourceType,
      publishedDate: item.publishedDate,
      confidence: item.confidence,
      strength: item.strength,
      provider: item.provider,
      supportingProviders: item.supportingProviders ?? [item.provider],
    })),
    reviews,
    trace,
    coverage,
    consensus,
  });
}
