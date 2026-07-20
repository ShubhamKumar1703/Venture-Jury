import { GeminiError, reasonWithGemini } from "@/lib/gemini";

export class ReasoningError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

type GroqResponse = {
  choices?: Array<{ message?: { content?: string } }>;
  error?: { message?: string };
};

function parseJson(text: string): Record<string, unknown> {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new ReasoningError("The reasoning provider returned invalid structured data.");
  }
}

async function reasonWithGroq(prompt: string, maxOutputTokens: number, model: string): Promise<Record<string, unknown>> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new ReasoningError("Groq reasoning is selected but GROQ_API_KEY is not configured.");

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      temperature: 0.15,
      max_tokens: maxOutputTokens,
    }),
  });
  const body = await response.json() as GroqResponse;
  if (!response.ok) throw new ReasoningError(body.error?.message ?? "Groq reasoning failed.", response.status, Number(response.headers.get("retry-after")) || undefined);
  return parseJson(body.choices?.[0]?.message?.content ?? "");
}

function fallbackEligible(error: unknown): boolean {
  return !(error instanceof ReasoningError && (error.status === 401 || error.status === 403));
}

async function reasonWithGroqFallback(prompt: string, maxOutputTokens: number): Promise<Record<string, unknown>> {
  const primary = process.env.GROQ_REASONING_MODEL ?? "llama-3.3-70b-versatile";
  const fallback = process.env.GROQ_FALLBACK_MODEL;
  try {
    return await reasonWithGroq(prompt, maxOutputTokens, primary);
  } catch (error) {
    if (!fallback || fallback === primary || !fallbackEligible(error)) throw error;
    const status = error instanceof ReasoningError && error.status ? ` (HTTP ${error.status})` : "";
    console.warn(`[Reasoner] Groq primary ${primary} failed${status}; attempting fallback ${fallback}.`);
    return reasonWithGroq(prompt, maxOutputTokens, fallback);
  }
}

export async function reason(prompt: string, maxOutputTokens: number): Promise<Record<string, unknown>> {
  const provider = process.env.REASONING_PROVIDER ?? "gemini";
  if (provider === "groq") return reasonWithGroqFallback(prompt, maxOutputTokens);
  try {
    return await reasonWithGemini(prompt, maxOutputTokens);
  } catch (error) {
    if (error instanceof GeminiError) throw new ReasoningError(error.message, error.status, error.retryAfterSeconds);
    throw error;
  }
}
