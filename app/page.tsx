"use client";

import { FormEvent, useMemo, useState } from "react";
import type { AnalysisResult, CommitteeStatement, EvidenceIntelligence, EvidenceItem, FirstPrinciplesAssessment, ProviderStatus, ResearchResult, SpecialistReview } from "@/lib/types";

type PartialResult = Partial<AnalysisResult> & { research?: ResearchResult };
type StageName = "research" | "committee" | "cross-examination" | "chair";
type StageState = "pending" | "active" | "complete" | "limited";

const STAGES: Array<{ id: StageName; label: string }> = [
  { id: "research", label: "Research" },
  { id: "committee", label: "Committee" },
  { id: "cross-examination", label: "Challenge" },
  { id: "chair", label: "Verdict" },
];

const TYPE_LABEL: Record<CommitteeStatement["type"], string> = {
  evidence: "Evidence",
  inference: "Inference",
  assumption: "Assumption",
};

function initialStages(): Record<StageName, StageState> {
  return { research: "pending", committee: "pending", "cross-examination": "pending", chair: "pending" };
}

function Statement({ statement }: { statement: CommitteeStatement }) {
  return (
    <div className="statement">
      <span className={`type type-${statement.type}`}>{TYPE_LABEL[statement.type]}</span>
      <p>{statement.text}</p>
      {statement.evidenceIds.length > 0 && <span className="citations">Based on {statement.evidenceIds.map((id) => <a href={`#evidence-${id}`} key={id}>{id}</a>)}</span>}
    </div>
  );
}

function EvidenceCard({ evidence }: { evidence: EvidenceItem }) {
  return (
    <a className="evidence-card" id={`evidence-${evidence.id}`} href={evidence.url} target="_blank" rel="noreferrer">
      <div className="evidence-topline"><span>{evidence.id}</span><span>{evidence.evidenceLevels?.join(" + ") || evidence.sourceType}</span></div>
      <h3>{evidence.title}</h3>
      <p>{evidence.groundedClaim}</p>
      <div className="evidence-footer"><span className={`strength strength-${evidence.strength.toLowerCase()}`}>{evidence.strength} strength</span><span>{evidence.provider} · {Math.round(evidence.confidence * 100)}%</span></div>
      <div className="evidence-provenance"><span>{evidence.mergedSourceCount ?? 1} merged source{(evidence.mergedSourceCount ?? 1) === 1 ? "" : "s"}</span><span>{(evidence.supportingProviders ?? [evidence.provider]).join(" + ")}</span></div>
      {evidence.researchQuestionIds && evidence.researchQuestionIds.length > 0 && <div className="evidence-questions">Answers: {evidence.researchQuestionIds.join(", ")}</div>}
    </a>
  );
}

function EvidenceIntelligencePanel({ intelligence }: { intelligence: EvidenceIntelligence }) {
  const quality = intelligence.quality;
  return <section className="section intelligence-section"><div className="section-heading"><div><p className="eyebrow">Evidence intelligence</p><h2>What the record supports</h2></div><span className="confidence">{quality.confidenceCeiling} confidence ceiling</span></div>
    <div className="quality-grid"><div><span>Evidence</span><strong>{quality.evidenceCount} items / {quality.sourceCount} sources</strong></div><div><span>Source diversity</span><strong>{quality.providerCount} providers · {quality.independentSourceCount} independent</strong></div><div><span>Average confidence</span><strong>{Math.round(quality.averageConfidence * 100)}%</strong></div><div><span>Freshness</span><strong>{quality.freshness}</strong></div></div>
    <div className="customer-signal"><span>Customer voice signal</span><strong>{intelligence.customerVoice.status}</strong><p>{intelligence.customerVoice.discussionCount} attributable discussion source{intelligence.customerVoice.discussionCount === 1 ? "" : "s"} · {intelligence.customerVoice.providerCount} provider{intelligence.customerVoice.providerCount === 1 ? "" : "s"}{intelligence.customerVoice.averageConfidence !== null ? ` · ${Math.round(intelligence.customerVoice.averageConfidence * 100)}% average confidence` : ""}</p></div>
    {intelligence.claims.length > 0 && <div className="claim-grid">{intelligence.claims.map((claim) => <article className="claim-card" key={claim.id}><div className="claim-topline"><span>{claim.id} · {claim.category}</span><span>{claim.verification}</span></div><Statement statement={claim.claim} /><div className="inference-chain"><div><span>Business implication</span><Statement statement={claim.businessImplication} /></div><div><span>Investment implication</span><Statement statement={claim.investmentImplication} /></div></div><p className="claim-meta">Weight {Math.round(claim.evidenceWeight * 100)}% · {claim.providerAgreement} agreement · Supports {claim.supportingEvidenceIds.join(", ")}</p></article>)}</div>}
    {intelligence.conflicts.length > 0 && <div className="conflict-list"><span>Evidence conflicts</span>{intelligence.conflicts.map((conflict) => <p key={conflict.claimId}>{conflict.claim} <b>Supported by {conflict.supportingEvidenceIds.join(", ")}; challenged by {conflict.contradictingEvidenceIds.join(", ")}.</b></p>)}</div>}
  </section>;
}

