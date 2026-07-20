import assert from "node:assert/strict";
import test from "node:test";
import { normalizeFirstPrinciplesAssessment } from "@/lib/venture-partner";

test("labels Venture Partner output as hypothetical inference, risk, and recommendation", () => {
  const assessment = normalizeFirstPrinciplesAssessment({
    potential: "High",
    rationale: "The concept addresses a plausible operating problem.",
    inferences: ["Large farms may value prediction if deployment is reliable."],
    risks: ["Hardware deployment can slow adoption."],
    recommendations: ["Interview target farmers before building."],
    limitation: "This is first-principles reasoning, not evidence of FarmTwin traction.",
  });

  assert.equal(assessment.inferences[0]?.type, "inference");
  assert.equal(assessment.risks[0]?.type, "risk");
  assert.equal(assessment.recommendations[0]?.type, "recommendation");
  assert.match(assessment.limitation, /not evidence/i);
});
