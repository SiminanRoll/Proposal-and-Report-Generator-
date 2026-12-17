"use client";

import { RecentProjects } from "./recent-projects";
import Link from "next/link";
import { matchesClient } from "@/lib/compass/client-search";
import type { CompassDataset } from "@/lib/compass/types";
import { useEffect, useRef, useState } from "react";
import { CybersecurityFocusWorkspace } from "./cybersecurity-focus-workspace";
import { OwnershipHandoff } from "./ownership-handoff";
import { CreateProjectScreen } from "./create-project-screen";
import { StartInventoryReport } from "./inventory-report-workspace";
import { StartServerRetirement } from "./server-retirement-workspace";
import { buildCompassGeneratorPrefill } from "@/lib/compass/generator-bridge";
import { loadCompassDataset } from "@/lib/compass/store";
import { isProjectType, type ProjectType, type SourceFileRecord } from "@/lib/projects/types";
import { emptyReviewOutcome } from "@/lib/review-outcomes/model";
import type { ReviewOutcome } from "@/lib/review-outcomes/types";

interface InitialValues {
  clientName: string;
  contactName: string;
  contactRole: string;
  contactEmail: string;
  contactPhone: string;
  context: string;
  compassClientId: string;
  sourceRecords: Record<string, SourceFileRecord[]>;
  reviewOutcome: ReviewOutcome;
}

const EMPTY_INITIAL_VALUES: InitialValues = {
  clientName: "",
  contactName: "",
  contactRole: "",
  contactEmail: "",
  contactPhone: "",
  context: "",
  compassClientId: "",
  sourceRecords: {},
  reviewOutcome: emptyReviewOutcome(),
};

