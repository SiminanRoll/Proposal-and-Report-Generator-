"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Project } from "@/lib/projects/types";
import {
  ACKNOWLEDGEMENTS, CLIENT_NEXT_STEPS, COMPLIANCE_NOTE, IDENTITY_CONTROLS, IDENTITY_PATHS, OPENING,
  RETIREMENT_STEPS, SERVER_COMPARISON, SERVER_ROLES, SIGN_IN_CHOICES, WORKLOADS, WORKLOAD_STATUS,
  needsDestination, retirementHandoff, retirementReview, retirementSummary, reviseWorkload, workloadAnswer, workloadTopics,
  type RetirementStep, type ServerRetirementReview, type WorkloadAnswer,
} from "@/lib/server-retirement/review";
import { A360ServiceIcon } from "./a360-service-icon";
import { CheckIcon, CloudIcon } from "./icons";
import { SegmentIcon } from "./segment-icon";
import styles from "./server-retirement.module.css";

type SaveReview = (changes: Partial<ServerRetirementReview>) => void;

export function ServerRetirementToggle({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="agreement-toolbar-toggle">
    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    <span>Include server retirement discussion</span>
  </label>;
}

// Commit on blur so typing does not recompress a large report on every keystroke.
function AnswerField({ label, value, onSave, placeholder, maxLength = 140 }: {
  label: string; value: string; onSave: (text: string) => void; placeholder?: string; maxLength?: number;
}) {
  return <label className={styles.field}><span>{label}</span>
    <input key={value} defaultValue={value} maxLength={maxLength} placeholder={placeholder}
      onBlur={(event) => { const text = event.currentTarget.value.trim(); if (text !== value) onSave(text); }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === "Escape") { event.stopPropagation(); event.currentTarget.blur(); }
      }} />
  </label>;
}

function ChoiceCard({ group, label, description, icon, checked, onChoose }: {
  group: string; label: string; description: string; icon: ReactNode; checked: boolean; onChoose: () => void;
}) {
  const descriptionId = useId();
  return <label className={styles.choiceCard} data-selected={checked}>
    <span className={styles.icon}>{icon}</span>
    <input type="radio" name={group} checked={checked} onChange={onChoose} aria-label={label} aria-describedby={descriptionId} />
    <strong>{label}</strong><span id={descriptionId}>{description}</span>
  </label>;
}

function Comparison() {
  const [topic, setTopic] = useState(0);
  const row = SERVER_COMPARISON[topic];
  return <>
    <div className={styles.topicPills} role="group" aria-label="Compare by topic">
      {SERVER_COMPARISON.map((item, index) => <button type="button" key={item.topic} aria-pressed={index === topic}
        onClick={() => setTopic(index)}>{item.topic}</button>)}
    </div>
    <div className={styles.comparison} aria-live="polite">
      <article><span className={styles.icon}><SegmentIcon name="server" /></span><h3>Keep an onsite server</h3><p>{row.local}</p></article>
      <article><span className={styles.icon}><CloudIcon /></span><h3>Move to the cloud</h3><p>{row.cloud}</p></article>
    </div>
  </>;
}

const topicStatus: Record<WorkloadAnswer["status"], string> = {
  open: "Still deciding", planned: "Proposed", confirmed: "Confirmed", local: "Needs a server", unused: "Not used",
};

