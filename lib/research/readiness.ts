import { access } from "node:fs/promises";
import path from "node:path";
import type { EvidenceProvider } from "@/lib/types";

export interface ProviderReadiness {
  provider: EvidenceProvider;
  configured: boolean;
  detail: string;
}

export interface ResearchReadiness {
  providers: ProviderReadiness[];
  fixtureMode: "live" | "fixture";
  fixtureRecordingEnabled: boolean;
  recordedFixtureAvailable: boolean;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function getResearchReadiness(): Promise<ResearchReadiness> {
  const fixtureMode = process.env.VENTURE_JURY_MODE === "fixture" ? "fixture" : "live";
  const fixtureRecordingEnabled = process.env.VENTURE_JURY_RECORD_FIXTURE === "true" && process.env.NODE_ENV !== "production";
  return {
    providers: [
      { provider: "Gemini", configured: Boolean(process.env.GEMINI_API_KEY), detail: "Configured means credential present; live quota is checked during research." },
      { provider: "Tavily", configured: Boolean(process.env.TAVILY_API_KEY), detail: "Configured means credential present; live quota is checked during research." },
      { provider: "Reddit", configured: Boolean(process.env.REDDIT_CLIENT_ID && process.env.REDDIT_CLIENT_SECRET), detail: "Requires both OAuth client credentials." },
    ],
    fixtureMode,
    fixtureRecordingEnabled,
    recordedFixtureAvailable: await fileExists(path.join(process.cwd(), "fixtures", "recorded-analysis.json")),
  };
}
