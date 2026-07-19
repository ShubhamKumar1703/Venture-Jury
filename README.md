# Venture Jury

Venture Jury is a public-information due-diligence copilot. It turns a startup or concept into a live evidence dossier, an evidence-bound investment-committee debate, and a transparent decision-support verdict.

## What Phase 2 delivers

```text
Startup or concept
  → Gemini Google Search grounding
  → source-linked evidence dossier
  → Market, Customer Voice, Business, and Risk reviews
  → cross-examination decision trace
  → Chair verdict and evidence coverage
```

Every displayed substantive statement is classified as Evidence, Inference, or Assumption. The committee receives the same evidence dossier and cannot introduce uncited facts.

## Run locally

1. Install Node.js 20 or later.
2. Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY`.
3. Install dependencies with `npm install`.
4. Run `npm run dev`.
5. Open `http://localhost:3000`.

Build the production app with `npm run build`, then run it with `npm run start`.

## Runtime behavior

- Research uses Gemini 2.5 Flash with Google Search Grounding.
- Committee reasoning is separated from research behind a narrow provider boundary.
- Source links use the provider’s returned attribution metadata.
- If research is sparse, unavailable, or rate-limited, Venture Jury labels the limitation and returns an Insufficient evidence outcome instead of fabricating claims.
- Evidence dossiers and fully successful committee sessions are cached in memory for 45 minutes. The UI marks cached research and cached sessions; it never presents them as fresh live research.
- Calls use a compact evidence ledger, capped outputs, and paced committee turns. A 429 is surfaced to the user and is never immediately retried.
- Set `REASONING_PROVIDER=groq` and add `GROQ_API_KEY` to use Groq for committee reasoning while Gemini remains responsible for grounded research. This is optional; Gemini is the default.
- Development fixture mode only replays an explicitly recorded real session from `fixtures/recorded-analysis.json`, requires an exact input match, and is disabled in production. Fixture sessions are visibly labeled.

Only submit public information. Venture Jury is decision support, not investment advice.

## Build Week transparency

Venture Jury was built with Codex and GPT-5.6 Terra during OpenAI Build Week. The deployed runtime currently uses Gemini 2.5 Flash and Google Search Grounding so the project can run without paid OpenAI API credits.
