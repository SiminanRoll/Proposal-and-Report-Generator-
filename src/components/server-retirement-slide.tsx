"use client";

import type { Project } from "@/lib/projects/types";
import {
  ACKNOWLEDGEMENTS, CLIENT_DIRECTIONS, COMPLIANCE_NOTE, IDENTITY_CONTROLS, IDENTITY_PATHS, OPENING,
  RETIREMENT_STEPS, SERVER_COMPARISON, SERVER_ROLES, WORKLOADS, WORKLOAD_STATUS,
  retirementReview, retirementSummary, workloadAnswer,
  type RetirementStep, type ServerRetirementReview, type WorkloadAnswer, type WorkloadId,
} from "@/lib/server-retirement/review";
import styles from "./server-retirement.module.css";

export function ServerRetirementToggle({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return <label className="agreement-toolbar-toggle">
    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    <span>Include server retirement discussion</span>
  </label>;
}

// Commit text on leaving a field so a large report is not recompressed on every keystroke.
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

export function ServerRetirementSlide({ project, stepId, onUpdate }: {
  project: Project; stepId: RetirementStep; onUpdate: (value: Project) => void;
}) {
  const review = retirementReview(project);
  const index = RETIREMENT_STEPS.findIndex((item) => item.id === stepId);
  const step = RETIREMENT_STEPS[index];
  const summary = retirementSummary(review);

  function save(changes: Partial<ServerRetirementReview>) {
    onUpdate({ ...project, serverRetirement: { ...review, ...changes }, updatedAt: new Date().toISOString() });
  }
  function saveWorkload(id: WorkloadId, changes: Partial<WorkloadAnswer>) {
    const row = { ...workloadAnswer(review, id), ...changes };
    if (!row.destination && row.status === "confirmed") row.status = "open";
    save({ workloads: { ...review.workloads, [id]: row } });
  }

  return <section className={styles.slide} aria-labelledby="retirement-slide-title">
    <header className={styles.heading}>
      <span className={styles.kicker}>Server retirement <span aria-hidden="true">/</span> {index + 1} of {RETIREMENT_STEPS.length}</span>
      <h2 id="retirement-slide-title">{step.title}</h2>
      <p>{step.prompt}</p>
    </header>

    {stepId === "server-roles" && <div className={styles.roles}>
      <div className={styles.serverPanel}>
        <div className={styles.serverRack} aria-hidden="true"><i /><i /><i /></div>
        <h3>Your onsite server</h3><p>{OPENING}</p>
      </div>
      <div className={styles.roleList}>{SERVER_ROLES.map((role) => <article key={role.title}><h3>{role.title}</h3><p>{role.detail}</p></article>)}</div>
    </div>}

    {stepId === "server-options" && <table className={styles.compare}>
      <thead><tr><th scope="col">Consideration</th><th scope="col">Keep an onsite server</th><th scope="col">Move workloads to the cloud</th></tr></thead>
      <tbody>{SERVER_COMPARISON.map((row) => <tr key={row.topic}><th scope="row">{row.topic}</th><td>{row.local}</td><td>{row.cloud}</td></tr>)}</tbody>
    </table>}

    {(stepId === "server-applications" || stepId === "server-resources") && <div className={styles.worksheet}>
      {WORKLOADS.filter((item) => item.step === stepId).map((item) => {
        const row = workloadAnswer(review, item.id);
        return <fieldset key={item.id} className={styles.workload}>
          <legend>{item.label}</legend><p>{item.prompt}</p>
          <div className={styles.fields}>
            <AnswerField label="Today" value={row.current} placeholder="Current system or host" onSave={(current) => saveWorkload(item.id, { current })} />
            <AnswerField label="After the change" value={row.destination} placeholder="Planned system or host" onSave={(destination) => saveWorkload(item.id, { destination })} />
            <label className={styles.field}><span>Review status</span><select value={row.status} onChange={(event) => saveWorkload(item.id, { status: event.target.value as WorkloadAnswer["status"] })}>
              {Object.entries(WORKLOAD_STATUS).map(([value, label]) => <option key={value} value={value} disabled={value === "confirmed" && !row.destination.trim()}>{label}</option>)}
            </select></label>
          </div>
        </fieldset>;
      })}
    </div>}

    {stepId === "server-identity" && <>
      <fieldset className={styles.identityChoices}><legend>Identity path</legend>
        {(["domain", "entra", "workgroup", "undecided"] as const).map((key) => <label className={styles.identityChoice} key={key} data-selected={review.identity === key}>
          <span><input type="radio" name="retirement-identity" checked={review.identity === key} onChange={() => save({ identity: key })} /><strong>{IDENTITY_PATHS[key].label}</strong></span>
          {key !== "undecided" && <small>{IDENTITY_PATHS[key].detail}</small>}
        </label>)}
      </fieldset>
      {review.identity !== "undecided" && <div className={styles.callout}><strong>{IDENTITY_PATHS[review.identity].label}</strong><p>{IDENTITY_PATHS[review.identity].next}</p>
        {review.identity === "workgroup" && <label className={styles.field}><span>Acknowledgement form</span><select value={review.acknowledgement} onChange={(event) => save({ acknowledgement: event.target.value as ServerRetirementReview["acknowledgement"] })}>
          {Object.entries(ACKNOWLEDGEMENTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>}
        {review.identity === "entra" && <AnswerField label="Licensing estimate and billing period" value={review.licensing} onSave={(licensing) => save({ licensing })} placeholder="Confirm user count, current rates, and billing term" />}
      </div>}
      <p className={styles.note}>{IDENTITY_CONTROLS}</p><p className={styles.note}>{COMPLIANCE_NOTE}</p>
    </>}

    {stepId === "server-decision" && <>
      <div className={styles.summary}><div><span>{summary.accounted} of {WORKLOADS.length} areas reviewed</span><h3>{summary.headline}</h3></div>
        {summary.local.length > 0 && <p><strong>Needs a server</strong> {summary.local.map((item) => item.label).join(", ")}</p>}
        {summary.open.length > 0 && <p><strong>To confirm</strong> {summary.open.map((item) => item.label).join(", ")}</p>}
        <p><strong>Staff access</strong> {IDENTITY_PATHS[review.identity].label}{review.identity === "workgroup" && ` · ${ACKNOWLEDGEMENTS[review.acknowledgement]}`}</p>
      </div>
      <div className={styles.decisionFields}>
        <label className={styles.field}><span>Client preference</span><select value={review.direction} onChange={(event) => save({ direction: event.target.value as ServerRetirementReview["direction"] })}>
          {Object.entries(CLIENT_DIRECTIONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <AnswerField label="Agreed next step" value={review.nextStep} onSave={(nextStep) => save({ nextStep })} maxLength={240} placeholder="What did we agree to do?" />
        <AnswerField label="Follow-up owner" value={review.owner} onSave={(owner) => save({ owner })} maxLength={80} placeholder="Person or team" />
        <AnswerField label="Timing" value={review.timing} onSave={(timing) => save({ timing })} maxLength={80} placeholder="When should we follow up?" />
      </div>
    </>}
  </section>;
}
