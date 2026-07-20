import assert from "node:assert/strict";
import test from "node:test";
import { researchWithGemini } from "@/lib/gemini";

function restoreEnvironment(name: string, value: string | undefined): void {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

test("records a successful Gemini response with no attributable grounding sources", async (context) => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  context.after(() => {
    globalThis.fetch = originalFetch;
    restoreEnvironment("GEMINI_API_KEY", originalKey);
  });
  process.env.GEMINI_API_KEY = "test-key";
  globalThis.fetch = async () => new Response(JSON.stringify({
    candidates: [{ content: { parts: [{ text: "No attributable sources found." }] }, finishReason: "STOP" }],
    modelVersion: "gemini-2.5-flash",
  }), { status: 200 });

  const result = await researchWithGemini({ startup: "Example" });
  assert.equal(result.candidates.length, 0);
  assert.equal(result.detail, "No attributable grounding sources returned.");
  assert.deepEqual(result.diagnostics, {
    httpStatus: 200,
    finishReason: "STOP",
    textLength: 30,
    groundingMetadataPresent: false,
    groundingChunkCount: 0,
    usableGroundingChunkCount: 0,
    groundingSupportCount: 0,
    blockReason: undefined,
    modelVersion: "gemini-2.5-flash",
  });
});

test("resolves Google grounding redirects while preserving the original URL", async (context) => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GEMINI_API_KEY;
  context.after(() => {
    globalThis.fetch = originalFetch;
    restoreEnvironment("GEMINI_API_KEY", originalKey);
  });
  process.env.GEMINI_API_KEY = "test-key";
  const redirectUrl = "https://vertexaisearch.cloud.google.com/grounding-api-redirect/example";
  globalThis.fetch = async (input) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes("generativelanguage.googleapis.com")) return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: "Grounded." }] }, finishReason: "STOP", groundingMetadata: { groundingChunks: [{ web: { uri: redirectUrl, title: "Yulu" } }], groundingSupports: [] } }],
    }), { status: 200 });
    const response = new Response("", { status: 200, headers: { "x-test": "redirect" } });
    Object.defineProperty(response, "url", { value: "https://www.yulu.bike/" });
    return response;
  };

  const result = await researchWithGemini({ startup: "Yulu" });
  assert.equal(result.candidates[0].originalUrl, redirectUrl);
  assert.equal(result.candidates[0].url, "https://www.yulu.bike/");
  assert.equal(result.diagnostics?.usableGroundingChunkCount, 1);
});