function WorkloadQuestions({ stepId, topicIndex, onTopic, review, save }: {
  stepId: RetirementStep; topicIndex: number; onTopic: (index: number) => void; review: ServerRetirementReview; save: SaveReview;
}) {
  const topics = workloadTopics(stepId);
  const item = topics[topicIndex] ?? topics[0];
  const row = workloadAnswer(review, item.id);
  const saved = review.workloads[item.id];
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const stage = panel.current?.closest(".presentation-stage");
    if (stage) stage.scrollTop = 0;
  }, [item.id]);
  const destinations: string[] = [...item.options];
  if (needsDestination(row.status) && row.destination && !destinations.includes(row.destination)) destinations.push(row.destination);

  function change(changes: Partial<WorkloadAnswer>) {
    save({ workloads: { ...review.workloads, [item.id]: reviseWorkload(row, changes) } });
  }

  return <div className={styles.guided}>
    <nav className={styles.topicRail} aria-label="Discussion topics">
      {topics.map((topic, index) => {
        const answer = workloadAnswer(review, topic.id);
        return <button type="button" key={topic.id} aria-label={topic.label} aria-current={index === topicIndex ? "step" : undefined}
          aria-describedby={answer.status !== "open" ? `status-${topic.id}` : undefined}
          aria-controls="retirement-question" onClick={() => onTopic(index)}>
          <span className={styles.topicMark} data-status={answer.status} aria-hidden="true">{answer.status === "confirmed" && <CheckIcon />}</span>
          <span>{topic.label}</span>
          {answer.status !== "open" && <small id={`status-${topic.id}`}>{topicStatus[answer.status]}</small>}
        </button>;
      })}
    </nav>
    <article key={item.id} ref={panel} className={styles.question} id="retirement-question" aria-labelledby="retirement-question-title">
      <h3 id="retirement-question-title">{item.question}</h3><p>{item.hint}</p>
      <div className={styles.answers} role="group" aria-label="Possible answers">
        {destinations.map((destination) => <button key={destination} type="button"
          aria-pressed={needsDestination(row.status) && row.destination === destination}
          onClick={() => change({ destination, status: row.status === "confirmed" && row.destination === destination ? "confirmed" : "planned" })}>
          {destination}</button>)}
        <button type="button" aria-pressed={row.status === "local"} onClick={() => change({ status: "local",
          destination: row.status === "local" && row.destination ? row.destination : "Onsite server" })}>Needs our server</button>
        <button type="button" aria-pressed={Boolean(saved) && row.status === "open"} onClick={() => change({ status: "open" })}>Still deciding</button>
        <button type="button" aria-pressed={row.status === "unused"} onClick={() => change({ status: "unused" })}>We don’t use this</button>
      </div>
      <details className={styles.disclosure}><summary>Worksheet details</summary>
        <p>{item.prompt}</p>
        <div className={styles.noteFields}>
          <AnswerField label="Today" value={row.current} onSave={(current) => change({ current })} placeholder="Current system or host" />
          <AnswerField label="After the change" value={row.destination} onSave={(destination) => change({ destination })} placeholder="Proposed system or host" />
          <label className={styles.field}><span>Review status</span><select value={row.status} onChange={(e) => change({ status: e.target.value as WorkloadAnswer["status"] })}>
            {(Object.keys(WORKLOAD_STATUS) as WorkloadAnswer["status"][]).map((value) => <option key={value} value={value} disabled={needsDestination(value) && !row.destination.trim()}>{WORKLOAD_STATUS[value]}</option>)}
          </select></label>
        </div>
      </details>
    </article>
  </div>;
}

