import type { EvidenceCategory, EvidenceItem, EvidenceProvider, ProviderFailureType, ProviderState, StartupInput } from "@/lib/types";

export interface EvidenceCandidate {
  title: string;
  summary: string;
  url: string;
  provider: EvidenceProvider;
  sourceType?: EvidenceItem["sourceType"];
  publishedDate?: string | null;
  confidence?: number;
  category?: EvidenceCategory;
}

export interface ProviderResearchResult {
  provider: EvidenceProvider;
  state: ProviderState;
  candidates: EvidenceCandidate[];
  summary?: string;
  detail?: string;
  failure?: ProviderFailure;
}

export interface ProviderFailure {
  httpStatus?: number;
  errorType: ProviderFailureType;
  errorMessage: string;
}

export interface ResearchProvider {
  provider: EvidenceProvider;
  research(input: StartupInput): Promise<ProviderResearchResult>;
}

export class ResearchProviderError extends Error {
  constructor(message: string, readonly status?: number, readonly retryAfterSeconds?: number, readonly errorType?: ProviderFailureType) {
    super(message);
  }
}
