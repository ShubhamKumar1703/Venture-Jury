import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { AnalysisResult, StartupInput } from "@/lib/types";

interface RecordedFixture {
  input: StartupInput;
  analysis: AnalysisResult;
  recordedAt?: string;
}

const FIXTURE_DIRECTORY = path.join(process.cwd(), "fixtures");
const FIXTURE_PATH = path.join(FIXTURE_DIRECTORY, "recorded-analysis.json");

function comparable(input: StartupInput) {
  return JSON.stringify({
    startup: input.startup.trim().toLowerCase(),
    website: input.website?.trim().toLowerCase() ?? "",
    context: input.context?.trim().toLowerCase() ?? "",
  });
}

/** Development-only replay of an explicitly recorded, real session. No fixture ships with the app. */
export async function loadMatchingFixture(input: StartupInput): Promise<AnalysisResult | null> {
  if (process.env.VENTURE_JURY_MODE !== "fixture") return null;
  if (process.env.NODE_ENV === "production") throw new Error("Fixture mode is disabled in production.");

  let parsed: RecordedFixture;
  try {
    parsed = JSON.parse(await readFile(FIXTURE_PATH, "utf8")) as RecordedFixture;
  } catch {
    throw new Error("Fixture mode needs fixtures/recorded-analysis.json from a real recorded session.");
  }

  if (comparable(parsed.input) !== comparable(input)) {
    throw new Error("This development fixture does not match the exact intake. Switch VENTURE_JURY_MODE to live for new research.");
  }
  return parsed.analysis;
}

/** Records only a real, non-empty development session when explicitly enabled. */
export async function recordLiveFixture(input: StartupInput, analysis: AnalysisResult): Promise<void> {
  const enabled = process.env.VENTURE_JURY_RECORD_FIXTURE === "true" && process.env.NODE_ENV !== "production";
  if (!enabled || analysis.metadata.source !== "live" || analysis.research.evidence.length === 0 || analysis.warnings.length > 0) return;

  try {
    await mkdir(FIXTURE_DIRECTORY, { recursive: true });
    const temporaryPath = `${FIXTURE_PATH}.tmp`;
    const fixture: RecordedFixture = { input, analysis, recordedAt: new Date().toISOString() };
    await writeFile(temporaryPath, JSON.stringify(fixture, null, 2), "utf8");
    await rename(temporaryPath, FIXTURE_PATH);
    console.info("[Research Coordinator] Recorded a real development fixture.");
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown filesystem failure.";
    console.warn(`[Research Coordinator] Could not record development fixture: ${detail}`);
  }
}