function StaffAccess({ review, save }: { review: ServerRetirementReview; save: SaveReview }) {
  const icons = { domain: <SegmentIcon name="server" />, entra: <CloudIcon />, workgroup: <A360ServiceIcon service="workstations" /> };
  return <>
    <div className={styles.choiceGrid} role="group" aria-label="Staff sign-in options" data-presentation-interactive="true">
      {(["domain", "entra", "workgroup"] as const).map((key) => <ChoiceCard key={key} group="staff-access" label={SIGN_IN_CHOICES[key].label}
        description={SIGN_IN_CHOICES[key].detail} icon={icons[key]} checked={review.identity === key}
        onChoose={() => save({ identity: key })} />)}
    </div>
    <button type="button" className={styles.quietChoice} aria-pressed={review.identity === "undecided"}
      onClick={() => save({ identity: "undecided" })}>Help us choose</button>
    {review.identity === "workgroup" && <p className={styles.clientNote}>For Advantage 360, we’ll review the form for declining centralized sign-in with you.</p>}
    {review.identity === "entra" && <p className={styles.clientNote}>Your consultant will check which Microsoft licenses your staff would need.</p>}
    <details className={styles.disclosure}><summary>Sign-in details</summary>
      <p>{IDENTITY_PATHS[review.identity].detail} {IDENTITY_PATHS[review.identity].next}</p>
      {review.identity === "workgroup" && <label className={styles.field}><span>Acknowledgement form</span><select value={review.acknowledgement} onChange={(event) => save({ acknowledgement: event.target.value as ServerRetirementReview["acknowledgement"] })}>
        {Object.entries(ACKNOWLEDGEMENTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>}
      {review.identity === "entra" && <AnswerField label="Licensing estimate and billing period" value={review.licensing} onSave={(licensing) => save({ licensing })} placeholder="Users, price, and billing term" />}
      <p>{IDENTITY_CONTROLS}</p><p>{COMPLIANCE_NOTE}</p>
    </details>
  </>;
}

function ConsultantNotes({ client, review, save }: { client: string; review: ServerRetirementReview; save: SaveReview }) {
  const summary = retirementSummary(review);
  const notesId = useId();
  const notesField = useRef<HTMLTextAreaElement>(null);
  const [copyStatus, setCopyStatus] = useState("");
  async function copyNotes() {
    const field = notesField.current;
    if (!field) return;
    try {
      await navigator.clipboard.writeText(field.value);
      setCopyStatus("Notes copied.");
    } catch {
      field.focus(); field.select();
      setCopyStatus("Notes selected. Use your device’s Copy command.");
    }
  }
  return <details className={styles.disclosure} onToggle={() => setCopyStatus("")}><summary>Consultant notes</summary>
    <div className={styles.noteFields}>
      <div>
        <AnswerField label="One-time and recurring costs discussed" value={review.costNotes} onSave={(costNotes) => save({ costNotes, costsReviewed: false })} maxLength={240} />
        <label className={styles.costCheck}><input type="checkbox" checked={review.costsReviewed} onChange={(e) => save({ costsReviewed: e.target.checked })} />Client understands the costs discussed</label>
      </div>
      <AnswerField label="Questions for Engineering" value={review.engineeringNotes} onSave={(engineeringNotes) => save({ engineeringNotes })} maxLength={320} />
      <AnswerField label="Agreed next step" value={review.nextStep} onSave={(nextStep) => save({ nextStep })} maxLength={240} />
      <AnswerField label="Follow-up owner" value={review.owner} onSave={(owner) => save({ owner })} maxLength={80} placeholder="Technology Consultant" />
      <AnswerField label="Timing" value={review.timing} onSave={(timing) => save({ timing })} maxLength={80} />
    </div>
    <h4>{summary.headline}</h4><p>{summary.accounted} of {WORKLOADS.length} areas reviewed.</p>
    {review.direction === "proceed" && !summary.ready && <ul>{summary.pending.map((item) => <li key={item}>{item}</li>)}</ul>}
    <div className={styles.field}><label htmlFor={notesId}>{summary.ready ? "Engineering handoff" : "Discussion notes"}</label>
      <textarea id={notesId} ref={notesField} readOnly rows={5} value={retirementHandoff(client, review)} /></div>
    <div className={styles.noteActions}><button type="button" onClick={copyNotes}>Copy notes</button><span role="status">{copyStatus}</span></div>
    {review.direction !== "undecided" && <button type="button" className={styles.textAction} onClick={() => save({ direction: "undecided" })}>Clear client preference</button>}
  </details>;
}

function ClientDecision({ client, review, save }: { client: string; review: ServerRetirementReview; save: SaveReview }) {
  const cloud = review.direction === "cloud" || review.direction === "proceed";
  const selected = CLIENT_NEXT_STEPS[review.direction];
  return <>
    <div className={styles.choiceGrid} role="group" aria-label="Your next step" data-presentation-interactive="true">
      <ChoiceCard group="next-step" label={CLIENT_NEXT_STEPS.cloud.label} description="Find out what could move and what it would cost."
        icon={<CloudIcon />} checked={cloud} onChoose={() => save({ direction: "cloud" })} />
      <ChoiceCard group="next-step" label={CLIENT_NEXT_STEPS.onsite.label} description="Plan for the server you have or its replacement."
        icon={<SegmentIcon name="server" />} checked={review.direction === "onsite"} onChoose={() => save({ direction: "onsite" })} />
      <ChoiceCard group="next-step" label={CLIENT_NEXT_STEPS.later.label} description="Leave the decision for another conversation."
        icon={<SegmentIcon name="calendar" />} checked={review.direction === "later"} onChoose={() => save({ direction: "later" })} />
    </div>
    {review.direction !== "undecided" && <div className={styles.nextStep} aria-live="polite">
      <CheckIcon /><div><h3>{review.direction === "proceed" ? selected.label : "What happens next"}</h3><p>{selected.detail}</p></div>
      {review.direction === "cloud" && <button type="button" onClick={() => save({ direction: "proceed" })}>Request a migration plan</button>}
      {review.direction === "proceed" && <button type="button" onClick={() => save({ direction: "cloud" })}>Keep exploring</button>}
    </div>}
    <ConsultantNotes client={client} review={review} save={save} />
  </>;
}

export function ServerRetirementSlide({ project, stepId, topicIndex, onTopic, onUpdate }: {
  project: Project; stepId: RetirementStep; topicIndex: number; onTopic: (index: number) => void; onUpdate: (value: Project) => void;
}) {
  const review = retirementReview(project);
  const index = RETIREMENT_STEPS.findIndex((item) => item.id === stepId);
  const step = RETIREMENT_STEPS[index];
  function save(changes: Partial<ServerRetirementReview>) {
    onUpdate({ ...project, serverRetirement: { ...review, ...changes }, updatedAt: new Date().toISOString() });
  }
  return <section className={styles.slide} aria-labelledby="retirement-slide-title">
    <header className={styles.heading}>
      <span className={styles.kicker}>Server retirement <span aria-hidden="true">/</span> {index + 1} of {RETIREMENT_STEPS.length}</span>
      <h2 id="retirement-slide-title">{step.title}</h2><p>{step.prompt}</p>
    </header>
    {stepId === "server-roles" && <div className={styles.roles}>
      <div className={styles.serverPanel}><span className={styles.icon}><SegmentIcon name="server" /></span><h3>Your onsite server</h3><p>{OPENING}</p></div>
      <div className={styles.roleList}>{SERVER_ROLES.map((role) => <article key={role.title}><h3>{role.title}</h3><p>{role.detail}</p></article>)}</div>
    </div>}
    {stepId === "server-options" && <Comparison />}
    {(stepId === "server-applications" || stepId === "server-resources") && <WorkloadQuestions stepId={stepId} topicIndex={topicIndex} onTopic={onTopic} review={review} save={save} />}
    {stepId === "server-identity" && <StaffAccess review={review} save={save} />}
    {stepId === "server-decision" && <ClientDecision client={project.client.name} review={review} save={save} />}
  </section>;
}
