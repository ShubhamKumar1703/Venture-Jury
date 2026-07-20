import assert from "node:assert/strict";
import test from "node:test";
import { evidenceVerdictSummary } from "@/lib/committee";
import { evidenceCoverage } from "@/lib/evidence-intelligence";
import type { ResearchResult } from "@/lib/types";

const research: ResearchResult = {
  entityLabel: "FarmTwin",
  status: "Limited",
  summary: "Example",
  customerVoiceStatus: "Insufficient",
  providerStatuses: [],
  evidence: [
    { id: "E1", title: "Agriculture market report", summary: "A market report documents the category.", groundedClaim: "A market report documents the category.", url: "https://research.example/market", provider: "Tavily", sourceType: "Market research", publishedDate: null, confidence: 0.76, category: "Market", strength: "Medium", strengthRationale: "Example", researchQuestionIds: ["market"], evidenceLevels: ["Category"] },
    { id: "E2", title: "Technical review", summary: "A technical review documents the approach.", groundedClaim: "A technical review documents the approach.", url: "https://research.example/technical", provider: "Tavily", sourceType: "Academic", publishedDate: null, confidence: 0.78, category: "Technology", strength: "Medium", strengthRationale: "Example", researchQuestionIds: ["technical"], evidenceLevels: ["Category", "Technical"] },
  ],
};

test("uses evidence levels to report supported areas without implying startup traction", () => {
  const summary = evidenceVerdictSummary(research);
  assert.equal(summary.supportedFindings.length, 2);
  assert.ok(summary.supportedFindings.every((item) => item.evidenceIds.length > 0));
  assert.ok(summary.missingEvidence.includes("Customer validation"));
  assert.ok(summary.missingEvidence.includes("Company-specific traction, customers, revenue, or funding"));
});

test("coverage is derived from the same admitted evidence semantics", () => {
  const coverage = evidenceCoverage(research, { evidenceCount: 2, sourceCount: 2, providerCount: 1, averageConfidence: 0.77, independentSourceCount: 2, conflictCount: 0, freshness: "Unknown", confidenceCeiling: "Low" });
  assert.equal(coverage.find((item) => item.area === "Market")?.status, "Limited");
  assert.equal(coverage.find((item) => item.area === "Customer voice")?.status, "Missing");
});
