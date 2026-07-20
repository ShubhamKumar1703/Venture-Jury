import { researchWithGemini } from "@/lib/gemini";
import { normalizeEvidence } from "@/lib/research/normalize";
import { createResearchPlan, researchQuestionMatches } from "@/lib/research/plan";
import { redditProvider } from "@/lib/research/reddit";
import { tavilyProvider } from "@/lib/research/tavily";
import { ResearchProviderError, type ProviderFailure, type ProviderResearchResult, type ResearchProvider } from "@/lib/research/types";
import type { ProviderStatus, ResearchQuestionId, ResearchResult, StartupInput } from "@/lib/types";

const defaultProviders: ResearchProvider[] = [
  { provider: "Gemini", research: researchWithGemini },
  tavilyProvider,
  redditProvider,
];

function sanitizeErrorMessage(value: string): string {
  return value
    .replace(/AIza[\w-]{20,}/g, "[redacted]")
    .replace(/tvly-[\w-]+/g, "[redacted]")
    .replace(/Bearer\s+[^\s,]+/gi, "Bearer [redacted]")
    .replace(/([?&](?:key|api[_-]?key|token|secret)=)[^&\s]+/gi, "$1[redacted]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

function classifyStatus(status?: number) {
  if (status === 429) return "rate_limit" as const;
  if (status === 401 || status === 403) return "authentication" as const;
  if (status && status >= 500) return "server" as const;
  return "unknown" as const;
}

function failureDetail(error: unknown): ProviderFailure {
  if (error instanceof ResearchProviderError) {
    return {
      httpStatus: error.status,
      errorType: error.errorType ?? classifyStatus(error.status),
      errorMessage: sanitizeErrorMessage(error.message),
    };
  }
  if (error instanceof Error) return { errorType: "unknown", errorMessage: sanitizeErrorMessage(error.message) };
  return { errorType: "unknown", errorMessage: "Unknown provider failure." };
}

async function runProvider(provider: ResearchProvider, input: StartupInput, plan: ReturnType<typeof createResearchPlan>): Promise<ProviderResearchResult> {
  try {
    return await provider.research(input, plan);
  } catch (error) {
    const failure = failureDetail(error);
    return { provider: provider.provider, state: "failed", candidates: [], detail: failure.errorType, failure };
  }
}

export function providerStatus(result: ProviderResearchResult): ProviderStatus {
  const { provider, state, candidates, detail, failure } = result;
  return {
    provider,
    state,
    resultCount: candidates.length,
    detail,
    httpStatus: failure?.httpStatus ?? result.httpStatus,
    errorType: failure?.errorType,
    errorMessage: failure?.errorMessage,
    diagnostics: result.diagnostics,
  };
}

function statuses(results: ProviderResearchResult[]): ProviderStatus[] {
  return results.map(providerStatus);
}

function logProviderStatuses(items: ProviderStatus[]) {
  const display = items.map((item) => {
    if (item.state === "success") {
      const diagnostics = item.diagnostics ? ` http=${item.diagnostics.httpStatus} finish=${item.diagnostics.finishReason ?? "n/a"} grounding=${item.diagnostics.usableGroundingChunkCount ?? 0}/${item.diagnostics.groundingChunkCount ?? 0} supports=${item.diagnostics.groundingSupportCount ?? 0}` : "";
      return `${item.provider} ${item.resultCount > 0 ? "OK" : "NO_SOURCES"} (${item.resultCount})${diagnostics}`;
    }
    if (item.state === "skipped") return `${item.provider} SKIPPED ${item.detail ?? ""} (${item.resultCount})`;
    return `${item.provider} FAILED type=${item.errorType ?? "unknown"} http=${item.httpStatus ?? "n/a"} message=${item.errorMessage ?? "Unavailable"}`;
  }).join(" | ");
  console.info(`[Research Coordinator] ${display}`);
}

function fallbackSummary(evidenceCount: number, providerStatuses: ProviderStatus[], plan: ReturnType<typeof createResearchPlan>): string {
  const available = providerStatuses.filter((item) => item.state === "success").map((item) => item.provider);
  if (!evidenceCount) return "No attributable public evidence was returned by the available research providers.";
  return `The Research Coordinator executed ${plan.questions.length} targeted research questions and admitted ${evidenceCount} attributable public sources from ${available.join(", ") || "the available providers"}.`;
}

function researchStatus(evidence: ResearchResult["evidence"]) {
  if (evidence.length === 0) return "Unavailable" as const;
  const answered = new Set(evidence.filter((item) => item.confidence >= 0.6).flatMap((item) => item.researchQuestionIds ?? []));
  const coreQuestions: ResearchQuestionId[] = ["market", "competition", "technical", "commercial"];
  const coveredCore = coreQuestions.filter((question) => answered.has(question)).length;
  return evidence.length >= 4 && coveredCore >= 3 ? "Sufficient" as const : "Limited" as const;
}

export interface ResearchProgress {
  onProviderComplete?: (status: ProviderStatus) => void;
}

export async function coordinateResearch(
  input: StartupInput,
  providers: ResearchProvider[] = defaultProviders,
  progress?: ResearchProgress,
): Promise<ResearchResult> {
  const plan = createResearchPlan(input);
  const results = await Promise.all(providers.map(async (provider) => {
    const result = await runProvider(provider, input, plan);
    progress?.onProviderComplete?.(providerStatus(result));
    return result;
  }));
  const providerStatuses = statuses(results);
  logProviderStatuses(providerStatuses);

  const plannedCandidates = results.flatMap((result) => result.candidates.flatMap((candidate) => {
    const researchQuestionIds = candidate.researchQuestionIds?.length
      ? candidate.researchQuestionIds
      : researchQuestionMatches(`${candidate.title} ${candidate.summary}`, plan);
    return researchQuestionIds.length > 0 ? [{ ...candidate, researchQuestionIds }] : [];
  }));
  const evidence = normalizeEvidence(plannedCandidates, input);
  const geminiSummary = results.find((result) => result.provider === "Gemini" && result.state === "success")?.summary;
  const status = researchStatus(evidence);
  const customerVoiceStatus = evidence.some((item) => item.category === "Customer voice" && (item.provider === "Reddit" || item.provider === "Gemini"))
    ? "Available"
    : "Insufficient";
  return {
    entityLabel: input.startup,
    status,
    summary: geminiSummary || fallbackSummary(evidence.length, providerStatuses, plan),
    evidence,
    providerStatuses,
    customerVoiceStatus,
    researchPlan: plan,
  };
}

export async function researchStartup(input: StartupInput, progress?: ResearchProgress): Promise<ResearchResult> {
  return coordinateResearch(input, defaultProviders, progress);
}
