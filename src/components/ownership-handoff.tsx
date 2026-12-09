"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { createId, createProject } from "@/lib/projects/factory";
import { ownershipAgreement, type OwnershipAgreement, type OwnershipAgreementLine } from "@/lib/projects/ownership-handoff";
import { readOwnershipAgreementText } from "@/lib/projects/ownership-agreement-import";
import { saveProject } from "@/lib/projects/store";
import type { Project } from "@/lib/projects/types";
import { agreementMoney } from "@/lib/outcomes/agreement-breakdown";
import styles from "./ownership-handoff.module.css";
import ownershipStyles from "./new-ownership-experience.module.css";

const sections = ["Welcome", "Included services", "Agreement details"];

function blankLine(): OwnershipAgreementLine {
  return { id: createId("coverage"), service: "", quantity: "", description: "" };
}

export function OwnershipHandoff({ project, initialClientName = "", initialPresent = false }: {
  project?: Project;
  initialClientName?: string;
  initialPresent?: boolean;
}) {
  const [client, setClient] = useState(project?.client.name ?? initialClientName);
  const [lines, setLines] = useState(() => project?.ownershipAgreement?.lines ?? [blankLine()]);
  const [monthlyTotal, setMonthlyTotal] = useState(() => project?.ownershipAgreement?.monthlyTotal.toFixed(2) ?? "");
  const [terms, setTerms] = useState(project?.ownershipAgreement?.terms ?? "");
  const [presentation, setPresentation] = useState(initialPresent ? project?.ownershipAgreement : undefined);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState("");

  function updateLine(id: string, fields: Partial<Omit<OwnershipAgreementLine, "id">>) {
    setLines((current) => current.map((line) => line.id === id ? { ...line, ...fields } : line));
  }

  async function importAgreement(file: File) {
    setImportStatus("");
    setError("");
    setImporting(true);
    try {
      if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") throw new Error("Choose an agreement PDF.");
      if (file.size > 35 * 1024 * 1024) throw new Error("Choose an agreement PDF under 35 MB.");
      const { extractPdfText } = await import("@/lib/intelligence/browser/analyze-file");
      const extracted = readOwnershipAgreementText(await extractPdfText(await file.arrayBuffer()));
      setLines(extracted.lines);
      setMonthlyTotal(extracted.monthlyTotal.toFixed(2));
      setClient((current) => current.trim() ? current : extracted.clientName);
      setSaved(false);
      setImportStatus(`Imported ${extracted.lines.length} services from ${file.name}. Review the details before presenting.`);
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : "Unable to read the agreement PDF.";
      setError(`${reason} You can choose another PDF or enter agreement details manually.`);
    } finally {
      setImporting(false);
    }
  }

  function save(present: boolean) {
    if (importing) return;
    setError("");
    setSaved(false);
    try {
      const clientName = client.trim();
      if (!clientName) throw new Error("Enter the organization name.");
      const agreement = ownershipAgreement(lines, monthlyTotal, terms);
      const base = project ?? createProject({ type: "ownership-handoff", clientName });
      const next: Project = {
        ...base,
        name: `${clientName} — Change of Ownership`,
        client: { ...base.client, name: clientName },
        ownershipAgreement: agreement,
        status: "published",
        updatedAt: new Date().toISOString(),
      };
      saveProject(next);
      if (!project) {
        window.location.assign(`/project/?id=${encodeURIComponent(next.id)}${present ? "&present=1" : ""}`);
        return;
      }
      setSaved(true);
      if (present) setPresentation(agreement);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The presentation could not be saved.");
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save(false);
  }

  return (
    <div className={`create-page ${styles.workspace}`}>
      <div className="back-row"><Link href="/generator/">← Report Generator</Link></div>
      <header className="create-hero accent-blue">
        <div><h1>Change of Ownership</h1><p>Prepare a walkthrough of the client’s existing Advantage 360 agreement.</p></div>
      </header>
      <form className={styles.form} onSubmit={submit}>
        <section className="form-card">
          <h2>Existing agreement</h2>
          <label className={styles.field}>
            <span>Attach agreement PDF</span>
            <input type="file" accept=".pdf,application/pdf" disabled={importing} onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void importAgreement(file);
            }} />
            <small>Import replaces the current service lines and monthly total.</small>
          </label>
          {(importing || importStatus) && <p role="status">{importing ? "Reading agreement…" : importStatus}</p>}
          <div className="form-grid two-column">
            <label><span>Organization name</span><input required value={client} onChange={(event) => { setClient(event.target.value); setSaved(false); }} /></label>
            <label><span>Agreed monthly total (USD)</span><input required type="number" min="0" step="0.01" value={monthlyTotal} onChange={(event) => { setMonthlyTotal(event.target.value); setSaved(false); }} /><small>Copy the total from the current agreement.</small></label>
          </div>
          <label className={styles.field}><span>Other agreement details</span><textarea rows={3} value={terms} onChange={(event) => { setTerms(event.target.value); setSaved(false); }} placeholder="Effective date, billing details, or other terms to review with the new owner" /></label>
        </section>
        <section className="form-card">
          <h2>Included services</h2>
          {lines.map((line, index) => (
            <fieldset className={styles.line} key={line.id} onChange={() => setSaved(false)}>
              <legend>Service {index + 1}</legend>
              <div className="form-grid two-column">
                <label><span>Service name</span><input value={line.service} onChange={(event) => updateLine(line.id, { service: event.target.value })} /></label>
                <label><span>Included quantity</span><input value={line.quantity} onChange={(event) => updateLine(line.id, { quantity: event.target.value })} placeholder="As listed in the agreement" /></label>
                <label><span>Monthly price per unit</span><input type="number" step="0.01" value={line.unitPrice ?? ""} onChange={(event) => updateLine(line.id, { unitPrice: event.target.value ? event.target.valueAsNumber : undefined })} /></label>
                <label><span>Monthly line total</span><input type="number" step="0.01" value={line.lineTotal ?? ""} onChange={(event) => updateLine(line.id, { lineTotal: event.target.value ? event.target.valueAsNumber : undefined })} /></label>
              </div>
              <label className={styles.field}><span>What Advantage handles</span><textarea rows={2} value={line.description} onChange={(event) => updateLine(line.id, { description: event.target.value })} /></label>
              {lines.length > 1 && <button className="button secondary compact" type="button" onClick={() => { setLines((current) => current.filter((item) => item.id !== line.id)); setSaved(false); }}>Remove service {index + 1}</button>}
            </fieldset>
          ))}
          <button className="button secondary" type="button" onClick={() => setLines((current) => [...current, blankLine()])}>Add service</button>
        </section>
        {error && <p className="field-error" role="alert">{error}</p>}
        {saved && <p role="status">Presentation saved.</p>}
        <div className={styles.actions}>
          <button className="button secondary" type="submit" disabled={importing}>Save presentation</button>
          <button className="button primary" type="button" disabled={importing} onClick={() => save(true)}>Save and present</button>
        </div>
      </form>
      {presentation && <OwnershipPresentation agreement={presentation} client={client.trim()} onClose={() => setPresentation(undefined)} />}
    </div>
  );
}

