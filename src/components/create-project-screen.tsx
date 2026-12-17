"use client";

import { ServerRetirementToggle } from "./server-retirement-slide";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { ReviewOutcome } from "@/lib/review-outcomes/types";
import type { ChangeEvent } from "react";
import { createProject, createId, sourceRequirementState } from "@/lib/projects/factory";
import { saveProject } from "@/lib/projects/store";
import { saveLocalSourceFile } from "@/lib/projects/file-store";
import { getProjectTemplate } from "@/lib/projects/templates";
import type { ProjectType, SourceFileRecord } from "@/lib/projects/types";
import { NEW_OWNERSHIP_AGREEMENT_REQUIREMENT } from "@/lib/projects/new-ownership";
import { analyzeBrowserFile, sourceFileRecord } from "@/lib/intelligence/client";
import { ArrowIcon, SparkIcon } from "./icons";
import { SourceUploadCard } from "./source-upload-card";

const ORGANIZATION_TERM_OPTIONS = ["practice", "firm", "hospital", "business", "organization"] as const;

function isPresetOrganizationTerm(value: string): boolean {
  return ORGANIZATION_TERM_OPTIONS.includes(value.trim().toLowerCase() as (typeof ORGANIZATION_TERM_OPTIONS)[number]);
}

function validAgreementUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function CreateProjectScreen({
  projectType,
  initialIndustry = "",
  initialClientName = "",
  initialContactName = "",
  initialContactRole = "",
  initialContactEmail = "",
  initialContactPhone = "",
  initialContext = "",
  initialCompassClientId = "",
  initialSourceRecords: connectedRecords = {},
  initialReviewOutcome,
  prefillWarning = "",
}: {
  projectType: ProjectType;
  initialIndustry?: string;
  initialClientName?: string;
  initialContactName?: string;
  initialContactRole?: string;
  initialContactEmail?: string;
  initialContactPhone?: string;
  initialContext?: string;
  initialCompassClientId?: string;
  initialSourceRecords?: Record<string, SourceFileRecord[]>;
  initialReviewOutcome?: ReviewOutcome;
  prefillWarning?: string;
}) {
  const template = getProjectTemplate(projectType);
  const streamlinedClientReport = projectType === "client-report";
  const [clientName, setClientName] = useState(initialClientName);
  const [organizationTerm, setOrganizationTerm] = useState(() => {
    if (/\b(legal|law|cpa|accounting)\b/i.test(initialIndustry)) return "firm";
    if (/\bhospital\b/i.test(initialIndustry)) return "hospital";
    if (/\b(manufacturing|retail|construction)\b/i.test(initialIndustry)) return "business";
    return "practice";
  });
  const [projectName, setProjectName] = useState("");
  const [contactName, setContactName] = useState(initialContactName);
  const [contactRole, setContactRole] = useState(initialContactRole);
  const [contactEmail, setContactEmail] = useState(initialContactEmail);
  const [contactPhone, setContactPhone] = useState(initialContactPhone);
  const [painPoints, setPainPoints] = useState(initialContext);
  const [newOwnership, setNewOwnership] = useState(false);
  const [includeServerRetirement, setIncludeServerRetirement] = useState(false);
  const [agreementAuthorizationUrl, setAgreementAuthorizationUrl] = useState("");
  const [uploads, setSourceFiles] = useState<Record<string, File[]>>({});
  const [inventoryMode, setInventoryMode] = useState("snapshot");
  const replaceInventory = inventoryMode === "replace";
  const snapshot = initialCompassClientId && connectedRecords["scalepad-pdf"]?.[0];
  const initialSourceRecords: Record<string, SourceFileRecord[]> = replaceInventory ? {} : connectedRecords;
  const [submitted, setSubmitted] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [processingLabel, setProcessingLabel] = useState("");
  const [error, setError] = useState("");

  const sourceFiles = useMemo(() => snapshot && inventoryMode === "snapshot"
    ? { ...uploads, ["scalepad-pdf"]: [] } as Record<string, File[]> : uploads, [uploads, snapshot, inventoryMode]);
  const activeSources = useMemo(
    () => streamlinedClientReport && newOwnership ? [...template.sources, NEW_OWNERSHIP_AGREEMENT_REQUIREMENT] : template.sources,
    [newOwnership, streamlinedClientReport, template.sources],
  );
  const authorizationReady = !newOwnership || validAgreementUrl(agreementAuthorizationUrl);
  const hasSource = (kind: string) => (sourceFiles[kind] ?? []).length > 0 || (initialSourceRecords[kind] ?? []).length > 0;
  const requiredComplete = useMemo(() => (inventoryMode !== "supplement" || Boolean(sourceFiles["scalepad-pdf"]?.length)) && activeSources.filter((source) => source.required).every((source) => (sourceFiles[source.kind] ?? []).length > 0 || (initialSourceRecords[source.kind] ?? []).length > 0), [activeSources, initialSourceRecords, sourceFiles, inventoryMode]);
  const sourceCount = useMemo(() => activeSources.filter((source) => (sourceFiles[source.kind] ?? []).length > 0 || (initialSourceRecords[source.kind] ?? []).length > 0).length, [activeSources, initialSourceRecords, sourceFiles]);
  const fileCount = useMemo(() => activeSources.reduce((sum, source) => sum + (sourceFiles[source.kind] ?? []).length + (initialSourceRecords[source.kind] ?? []).length, 0), [activeSources, initialSourceRecords, sourceFiles]);
  const canCreate = clientName.trim().length > 1 && requiredComplete && authorizationReady && !processing;

  async function handleCreate() {
    setSubmitted(true);
    setError("");
    if (!canCreate) return;
    setProcessing(true);
    try {
      const sourceRecords: Record<string, SourceFileRecord[]> = {};
      for (const requirement of activeSources) {
        const files = sourceFiles[requirement.kind] ?? [];
        const prefilled = initialSourceRecords[requirement.kind] ?? [];
        sourceRecords[requirement.kind] = files.length && !requirement.multiple ? [] : [...prefilled];
        for (const file of files) {
          const fileId = createId("file");
          setProcessingLabel(`Reading ${file.name}`);
          try {
            const analysis = await analyzeBrowserFile({ file, expectedKind: requirement.kind, fileId });
            try {
              await saveLocalSourceFile(fileId, file);
            } catch {
              analysis.warnings = [...analysis.warnings, "The source was analyzed, but this browser could not retain a local cached copy. Reattach it if later phases need the original file."];
            }
            sourceRecords[requirement.kind].push(sourceFileRecord(file, analysis, undefined, fileId));
          } catch (analysisError) {
            const message = analysisError instanceof Error ? analysisError.message : "Source analysis failed.";
            sourceRecords[requirement.kind].push(sourceFileRecord(file, undefined, message, fileId));
          }
        }
      }
      setProcessingLabel("Building the source intelligence view");
      const project = createProject({ type: projectType, clientName, organizationTerm, projectName, contactName, contactRole, contactEmail, contactPhone, painPoints, sourceRecords, reviewOutcome: initialReviewOutcome });
      const configuredProject = newOwnership
        ? {
            ...project,
            name: projectName.trim() || `${clientName.trim()} — New Ownership Overview`,
            newOwnership: { enabled: true, agreementAuthorizationUrl: agreementAuthorizationUrl.trim() },
            sources: [...project.sources, sourceRequirementState(NEW_OWNERSHIP_AGREEMENT_REQUIREMENT, sourceRecords[NEW_OWNERSHIP_AGREEMENT_REQUIREMENT.kind] ?? [])],
            updatedAt: new Date().toISOString(),
          }
        : project;
      if (streamlinedClientReport && !newOwnership && includeServerRetirement) configuredProject.includeServerRetirement = true;
      if (initialIndustry) configuredProject.client.industry = initialIndustry;
      saveProject(configuredProject);
      window.location.assign(`/project/?id=${encodeURIComponent(configuredProject.id)}`);
    } catch (creationError) {
      setError(creationError instanceof Error ? creationError.message : "The workspace could not be created.");
      setProcessing(false);
      setProcessingLabel("");
    }
  }

  return (
    <div className={`create-page${streamlinedClientReport ? " streamlined-client-report" : ""}`}>
      <div className="back-row">
        <Link href="/generator/">← Back to workspaces</Link>
        {!streamlinedClientReport && <span className={`accent-text-${template.accent}`}>{template.eyebrow}</span>}
      </div>
      <section className={`create-hero accent-${template.accent}`}>
        {streamlinedClientReport ? (
          <div><h1>{template.title}</h1></div>
        ) : (
          <>
            <div><span className="eyebrow">New workspace</span><h1>{template.title}</h1><p>{template.description}</p></div>
            <div className="outcome-badge"><span>Creates</span><strong>{template.outcome}</strong></div>
          </>
        )}
      </section>

      {prefillWarning && <div className="inline-warning" role="status">{prefillWarning}</div>}


      <div className="create-layout">
        <div className="create-main">
          <section className="form-card">
            <div className="form-section-number">01</div>
            <div className="form-section-copy">
              {streamlinedClientReport ? <h2>Client details</h2> : <><span className="section-kicker">Organization</span><h2>Name the work</h2><p>Only the organization name is required beyond the source material.</p></>}
            </div>
            <div className="form-grid two-column">
              <label><span>Client or prospect name *</span><input autoFocus value={clientName} onChange={(event: ChangeEvent<HTMLInputElement>) => setClientName(event.target.value)} placeholder="Example: Dental Studio 4 Kids" className={submitted && clientName.trim().length <= 1 ? "invalid" : ""} />{submitted && clientName.trim().length <= 1 && <small className="field-error">Enter the organization name.</small>}</label>
              <label><span>{streamlinedClientReport ? "Organization type" : "Refer to this organization as"}</span><div className="organization-term-picker"><select value={isPresetOrganizationTerm(organizationTerm) ? organizationTerm.toLowerCase() : "__custom__"} onChange={(event: ChangeEvent<HTMLSelectElement>) => setOrganizationTerm(event.target.value === "__custom__" ? "" : event.target.value)} aria-label="How to refer to the organization"><option value="practice">Practice</option><option value="firm">Firm</option><option value="hospital">Hospital</option><option value="business">Business</option><option value="organization">Organization</option><option value="__custom__">Custom term…</option></select>{!isPresetOrganizationTerm(organizationTerm) && <input value={organizationTerm} onChange={(event: ChangeEvent<HTMLInputElement>) => setOrganizationTerm(event.target.value)} placeholder="Enter a custom term" aria-label="Custom organization term" />}</div>{!streamlinedClientReport && <small>Defaults to practice for dental clients. Choose a common term or enter your own.</small>}</label>
            </div>
            <details open={!initialCompassClientId} style={{ marginTop: 16 }}>
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>Workspace and contact details{contactName ? ` · ${contactName}` : ""}</summary>
              <div className="form-grid two-column">
              <label><span>Workspace name</span><input value={projectName} onChange={(event: ChangeEvent<HTMLInputElement>) => setProjectName(event.target.value)} placeholder={`${clientName || "Client"} — ${template.shortTitle}`} /></label>
              <label><span>Primary contact</span><input value={contactName} onChange={(event: ChangeEvent<HTMLInputElement>) => setContactName(event.target.value)} placeholder="Name" /></label>
              <label><span>Contact role</span><input value={contactRole} onChange={(event: ChangeEvent<HTMLInputElement>) => setContactRole(event.target.value)} placeholder="Office manager, owner, administrator" /></label>
              <label><span>Contact email</span><input type="email" aria-label="Contact email" value={contactEmail} onChange={(event: ChangeEvent<HTMLInputElement>) => setContactEmail(event.target.value)} placeholder="name@company.com" /></label>
              <label><span>Contact phone</span><input type="tel" value={contactPhone} onChange={(event: ChangeEvent<HTMLInputElement>) => setContactPhone(event.target.value)} placeholder="Phone" /></label>
              </div>
            </details>

            {streamlinedClientReport && <div className="generator-command-group planning-mode-group" style={{ marginTop: 18 }}><span>Report format</span><div><div className="planning-mode-toggle" role="group" aria-label="Report format"><button type="button" className={!newOwnership ? "active" : ""} aria-pressed={!newOwnership} onClick={() => setNewOwnership(false)}>Standard review</button><button type="button" className={newOwnership ? "active" : ""} aria-pressed={newOwnership} onClick={() => setNewOwnership(true)}>New Ownership</button></div>{newOwnership && <label className="wide-field" style={{ marginTop: 12 }}><span>Agreement authorization link *</span><input type="url" value={agreementAuthorizationUrl} onChange={(event: ChangeEvent<HTMLInputElement>) => setAgreementAuthorizationUrl(event.target.value)} placeholder="https://…" className={submitted && !authorizationReady ? "invalid" : ""} /><small>Used in the presentation, combined PDF, and new-owner email so the incoming owner can review and authorize the agreement.</small>{submitted && !authorizationReady && <small className="field-error">Enter the complete agreement authorization link.</small>}</label>}</div></div>}
            {streamlinedClientReport && !newOwnership && <ServerRetirementToggle checked={includeServerRetirement} onChange={setIncludeServerRetirement} />}
          </section>

          <section className="form-card">
            <div className="form-section-number">02</div>
            <div className="form-section-copy">
              {streamlinedClientReport ? <><h2>Sources</h2><p>Inventory is required. Without a Huntress report, monitoring activity and its score are omitted.</p>{newOwnership && <p>The New Ownership format adds the new IT agreement as a required source so services, line items, and totals can flow into the same package.</p>}</> : <><span className="section-kicker">Sources</span><h2>Attach what the app should understand</h2><p>Required sources are analyzed before the workspace opens. Optional material can be added now or later.</p></>}
            </div>
            <div className="source-stack">
              {snapshot && <label className="wide-field"><span>Inventory source</span>
                <select aria-label="Inventory source" value={inventoryMode} disabled={processing} onChange={(event) => {
                  setInventoryMode(event.target.value);
                  setSourceFiles((current) => ({ ...current, ["scalepad-pdf"]: [] }));
                }}>
                  <option value="snapshot">Use Compass inventory</option>
                  <option value="supplement">Keep Compass and add ScalePad site reports</option>
                  <option value="replace">Use uploaded inventory only</option>
                </select>
              </label>}
              {activeSources.map((requirement) => {
                const inventory = requirement.kind === "scalepad-pdf";
                if (inventory && snapshot && inventoryMode === "snapshot") return (
                  <div key={requirement.kind} className="generator-prefilled-source"><span>✓</span>
                    <div><strong>Client Compass inventory connected</strong><small>{snapshot.name}</small></div>
                  </div>
                );
                if (inventory && snapshot && inventoryMode === "supplement") return (
                  <div key={inventoryMode}>
                    <strong>{snapshot.name}</strong>
                    <p>Attach the matching primary PDF to enrich existing devices. A second PDF adds a separate site.</p>
                    <SourceUploadCard requirement={{ ...requirement, extensions: [".pdf"] }}
                      files={sourceFiles[requirement.kind] ?? []}
                      onChange={(files) => setSourceFiles((current) => ({ ...current, [requirement.kind]: files }))} />
                  </div>
                );
                const upload = <SourceUploadCard requirement={requirement} files={sourceFiles[requirement.kind] ?? []}
                  compact={streamlinedClientReport} onChange={(files) => setSourceFiles((current) => ({ ...current, [requirement.kind]: files }))} />;
                return <div key={requirement.kind} className="generator-prefilled-source-group">
                  {requirement.required || requirement.kind === "huntress-pdf" ? upload :
                    <details><summary>{requirement.label} · {hasSource(requirement.kind) ? "Attached" : "Optional"}</summary>{upload}</details>}
                </div>;
              })}
              {submitted && !requiredComplete && <div className="inline-warning">Attach each required source before creating the workspace.</div>}
            </div>
          </section>

          <section className="form-card">
            <div className="form-section-number">03</div>
            <div className="form-section-copy">
              {streamlinedClientReport ? <h2>{template.painPointLabel}</h2> : <><span className="section-kicker">Context</span><h2>{template.painPointLabel}</h2><p>Add one thought per line. Source intelligence will keep this human context beside the technical evidence.</p></>}
            </div>
            <label className="wide-field"><textarea rows={streamlinedClientReport ? 4 : 6} value={painPoints} onChange={(event: ChangeEvent<HTMLTextAreaElement>) => setPainPoints(event.target.value)} placeholder={newOwnership ? "Examples: incoming owner, transition timing, anything the new owner should be aware of" : template.painPointPlaceholder} /></label>
          </section>
        </div>

        <aside className="create-summary-card">
          <span className="section-kicker">{streamlinedClientReport ? (newOwnership ? "New Ownership" : "Sources") : "Source intelligence"}</span>
          <h2>{streamlinedClientReport ? (clientName.trim().length < 2 ? "Enter a client name" : requiredComplete && authorizationReady ? "Ready" : newOwnership ? "Complete the ownership package" : "Required files") : (requiredComplete ? "Ready to read the source material" : "Attach the required sources")}</h2>
          <div className="summary-stat"><strong>{fileCount}</strong><span>{streamlinedClientReport ? `file${fileCount === 1 ? "" : "s"}` : `file${fileCount === 1 ? "" : "s"} across ${sourceCount} source groups`}</span></div>
          <ul>{activeSources.map((source) => <li key={source.kind} className={hasSource(source.kind) ? "complete" : ""}><span>{hasSource(source.kind) ? "✓" : "○"}</span>{source.label}{!source.required && <small>optional</small>}</li>)}{newOwnership && <li className={authorizationReady ? "complete" : ""}><span>{authorizationReady ? "✓" : "○"}</span>Agreement authorization link</li>}</ul>
          {processing ? <div className="processing-panel"><SparkIcon /><strong>Analyzing sources</strong><span>{processingLabel}</span><div className="processing-bar"><i /></div></div> : <button className="button primary full" type="button" disabled={processing} onClick={handleCreate}>{streamlinedClientReport ? (newOwnership ? "Create New Ownership package" : "Create review") : "Analyze and create workspace"} <ArrowIcon /></button>}
          {error && <p className="field-error block-error">{error}</p>}
          {!streamlinedClientReport && <p className="summary-note">Files are processed inside this browser. Source documents are never uploaded or sent to an application server; cached copies stay in this browser on this device.</p>}
        </aside>
      </div>
    </div>
  );
}
