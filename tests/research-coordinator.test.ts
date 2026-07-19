import assert from "node:assert/strict";
import test from "node:test";
import { coordinateResearch } from "@/lib/research/coordinator";
import { ResearchProviderError, type ResearchProvider } from "@/lib/research/types";

const input = { startup: "Example startup", website: "https://example.com" };

function provider(provider: ResearchProvider["provider"], research: ResearchProvider["research"]): ResearchProvider {
  return { provider, research };
}

test("continues with Tavily evidence when Gemini is rate-limited", async () => {
  const result = await coordinateResearch(input, [
    provider("Gemini", async () => { throw new ResearchProviderError("Quota exceeded", 429); }),
    provider("Tavily", async () => ({ provider: "Tavily", state: "success", candidates: [
      { title: "Example company", summary: "Official company information.", url: "https://example.com", provider: "Tavily" },
      { title: "Example competitors", summary: "Independent competitive context.", url: "https://news.example.com/competition", provider: "Tavily" },
      { title: "Example market", summary: "Market context.", url: "https://research.example.com/market", provider: "Tavily" },
    ] })),
    provider("Reddit", async () => ({ provider: "Reddit", state: "skipped", candidates: [], detail: "OAuth credentials not configured" })),
  ]);

  const gemini = result.providerStatuses.find((item) => item.provider === "Gemini");
  assert.equal(gemini?.state, "failed");
  assert.equal(gemini?.httpStatus, 429);
  assert.equal(gemini?.errorType, "rate_limit");
  assert.equal(result.status, "Sufficient");
  assert.equal(result.evidence.length, 3);
});

test("deduplicates equivalent URLs while preserving the primary provider", async () => {
  const result = await coordinateResearch(input, [
    provider("Gemini", async () => ({ provider: "Gemini", state: "success", candidates: [
      { title: "Example source", summary: "Grounded summary.", url: "https://example.com/source?utm_source=gemini", provider: "Gemini" },
    ] })),
    provider("Tavily", async () => ({ provider: "Tavily", state: "success", candidates: [
      { title: "Example source", summary: "Tavily summary.", url: "https://example.com/source", provider: "Tavily" },
    ] })),
    provider("Reddit", async () => ({ provider: "Reddit", state: "skipped", candidates: [] })),
  ]);

  assert.equal(result.evidence.length, 1);
  assert.equal(result.evidence[0].provider, "Gemini");
  assert.equal(result.evidence[0].relatedUrls?.length, 2);
});

test("classifies authentication, server, timeout, and unknown provider failures", async () => {
  const scenarios = [
    [401, "authentication"],
    [503, "server"],
    [undefined, "timeout"],
    [undefined, "unknown"],
  ] as const;
  for (const [status, errorType] of scenarios) {
    const result = await coordinateResearch(input, [
      provider("Gemini", async () => { throw new ResearchProviderError("provider error", status, undefined, errorType); }),
    ]);
    assert.equal(result.providerStatuses[0].errorType, errorType);
    assert.equal(result.providerStatuses[0].httpStatus, status);
  }
});