export function CreatePageClient() {
  const [projectType, setProjectType] = useState<ProjectType | null | undefined>(undefined);
  const [initialValues, setInitialValues] = useState<InitialValues>(EMPTY_INITIAL_VALUES);
  const dirty = useRef(false);
  const [clients, setClients] = useState<CompassDataset | null>(null);
  const [query, setQuery] = useState("");
  const [prefillWarning, setPrefillWarning] = useState("");

  useEffect(() => {
    let cancelled = false;
    const prepare = async () => {
      const params = new URLSearchParams(window.location.search);
      const value = params.get("type") ?? "";
      const resolvedType = isProjectType(value) ? value : null;
      const fallback: InitialValues = {
        ...EMPTY_INITIAL_VALUES,
        clientName: params.get("client")?.trim() ?? "",
        contactName: params.get("contact")?.trim() ?? "",
        context: params.get("context")?.trim() ?? "",
        compassClientId: params.get("compassClientId")?.trim() ?? "",
      };
      if (!resolvedType || resolvedType === "inventory-report") {
        if (!cancelled) {
          setProjectType(resolvedType);
          setInitialValues(fallback);
        }
        return;
      }
      try {
        const dataset = await loadCompassDataset();
        if (!cancelled) setClients(dataset);
        const client = dataset?.clients.find((item) => item.id === fallback.compassClientId);
        if (client) {
          fallback.clientName = client.name;
          fallback.contactName = client.primaryContact || fallback.contactName;
          fallback.contactRole = client.primaryContactRole;
          fallback.contactPhone = client.primaryContactPhone;
          fallback.contactEmail = client.primaryContactEmail;
        }
        const prefill = dataset && fallback.compassClientId ? buildCompassGeneratorPrefill(dataset, fallback.compassClientId) : null;
        if (!cancelled) {
          setProjectType(resolvedType);
          setInitialValues(prefill ? {
            clientName: prefill.clientName,
            contactName: prefill.contactName || fallback.contactName,
            contactRole: prefill.contactRole,
            contactEmail: prefill.contactEmail,
            contactPhone: prefill.contactPhone,
            context: fallback.context || prefill.context,
            compassClientId: prefill.clientId,
            sourceRecords: resolvedType === "client-report" ? prefill.sourceRecords : {},
            reviewOutcome: resolvedType === "client-report" ? prefill.reviewOutcome : emptyReviewOutcome(),
          } : fallback);
          if (!client && fallback.compassClientId) setPrefillWarning("The selected Client Compass client could not be found in the current snapshot. Basic URL details were preserved.");
        }
      } catch {
        if (!cancelled) {
          setProjectType(resolvedType);
          setInitialValues(fallback);
          setPrefillWarning("Client Compass data could not be read. You can still create the workspace by attaching the source documents manually.");
        }
      }
    };
    void prepare();
    return () => { cancelled = true; };
  }, []);

  if (projectType === undefined) return <div className="loading-state">Preparing workspace…</div>;
  if (projectType === null) {
    return (
      <div className="empty-state large">
        <span className="eyebrow">Choose an outcome</span>
        <h1>This creation path is not available.</h1>
        <p>Choose from the available workspace types in the report generator.</p>
        <Link className="button primary" href="/generator/">Back to workspaces</Link>
      </div>
    );
  }

  const matches = query.trim() ? clients?.clients.filter((client) => matchesClient(client, query)).slice(0, 10) ?? [] : [];
  function chooseClient(id: string) {
    const url = new URL(window.location.href);
    for (const key of ["client", "contact", "context", "compassClientId"]) url.searchParams.delete(key);
    if (id) url.searchParams.set("compassClientId", id);
    if (dirty.current && !window.confirm("Start a fresh workspace for this selection? Unsaved entries and attachments will be cleared.")) return;
    window.location.assign(url.href);
  }

  const selected = clients?.clients.find((client) => client.id === initialValues.compassClientId);
  const picker = clients && clients.clients.length > 0 && <section className={projectType === "client-report" ? "review-picker" : "workspace-card"} aria-label="Client selection">
      {initialValues.compassClientId && !prefillWarning
        ? <div className="workspace-card-heading"><strong>{initialValues.clientName}</strong>
          <button className="button secondary compact" type="button" onClick={() => chooseClient("")}>Change client</button></div>
        : <label className="wide-field"><span>Start with a saved client</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by company, contact, email or city" />
        </label>}
      {query.trim() && <div className="source-stack">
        {matches.length ? matches.map((client) => <button className="button secondary" key={client.id} type="button"
          onClick={() => chooseClient(client.id)}>{[client.name, client.city, client.primaryContact].filter(Boolean).join(" · ")}</button>)
          : <small>No match. Enter the details below.</small>}
      </div>}
    </section>;

  const workspace = () => {
    if (projectType === "cybersecurity-focus") return <CybersecurityFocusWorkspace initial={initialValues} />;
    if (projectType === "ownership-handoff") return <OwnershipHandoff initialClientName={initialValues.clientName} />;
    if (projectType === "inventory-report") return <StartInventoryReport initialClientId={initialValues.compassClientId} initialClientName={initialValues.clientName} />;
    if (projectType === "server-retirement") return <StartServerRetirement initialClientName={initialValues.clientName} />;

    return <CreateProjectScreen
      projectType={projectType}
      clientPicker={projectType === "client-report" ? picker : null}
      initialIndustry={selected?.industry}
      initialClientName={initialValues.clientName}
      initialContactName={initialValues.contactName}
      initialContactRole={initialValues.contactRole}
      initialContactEmail={initialValues.contactEmail}
      initialContactPhone={initialValues.contactPhone}
      initialContext={initialValues.context}
      initialCompassClientId={initialValues.compassClientId}
      initialSourceRecords={initialValues.sourceRecords}
      initialReviewOutcome={initialValues.reviewOutcome}
      prefillWarning={prefillWarning}
    />;
  };

  return <>
    {projectType !== "client-report" && picker}
    <div style={{ display: "contents" }} onChangeCapture={(event) => {
      if (!(event.target instanceof HTMLInputElement && event.target.type === "search")) dirty.current = true;
    }}>{workspace()}</div>
    <RecentProjects type={projectType} canLeave={() => !dirty.current || window.confirm("Leave this form and open a saved workspace? Unsaved changes will be lost.")} />
  </>;
}
