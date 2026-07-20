import type { EvidenceCategory, EvidenceItem, EvidenceLevel, EvidenceProvider, EvidenceStrength, ResearchQuestionId, StartupInput } from "@/lib/types";
import type { EvidenceCandidate } from "@/lib/research/types";

const PROVIDER_PRIORITY: Record<EvidenceProvider, number> = { Gemini: 3, Tavily: 2, Reddit: 1 };

function primaryDomain(website?: string): string | undefined {
  if (!website) return undefined;
  try {
    return new URL(website.startsWith("http") ? website : `https://${website}`).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return undefined;
  }
}

function sourceType(candidate: EvidenceCandidate, domain?: string): EvidenceItem["sourceType"] {
  if (candidate.sourceType) return candidate.sourceType;
  const host = new URL(candidate.url).hostname.replace(/^www\./, "").toLowerCase();
  const identity = `${host} ${candidate.title}`.toLowerCase();
  if (domain && (host === domain || host.endsWith(`.${domain}`) || identity.includes(domain))) return "Official";
  if (/(reddit|news\.ycombinator|producthunt)/.test(identity)) return "Customer voice";
  if (/(g2\.com|capterra|trustpilot|play\.google|apps\.apple)/.test(identity)) return "Review";
  if (/(techcrunch|forbes|reuters|bloomberg|venturebeat|theinformation)/.test(identity)) return "News";
  if (/(gartner|mckinsey|statista|grandviewresearch)/.test(identity)) return "Market research";
  if (/(market research|market report|market size|market forecast)/.test(identity)) return "Market research";
  if (/(\.edu\b|\.ac\.|arxiv|doi\.org|journal|\bstudy\b|\bpaper\b)/.test(identity)) return "Academic";
  return "Other";
}

function category(candidate: EvidenceCandidate, type: EvidenceItem["sourceType"], questionIds: ResearchQuestionId[]): EvidenceCategory {
  if (candidate.category) return candidate.category;
  if (type === "Customer voice" || type === "Review") return "Customer voice";
  if (type === "Market research") return "Market";
  if (type === "Official") return "Company";
  if (questionIds.includes("competition")) return "Competition";
  if (questionIds.includes("market")) return "Market";
  if (questionIds.includes("commercial")) return "Company";
  if (questionIds.includes("technical")) return "Technology";
  if (/(competitor|alternative|versus|vs\.? |incumbent)/i.test(`${candidate.title} ${candidate.summary}`)) return "Competition";
  if (/(ai|software|platform|technology|model)/i.test(`${candidate.title} ${candidate.summary}`)) return "Technology";
  return "Other";
}

function baseline(type: EvidenceItem["sourceType"]): number {
  if (type === "Official") return 0.9;
  if (type === "News" || type === "Market research") return 0.74;
  if (type === "Academic") return 0.78;
  if (type === "Customer voice" || type === "Review") return 0.58;
  return 0.5;
}

function confidence(candidate: EvidenceCandidate, type: EvidenceItem["sourceType"]): number {
  let value = baseline(type);
  if (typeof candidate.confidence === "number" && candidate.confidence >= 0 && candidate.confidence <= 1) value = (value * 0.65) + (candidate.confidence * 0.35);
  if (candidate.publishedDate) {
    const ageDays = (Date.now() - Date.parse(candidate.publishedDate)) / 86_400_000;
    if (ageDays >= 0 && ageDays <= 90) value += 0.05;
    if (ageDays > 1095) value -= 0.1;
  }
  if (candidate.provider === "Reddit") value = Math.min(value, 0.68);
  return Math.round(Math.max(0.2, Math.min(0.95, value)) * 100) / 100;
}

function strength(value: number, type: EvidenceItem["sourceType"]): [EvidenceStrength, string] {
  const label: EvidenceStrength = value >= 0.82 ? "High" : value >= 0.65 ? "Medium" : "Low";
  if (type === "Official") return [label, "Primary company source; confidence reflects relevance and recency."];
  if (type === "Customer voice" || type === "Review") return [label, "Anecdotal customer signal; useful for themes, not proof of broad demand."];
  if (type === "Academic") return [label, "Research source; confidence reflects relevance, recency, and whether its findings apply to the submitted concept."];
  return [label, "Public source confidence reflects authority, relevance, and available freshness metadata."];
}

