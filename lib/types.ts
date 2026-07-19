export type StatementType = "evidence" | "inference" | "assumption";
export type EvidenceStatus = "Sufficient" | "Limited" | "Unavailable";
export type EvidenceStrength = "High" | "Medium" | "Low";
export type Verdict = "Invest" | "Watch" | "Pass" | "Insufficient evidence";
export type Confidence = "High" | "Medium" | "Low" | "Unavailable";
export type TraceOutcome = "Accepted" | "Modified" | "Rejected" | "Unresolved";
export type RunSource = "live" | "cached-research" | "cached-analysis" | "fixture";

export interface StartupInput {
  startup: string;
  website?: string;
  context?: string;
}

export interface EvidenceItem {
  id: string;
  title: string;
  url: string;
  sourceType: "Official" | "News" | "Customer voice" | "Review" | "Market research" | "Other";
  strength: EvidenceStrength;
  strengthRationale: string;
  groundedClaim: string;
}

export interface ResearchResult {
  entityLabel: string;
  status: EvidenceStatus;
  summary: string;
  evidence: EvidenceItem[];
}

export interface CommitteeStatement {
  text: string;
  type: StatementType;
  evidenceIds: string[];
}

export interface SpecialistReview {
  role: "Market Analyst" | "Customer Voice Analyst" | "Business Analyst" | "Risk Partner";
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
}

export interface ChairVerdict {
  verdict: Verdict;
  confidence: Confidence;
  confidenceRationale: string;
  rationale: CommitteeStatement[];
  dissent: string;
  nextQuestions: string[];
}

export interface RunMetadata {
  source: RunSource;
  reasoningProvider: "gemini" | "groq";
  researchRetrievedAt: string;
}

export interface AnalysisResult {
  research: ResearchResult;
  reviews: SpecialistReview[];
  trace: DecisionTrace | null;
  coverage: CoverageItem[];
  chair: ChairVerdict;
  warnings: string[];
  metadata: RunMetadata;
}
