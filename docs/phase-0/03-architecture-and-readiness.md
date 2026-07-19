# Architecture and Readiness

## Recommended architecture

Use a modular monolith: one Next.js application, server-side provider calls, explicit typed artifacts, and a small provider boundary. Do not introduce microservices, queues, or persistent databases for the MVP.

```text
User submission
  → Research Coordinator
  → Google Search-grounded evidence extraction
  → normalized evidence dossier
  → Committee Orchestrator
  → independent specialist reasoning
  → cross-examination
  → Chair verdict
  → source-linked UI
```

## Provider boundary

The provider abstraction stays narrow:

| Capability | Initial provider | Future replacement |
| --- | --- | --- |
| Public web research | Gemini 2.5 Flash with Google Search grounding | Another search-capable provider or dedicated search adapter |
| Structured specialist reasoning | Gemini 2.5 Flash | Groq-hosted model or GPT-5.6 when API access is available |
| Streaming progress | Application server | Provider-independent event format |

The evidence dossier is the contract between research and reasoning. Replacing a reasoning provider cannot change citation behavior or source visibility.

## Failure Behavior Specification

| Failure | Required behavior |
| --- | --- |
| No relevant results | Mark evidence status **Limited**; explain the gap; continue only with assumptions or ask one clarifying question |
| Search unavailable | Mark evidence status **Unavailable**; do not invent sources; let the Chair return a low-confidence result |
| Rate limit or transient provider error | Retry a bounded number of times with backoff; retain valid evidence already collected |
| Ambiguous entity | Ask one targeted clarification, then state the selected interpretation if unanswered |
| Invalid URL or unsupported input | Explain what failed and request a valid name, URL, or concise description |
| Specialist response fails validation | Do not render it; retry once or omit the specialist while disclosing the limitation |

The user should see a truthful research-status state, never a raw exception or a fictional committee response.

## Runtime-readiness validation

Before Phase 1 starts, validate all of the following with a Gemini API key:

1. a server-side Gemini request succeeds;
2. a Google Search-grounded research request succeeds;
3. the response provides usable public-source attribution;
4. a normalized evidence item can be produced without losing its URL or excerpt;
5. a provider error can be represented as `Unavailable` rather than crashing the flow.

The OpenAI API key is intentionally not a Phase 1 runtime dependency because its account currently has no API quota. GPT-5.6 Terra remains part of the documented Codex-assisted development workflow, consistent with Build Week guidance that GPT-5.6 need not be used for the entire project.

### Validation result

On July 19, 2026, a server-side `gemini-2.5-flash` request with Google Search grounding returned successfully. The response included grounding metadata, two attributable public web sources, and three claim-to-source support mappings. This validates the core evidence-dossier prerequisite.

## Phase 1 acceptance gates

Phase 1 may begin only after the following are true:

- Gemini runtime-readiness validation is passing.
- One real submission produces a real evidence dossier.
- Every rendered substantive claim is labeled Evidence, Inference, or Assumption.
- Each inference links to its evidence IDs.
- Insufficient and unavailable evidence states are demonstrated.
- The committee has a real cross-examination with a Claim, Challenge, Response, Evidence Review, and explicit outcome.
- Every material debate event appears in an inspectable decision trace without exposing chain-of-thought.
- The verdict shows deterministic evidence coverage and explains any limitation on its qualitative confidence.
- The committee produces one Chair verdict.
- The product remains a single, demonstrable user journey.

## Phase 1 dependencies

- A Gemini API key with free-tier access enabled.
- Agreement to process public information only.
- A selected public startup or market concept for repeatable manual testing.
- Approval of this Phase 0 decision package.
