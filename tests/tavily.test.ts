import assert from "node:assert/strict";
import test from "node:test";
import { createResearchPlan } from "@/lib/research/plan";

test("creates bounded targeted queries for a long startup description", () => {
  const plan = createResearchPlan({
    startup: "FarmTwin",
    context: "AI platform for precision agriculture that creates a digital twin of every farm using satellite imagery, IoT sensors, weather forecasts, and drone imagery. It predicts irrigation schedules, pest outbreaks, fertilizer requirements, and crop yields for Indian farmers through a subscription SaaS model. Evaluate market demand, competition, technical feasibility, business model, customer adoption, and investment risks.",
  });

  assert.equal(plan.classification, "New concept");
  assert.equal(plan.questions.length, 7);
  assert.ok(plan.questions.every((question) => question.query.length <= 380));
  assert.deepEqual(plan.questions.map((question) => question.id), ["problem", "market", "competition", "customer", "commercial", "technical", "regulatory"]);
  assert.match(plan.questions.find((question) => question.id === "competition")?.query ?? "", /competitors alternatives startups India$/);
});
