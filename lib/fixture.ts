import { readFile } from "node:fs/promises";
import path from "node:path";
import type { AnalysisResult, StartupInput } from "@/lib/types";

interface RecordedFixture {
  input: StartupInput;
  analysis: AnalysisResult;
}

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

  const fixturePath = path.join(process.cwd(), "fixtures", "recorded-analysis.json");
  let parsed: RecordedFixture;
  try {
    parsed = JSON.parse(await readFile(fixturePath, "utf8")) as RecordedFixture;
  } catch {
    throw new Error("Fixture mode needs fixtures/recorded-analysis.json from a real recorded session.");
  }

  if (comparable(parsed.input) !== comparable(input)) {
    throw new Error("This development fixture does not match the exact intake. Switch VENTURE_JURY_MODE to live for new research.");
  }
  return parsed.analysis;
}
