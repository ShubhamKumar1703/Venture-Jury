# Product and Demo Contract

## Product definition

Venture Jury is a public-information due-diligence copilot. It turns a startup submission into a shared evidence dossier, an observable investment-committee debate, and a source-linked recommendation.

It is not an autonomous investment adviser, a prediction engine, or a generic chat interface.

## Target user

The primary user is a venture studio, accelerator operator, investor, or founder who wants a fast, transparent first-pass diligence discussion.

## Supported submission

A submission must contain at least one of the following:

- startup or company name;
- public website URL; or
- concise product description.

Optional context includes market, geography, stage, pricing, traction, or a question for the committee. The MVP accepts public information only; users must not submit confidential decks, customer data, or non-public financials.

## Arbitrary Startup Handling Contract

The Research Coordinator classifies every submission before it researches or evaluates it.

| Classification | Example | Research behavior | Committee behavior |
| --- | --- | --- | --- |
| Existing company | Company name and domain resolve to one entity | Start with the official domain, then seek independent and customer-voice sources | Assess the identified company and disclose evidence coverage |
| Existing market | A product category with no named company | Research category demand, incumbents, and customer signals | Assess market opportunity, not an invented company |
| New concept | “Fusion-powered cargo ships” | Research adjacent technologies, constraints, and comparable markets | Reason from clearly labeled assumptions |
| Ambiguous description | “Uber for dogs” or a conflicting company name | Try concise disambiguation searches | Ask one clarifying question only if it materially changes the analysis |

If the user does not answer the clarification, Venture Jury continues with the most defensible interpretation and labels it as an assumption.

### Insufficient evidence rule

Venture Jury never fabricates a company, customer sentiment, competition, or traction.

When evidence is limited, it must:

1. say which evidence could not be found;
2. identify the consequence for the assessment;
3. continue only with explicit assumptions where useful; and
4. return a low-confidence recommendation or a request for more information.

## MVP journey

1. The user submits a startup, URL, or concept.
2. The Research Coordinator explains what it recognized and gathers public sources.
3. The UI presents a compact evidence dossier with source links and coverage status.
4. Market, Customer Voice, Business, and Risk specialists form independent positions.
5. The specialists cross-examine material claims.
6. The Chair gives an Invest, Watch, Pass, or Insufficient Evidence recommendation with next questions.

## Screen and state map

| State | One purpose |
| --- | --- |
| Submission | Capture a clear startup or concept to investigate |
| Research progress | Show real entity resolution, source collection, and evidence status |
| Evidence dossier | Let the user inspect what the committee is permitted to rely on |
| Committee room | Make the evidence-backed disagreement and decision trace the focal experience |
| Verdict | Summarize the conclusion, coverage, uncertainty, dissent, and next questions |

## Three-minute demo contract

| Time | Moment | Proof for the judge |
| --- | --- | --- |
| 0:00–0:25 | Submit an unfamiliar startup or category | Venture Jury accepts more than a scripted demo case |
| 0:25–0:55 | Sources appear and are categorized | Research is real, current, and inspectable |
| 0:55–1:55 | Specialists form positions and challenge one claim | The committee is the product, not decoration |
| 1:55–2:35 | A rebuttal cites stronger or additional evidence | Disagreement is evidence-bound rather than theatrical |
| 2:35–3:00 | Chair states verdict, confidence, and unanswered questions | A useful, honest decision-support output |

## Explicit non-goals

- Authentication, billing, teams, CRM, portfolios, or deal pipelines.
- Private-document ingestion, OCR, or confidential-data workflows.
- Investment execution, financial advice, or performance predictions.
- User-configurable agents, arbitrary workflows, or a general chatbot.
- Persistent report history beyond the current session.
