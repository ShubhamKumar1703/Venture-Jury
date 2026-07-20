# Venture Jury

Venture Jury is an evidence-first, public-information due-diligence copilot for startup and market concepts. It convenes an AI investment committee around an inspectable evidence dossier, makes disagreement visible, and produces a transparent decision-support verdict.

It is an MVP for OpenAI Build Week—not a trading product, CRM, or autonomous investment adviser.

## Current MVP

Phases 0 through 10 are complete.

```text
Startup or concept
  |
  v
Research Planner
  |- problem validation
  |- market demand
  |- competition
  |- customer voice
  |- commercial proof
  |- technical feasibility
  `- regulatory considerations
  |
  v
Research Coordinator
  |- Gemini Search Grounding (primary)
  |- Tavily (market, competition, technology enrichment)
  `- Reddit OAuth (optional customer voice)
  |
  v
Normalized evidence dossier
  |
  v
Evidence Intelligence
  |- verified claim chains
  |- provider agreement and evidence weight
  |- conflict links
  |- customer-voice signal
  `- evidence-quality confidence ceiling
  |
  v
Role-specific evidence packets
  |- Market -> market, competition, technology evidence
  |- Customer Voice -> customer discussion only
  |- Business -> company and commercial evidence
  `- Risk -> weak, stale, single-source, and conflicted evidence
  |
  v
Risk challenge -> claimant response
  |
  v
Chair synthesis packet -> verdict, consensus, coverage, and dissent
  |
  +-- Separate Venture Partner assessment -> first-principles inferences, risks, and recommendations
```

The browser streams session milestones as they become available: provider outcomes, research dossier, evidence intelligence, each specialist position, the completed challenge exchange, and the Chair's conclusion. Cached and fixture sessions are explicitly labeled as replays.

## Product behavior

- Committee statements are labeled **Evidence**, **Inference**, or **Assumption**.
- Evidence and inference statements reference dossier evidence IDs; statements without valid IDs are converted to assumptions. Assumptions never retain citations.
- The Evidence Verifier creates evidence-linked claim, business-implication, and investment-implication chains.
- Each specialist receives only its role-relevant evidence packet, while preserving source summaries, URLs, dates, confidence, provenance, claims, conflicts, and quality signals where needed.
- The Chair receives a compact synthesis packet: verified claims, conflicts, evidence index metadata, reviews, trace, coverage, and consensus. Raw source summaries and URLs are not repeated to the Chair.
- Structured output budgets are intentionally concise: Evidence Verifier 450 tokens, specialists 350, cross-examination turns 180, and Chair 400.
- Risk challenges an existing specialist claim in a separate reasoning turn; the original claimant responds in a separate turn.
- The Chair receives the verified claim map, compact evidence index, specialist reviews, consensus, cross-examination, coverage, and remaining uncertainty.
- Chair confidence is capped by the computed evidence-quality ceiling.
- The evidence-based Chair verdict remains separate from the Venture Partner's hypothetical first-principles assessment. Venture Partner output is clearly limited to inferences, risks, and recommendations; it cannot upgrade evidence confidence or establish traction, customers, revenue, funding, pricing, or product-market fit.
- Sparse, unavailable, or rate-limited research is represented as a limitation rather than fabricated evidence or customer sentiment.

## Research and evidence layer

Gemini Search Grounding is the primary research provider and supplies the grounded research memo. Tavily and Reddit augment the same dossier; they do not replace Gemini or alter the committee's shared evidence contract.

Before providers run, the deterministic Research Planner classifies the intake and creates seven concise research questions: problem validation, market demand, competition, customer voice, commercial proof, technical feasibility, and regulatory considerations. Tavily executes these targeted queries concurrently. Results must match the submitted concept and the specific question they were retrieved to answer; blocked generic utility sources and non-review customer-search results are not admitted. A dossier is **Sufficient** only when it has enough medium-or-better evidence across at least three core areas (market, competition, technical feasibility, and commercial proof), not merely because a provider returned several URLs.

The Research Coordinator runs providers concurrently, isolates provider failures, normalizes results, deduplicates equivalent URLs, merges similar source records, and retains provider provenance.

Each normalized evidence item includes:

- stable evidence ID, title, source-derived summary, grounded claim, and public URL;
- primary provider plus contributing providers for merged records;
- source type, category, publication date when available, confidence, and strength;
- planned research-question IDs answered by the source;
- one or more semantic evidence levels: **Category**, **Technical**, **Customer**, **Commercial**, and **Company**.
- related URLs and merged-source count when records were combined.

Evidence Intelligence adds:

- up to six evidence-backed material claims;
- explicit evidence -> business implication -> investment implication chains;
- claim verification state, weight, and provider-agreement label;
- identified supporting and contradictory evidence IDs;
- dossier quality: evidence/source/provider counts, average confidence, independent-source-type count, freshness, conflict count, and confidence ceiling;
- customer-voice status, source count, provider count, average confidence, and directional signal.

