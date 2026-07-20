import { runCommittee, unavailableVerdict } from "@/lib/committee";
import { baselineEvidenceIntelligence } from "@/lib/evidence-intelligence";
import { loadMatchingFixture, recordLiveFixture } from "@/lib/fixture";
import { GeminiError } from "@/lib/gemini";
import { researchStartup } from "@/lib/research/coordinator";
import { assessFirstPrinciples } from "@/lib/venture-partner";
import type { AnalysisResult, CoverageItem, ResearchResult, RunMetadata, StartupInput } from "@/lib/types";

export const runtime = "nodejs";

type StageName = "research" | "committee" | "cross-examination" | "chair";
type StageState = "active" | "complete" | "limited";

const EMPTY_COVERAGE: CoverageItem[] = [
  "Market", "Customer voice", "Business", "Competition", "Financial", "Legal / regulatory",
].map((area) => ({ area: area as CoverageItem["area"], status: "Missing", rationale: "Live public research was unavailable." }));
const CACHE_TTL_MS = 45 * 60 * 1000;
const researchCache = new Map<string, { research: ResearchResult; retrievedAt: string; expiresAt: number }>();
const analysisCache = new Map<string, { analysis: AnalysisResult; expiresAt: number }>();

function validInput(value: unknown): StartupInput | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const startup = typeof record.startup === "string" ? record.startup.trim() : "";
  const website = typeof record.website === "string" ? record.website.trim() : "";
  const context = typeof record.context === "string" ? record.context.trim() : "";
  if (!startup && !website && !context) return null;
  return { startup: startup || context || website, website: website || undefined, context: context || undefined };
}

