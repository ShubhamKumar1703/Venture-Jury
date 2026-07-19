# Phase 4 — Demo Reliability Runbook

## Objective

Demonstrate a truthful research-backed committee session even when one provider is unavailable.

## Preflight

1. Run `npm run lint` and `npm test`.
2. Start the app and request `GET /api/readiness`.
3. Confirm credentials are **configured**; this check intentionally does not spend API quota or claim that quota is available.
4. Run one public test submission. Inspect `research.providerStatuses` or the server log for live provider outcomes.

## Record a real fixture

1. Set `VENTURE_JURY_MODE=live` and `VENTURE_JURY_RECORD_FIXTURE=true` in `.env.local`.
2. Run one real public-information analysis with usable evidence.
3. Confirm the server log says that a real development fixture was recorded.
4. Set `VENTURE_JURY_RECORD_FIXTURE=false`.
5. For a clearly labeled replay, set `VENTURE_JURY_MODE=fixture` and submit the **same exact intake**.

The fixture is ignored by Git, disabled in production, and never silently serves a different input.

## Recovery decisions

| Live provider state | Demo behavior |
| --- | --- |
| Gemini rate-limited; Tavily succeeds | Continue with Tavily evidence and disclose Gemini's provider status. |
| Reddit unconfigured | Continue; Customer Voice uses Gemini customer evidence or states `Insufficient customer discussion.` |
| All providers unavailable | Return the existing unavailable evidence state. Do not improvise evidence. |
| Demo-network instability | Use only a visibly labeled, exact-input real-session fixture. |
