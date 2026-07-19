export type StatementType = "evidence" | "inference" | "assumption";
export type EvidenceStatus = "Sufficient" | "Limited" | "Unavailable";
export type EvidenceStrength = "High" | "Medium" | "Low";
export type Verdict = "Invest" | "Watch" | "Pass" | "Insufficient evidence";
export type Confidence = "High" | "Medium" | "Low" | "Unavailable";
export type TraceOutcome = "Accepted" | "Modified" | "Rejected" | "Unresolved";
export type RunSource = "live" | "cached-research" | "cached-analysis" | "fixture";
export type EvidenceProvider = "Gemini" | "Tavily" | "Reddit";
export type EvidenceCategory = "Company" | "Market" | "Competition" | "Customer voice" | "Technology" | "Other";
export type ProviderState = "success" | "failed" | "skipped";
export type ProviderFailureType = "rate_limit" | "authentication" | "server" | "timeout" | "unknown";

export interface StartupInput {
  startup: string;
  website?: string;
  context?: string;
}

export interface EvidenceItem {
  id: string;
  title: string;
  summary: string;
  url: string;
  provider: EvidenceProvider;
  sourceType: "Official" | "News" | "Customer voice" | "Review" | "Market research" | "Other";
  publishedDate: string | null;
  confidence: number;
  category: EvidenceCategory;
  strength: EvidenceStrength;
  strengthRationale: string;
  groundedClaim: string;
  relatedUrls?: string[];
  supportingProviders?: EvidenceProvider[];
  mergedSourceCount?: number;
}

export type VerificationStatus = "Corroborated" | "Single source" | "Conflicted" | "Insufficient";
export type ProviderAgreement = "None" | "Single-provider" | "Multi-provider";

export interface VerifiedClaim {
  id: string;
  category: EvidenceCategory;
  claim: CommitteeStatement;
  businessImplication: CommitteeStatement;
  investmentImplication: CommitteeStatement;
  supportingEvidenceIds: string[];
  contradictingEvidenceIds: string[];
  verification: VerificationStatus;
  evidenceWeight: number;
  providerAgreement: ProviderAgreement;
}

export interface EvidenceConflict {
  claimId: string;
  claim: string;
  supportingEvidenceIds: string[];
  contradictingEvidenceIds: string[];
}

export interface EvidenceQuality {
  evidenceCount: number;
  sourceCount: number;
  providerCount: number;
  averageConfidence: number;
  independentSourceCount: number;
  conflictCount: number;
  freshness: "High" | "Medium" | "Low" | "Unknown";
  confidenceCeiling: Confidence;
}

export interface CustomerVoiceSignal {
  status: "Absent" | "Sparse" | "Positive" | "Negative" | "Mixed" | "Polarized" | "Neutral";
  discussionCount: number;
  providerCount: number;
  averageConfidence: number | null;
  evidenceIds: string[];
}

export interface EvidenceIntelligence {
  claims: VerifiedClaim[];
  conflicts: EvidenceConflict[];
  quality: EvidenceQuality;
  customerVoice: CustomerVoiceSignal;
  warnings: string[];
}

export interface ProviderStatus {
  provider: EvidenceProvider;
  state: ProviderState;
  resultCount: number;
  detail?: string;
  httpStatus?: number;
  errorType?: ProviderFailureType;
  errorMessage?: string;
}

export interface ResearchResult {
  entityLabel: string;
  status: EvidenceStatus;
  summary: string;
  evidence: EvidenceItem[];
  providerStatuses: ProviderStatus[];
  customerVoiceStatus: "Available" | "Insufficient";
}

export interface CommitteeStatement {
  text: string;
  type: StatementType;
  evidenceIds: string[];
}

export interface SpecialistReview {
  role: "Market Analyst" | "Customer Voice Analyst" | "Business Analyst" | "Risk Partner";
  stance?: "Supportive" | "Cautious" | "Critical" | "Undetermined";
  position: CommitteeStatement;
  supportingPoints: CommitteeStatement[];
  openQuestions: string[];
}

export interface DecisionTrace {
  claim: CommitteeStatement;
  claimant: string;
  challenge: CommitteeStatement;
  challenger: string;
  response: CommitteeStatement;
  responder: string;
  evidenceReview: string;
  outcome: TraceOutcome;
  verdictEffect: "Strengthens" | "Weakens" | "Unchanged";
}

export interface CoverageItem {
  area: "Market" | "Customer voice" | "Business" | "Competition" | "Financial" | "Legal / regulatory";
  status: "Covered" | "Limited" | "Missing";
  rationale: string;
  metrics?: {
    evidenceCount: number;
    sourceCount: number;
    providerCount: number;
    averageConfidence: number | null;
  };
}

export interface CommitteeConsensus {
  agreement: number;
  supportive: number;
  cautious: number;
  critical: number;
  undetermined: number;
  primaryTension: string;
}

export interface ChairVerdict {
  verdict: Verdict;
  confidence: Confidence;
  confidenceRationale: string;
  rationale: CommitteeStatement[];
  dissent: string;
  nextQuestions: string[];
  decisionBasis?: {
    evidenceStrength: string;
    specialistConsensus: string;
    remainingUncertainty: string;
  };
}

export interface RunMetadata {
  source: RunSource;
  reasoningProvider: "gemini" | "groq";
  researchRetrievedAt: string;
}

export interface AnalysisResult {
  research: ResearchResult;
  intelligence?: EvidenceIntelligence;
  reviews: SpecialistReview[];
  trace: DecisionTrace | null;
  coverage: CoverageItem[];
  consensus?: CommitteeConsensus;
  chair: ChairVerdict;
  warnings: string[];
  metadata: RunMetadata;
}
