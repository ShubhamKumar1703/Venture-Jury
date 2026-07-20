import assert from "node:assert/strict";
import test from "node:test";
import { reason } from "@/lib/reasoner";

function restoreEnvironment(name: string, value: string | undefined): void {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

test("uses the configured GPT-OSS fallback after a failed Llama response", async (context) => {
  const originalFetch = globalThis.fetch;
  const originalProvider = process.env.REASONING_PROVIDER;
  const originalModel = process.env.GROQ_REASONING_MODEL;
  const originalFallback = process.env.GROQ_FALLBACK_MODEL;
  const originalKey = process.env.GROQ_API_KEY;
  context.after(() => {
    globalThis.fetch = originalFetch;
    restoreEnvironment("REASONING_PROVIDER", originalProvider);
    restoreEnvironment("GROQ_REASONING_MODEL", originalModel);
    restoreEnvironment("GROQ_FALLBACK_MODEL", originalFallback);
    restoreEnvironment("GROQ_API_KEY", originalKey);
  });

  process.env.REASONING_PROVIDER = "groq";
  process.env.GROQ_REASONING_MODEL = "llama-3.3-70b-versatile";
  process.env.GROQ_FALLBACK_MODEL = "openai/gpt-oss-120b";
  process.env.GROQ_API_KEY = "test-key";
  const models: string[] = [];
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { model: string };
    models.push(body.model);
    if (models.length === 1) return new Response(JSON.stringify({ error: { message: "Primary unavailable" } }), { status: 503 });
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"result":"fallback"}' } }] }), { status: 200 });
  };

  assert.deepEqual(await reason("Return JSON.", 20), { result: "fallback" });
  assert.deepEqual(models, ["llama-3.3-70b-versatile", "openai/gpt-oss-120b"]);
});