Evidence semantics remain strict: Category evidence can establish that a market, industry, or problem category exists; Technical evidence can establish that an approach is documented as feasible; Customer evidence can establish public pain or discussion; Commercial evidence can establish commercial activity in a category; and Company evidence is required for direct claims about the submitted startup. No category, technical, or customer source can establish the startup's traction, product-market fit, revenue, customers, funding, or pricing.

Supported provider failure classes are `rate_limit`, `authentication`, `server`, `timeout`, and `unknown`. Safe provider status details are recorded without exposing credentials or API keys.

For Gemini Search Grounding, provider diagnostics record HTTP status, finish reason, response text length, grounding-metadata presence, total and usable grounding chunks, support mappings, safety block reason when present, and model version. A successful Gemini request with zero attributable URLs is labeled **no sources**; it is not silently treated as research success.

## Committee and report

The shared evidence record is reviewed sequentially by:

1. Market Analyst — market structure, demand signals, category dynamics, and competition.
2. Customer Voice Analyst — public pain, alternatives, objections, and language.
3. Business Analyst — monetization, go-to-market, public traction, and commercial dependencies.
4. Risk Partner — evidence quality, execution constraints, competition, and assumptions.

Each specialist returns a stance, position, supporting points, and open questions. The UI renders evidence citations that link back to the dossier.

Cross Examination selects an existing evidence-backed specialist position, asks Risk to challenge it, then asks the original claimant to respond. The report displays the original claim, challenge, response, evidence review, outcome, and effect on the committee thesis.

The final report shows:

- normalized evidence cards and public source links;
- evidence quality, customer voice, verified claims, and conflicts;
- streamed committee positions and consensus summary;
- decision trace;
- Chair verdict, confidence, rationale, decision basis, and preserved dissent;
- an evidence-linked **What the evidence supports** section and explicit missing evidence before any business verdict;
- evidence coverage across Market, Customer voice, Business, Competition, Financial, and Legal / regulatory areas;
- warnings when research or reasoning stages are incomplete.

## Reliability and demo controls

- Research and complete warning-free analyses are cached in memory for 45 minutes.
- Cached research reuses the dossier but runs a fresh evidence-intelligence and committee session.
- Cached analysis replays the completed session without provider or reasoning calls.
- `GET /api/readiness` reports environment configuration readiness without exposing secrets or consuming provider quota. It reports credential presence, not live quota availability.
- `VENTURE_JURY_RECORD_FIXTURE=true` records only a complete, warning-free, evidence-backed development session.
- Fixture replay requires the exact original intake, is visibly labeled, is ignored by Git, and is disabled in production.
- The [Phase 4 demo runbook](docs/phase-4-demo-runbook.md) documents preflight and recovery behavior.

## Local setup

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env.local`.
3. Configure the providers and reasoning runtime you intend to use.
4. Install dependencies with `npm install`.
5. Start the app with `npm run dev` and open `http://localhost:3000`.

```bash
npm run lint     # TypeScript validation
npm test         # Focused provider and evidence-quality tests; no external API calls
npm run build    # Production build
```

## Environment variables

| Variable | Purpose | Required |
| --- | --- | --- |
| `GEMINI_API_KEY` | Gemini Search Grounding and default committee reasoning | Required for Gemini runtime |
| `TAVILY_API_KEY` | Market, competitor, and technology enrichment | Recommended |
| `REDDIT_CLIENT_ID` / `REDDIT_CLIENT_SECRET` | Reddit OAuth customer-voice retrieval | Optional |
| `REDDIT_USER_AGENT` | Reddit API identification | Optional, recommended with Reddit |
| `REASONING_PROVIDER` | `gemini` (default) or `groq` | Optional |
| `GROQ_API_KEY` / `GROQ_REASONING_MODEL` | Optional Groq committee reasoning; Llama is the configured primary model | Required only for Groq |
| `GROQ_FALLBACK_MODEL` | Optional one-attempt Groq fallback after a failed primary Groq call | Optional |
| `VENTURE_JURY_MODE` | `live` (default) or development-only `fixture` replay | Optional |
| `VENTURE_JURY_RECORD_FIXTURE` | Opt-in recording of a real development session | Optional |

## Verification completed

- TypeScript validation passes.
- Focused tests cover Gemini 429 isolation, URL deduplication and provider provenance, evidence-quality confidence ceilings, coverage metrics, and provider failure classification.
- Production build passes.

Current local provider state can vary by quota. A configured Gemini key can return HTTP 429 when its account quota is exhausted; Venture Jury surfaces that state and continues with available providers such as Tavily and Reddit.

## Deliberate non-goals

- Authentication, accounts, billing, portfolios, or historical reports.
- Private deck ingestion or confidential-data workflows.
- Persistent database infrastructure.
- User-configurable agents, arbitrary workflows, or a general chatbot.
- Investment execution or financial advice.

## Build Week transparency

Venture Jury was designed and implemented with Codex and GPT-5.6 Terra during OpenAI Build Week. The current runtime uses Gemini 2.5 Flash with Google Search Grounding, plus optional Tavily, Reddit, and Groq integrations, so the project can run without paid OpenAI API credits.