function placeholderWebsite(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const hostname = new URL(value.trim().startsWith("http") ? value.trim() : `https://${value.trim()}`).hostname.toLowerCase();
    return hostname === "example.com" || hostname === "www.example.com" || hostname === "localhost" || hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

function unavailableResearch(input: StartupInput, detail: string): ResearchResult {
  return {
    entityLabel: input.startup,
    status: "Unavailable",
    summary: detail,
    evidence: [],
    providerStatuses: [],
    customerVoiceStatus: "Insufficient",
  };
}

function cacheKey(input: StartupInput) {
  return JSON.stringify({
    startup: input.startup.trim().toLowerCase(),
    website: input.website?.trim().toLowerCase() ?? "",
    context: input.context?.trim().toLowerCase() ?? "",
  });
}

function analysisCacheKey(input: StartupInput) {
  return JSON.stringify({
    input: cacheKey(input),
    reasoningProvider: reasoningProvider(),
    groqModel: process.env.GROQ_REASONING_MODEL ?? "llama-3.3-70b-versatile",
    groqFallbackModel: process.env.GROQ_FALLBACK_MODEL ?? "",
  });
}

function reasoningProvider(): RunMetadata["reasoningProvider"] {
  return process.env.REASONING_PROVIDER === "groq" ? "groq" : "gemini";
}

function unavailableMessage(error: unknown) {
  if (error instanceof GeminiError && error.status === 429) {
    return `Live research is temporarily rate-limited. Retry${error.retryAfterSeconds ? ` in about ${error.retryAfterSeconds} seconds` : " in a few minutes"}.`;
  }
  return error instanceof Error ? error.message : "Venture Jury could not complete live research.";
}

export async function POST(request: Request) {
  const payload = await request.json().catch(() => null);
  if (payload && typeof payload === "object" && placeholderWebsite((payload as Record<string, unknown>).website)) {
    return Response.json({ error: "Use a real public website or leave the optional website field blank." }, { status: 400 });
  }
  const input = validInput(payload);
  if (!input) return Response.json({ error: "Enter a startup name, public URL, or concise concept." }, { status: 400 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (type: string, payload: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type, payload })}\n\n`));
      const sendStage = (stage: StageName, state: StageState, label: string) => send("stage", { stage, state, label });
      const replayAnalysis = (analysis: AnalysisResult) => {
        sendStage("research", "active", "Evidence dossier is being replayed.");
        analysis.research.providerStatuses.forEach((provider) => send("provider", provider));
        send("research", analysis.research);
        sendStage("research", "complete", "Evidence dossier ready.");
        sendStage("committee", "active", "The committee is replaying its recorded positions.");
        if (analysis.intelligence) send("intelligence", analysis.intelligence);
        if (analysis.expertAssessment) send("expert", analysis.expertAssessment);
        analysis.reviews.forEach((review) => send("review", review));
        sendStage("committee", "complete", "Committee positions ready.");
        if (analysis.trace) {
          sendStage("cross-examination", "active", "The material claim is being challenged.");
          send("trace", analysis.trace);
          sendStage("cross-examination", "complete", "Evidence review complete.");
        }
        sendStage("chair", "active", "The Chair is reviewing the record.");
        sendStage("chair", "complete", "The Chair has concluded.");
        send("complete", analysis);
      };
      try {
        const fixture = await loadMatchingFixture(input);
        if (fixture) {
          const analysis = { ...fixture, metadata: { ...fixture.metadata, source: "fixture" as const, reasoningProvider: reasoningProvider() } };
          send("status", { label: "Development fixture replaying an explicitly recorded committee session." });
          replayAnalysis(analysis);
          return;
        }

        const key = cacheKey(input);
        const analysisKey = analysisCacheKey(input);
        const now = Date.now();
        const cachedAnalysis = analysisCache.get(analysisKey);
        if (cachedAnalysis && cachedAnalysis.expiresAt > now) {
          const analysis = { ...cachedAnalysis.analysis, metadata: { ...cachedAnalysis.analysis.metadata, source: "cached-analysis" as const } };
          send("status", { label: "Replaying a source-checked cached committee session." });
          replayAnalysis(analysis);
          return;
        }

        send("status", { label: "Research Coordinator is resolving the startup and gathering public evidence." });
        sendStage("research", "active", "Research providers are gathering public evidence.");
        const cachedResearch = researchCache.get(key);
        const hasCachedResearch = Boolean(cachedResearch && cachedResearch.expiresAt > now);
        const research = hasCachedResearch
          ? cachedResearch!.research
          : await researchStartup(input, { onProviderComplete: (provider) => send("provider", provider) });
        const researchRetrievedAt = hasCachedResearch ? cachedResearch!.retrievedAt : new Date().toISOString();
        if (hasCachedResearch) research.providerStatuses.forEach((provider) => send("provider", provider));
        if (!hasCachedResearch) researchCache.set(key, { research, retrievedAt: researchRetrievedAt, expiresAt: now + CACHE_TTL_MS });
        send("research", research);
        sendStage("research", research.status === "Unavailable" ? "limited" : "complete", research.status === "Unavailable" ? "Public evidence is unavailable." : "Evidence dossier is ready for review.");

        send("status", { label: hasCachedResearch ? "Reusing source-checked research; the committee is independently reviewing the dossier." : "The committee is independently reviewing the shared evidence dossier." });
        sendStage("committee", "active", "Specialists are forming independent evidence-bound positions.");
        let traceWasStreamed = false;
        send("status", { label: "The Venture Partner is independently evaluating the idea from first principles." });
        const [committee, expertAssessment] = await Promise.all([
          runCommittee(research, {
          onIntelligenceReady: (intelligence) => {
            send("intelligence", intelligence);
            send("status", { label: "Evidence claims, conflicts, agreement, and uncertainty limits are verified." });
          },
          onReviewComplete: (review) => {
            send("review", review);
            send("status", { label: `${review.role} has entered a position.` });
          },
          onTraceComplete: (trace) => {
            traceWasStreamed = true;
            sendStage("cross-examination", "active", "Risk is challenging a material claim.");
            send("trace", trace);
          },
          onTraceUnavailable: () => sendStage("cross-examination", "limited", "Cross-examination could not be completed."),
          onChairStart: () => {
            sendStage("committee", "complete", "The committee record is complete.");
            if (traceWasStreamed) sendStage("cross-examination", "complete", "Evidence review is complete.");
            sendStage("chair", "active", "The Chair is weighing the evidence and dissent.");
            send("status", { label: "The Chair is issuing an evidence-linked verdict." });
          },
          }),
          assessFirstPrinciples(input).catch(() => null),
        ]);
        if (expertAssessment) send("expert", expertAssessment);
        const warnings = [...committee.warnings, ...(expertAssessment ? [] : ["The Venture Partner assessment was unavailable; the evidence-based verdict is unchanged."])];
        if (warnings.length > 0) send("status", { label: warnings.join(" ") });

        const analysis: AnalysisResult = {
          research,
          ...committee,
          expertAssessment: expertAssessment ?? undefined,
          warnings,
          metadata: { source: hasCachedResearch ? "cached-research" : "live", reasoningProvider: reasoningProvider(), researchRetrievedAt },
        };
        if (warnings.length === 0) analysisCache.set(analysisKey, { analysis, expiresAt: now + CACHE_TTL_MS });
        await recordLiveFixture(input, analysis);
        sendStage("chair", "complete", "The Chair has concluded.");
        send("complete", analysis);
      } catch (error) {
        const fixtureMode = process.env.VENTURE_JURY_MODE === "fixture";
        const message = unavailableMessage(error);
        const research = unavailableResearch(input, message);
        send("research", research);
        sendStage("research", "limited", "Research could not be completed.");
        sendStage("chair", "limited", "The Chair cannot convene without public evidence.");
        send("complete", {
          research,
          intelligence: baselineEvidenceIntelligence(research),
          reviews: [],
          trace: null,
          coverage: EMPTY_COVERAGE,
          chair: unavailableVerdict(research, message),
          warnings: [fixtureMode ? "Development fixture replay was unavailable, so the committee was not convened." : "Live research was unavailable, so the committee was not convened."],
          metadata: { source: fixtureMode ? "fixture" : "live", reasoningProvider: reasoningProvider(), researchRetrievedAt: new Date().toISOString() },
        });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" } });
}
