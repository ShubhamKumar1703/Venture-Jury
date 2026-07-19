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

function parseJson(text: string): Record<string, unknown> {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new ReasoningError("The reasoning provider returned invalid structured data.");
  }
}

async function reasonWithGroq(prompt: string, maxOutputTokens: number): Promise<Record<string, unknown>> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new ReasoningError("Groq reasoning is selected but GROQ_API_KEY is not configured.");

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: process.env.GROQ_REASONING_MODEL ?? "llama-3.3-70b-versatile",
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      temperature: 0.15,
      max_tokens: maxOutputTokens,
    }),
  });
  const body = await response.json() as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } };
  if (!response.ok) throw new ReasoningError(body.error?.message ?? "Groq reasoning failed.", response.status, Number(response.headers.get("retry-after")) || undefined);
  return parseJson(body.choices?.[0]?.message?.content ?? "");
}

export async function reason(prompt: string, maxOutputTokens: number): Promise<Record<string, unknown>> {
  const provider = process.env.REASONING_PROVIDER ?? "gemini";
  if (provider === "groq") return reasonWithGroq(prompt, maxOutputTokens);
  try {
    return await reasonWithGemini(prompt, maxOutputTokens);
  } catch (error) {
    if (error instanceof GeminiError) throw new ReasoningError(error.message, error.status, error.retryAfterSeconds);
    throw error;
  }
}
