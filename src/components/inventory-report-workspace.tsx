"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { buildCompassGeneratorPrefill } from "@/lib/compass/generator-bridge";
import { loadCompassDataset } from "@/lib/compass/store";
import type { CompassDataset } from "@/lib/compass/types";
import { analyzeBrowserFile, sourceFileRecord } from "@/lib/intelligence/client";
import { inventoryFromSavedReview, inventoryStartError } from "@/lib/outcomes/inventory-report";
import { createId, createProject } from "@/lib/projects/factory";
import { saveProject, useProjects } from "@/lib/projects/store";
import { getProjectTemplate } from "@/lib/projects/templates";
import type { Project, SourceFileRecord } from "@/lib/projects/types";
import styles from "./inventory-review.module.css";

export function StartInventoryReport({ initialClientId, initialClientName }: { initialClientId: string; initialClientName: string }) {
  const { projects } = useProjects();
  const [dataset, setDataset] = useState<CompassDataset | null>(null);
  const [source, setSource] = useState(initialClientId ? "compass:" + initialClientId : "");
  const [clientName, setClientName] = useState(initialClientName);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    loadCompassDataset().then((value) => { if (current) setDataset(value); }).catch(() => {
      if (current) setError("The Client Compass inventory could not be opened. You can use a saved review or an inventory file.");
    });
    return () => { current = false; };
  }, []);
  const reviews = projects.filter((project) => project.type === "client-report");
  const clients = (dataset?.clients || []).slice().sort((a, b) => a.name.localeCompare(b.name));
  const upload = source === "upload";
  const ready = upload ? clientName.trim() && files.length > 0 : source.startsWith("review:") || (source.startsWith("compass:") && dataset);
  async function start(event: React.FormEvent) {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      let report: Project;
      if (source.startsWith("review:")) {
        const review = reviews.find((item) => "review:" + item.id === source);
        if (!review) throw new Error("Select a saved Technology Health Review.");
        report = inventoryFromSavedReview(review);
      } else if (upload) {
        const records: SourceFileRecord[] = [];
        for (const file of files) {
          const id = createId("file");
          const analysis = await analyzeBrowserFile({ file, expectedKind: "scalepad-pdf", fileId: id });
          if (!analysis.facts.some((fact) => fact.key === "scalepad.inventory" && Array.isArray(fact.value) && fact.value.length)) {
            throw new Error(file.name + " contains no identifiable device rows. Select a detailed device export.");
          }
          records.push(sourceFileRecord(file, analysis, undefined, id));
        }
        report = createProject({ type: "inventory-report", clientName, sourceRecords: { "scalepad-pdf": records } });
      } else {
        const prefill = dataset && buildCompassGeneratorPrefill(dataset, source.slice("compass:".length));
        if (!prefill) throw new Error("This client is unavailable in the current inventory. Select another source.");
        report = createProject({ type: "inventory-report", clientName: prefill.clientName, sourceRecords: prefill.sourceRecords });
      }
      const issue = inventoryStartError(report);
      if (issue) throw new Error(issue);
      saveProject({ ...report, status: "published" });
      window.location.assign("/project/?id=" + encodeURIComponent(report.id));
    } catch (cause) {
      setBusy(false);
      setError(cause instanceof Error ? cause.message : "The inventory could not be opened.");
    }
  }
  return <main className={styles.start}><Link href="/generator/">← Report Generator</Link>
    <h1>Inventory Report</h1><p>Review equipment together and mark devices for retirement or removal.</p>
    <form onSubmit={start}><label>Inventory source<select value={source} disabled={busy} onChange={(event) => { setSource(event.target.value); setError(""); }}>
      <option value="">Choose a client, a saved review, or a file</option>
      {clients.length > 0 && <optgroup label="Client Compass">{clients.map((client) => <option key={client.id} value={"compass:" + client.id}>{client.name}</option>)}</optgroup>}
      {reviews.length > 0 && <optgroup label="Saved Technology Health Reviews">{reviews.map((review) => <option key={review.id} value={"review:" + review.id}>{review.name} · {new Date(review.updatedAt).toLocaleDateString()}</option>)}</optgroup>}
      <option value="upload">Upload inventory files</option>
    </select></label>
    {upload && <><label>Client name<input required value={clientName} maxLength={120} onChange={(event) => setClientName(event.target.value)} /></label>
      <label>Device spreadsheet or ScalePad PDF<input type="file" multiple accept={getProjectTemplate("inventory-report").sources[0].extensions.join(",")} onChange={(event) => setFiles(Array.from(event.target.files || []))} /></label></>}
    <button className="button primary" disabled={!ready || busy}>{busy ? "Opening inventory…" : "Open inventory"}</button>
    {error && <p role="alert">{error}</p>}</form>
  </main>;
}
