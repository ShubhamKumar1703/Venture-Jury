import type { StartupInput } from "@/lib/types";
import { fetchResearch } from "@/lib/research/fetch";
import { ResearchProviderError, type ProviderResearchResult, type ResearchProvider } from "@/lib/research/types";

interface RedditPost {
  title?: string;
  permalink?: string;
  selftext?: string;
  created_utc?: number;
  score?: number;
  upvote_ratio?: number;
  subreddit_name_prefixed?: string;
}

let accessToken: { value: string; expiresAt: number } | null = null;

function configured() {
  return Boolean(process.env.REDDIT_CLIENT_ID && process.env.REDDIT_CLIENT_SECRET);
}

async function token(): Promise<string> {
  if (accessToken && accessToken.expiresAt > Date.now()) return accessToken.value;
  const credentials = Buffer.from(`${process.env.REDDIT_CLIENT_ID}:${process.env.REDDIT_CLIENT_SECRET}`).toString("base64");
  const response = await fetchResearch("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: { Authorization: `Basic ${credentials}`, "Content-Type": "application/x-www-form-urlencoded", "User-Agent": process.env.REDDIT_USER_AGENT ?? "venture-jury/0.1" },
    body: "grant_type=client_credentials",
  });
  const body = await response.json() as { access_token?: string; expires_in?: number; message?: string };
  if (!response.ok || !body.access_token) throw new ResearchProviderError(body.message ?? "Reddit authentication failed.", response.status, Number(response.headers.get("retry-after")) || undefined);
  accessToken = { value: body.access_token, expiresAt: Date.now() + Math.max(60, (body.expires_in ?? 3600) - 60) * 1000 };
  return accessToken.value;
}

function query(input: StartupInput): string {
  return [input.startup, input.context, "experience problems alternatives"].filter(Boolean).join(" ");
}

export const redditProvider: ResearchProvider = {
  provider: "Reddit",
  async research(input: StartupInput): Promise<ProviderResearchResult> {
    if (!configured()) return { provider: "Reddit", state: "skipped", candidates: [], detail: "OAuth credentials not configured" };
    const params = new URLSearchParams({ q: query(input), sort: "relevance", limit: "5", type: "link", raw_json: "1", include_over_18: "off" });
    const response = await fetchResearch(`https://oauth.reddit.com/search.json?${params}`, {
      headers: { Authorization: `Bearer ${await token()}`, "User-Agent": process.env.REDDIT_USER_AGENT ?? "venture-jury/0.1" },
    });
    const body = await response.json() as { data?: { children?: Array<{ data?: RedditPost }> }; message?: string };
    if (!response.ok) throw new ResearchProviderError(body.message ?? "Reddit research failed.", response.status, Number(response.headers.get("retry-after")) || undefined);

    const candidates = (body.data?.children ?? []).flatMap(({ data }) => data?.title && data.permalink ? [{
      title: `${data.subreddit_name_prefixed ?? "Reddit"}: ${data.title}`,
      summary: (data.selftext?.trim() || data.title).slice(0, 320),
      url: `https://www.reddit.com${data.permalink}`,
      provider: "Reddit" as const,
      sourceType: "Customer voice" as const,
      category: "Customer voice" as const,
      publishedDate: data.created_utc ? new Date(data.created_utc * 1000).toISOString() : null,
      confidence: typeof data.upvote_ratio === "number" ? Math.min(0.7, 0.4 + (data.upvote_ratio * 0.3)) : undefined,
    }] : []);
    return { provider: "Reddit", state: "success", candidates };
  },
};
