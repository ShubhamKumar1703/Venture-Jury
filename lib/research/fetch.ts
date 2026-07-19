import { ResearchProviderError } from "@/lib/research/types";

const RESEARCH_TIMEOUT_MS = 15_000;

export async function fetchResearch(input: RequestInfo | URL, init: RequestInit, timeoutMs = RESEARCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) throw new ResearchProviderError(`Request timed out after ${timeoutMs}ms.`, undefined, undefined, "timeout");
    if (error instanceof Error) throw new ResearchProviderError(error.message, undefined, undefined, "unknown");
    throw new ResearchProviderError("Research request failed.", undefined, undefined, "unknown");
  } finally {
    clearTimeout(timer);
  }
}