function OwnershipPresentation({ agreement, client, onClose }: {
  agreement: OwnershipAgreement;
  client: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLElement>(null);
  const [section, setSection] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); };
  }, []);

  useEffect(() => {
    if (stage.current) stage.current.scrollTop = 0;
  }, [section]);

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-label="Change of Ownership presentation"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") setSection((current) => Math.max(0, current - 1));
        if (event.key === "ArrowRight") setSection((current) => Math.min(sections.length - 1, current + 1));
      }}
    >
      <div className="presentation-shell">
        <header className="presentation-topbar">
          <div className="presentation-brand"><img src="/advantage-mark.png" alt="" /><img className="presentation-wordmark" src="/advantage-wordmark-no-a.png" alt="Advantage Technologies" /></div>
          <nav className={styles.navigation} aria-label="Presentation sections">
            {sections.map((title, index) => <button key={title} type="button" aria-current={section === index ? "step" : undefined} onClick={() => setSection(index)}>{title}</button>)}
          </nav>
          <button className="presentation-close" type="button" onClick={onClose}>Close</button>
        </header>
        <section className={`presentation-stage ${styles.stage}`} ref={stage} aria-live="polite">
          {section === 0 && (
            <div className={ownershipStyles.advantageSlide}>
              <div className={ownershipStyles.advantageHero}>
                <div className={ownershipStyles.advantageHeroCopy}>
                  <span className={ownershipStyles.preparedKicker}>Change of Ownership · {client}</span>
                  <h1>Your Advantage 360 agreement</h1>
                </div>
                <aside className={ownershipStyles.heroStatement}><span>Your IT relationship</span><p>See which services are already included, what Advantage handles for you, and the terms of your current agreement.</p></aside>
              </div>
            </div>
          )}
          {section === 1 && (
            <div className={styles.content}>
              <div className={ownershipStyles.slideHeading}><h2>What’s included</h2></div>
              <ul className={styles.coverage}>
                {agreement.lines.map((line) => (
                  <li key={line.id}>
                    <div><strong>{line.service}</strong>{line.quantity && <span>Included quantity: {line.quantity}</span>}</div>
                    {line.description && <p>{line.description}</p>}
                    {line.unitPrice !== undefined && <p>{agreementMoney(line.unitPrice)} per unit monthly</p>}
                    {line.lineTotal !== undefined && <p>{agreementMoney(line.lineTotal)} monthly line total</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {section === 2 && (
            <div className={styles.content}>
              <div className={ownershipStyles.slideHeading}><h2>Your current agreement</h2></div>
              <div className={ownershipStyles.monthlyTotal}><small>Agreed monthly total</small><strong>{agreementMoney(agreement.monthlyTotal)}</strong></div>
              {agreement.terms && <p className={styles.terms}>{agreement.terms}</p>}
            </div>
          )}
        </section>
        <footer className="presentation-footer">
          <span>{section + 1} / {sections.length}</span>
          <div>
            <button type="button" disabled={section === 0} onClick={() => setSection(section - 1)}>Previous</button>
            <button className="next" type="button" disabled={section === sections.length - 1} onClick={() => setSection(section + 1)}>Next</button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}
