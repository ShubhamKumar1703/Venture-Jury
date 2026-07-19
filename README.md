# Venture Jury

Venture Jury is an evidence-first, public-information due-diligence copilot for startup and market concepts. It convenes an AI investment committee around an inspectable evidence dossier, lets the committee challenge a material claim, and produces a transparent decision-support verdict.

It is an MVP for OpenAI Build Week—not a trading product, CRM, or autonomous investment adviser.

## Current MVP

Phase 0 through Phase 5 are complete.

```text
Startup or concept
  ↓
Research Coordinator
  ├─ Gemini Search Grounding (primary)
  ├─ Tavily (market, competitor, and technology enrichment)
  └─ Reddit OAuth (optional customer voice)
  ↓
Normalized evidence dossier
  ↓
Market · Customer Voice · Business · Risk
  ↓
Cross-examination
  ↓
Chair verdict
```

The live experience streams real milestones: provider completion, evidence availability, each committee position, cross-examination, and the Chair’s conclusion. Cached and fixture sessions are explicitly labeled as replays.

## Product rules

- Every substantive committee statement is either **Evidence**, **Inference**, or **Assumption**.
- Evidence and inference statements must reference dossier evidence IDs; unsupported claims become assumptions.
- The Chair cannot introduce new evidence.
- Customer Voice uses Reddit or Gemini customer evidence when available. Otherwise it states: `Insufficient customer discussion.`
- Sparse, unavailable, or rate-limited research produces an honest limitation or `Insufficient evidence` outcome—never fabricated sources or sentiment.

## Research layer

Gemini remains the primary provider and supplies the grounded research memo. Tavily and Reddit augment the same dossier; they do not replace Gemini or alter committee reasoning.

Each normalized evidence item includes:

- stable evidence ID, title, summary, and original URL;
- provider, source type, category, publication date when available, and explainable confidence;
- existing strength and rationale fields used by the committee.

The Research Coordinator runs providers concurrently, deduplicates equivalent URLs, preserves related source URLs, and isolates provider failures. It records safe provider status details—HTTP status, failure type, and sanitized API message—without logging credentials.

Supported failure classes: `rate_limit`, `authentication`, `server`, `timeout`, and `unknown`.

## Reliability and demo controls

- Successful evidence and full analyses are cached in memory for 45 minutes and visibly marked when replayed.
- `GET /api/readiness` reports configuration readiness without exposing secrets or consuming provider quota. It reports credential presence, not live quota availability.
- `VENTURE_JURY_RECORD_FIXTURE=true` records only a complete, warning-free, evidence-backed development session.
- Fixture replay requires the exact original intake, is visibly labeled, is ignored by Git, and is disabled in production.
- The [Phase 4 demo runbook](docs/phase-4-demo-runbook.md) documents preflight and recovery behavior.

## Local setup

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env.local`.
3. Configure the providers you intend to use.
4. Install dependencies with `npm install`.
5. Start the app with `npm run dev` and open `http://localhost:3000`.

```bash
npm run lint     # TypeScript validation
npm test         # Provider-contract tests; no external API calls
npm run build    # Production build
```

## Environment variables

| Variable | Purpose | Required |
| --- | --- | --- |
| `GEMINI_API_KEY` | Gemini Search Grounding and default committee reasoning | Yes for Gemini runtime |
| `TAVILY_API_KEY` | Market, competitor, and technology enrichment | Recommended |
| `REDDIT_CLIENT_ID` / `REDDIT_CLIENT_SECRET` | Reddit OAuth customer-voice retrieval | Optional |
| `REDDIT_USER_AGENT` | Reddit API identification | Optional, recommended with Reddit |
| `REASONING_PROVIDER` | `gemini` (default) or `groq` | Optional |
| `GROQ_API_KEY` / `GROQ_REASONING_MODEL` | Optional Groq committee reasoning | Required only for Groq |
| `VENTURE_JURY_MODE` | `live` (default) or development-only `fixture` replay | Optional |
| `VENTURE_JURY_RECORD_FIXTURE` | Opt-in recording of a real development session | Optional |

## Verification completed

- TypeScript validation passes.
- Provider-contract tests cover Gemini 429 with Tavily success, URL deduplication, and failure classification.
- Production build passes.
- A live degraded session was verified to stream: provider outcomes → dossier → committee position → limited cross-examination → Chair.

Current local provider state may still vary by quota. In particular, a configured Gemini key can return HTTP 429 when its account quota is exhausted; the application surfaces that status and continues with available providers such as Tavily.

## Deliberate non-goals

- Authentication, accounts, billing, portfolios, or historical reports.
- Private deck ingestion or confidential data workflows.
- Persistent database infrastructure.
- User-configurable agents, arbitrary workflows, or a general chatbot.
- Investment execution or financial advice.

## Build Week transparency

Venture Jury was designed and implemented with Codex and GPT-5.6 Terra during OpenAI Build Week. The current runtime uses Gemini 2.5 Flash with Google Search Grounding, plus optional Tavily, Reddit, and Groq integrations, so the project can run without paid OpenAI API credits.
