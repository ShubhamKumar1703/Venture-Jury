import assert from "node:assert/strict";
import test from "node:test";
import { baselineEvidenceIntelligence, evidenceCoverage } from "@/lib/evidence-intelligence";
import { coordinateResearch } from "@/lib/research/coordinator";
import { ResearchProviderError, type ResearchProvider } from "@/lib/research/types";
import type { ResearchResult } from "@/lib/types";

const input = { startup: "Example startup", website: "https://example.com" };

function provider(provider: ResearchProvider["provider"], research: ResearchProvider["research"]): ResearchProvider {
  return { provider, research };
}

test("continues with Tavily evidence when Gemini is rate-limited", async () => {
  const result = await coordinateResearch(input, [
    provider("Gemini", async () => { throw new ResearchProviderError("Quota exceeded", 429); }),
    provider("Tavily", async () => ({ provider: "Tavily", state: "success", candidates: [
      { title: "Example company", summary: "Official company information.", url: "https://example.com", provider: "Tavily", researchQuestionIds: ["commercial"] },
      { title: "Example competitors", summary: "Independent competitive context.", url: "https://news.example.com/competition", provider: "Tavily", researchQuestionIds: ["competition"] },
      { title: "Example market", summary: "Market context.", url: "https://research.example.com/market", provider: "Tavily", researchQuestionIds: ["market"] },
      { title: "Example technical evidence", summary: "Technical feasibility context.", url: "https://research.example.com/technical", provider: "Tavily", researchQuestionIds: ["technical"] },
    ] })),
    provider("Reddit", async () => ({ provider: "Reddit", state: "skipped", candidates: [], detail: "OAuth credentials not configured" })),
  ]);

  const gemini = result.providerStatuses.find((item) => item.provider === "Gemini");
  assert.equal(gemini?.state, "failed");
  assert.equal(gemini?.httpStatus, 429);
  assert.equal(gemini?.errorType, "rate_limit");
  assert.equal(result.status, "Sufficient");
  assert.equal(result.evidence.length, 4);
});

test("deduplicates equivalent URLs while preserving the primary provider", async () => {
  const result = await coordinateResearch(input, [
    provider("Gemini", async () => ({ provider: "Gemini", state: "success", candidates: [
      { title: "Example source", summary: "Grounded summary.", url: "https://example.com/source?utm_source=gemini", provider: "Gemini", researchQuestionIds: ["market"] },
    ] })),
    provider("Tavily", async () => ({ provider: "Tavily", state: "success", candidates: [
      { title: "Example source", summary: "Tavily summary.", url: "https://example.com/source", provider: "Tavily", researchQuestionIds: ["market"] },
    ] })),
    provider("Reddit", async () => ({ provider: "Reddit", state: "skipped", candidates: [] })),
  ]);

  assert.equal(result.evidence.length, 1);
  assert.equal(result.evidence[0].provider, "Gemini");
  assert.equal(result.evidence[0].relatedUrls?.length, 2);
  assert.deepEqual(result.evidence[0].supportingProviders, ["Gemini", "Tavily"]);
  assert.equal(result.evidence[0].mergedSourceCount, 2);
});

test("preserves a targeted provider's research-question attribution", async () => {
  const result = await coordinateResearch(input, [
    provider("Tavily", async () => ({ provider: "Tavily", state: "success", candidates: [
      { title: "Market overview", summary: "The article mentions a customer adoption challenge.", url: "https://research.example.com/overview", provider: "Tavily", researchQuestionIds: ["market"] },
    ] })),
  ]);

  assert.deepEqual(result.evidence[0]?.researchQuestionIds, ["market"]);
});

test("computes an evidence-quality confidence ceiling and coverage metrics", () => {
  const research: ResearchResult = {
    entityLabel: "Example startup",
    status: "Sufficient",
    summary: "Example",
    customerVoiceStatus: "Available",
    providerStatuses: [],
    evidence: [
      { id: "E1", title: "Market report", summary: "Market demand", groundedClaim: "Market demand is described.", url: "https://research.example.com/a", provider: "Gemini", supportingProviders: ["Gemini", "Tavily"], mergedSourceCount: 2, sourceType: "Market research", publishedDate: new Date().toISOString(), confidence: 0.84, category: "Market", strength: "High", strengthRationale: "Example" },
      { id: "E2", title: "Customer review", summary: "Users report a problem", groundedClaim: "Users report a recurring problem.", url: "https://reddit.com/r/example", provider: "Reddit", supportingProviders: ["Reddit"], mergedSourceCount: 1, sourceType: "Customer voice", publishedDate: null, confidence: 0.58, category: "Customer voice", strength: "Low", strengthRationale: "Example" },
      { id: "E3", title: "Company page", summary: "Company offering", groundedClaim: "The company describes its offering.", url: "https://example.com", provider: "Tavily", supportingProviders: ["Tavily"], mergedSourceCount: 1, sourceType: "Official", publishedDate: null, confidence: 0.9, category: "Company", strength: "High", strengthRationale: "Example" },
    ],
  };
  const intelligence = baselineEvidenceIntelligence(research);
  const coverage = evidenceCoverage(research, intelligence.quality);
  assert.equal(intelligence.quality.confidenceCeiling, "High");
  assert.equal(intelligence.customerVoice.status, "Sparse");
  assert.equal(coverage.find((item) => item.area === "Market")?.metrics?.sourceCount, 2);
  assert.equal(coverage.find((item) => item.area === "Market")?.status, "Covered");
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