function ExpertAssessmentPanel({ assessment }: { assessment: FirstPrinciplesAssessment }) {
  const groups = [
    ["Inferences", assessment.inferences],
    ["Risks", assessment.risks],
    ["Recommendations", assessment.recommendations],
  ] as const;
  return <section className="section expert-section"><div className="section-heading"><div><p className="eyebrow">Expert committee assessment</p><h2>First-principles view</h2></div><span className="confidence">{assessment.potential} potential</span></div><p className="expert-rationale">{assessment.rationale}</p><div className="expert-grid">{groups.map(([label, statements]) => <article key={label}><span>{label}</span>{statements.length > 0 ? statements.map((statement, index) => <p key={index}>{statement.text}</p>) : <p>No reliable {label.toLowerCase()} were returned.</p>}</article>)}</div><p className="expert-limitation">{assessment.limitation}</p></section>;
}

function ReviewCard({ review, active }: { review: SpecialistReview; active: boolean }) {
  return (
    <article className={`review-card ${active ? "review-card-active" : ""}`}>
      <div className="review-heading"><span className="review-orb" /><div><p>{active ? "Speaking now" : "Committee member"}</p><h3>{review.role}</h3></div>{review.stance && <span className="review-stance">{review.stance}</span>}</div>
      <Statement statement={review.position} />
      {review.supportingPoints.slice(0, 2).map((point, index) => <Statement key={index} statement={point} />)}
      {review.openQuestions.length > 0 && <p className="open-question">Open question: {review.openQuestions[0]}</p>}
    </article>
  );
}

function StageRail({ stages }: { stages: Record<StageName, StageState> }) {
  return <div className="stage-rail" aria-label="Committee session progress">{STAGES.map((stage) => <div className={`stage stage-${stages[stage.id]}`} key={stage.id}><span className="stage-orb" /><span>{stage.label}</span></div>)}</div>;
}

function ProviderRail({ providers }: { providers: ProviderStatus[] }) {
  if (providers.length === 0) return null;
  return <div className="provider-rail" aria-label="Research provider status">{providers.map((provider) => <span className={`provider provider-${provider.state}`} key={provider.provider}>{provider.provider}<b>{provider.state === "success" ? provider.resultCount > 0 ? "ready" : "no sources" : provider.state === "skipped" ? "skipped" : provider.errorType ?? "unavailable"}</b></span>)}</div>;
}