function evidenceLevels(type: EvidenceItem["sourceType"], category: EvidenceCategory, questionIds: ResearchQuestionId[]): EvidenceLevel[] {
  const levels = new Set<EvidenceLevel>();
  if (type === "Market research" || type === "News" || type === "Academic" || questionIds.includes("market") || questionIds.includes("problem")) levels.add("Category");
  if (type === "Academic" || questionIds.includes("technical") || category === "Technology") levels.add("Technical");
  if (type === "Customer voice" || type === "Review") levels.add("Customer");
  if (questionIds.includes("commercial")) levels.add("Commercial");
  if (type === "Official" && category === "Company") levels.add("Company");
  return [...levels];
}

function canonicalUrl(value: string): string {
  try {
    const url = new URL(value);
    url.hash = "";
    ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"].forEach((key) => url.searchParams.delete(key));
    return url.toString().replace(/\/$/, "").toLowerCase();
  } catch {
    return value.trim().toLowerCase();
  }
}

function titleKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function hostForUrl(value: string): string {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function choosePrimary(candidates: EvidenceCandidate[]): EvidenceCandidate {
  return [...candidates].sort((left, right) => (PROVIDER_PRIORITY[right.provider] - PROVIDER_PRIORITY[left.provider]) || ((right.confidence ?? 0) - (left.confidence ?? 0)))[0];
}

export function normalizeEvidence(candidates: EvidenceCandidate[], input: StartupInput): EvidenceItem[] {
  const byUrl = new Map<string, EvidenceCandidate[]>();
  for (const candidate of candidates.filter((item) => item.title && item.summary && item.url)) {
    const key = canonicalUrl(candidate.url);
    byUrl.set(key, [...(byUrl.get(key) ?? []), candidate]);
  }

  const urlMerged = [...byUrl.values()].map((group) => {
    const primary = choosePrimary(group);
    return {
      primary,
      relatedUrls: [...new Set(group.map((item) => item.url))],
      supportingProviders: [...new Set(group.map((item) => item.provider))],
      researchQuestionIds: [...new Set(group.flatMap((item) => item.researchQuestionIds ?? []))],
    };
  });
  const byTitle = new Map<string, typeof urlMerged>();
  for (const item of urlMerged) {
    const key = `${hostForUrl(item.primary.url)}|${titleKey(item.primary.title)}`;
    byTitle.set(key, [...(byTitle.get(key) ?? []), item]);
  }

  const domain = primaryDomain(input.website);
  return [...byTitle.values()]
    .map((group) => {
      const primary = choosePrimary(group.map((item) => item.primary));
      const relatedUrls = [...new Set(group.flatMap((item) => item.relatedUrls))];
      const supportingProviders = [...new Set(group.flatMap((item) => item.supportingProviders))];
      const researchQuestionIds = [...new Set(group.flatMap((item) => item.researchQuestionIds))];
      const type = sourceType(primary, domain);
      const value = confidence(primary, type);
      const resolvedCategory = category(primary, type, researchQuestionIds);
      const [evidenceStrength, strengthRationale] = strength(value, type);
      return {
        title: primary.title,
        summary: primary.summary.slice(0, 320),
        groundedClaim: primary.summary.slice(0, 320),
        url: primary.url,
        originalUrl: primary.originalUrl,
        provider: primary.provider,
        sourceType: type,
        publishedDate: primary.publishedDate ?? null,
        confidence: value,
        category: resolvedCategory,
        evidenceLevels: evidenceLevels(type, resolvedCategory, researchQuestionIds),
        strength: evidenceStrength,
        strengthRationale,
        relatedUrls: relatedUrls.length > 1 ? relatedUrls : undefined,
        supportingProviders,
        mergedSourceCount: relatedUrls.length,
        researchQuestionIds: researchQuestionIds.length > 0 ? researchQuestionIds : undefined,
      };
    })
    .sort((left, right) => {
      const customerRank = (item: Omit<EvidenceItem, "id">) => item.category === "Customer voice" ? (item.provider === "Reddit" ? 0 : 1) : 2;
      const categoryRank = (item: Omit<EvidenceItem, "id">) => item.category === "Company" ? 0 : item.category === "Customer voice" ? 1 : item.category === "Competition" ? 2 : 3;
      return (categoryRank(left) - categoryRank(right)) || (customerRank(left) - customerRank(right)) || (PROVIDER_PRIORITY[right.provider] - PROVIDER_PRIORITY[left.provider]) || (right.confidence - left.confidence);
    })
    .slice(0, 10)
    .map((item, index) => ({ ...item, id: `E${index + 1}` }));
}
