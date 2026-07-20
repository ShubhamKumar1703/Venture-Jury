import type { ResearchPlan, ResearchQuestion, ResearchQuestionId, StartupInput } from "@/lib/types";

const MAX_SUBJECT_CHARACTERS = 180;
const PLACEHOLDER_HOSTS = new Set(["example.com", "www.example.com", "localhost", "127.0.0.1"]);

const QUESTION_DEFINITIONS: Array<Omit<ResearchQuestion, "query"> & { suffix: string }> = [
  { id: "problem", label: "Problem validation", question: "Is there attributable public evidence that this customer problem exists?", suffix: "problem pain points challenges India", matchTerms: ["pain", "problem", "challenge", "irrigation", "pest", "fertilizer", "yield"] },
  { id: "market", label: "Market demand", question: "What public evidence describes market size, demand, or category growth?", suffix: "market size growth demand India", matchTerms: ["market", "growth", "size", "demand", "forecast"] },
  { id: "competition", label: "Competitive landscape", question: "Which existing companies, products, or alternatives address this problem?", suffix: "competitors alternatives startups India", matchTerms: ["competitor", "alternative", "startup", "incumbent"] },
  { id: "customer", label: "Customer voice", question: "Are target users publicly discussing pain, workarounds, or adoption barriers?", suffix: "farmers customer reviews discussions adoption India", matchTerms: ["farmer", "customer", "review", "discussion", "workaround"] },
  { id: "commercial", label: "Commercial proof", question: "What public evidence exists for funding, pricing, business model, traction, or adoption?", suffix: "funding pricing subscription business model customer adoption", matchTerms: ["funding", "pricing", "subscription", "revenue", "traction", "business model"] },
  { id: "technical", label: "Technical feasibility", question: "What credible evidence supports or limits the proposed technical approach?", suffix: "technical feasibility research satellite IoT drone precision agriculture", matchTerms: ["satellite", "iot", "drone", "precision", "digital twin", "feasibility"] },
  { id: "regulatory", label: "Regulatory considerations", question: "Which relevant public regulations, policies, or compliance constraints apply?", suffix: "India regulation policy compliance drone data agriculture", matchTerms: ["regulation", "policy", "compliance", "license", "subsidy", "privacy"] },
];

function normalized(value?: string) {
  return value?.replace(/\s+/g, " ").trim() ?? "";
}

function truncateAtWordBoundary(value: string, limit: number) {
  if (value.length <= limit) return value;
  const clipped = value.slice(0, Math.max(0, limit - 1));
  const boundary = clipped.lastIndexOf(" ");
  return `${(boundary > 0 ? clipped.slice(0, boundary) : clipped).trim()}…`;
}

function usableWebsite(value?: string) {
  if (!value) return false;
  try {
    return !PLACEHOLDER_HOSTS.has(new URL(value.startsWith("http") ? value : `https://${value}`).hostname.toLowerCase());
  } catch {
    return false;
  }
}

function subject(input: StartupInput) {
  const firstContextSentence = normalized(input.context).split(/[.!?]/)[0] ?? "";
  return truncateAtWordBoundary([normalized(input.startup), firstContextSentence].filter(Boolean).join(" "), MAX_SUBJECT_CHARACTERS);
}

export function createResearchPlan(input: StartupInput): ResearchPlan {
  const classification: ResearchPlan["classification"] = usableWebsite(input.website)
    ? "Existing company"
    : input.context ? "New concept"
      : input.startup.trim().split(/\s+/).length > 2 ? "Existing market" : "Ambiguous";
  const researchSubject = subject(input);
  return {
    classification,
    questions: QUESTION_DEFINITIONS.map(({ suffix, ...question }) => ({
      ...question,
      query: `${researchSubject} ${suffix}`.trim(),
    })),
  };
}

export function researchQuestionMatches(text: string, plan: ResearchPlan): ResearchQuestionId[] {
  const normalizedText = text.toLowerCase();
  return plan.questions.filter((question) => question.matchTerms.some((term) => normalizedText.includes(term))).map((question) => question.id);
}
