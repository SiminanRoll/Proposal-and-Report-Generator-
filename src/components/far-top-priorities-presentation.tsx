"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import type { FarReviewItem, Project } from "@/lib/projects/types";
import { updateFarReviewItem } from "@/lib/far/far-review";
import { FAR_PRIORITY_STATUSES, farPriorityStatus, farTopPriorities, safeFarActionText } from "@/lib/far/far-priorities";
import styles from "./far-top-priorities-presentation.module.css";

function PriorityCard({
  project, item, index, expanded, onExpand, onUpdate,
}: {
  project: Project; item: FarReviewItem; index: number; expanded: boolean;
  onExpand: () => void; onUpdate: (project: Project) => void;
}) {
  const status = farPriorityStatus(item);
   const [draft, setDraft] = useState(safeFarActionText(item.priorityNextAction ?? ""));
  const [resolution, setResolution] = useState(safeFarActionText(item.priorityResolutionNote ?? "", 420));
  const [dirty, setDirty] = useState(false);
  const [resolutionDirty, setResolutionDirty] = useState(false);
  useEffect(() => { if (!dirty) setDraft(safeFarActionText(item.priorityNextAction ?? "")); }, [item.priorityNextAction, dirty]);
  useEffect(() => { if (!resolutionDirty) setResolution(safeFarActionText(item.priorityResolutionNote ?? "", 420)); }, [item.priorityResolutionNote, resolutionDirty]);
  function patch(changes: Partial<FarReviewItem>) {
    const pending = {
      ...(dirty ? { priorityNextAction: draft } : {}),
      ...(resolutionDirty ? { priorityResolutionNote: resolution } : {}),
    };
    onUpdate(updateFarReviewItem(project, { ...item, ...pending, ...changes }));
    setDirty(false);
    setResolutionDirty(false);
  }
  function saveDrafts() {
    if ((dirty && draft !== (item.priorityNextAction ?? "")) ||
        (resolutionDirty && resolution !== (item.priorityResolutionNote ?? ""))) patch({});
  }

  return <article className={styles.card} data-active={expanded} data-status={status}>
    <button type="button" className={styles.cardTop} aria-expanded={expanded} onClick={onExpand}>
      <span className={styles.number}>{String(index + 1).padStart(2, "0")}</span>
      <span className={styles.cardCopy}>
        <strong>{item.clientText}</strong>
      </span>
      <span className={styles.currentStatus}>{FAR_PRIORITY_STATUSES.find((row) => row.value === status)?.label}</span>
      <span className={styles.chevron} aria-hidden="true">{expanded ? "−" : "+"}</span>
    </button>
    {expanded && <div className={styles.cardDetails} data-presentation-interactive="true">
      {status !== "later" && <div className={styles.decisionFields}>
        {status === "resolved" && <label className={styles.resolutionField}>
          <span>What was fixed</span>
          <textarea rows={3} maxLength={420} value={resolution} onChange={(event: ChangeEvent<HTMLTextAreaElement>) => { setResolution(event.target.value); setResolutionDirty(true); }}
            onBlur={saveDrafts} placeholder="Describe the work completed and what is working now." />
        </label>}
        <label className={styles.actionField}>
          <span>{status === "resolved" ? "Follow-up (if needed)" : "Next step"}</span>
          <textarea rows={2} maxLength={210} value={draft} onChange={(event: ChangeEvent<HTMLTextAreaElement>) => { setDraft(event.target.value); setDirty(true); }}
            onBlur={saveDrafts} placeholder={status === "resolved" ? "Any ongoing monitoring or follow-up" : status === "verify" ? "What needs to be confirmed?" : "What happens next?"} />
        </label>
        {status !== "resolved" && <div className={styles.ownerField}>
          <span>Who will follow up</span>
          <div className={styles.ownerButtons} role="group" aria-label={"Priority " + (index + 1) + " owner"}>
            <button type="button" aria-pressed={(item.priorityOwner ?? "advantage") === "advantage"} onClick={() => patch({ priorityOwner: "advantage" })}>Advantage</button>
            <button type="button" aria-pressed={item.priorityOwner === "client"} onClick={() => patch({ priorityOwner: "client" })}>Client</button>
          </div>
        </div>}
        {status !== "resolved" && <label className={styles.dateField}><span>Target date (optional)</span>
          <input type="date" value={item.priorityTargetDate ?? ""} onChange={(event: ChangeEvent<HTMLInputElement>) => patch({ priorityTargetDate: event.target.value })} />
        </label>}
      </div>}
      <div className={styles.statusOptions} role="group" aria-label={"Decision for priority " + (index + 1)}>
        {FAR_PRIORITY_STATUSES.map((option) => <button type="button" key={option.value}
          className={status === option.value ? styles.selectedStatus : ""}
          aria-pressed={status === option.value}
          onClick={() => patch({ priorityStatus: option.value })}>{option.label}</button>)}
      </div>
    </div>}
  </article>;
}

export function FarTopPrioritiesPresentation({ project, onUpdate }: { project: Project; onUpdate: (project: Project) => void }) {
  const priorities = farTopPriorities(project);
  const [openId, setOpenId] = useState<string | null>(priorities[0]?.id ?? null);
  if (!priorities.length) return null;
  return <section className={styles.root} aria-labelledby="top-priorities-heading">
    <header className={styles.hero}>
      <div><span className={styles.eyebrow}>YOUR TECHNOLOGY ROADMAP</span>
        <h2 id="top-priorities-heading">Your top {priorities.length} priorit{priorities.length === 1 ? "y" : "ies"}</h2>
        <p>Focused decisions. A clear plan for what comes next.</p></div>
      <div className={styles.heroMark} aria-hidden="true">{priorities.map((item, index) => <span key={item.id}>{String(index + 1).padStart(2, "0")}</span>)}</div>
    </header>
    <div className={styles.cards}>
      {priorities.map((item, index) => <PriorityCard key={item.id} project={project} item={item} index={index}
        expanded={openId === item.id} onExpand={() => setOpenId(openId === item.id ? null : item.id)} onUpdate={onUpdate} />)}
    </div>
  </section>;
}
