import type { StartupInput } from "@/lib/types";
import { fetchResearch } from "@/lib/research/fetch";
import { ResearchProviderError, type ProviderResearchResult, type ResearchProvider } from "@/lib/research/types";

interface TavilyResult {
  title?: string;
  url?: string;
  content?: string;
  published_date?: string;
  score?: number;
}

function query(input: StartupInput): string {
  return [input.startup, input.context, "competitors alternatives market official website technology landscape"].filter(Boolean).join(" ");
}

export const tavilyProvider: ResearchProvider = {
  provider: "Tavily",
  async research(input: StartupInput): Promise<ProviderResearchResult> {
    const apiKey = process.env.TAVILY_API_KEY;
    if (!apiKey) return { provider: "Tavily", state: "skipped", candidates: [], detail: "Not configured" };

    const response = await fetchResearch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: apiKey, query: query(input), topic: "general", search_depth: "basic", max_results: 5, include_answer: false, include_raw_content: false }),
    });
    const body = await response.json() as { results?: TavilyResult[]; detail?: string; error?: string };
    if (!response.ok) throw new ResearchProviderError(body.detail ?? body.error ?? "Tavily research failed.", response.status, Number(response.headers.get("retry-after")) || undefined);

    const candidates = (body.results ?? []).flatMap((result) => result.title && result.url && result.content ? [{
      title: result.title,
      summary: result.content,
      url: result.url,
      provider: "Tavily" as const,
      publishedDate: result.published_date ?? null,
      confidence: result.score,
    }] : []);
    return { provider: "Tavily", state: "success", candidates };
  },
};