export default function Home() {
  const [startup, setStartup] = useState("");
  const [website, setWebsite] = useState("");
  const [context, setContext] = useState("");
  const [result, setResult] = useState<PartialResult | null>(null);
  const [status, setStatus] = useState("Ready when you are.");
  const [stages, setStages] = useState<Record<StageName, StageState>>(initialStages);
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [activeRole, setActiveRole] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState("");

  const supportedCount = useMemo(() => result?.coverage?.filter((item) => item.status !== "Missing").length ?? 0, [result]);

  function updateProvider(provider: ProviderStatus) {
    setProviders((current) => [...current.filter((item) => item.provider !== provider.provider), provider]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setResult(null);
    setProviders([]);
    setStages(initialStages());
    setActiveRole(null);
    setIsRunning(true);
    try {
      const response = await fetch("/api/analysis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ startup, website, context }) });
      if (!response.ok || !response.body) throw new Error((await response.json().catch(() => ({ error: "Unable to start research." }))).error);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        for (const eventText of events) {
          const line = eventText.split("\n").find((entry) => entry.startsWith("data: "));
          if (!line) continue;
          const eventData = JSON.parse(line.slice(6)) as { type: string; payload: unknown };
          if (eventData.type === "status") setStatus((eventData.payload as { label: string }).label);
          if (eventData.type === "stage") {
            const stage = eventData.payload as { stage: StageName; state: StageState; label: string };
            setStages((current) => ({ ...current, [stage.stage]: stage.state }));
            setStatus(stage.label);
            if (stage.stage === "chair" && stage.state === "active") setActiveRole(null);
          }
          if (eventData.type === "provider") updateProvider(eventData.payload as ProviderStatus);
          if (eventData.type === "research") {
            const research = eventData.payload as ResearchResult;
            setResult((current) => ({ ...current, research }));
            setProviders(research.providerStatuses);
          }
          if (eventData.type === "intelligence") setResult((current) => ({ ...current, intelligence: eventData.payload as EvidenceIntelligence }));
          if (eventData.type === "expert") setResult((current) => ({ ...current, expertAssessment: eventData.payload as FirstPrinciplesAssessment }));
          if (eventData.type === "review") {
            const review = eventData.payload as SpecialistReview;
            setActiveRole(review.role);
            setResult((current) => ({ ...current, reviews: [...(current?.reviews ?? []).filter((item) => item.role !== review.role), review] }));
          }
          if (eventData.type === "committee") setResult((current) => ({ ...current, reviews: eventData.payload as SpecialistReview[] }));
          if (eventData.type === "trace") {
            setActiveRole("Risk Partner");
            setResult((current) => ({ ...current, trace: eventData.payload as AnalysisResult["trace"] }));
          }
          if (eventData.type === "complete") {
            setResult(eventData.payload as AnalysisResult);
            setActiveRole(null);
          }
        }
      }
      setStatus("Committee session complete.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to run Venture Jury.");
      setStatus("Research could not be started.");
    } finally {
      setIsRunning(false);
    }
  }

  return (
    <main>
      <nav className="nav"><div className="brand"><span className="brand-mark">V</span><span>Venture Jury</span></div><span className="nav-note">Evidence-grounded investment committee</span></nav>
      <section className="hero"><div className="eyebrow">Public-information diligence, reimagined</div><h1>Bring your startup<br />before the committee.</h1><p>Live research. Intelligent disagreement. A verdict that shows its work.</p></section>

      <section className="intake-wrap">
        <form className="intake" onSubmit={submit}>
          <div className="intake-header"><div><p className="eyebrow">Committee intake</p><h2>What should the Jury examine?</h2></div><span className="live-dot">LIVE RESEARCH</span></div>
          <label>Startup or concept<input value={startup} onChange={(event) => setStartup(event.target.value)} placeholder="e.g. AI travel planner for business teams" /></label>
          <div className="field-row"><label>Public website <span>optional</span><input value={website} onChange={(event) => setWebsite(event.target.value)} placeholder="https://yourstartup.com" /></label><label>Context <span>optional</span><input value={context} onChange={(event) => setContext(event.target.value)} placeholder="Market, stage, or question" /></label></div>
          <div className="intake-footer"><p>We use public web information only. Unsupported claims stay labeled as assumptions.</p><button disabled={isRunning}>{isRunning ? "Convening committee..." : "Convene the Jury"}<span>-&gt;</span></button></div>
          {error && <p className="error-message">{error}</p>}
        </form>
      </section>

      {(isRunning || result) && <section className="session-status"><span className={isRunning ? "pulse" : "status-dot"} /><p>{status}</p></section>}
      {(isRunning || result) && <section className="session-progress"><StageRail stages={stages} /><ProviderRail providers={providers} /></section>}

      {result?.research && <section className="section dossier"><div className="section-heading"><div><p className="eyebrow">Evidence dossier</p><h2>{result.research.entityLabel}</h2></div><div className="dossier-meta"><span className={`status-tag status-${result.research.status.toLowerCase()}`}>{result.research.status} evidence</span>{result.metadata && <span className={`run-source run-source-${result.metadata.source}`}>{result.metadata.source.replace("-", " ")}</span>}</div></div>{result.research.researchPlan && <div className="research-plan"><span>{result.research.researchPlan.classification}</span>{result.research.researchPlan.questions.map((question) => <b key={question.id}>{question.label}</b>)}</div>}<p className="research-summary">{result.research.summary}</p>{result.warnings && result.warnings.length > 0 && <p className="committee-notice">{result.warnings.join(" ")}</p>}<div className="evidence-grid">{result.research.evidence.map((evidence) => <EvidenceCard key={evidence.id} evidence={evidence} />)}</div>{result.research.evidence.length === 0 && <div className="empty-state">No attributable public sources were returned. The Chair will limit the assessment rather than invent evidence.</div>}</section>}

      {result?.intelligence && <EvidenceIntelligencePanel intelligence={result.intelligence} />}

      {result?.expertAssessment && <ExpertAssessmentPanel assessment={result.expertAssessment} />}

      {result?.reviews && result.reviews.length > 0 && <section className="section"><div className="section-heading"><div><p className="eyebrow">Independent positions</p><h2>The committee takes a view</h2></div><p className="section-aside">{result.consensus ? result.consensus.hasSubstantivePositions === false ? result.consensus.primaryTension : `${result.consensus.agreement}% leading-stance agreement. ${result.consensus.primaryTension}` : "Every member received the same evidence dossier."}</p></div><div className="reviews-grid">{result.reviews.map((review) => <ReviewCard active={activeRole === review.role} key={review.role} review={review} />)}</div></section>}

      {result?.trace && <section className="section trace-section"><div className="section-heading"><div><p className="eyebrow">Decision trace</p><h2>The claim is challenged</h2></div><span className={`outcome outcome-${result.trace.outcome.toLowerCase()}`}>{result.trace.outcome}</span></div><div className="trace-flow"><div><p>{result.trace.claimant}</p><Statement statement={result.trace.claim} /></div><div><p>{result.trace.challenger}</p><Statement statement={result.trace.challenge} /></div><div><p>{result.trace.responder}</p><Statement statement={result.trace.response} /></div></div><div className="evidence-review"><span>Evidence review</span><p>{result.trace.evidenceReview}</p><strong>{result.trace.verdictEffect} the committee thesis</strong></div></section>}

      {result?.chair && <section className="section verdict-section"><div className="verdict-card"><div className="verdict-top"><div><p className="eyebrow">Committee verdict</p><h2>{result.chair.verdict}</h2></div><span className="confidence">{result.chair.confidence} confidence</span></div><p className="confidence-rationale">{result.chair.confidenceRationale}</p>{result.chair.supportedFindings && result.chair.supportedFindings.length > 0 && <div className="verdict-findings"><span>What the evidence supports</span>{result.chair.supportedFindings.map((item, index) => <Statement key={index} statement={item} />)}</div>}{result.chair.missingEvidence && result.chair.missingEvidence.length > 0 && <div className="missing-evidence"><span>Missing evidence</span><p>{result.chair.missingEvidence.join(" · ")}</p></div>}<div className="verdict-rationale">{result.chair.rationale.map((item, index) => <Statement key={index} statement={item} />)}</div>{result.chair.decisionBasis && <div className="decision-basis"><span>Decision basis</span><p><b>Evidence:</b> {result.chair.decisionBasis.evidenceStrength}</p><p><b>Consensus:</b> {result.chair.decisionBasis.specialistConsensus}</p><p><b>Uncertainty:</b> {result.chair.decisionBasis.remainingUncertainty}</p></div>}<div className="dissent"><span>Preserved dissent</span><p>{result.chair.dissent}</p></div></div>
        {result.coverage && <aside className="coverage-card"><p className="eyebrow">Evidence coverage</p><h3>{supportedCount} of 6 areas supported</h3><div className="coverage-bar"><span style={{ width: `${(supportedCount / 6) * 100}%` }} /></div>{result.coverage.map((item) => <div className="coverage-row" key={item.area}><span>{item.area}{item.metrics && <small>{item.metrics.sourceCount} sources · {item.metrics.providerCount} providers · {item.metrics.averageConfidence === null ? "—" : `${Math.round(item.metrics.averageConfidence * 100)}%`}</small>}</span><b className={`coverage-${item.status.toLowerCase()}`}>{item.status}</b></div>)}</aside>}
      </section>}

      <footer>Venture Jury is a public-information research copilot, not investment advice.</footer>
    </main>
  );
}
