"use client";

import Link from "next/link";
import { useState } from "react";
import { createProject } from "@/lib/projects/factory";
import { saveProject } from "@/lib/projects/store";
import type { Project } from "@/lib/projects/types";
import { downloadOutcomePdf } from "@/lib/outcomes/export-html";
import { ClientPresentation } from "./outcome-experience";
import styles from "./server-retirement.module.css";

export function StartServerRetirement({ initialClientName }: { initialClientName: string }) {
  const [clientName, setClientName] = useState(initialClientName);
  const [error, setError] = useState("");
  const [opening, setOpening] = useState(false);

  function start(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!clientName.trim() || opening) return;
    setOpening(true);
    try {
      const project = createProject({ type: "server-retirement", clientName });
      saveProject(project);
      window.location.assign(`/project/?id=${encodeURIComponent(project.id)}`);
    } catch (cause) {
      setOpening(false);
      setError(cause instanceof Error ? cause.message : "The discussion could not be saved.");
    }
  }
  return <main className={styles.start}>
    <Link href="/generator/">← Report Generator</Link>
    <h1>Server Retirement</h1>
    <p>Compare an onsite server with a move to the cloud. The worksheet saves your client’s answers as you present.</p>
    <form onSubmit={start}><label className={styles.field}><span>Client name</span>
      <input required autoFocus maxLength={120} value={clientName} onChange={(event) => setClientName(event.target.value)} /></label>
      <button className="button primary" disabled={opening || !clientName.trim()}>{opening ? "Opening…" : "Start presentation"}</button>
      {error && <p role="alert">{error}</p>}
    </form>
  </main>;
}

export function StandaloneServerRetirement({ project, onUpdate, saveError }: {
  project: Project; onUpdate: (next: Project) => void; saveError: string;
}) {
  const [pdfBusy, setPdfBusy] = useState(false);
  async function download() {
    setPdfBusy(true);
    try { await downloadOutcomePdf(project); } finally { setPdfBusy(false); }
  }
  return <ClientPresentation project={project} onUpdate={onUpdate} saveError={saveError}
    onClose={() => window.location.assign("/generator/")} onDownloadPdf={download}
    includeTechnologyBudgetOutlook={false} pdfBusy={pdfBusy} />;
}
