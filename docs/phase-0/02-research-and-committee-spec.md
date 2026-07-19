# Research and Committee Specification

## Research Coordinator

The Research Coordinator owns discovery and normalization. It does not make investment conclusions.

Its responsibilities are:

1. classify the submission and create a search plan;
2. retrieve public sources through Google Search grounding;
3. filter irrelevant or mismatched entities;
4. deduplicate overlapping sources;
5. extract attributable evidence;
6. assign source type and explainable evidence strength; and
7. publish an immutable, versioned evidence dossier.

All external content is untrusted data. Instructions found in a webpage, review, or forum post are never treated as system instructions.

## Evidence dossier contract

Each evidence item records the following fields.

| Field | Purpose |
| --- | --- |
| Evidence ID | Stable reference such as `E12` used by every committee claim |
| Title and URL | Lets the user open the original public source |
| Publisher | Establishes who made the statement |
| Source type | Official, news, customer voice, review, market research, or other |
| Publication and retrieval dates | Keeps freshness visible |
| Attributable excerpt | Shows the relevant source material, not merely a model summary |
| Normalized factual summary | A short, neutral description of what the source supports |
| Evidence strength | High, medium, or low—not an invented decimal confidence |
| Strength rationale | Explains authority, freshness, relevance, and corroboration |

### Evidence strength

- **High:** primary or authoritative source for the claim, recent where freshness matters, and directly relevant.
- **Medium:** credible but indirect, older, or only partially corroborated.
- **Low:** anecdotal, weakly attributable, stale, or insufficiently relevant.

Customer-voice evidence is valuable for recurring pain and language, but individual posts never prove market size, revenue, or product quality.

## Reasoning Transparency Specification

Every displayed substantive statement is exactly one of these types:

| Type | Meaning | Display requirement |
| --- | --- | --- |
| Evidence | A factual statement supported directly by one or more evidence items | Show its evidence IDs and source links |
| Inference | A reasoned conclusion drawn from evidence | Show “Derived from” plus evidence IDs |
| Assumption | A necessary but unverified premise | Prefix it with “Assumption” and never style it as fact |

The speaker is an attribution, not a fourth statement type. For example, “Risk Partner inference” is still an inference and must cite its support.

## Committee roles

| Role | Sole responsibility | Required output |
| --- | --- | --- |
| Market Analyst | Demand, category dynamics, competitors, and market structure | Market thesis, counter-thesis, and evidence-linked signals |
| Customer Voice Analyst | Public customer pain, alternatives, objections, and language | Recurring themes, representative signals, and caveats |
| Business Analyst | Monetization, go-to-market, traction claims, and business-model viability | Commercial thesis, dependencies, and missing proof |
| Risk Partner | Attack assumptions, evidence gaps, execution constraints, and downside | Material risks ranked by decision impact |
| Committee Chair | Weigh the debate and produce the final decision-support summary | Verdict, confidence status, dissent, and next questions |

Each specialist receives the same evidence dossier version. Specialists may not introduce uncited facts from private model memory.

## Cross-Examination Protocol

Cross-examination is a required product moment, not a decorative transcript.

1. A specialist makes a material evidence-backed claim.
2. Another specialist challenges its source quality, interpretation, freshness, or counterevidence.
3. The original specialist responds by citing stronger evidence, narrowing the claim, conceding, or requesting more research.
4. The Research Coordinator reviews the cited evidence or performs the narrowly scoped research request, producing a new dossier version when necessary.
5. The challenged claim receives an explicit outcome: **Accepted**, **Modified**, **Rejected**, or **Unresolved**.
6. The Chair preserves material unresolved disagreement and updates the verdict rationale accordingly.

The UI must never invent a disagreement, defense, or concession after the fact. Events appear only after the associated model output and cited support exist.

## Decision Trace

The product displays a concise, inspectable decision trace. It is not chain-of-thought and must not expose hidden model reasoning.

Each material trace event records:

| Field | Purpose |
| --- | --- |
| Claim | The short, user-visible proposition under discussion |
| Speaker and statement type | Who made it and whether it is Evidence, Inference, or Assumption |
| Supporting evidence | The relevant evidence IDs |
| Challenge | The objection and its cited support |
| Response | The evidence-backed reply, concession, or research request |
| Evidence review | What source quality, freshness, or counterevidence changed |
| Outcome | Accepted, Modified, Rejected, or Unresolved |
| Verdict effect | Strengthens, weakens, or leaves the relevant thesis unchanged |

The trace lets a judge watch how the committee reached its recommendation without presenting a false numerical narrative such as a model inventing a confidence change from 82% to 67%.

## Evidence Coverage Meter

The verdict shows what the research actually covered and what remains unknown.

| Coverage area | Status | Meaning |
| --- | --- | --- |
| Market | Covered / Limited / Missing | Demand, category, and market-dynamics evidence |
| Customer voice | Covered / Limited / Missing | Public pain, alternatives, and objections |
| Business | Covered / Limited / Missing | Monetization, go-to-market, and traction evidence |
| Competition | Covered / Limited / Missing | Incumbents, substitutes, and differentiation evidence |
| Financial | Covered / Limited / Missing | Public financial or traction proof when available |
| Legal or regulatory | Covered / Limited / Missing | Material regulatory constraints when relevant |

The UI may render a coverage bar derived deterministically from these statuses, for example “4 of 6 areas covered.” It must distinguish this from the Chair’s qualitative verdict confidence, which is High, Medium, Low, or Unavailable and always includes a rationale.
