import type { ResearchPlan, ResearchQuestion, StartupInput } from "@/lib/types";
import { fetchResearch } from "@/lib/research/fetch";
import { researchQuestionMatches } from "@/lib/research/plan";
import { ResearchProviderError, type EvidenceCandidate, type ProviderResearchResult, type ResearchProvider } from "@/lib/research/types";

interface TavilyResult {
  title?: string;
  url?: string;
  content?: string;
  published_date?: string;
  score?: number;
}

const MAX_QUERY_CHARACTERS = 380;
const BLOCKED_HOSTS = ["weatherapi.com"];
const NOISE_TERMS = new Set(["adoption", "ai", "and", "business", "company", "customer", "data", "drone", "for", "from", "india", "market", "model", "platform", "software", "technology", "the", "using", "weather", "with"]);

function normalizeText(value?: string) {
  return value?.replace(/\s+/g, " ").trim() ?? "";
}

function truncateAtWordBoundary(value: string, limit: number) {
  if (value.length <= limit) return value;
  const truncated = value.slice(0, Math.max(0, limit - 1));
  const boundary = truncated.lastIndexOf(" ");
  return `${(boundary > 0 ? truncated.slice(0, boundary) : truncated).trim()}…`;
}

export function tavilyQuery(input: StartupInput): string {
  return truncateAtWordBoundary([normalizeText(input.startup), normalizeText(input.context), "competitors alternatives market official website technology landscape"].filter(Boolean).join(" "), MAX_QUERY_CHARACTERS);
}

function errorMessage(body: unknown) {
  if (typeof body === "string") return body;
  if (!body || typeof body !== "object") return "Tavily research failed.";
  const record = body as { detail?: unknown; error?: unknown; message?: unknown };
  const detail = record.detail ?? record.error ?? record.message;
  if (typeof detail === "string") return detail;
  try {
    return JSON.stringify(detail ?? body);
  } catch {
    return "Tavily research failed.";
  }
}

function isBlocked(url: string) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return BLOCKED_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`));
  } catch {
    return true;
  }
}

function isCustomerVoiceSource(result: TavilyResult) {
  try {
    const host = new URL(result.url ?? "").hostname.toLowerCase();
    return /(reddit\.com|g2\.com|capterra\.com|trustpilot\.com|producthunt\.com|play\.google\.com|apps\.apple\.com)/.test(host);
  } catch {
    return false;
  }
}

function subjectTerms(input: StartupInput) {
  return [...new Set(`${input.startup} ${input.context ?? ""}`.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) ?? [])]
    .filter((term) => !NOISE_TERMS.has(term));
}

function isRelevant(result: TavilyResult, input: StartupInput, plan: ResearchPlan, question: ResearchQuestion) {
  if (!result.title || !result.content || !result.url || isBlocked(result.url)) return false;
  const text = `${result.title} ${result.content}`.toLowerCase();
  const overlapsSubject = subjectTerms(input).some((term) => text.includes(term));
  return overlapsSubject
    && researchQuestionMatches(text, plan).includes(question.id)
    && (question.id !== "customer" || isCustomerVoiceSource(result));
}

async function searchQuestion(apiKey: string, question: ResearchQuestion): Promise<TavilyResult[]> {
  const response = await fetchResearch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ api_key: apiKey, query: truncateAtWordBoundary(question.query, MAX_QUERY_CHARACTERS), topic: "general", search_depth: "basic", max_results: 2, include_answer: false, include_raw_content: false }),
  });
  const body = await response.json() as { results?: TavilyResult[] };
  if (!response.ok) throw new ResearchProviderError(errorMessage(body), response.status, Number(response.headers.get("retry-after")) || undefined);
  return body.results ?? [];
}

export const tavilyProvider: ResearchProvider = {
  provider: "Tavily",
  async research(input: StartupInput, plan?: ResearchPlan): Promise<ProviderResearchResult> {
    const apiKey = process.env.TAVILY_API_KEY;
    if (!apiKey) return { provider: "Tavily", state: "skipped", candidates: [], detail: "Not configured" };

    const questions = plan?.questions ?? [{ id: "market", label: "Market", question: "Market context", query: tavilyQuery(input), matchTerms: ["market"] }];
    const settled = await Promise.allSettled(questions.map(async (question) => ({ question, results: await searchQuestion(apiKey, question) })));
    const successful = settled.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
    if (successful.length === 0) {
      const failure = settled.find((result): result is PromiseRejectedResult => result.status === "rejected");
      throw failure?.reason ?? new ResearchProviderError("Tavily research failed.");
    }

    const candidates: EvidenceCandidate[] = successful.flatMap(({ question, results }) => results.flatMap((result) => isRelevant(result, input, plan ?? { classification: "Ambiguous", questions }, question) ? [{
      title: result.title!,
      summary: result.content!,
      url: result.url!,
      provider: "Tavily" as const,
      publishedDate: result.published_date ?? null,
      confidence: result.score,
      researchQuestionIds: [question.id],
    }] : []));
    const failedCount = settled.length - successful.length;
    return {
      provider: "Tavily",
      state: "success",
      candidates,
      detail: failedCount > 0 ? `${failedCount} targeted search${failedCount === 1 ? "" : "es"} failed.` : undefined,
    };
  },
};
