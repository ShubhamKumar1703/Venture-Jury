import assert from "node:assert/strict";
import test from "node:test";
import { chairPacket, crossExaminationPacket, specialistPacket } from "@/lib/committee-context";
import type { EvidenceIntelligence, ResearchResult } from "@/lib/types";

const research: ResearchResult = {
  entityLabel: "Example",
  status: "Sufficient",
  summary: "Example research",
  customerVoiceStatus: "Available",
  providerStatuses: [],
  evidence: [
    { id: "E1", title: "Market report", summary: "Market summary", groundedClaim: "Demand is growing.", url: "https://market.example", provider: "Gemini", sourceType: "Market research", publishedDate: new Date().toISOString(), confidence: 0.9, category: "Market", strength: "High", strengthRationale: "Example" },
    { id: "E2", title: "Company page", summary: "Company summary", groundedClaim: "The company describes pricing.", url: "https://company.example", provider: "Tavily", sourceType: "Official", publishedDate: null, confidence: 0.6, category: "Company", strength: "Low", strengthRationale: "Example" },
  ],
};

const intelligence: EvidenceIntelligence = {
  quality: { evidenceCount: 2, sourceCount: 2, providerCount: 2, averageConfidence: 0.75, independentSourceCount: 1, conflictCount: 0, freshness: "High", confidenceCeiling: "Medium" },
  customerVoice: { status: "Absent", discussionCount: 0, providerCount: 0, averageConfidence: null, evidenceIds: [] },
  claims: [{ id: "C1", category: "Market", claim: { text: "Demand is growing.", type: "evidence", evidenceIds: ["E1"] }, businessImplication: { text: "Demand may support a business.", type: "inference", evidenceIds: ["E1"] }, investmentImplication: { text: "More diligence is required.", type: "inference", evidenceIds: ["E1"] }, supportingEvidenceIds: ["E1"], contradictingEvidenceIds: [], verification: "Single source", evidenceWeight: 0.6, providerAgreement: "Single-provider" }],
  conflicts: [],
  warnings: [],
};

test("creates role-specific and claim-specific evidence packets", () => {
  const market = specialistPacket("Market Analyst", research, intelligence);
  const business = specialistPacket("Business Analyst", research, intelligence);
  const risk = specialistPacket("Risk Partner", research, intelligence);
  const cross = crossExaminationPacket(research, intelligence, ["E1"]);

  assert.match(market, /Market summary/);
  assert.doesNotMatch(market, /Company summary/);
  assert.match(business, /Company summary/);
  assert.doesNotMatch(business, /Market summary/);
  assert.match(risk, /Company summary/);
  assert.match(cross, /Market summary/);
  assert.doesNotMatch(cross, /Company summary/);
});

test("keeps Chair traceability without raw evidence content", () => {
  const packet = chairPacket(research, intelligence, [], null, [], { agreement: 100, supportive: 0, cautious: 1, critical: 0, undetermined: 0, primaryTension: "Example" });
  assert.match(packet, /E1/);
  assert.match(packet, /Market report/);
  assert.doesNotMatch(packet, /Market summary/);
  assert.doesNotMatch(packet, /https:\/\/market\.example/);
  assert.match(packet, /Demand is growing\./);
});
