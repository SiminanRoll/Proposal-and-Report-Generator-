"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { emptyFocus } from "@/lib/cybersecurity-focus/content";
import type { CybersecurityFocus } from "@/lib/cybersecurity-focus/content";
import { AI_QUOTE_PROMPT, readAiQuote, readSalesProposal } from "@/lib/cybersecurity-focus/import";
import { cybersecurityFocusPdf } from "@/lib/cybersecurity-focus/pdf";
import { billingLabels, emptyQuote, emptyQuoteLine, hasCommercialTerms, quoteIssues, quoteReviewNotes } from "@/lib/cybersecurity-focus/quote";
import type { Billing, QuoteLine, ReviewedQuote } from "@/lib/cybersecurity-focus/quote";
import { createId, createProject } from "@/lib/projects/factory";
import { saveProject } from "@/lib/projects/store";
import type { Project } from "@/lib/projects/types";
import { CybersecurityFocusDeck } from "./cybersecurity-focus-deck";
import styles from "./cybersecurity-focus.module.css";

interface BriefingContact { clientName: string; contactName: string; contactRole: string; contactEmail: string; contactPhone: string }

const clientFields = [
  ["clientName", "Company"], ["contactName", "Contact name"], ["contactRole", "Role"],
  ["contactEmail", "Email"], ["contactPhone", "Phone"],
] as const;

const briefingFields = [
  ["conversation", "Conversation summary"], ["concerns", "Client concerns"],
  ["goals", "What you want to accomplish together"], ["discovery", "Discovery to share with the client"],
] as const;

function QuoteEditor({ quote, onChange }: { quote: ReviewedQuote; onChange: (quote: ReviewedQuote) => void }) {
  const updateLine = (index: number, updates: Partial<QuoteLine>) =>
    onChange({ ...quote, lines: quote.lines.map((line, position) => position === index ? { ...line, ...updates } : line) });
  return <>
    <div className={styles.inputs}>
      <label>Proposal reference<input maxLength={60} value={quote.reference} onChange={e => onChange({ ...quote, reference: e.target.value })} /></label>
      {([["monthly", "Monthly total"], ["oneTime", "One-time total"], ["hourly", "Hourly labor rate"]] as const).map(([key, label]) =>
        <label key={key}>{label}<input inputMode="decimal" maxLength={20} value={quote[key]} onChange={e => onChange({ ...quote, [key]: e.target.value })} /></label>)}
    </div>
    {quote.lines.map((line, index) => <fieldset key={index} className={styles.line}>
      <legend>Quote item {index + 1}{line.page ? ` · PDF page ${line.page}` : ""}</legend>
      <div className={styles.inputs}>
        <label>Service or equipment<input value={line.title} maxLength={110} onChange={e => updateLine(index, { title: e.target.value })} /></label>
        <label>Billing<select value={line.billing} onChange={e => updateLine(index, { billing: e.target.value as Billing })}>
          {Object.entries(billingLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select></label>
        {([["quantity", "Quantity"], ["rate", "Unit or hourly rate"], ["total", "Extended amount"]] as const).map(([key, label]) =>
          <label key={key}>{label}<input inputMode="decimal" maxLength={key === "quantity" ? 26 : 20} value={line[key]} onChange={e => updateLine(index, { [key]: e.target.value })} /></label>)}
      </div>
      <label>Confirmed description<textarea rows={2} maxLength={260} value={line.detail} onChange={e => updateLine(index, { detail: e.target.value })} /></label>
      <button type="button" className="button secondary" onClick={() => onChange({ ...quote, lines: quote.lines.filter((_, n) => n !== index) })}>Remove item {index + 1}</button>
    </fieldset>)}
    <button type="button" className="button secondary" disabled={quote.lines.length >= 100} onClick={() => onChange({ ...quote, lines: [...quote.lines, emptyQuoteLine()] })}>Add quote item</button>
  </>;
}

export function CybersecurityFocusWorkspace({ project, initial, initialPresent = false }: {
  project?: Project; initial?: Partial<BriefingContact>; initialPresent?: boolean;
}) {
  const primaryContact = project?.client.contacts.find(contact => contact.primary) ?? project?.client.contacts[0];
  const [contact, setContact] = useState<BriefingContact>({
    clientName: project?.client.name ?? initial?.clientName ?? "",
    contactName: primaryContact?.name ?? initial?.contactName ?? "",
    contactRole: primaryContact?.role ?? initial?.contactRole ?? "",
    contactEmail: primaryContact?.email ?? initial?.contactEmail ?? "",
    contactPhone: primaryContact?.phone ?? initial?.contactPhone ?? "",
  });
  const [data, setData] = useState(() => project?.cybersecurityFocus ?? emptyFocus());
  const [storedProject, setStoredProject] = useState(project);
  const [present, setPresent] = useState(initialPresent && Boolean(project?.cybersecurityFocus));
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [aiJson, setAiJson] = useState("");
  const router = useRouter();
  const presentButton = useRef<HTMLButtonElement>(null);
  const quote = data.quote;
  const issues = quoteIssues(quote);
  const canGenerate = Boolean(contact.clientName.trim()) && !issues.length && (!hasCommercialTerms(quote) || quote.reviewed) && !busy;

  function setQuote(next: ReviewedQuote) {
    setData(current => ({ ...current, quote: { ...next, reviewed: false } }));
    setStatus("");
  }

  async function importPdf(file: File) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      if (file.size > 25 * 1024 * 1024 || !/\.pdf$/i.test(file.name)) throw new Error("Select a PDF up to 25 MB.");
      const { extractPdfText } = await import("@/lib/intelligence/browser/analyze-file");
      const result = readSalesProposal(await extractPdfText(await file.arrayBuffer()), file.name);
      if (result.quote.lines.length > 100) throw new Error("This proposal has more than 100 supported rows. Use the AI option or enter the relevant rows manually.");
      setQuote({ ...result.quote, warnings: result.warnings });
      setStatus("Proposal imported. Review the extracted terms below.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The PDF could not be read. Enter the terms manually or use AI extraction.");
    } finally {
      setBusy(false);
    }
  }

  function applyAi() {
    setError("");
    try {
      const draft = readAiQuote(aiJson, quote.source || "AI-assisted proposal extraction");
      setQuote({ ...draft, warnings: ["Review the AI extraction against the proposal. Remove any general coverage or pricing that was not quoted."] });
      setAiJson("");
      setStatus("AI extraction added for review.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The extraction could not be read.");
    }
  }

  function saveDraft(goToWorkspace: boolean): boolean {
    if (!contact.clientName.trim() || busy) return false;
    setError("");
    try {
      const existing = storedProject ?? createProject({ type: "cybersecurity-focus", ...contact });
      const [primary] = existing.client.contacts;
      const next: Project = { ...existing, updatedAt: new Date().toISOString(),
        name: contact.clientName.trim() + " · A360 Cybersecurity Focus",
        client: { ...existing.client, name: contact.clientName.trim(), contacts: [{
          id: primary?.id ?? createId("contact"), primary: true, name: contact.contactName.trim(),
          role: contact.contactRole.trim(), email: contact.contactEmail.trim(), phone: contact.contactPhone.trim(),
        }] },
        cybersecurityFocus: data,
      };
      saveProject(next);
      setStoredProject(next);
      setStatus("Saved to Recent work.");
      if (!project && goToWorkspace) router.replace(`/project/?id=${encodeURIComponent(next.id)}`);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The workspace could not be saved.");
      return false;
    }
  }

  async function download() {
    if (!canGenerate) return;
    setError("");
    setDownloading(true);
    try {
      const { downloadFillableClientPdf } = await import("@/lib/outcomes/fillable-pdf-core");
      await downloadFillableClientPdf(cybersecurityFocusPdf(contact.clientName.trim(), contact.contactName.trim(), data),
        `Advantage 360 Cybersecurity Focus - ${contact.clientName.trim()}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The presentation PDF could not be downloaded.");
    } finally {
      setDownloading(false);
    }
  }

  return <>
    <div className={styles.workspace} inert={present}>
      <Link className={styles.backLink} href="/generator/">Report Generator</Link>
      <header className={styles.heading}><h1>Advantage 360 – Cybersecurity Focus</h1>
        <p>Prepare a client conversation and leave-behind using reviewed proposal details.</p></header>
      <section className={styles.panel} aria-labelledby="focus-client">
        <h2 id="focus-client">Client and conversation</h2>
        <div className={styles.inputs}>{clientFields.map(([key, label]) => <label key={key}>{label}
          <input type={key === "contactEmail" ? "email" : key === "contactPhone" ? "tel" : "text"} maxLength={110} value={contact[key]}
            onChange={e => setContact({ ...contact, [key]: e.target.value })} /></label>)}</div>
        <div className={styles.notes}>{briefingFields.map(([key, label]) => <label key={key}>{label}
          <textarea rows={3} maxLength={key === "conversation" ? 550 : 280} value={data[key]} onChange={e => setData({ ...data, [key]: e.target.value })} />
        </label>)}</div>
        <label>Internal notes<textarea rows={3} maxLength={2500} value={data.internalNotes}
          onChange={e => setData({ ...data, internalNotes: e.target.value })} /></label>
        <p className={styles.hint}>Only the summary, concerns, goals, and discovery fields appear in the client materials.</p>
      </section>
      <section className={styles.panel} aria-labelledby="focus-sections">
        <h2 id="focus-sections">Environment and sections</h2>
        <label>Work environment<select value={data.environment} onChange={e => setData({ ...data, environment: e.target.value as CybersecurityFocus["environment"] })}>
          <option value="unknown">To confirm</option><option value="remote">Fully remote</option><option value="office">Office or hybrid</option>
        </select></label>
        <div className={styles.toggles}>
          <label><input type="checkbox" checked={data.personalDevices} onChange={e => setData({ ...data, personalDevices: e.target.checked })} />Personally owned devices</label>
          {data.environment === "remote" && <label><input type="checkbox" checked={data.remoteOnlySupport}
            onChange={e => setData({ ...data, remoteOnlySupport: e.target.checked })} />Remote support only, excluding residential onsite visits</label>}
          <label><input type="checkbox" checked={data.microsoft} onChange={e => setData({ ...data, microsoft: e.target.checked })} />Include Microsoft 365</label>
          <label><input type="checkbox" checked={data.network && data.environment !== "remote"} disabled={data.environment === "remote"}
            onChange={e => setData({ ...data, network: e.target.checked })} />Include office network</label>
        </div>
      </section>
      <section className={styles.panel} aria-labelledby="focus-proposal">
        <h2 id="focus-proposal">Proposal and pricing <span className={styles.optional}>Optional</span></h2>
        <p className={styles.hint}>Upload a proposal or enter its terms manually. Blank amounts stay out of the presentation and PDF.</p>
        <fieldset className={styles.editor} disabled={busy}>
          <label>Proposal PDF<input type="file" accept=".pdf,application/pdf" onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void importPdf(file);
          }} /></label>
          {quote.source && <p className={styles.hint}>Source: {quote.source}</p>}
          <details className={styles.ai}><summary>Use AI to extract a different proposal layout</summary>
            <p className={styles.hint}>Copy the prompt into your approved AI tool, attach the proposal there, then paste the returned JSON here.</p>
            <textarea aria-label="AI extraction prompt" readOnly rows={3} value={AI_QUOTE_PROMPT} />
            <button className="button secondary" type="button" onClick={async () => {
              try { await navigator.clipboard.writeText(AI_QUOTE_PROMPT); setStatus("Extraction prompt copied."); }
              catch { setStatus("Select the prompt text to copy it."); }
            }}>Copy extraction prompt</button>
            <label>AI extraction JSON<textarea rows={4} value={aiJson} onChange={e => setAiJson(e.target.value)} /></label>
            <button className="button secondary" type="button" disabled={!aiJson.trim()} onClick={applyAi}>Review AI extraction</button>
          </details>
          <ul className={styles.warnings}>{[...(quote.warnings ?? []), ...quoteReviewNotes(quote), ...issues].map(message => <li key={message}>{message}</li>)}</ul>
          <QuoteEditor quote={quote} onChange={setQuote} />
          {hasCommercialTerms(quote) && <div className={styles.review}>
            <label><input type="checkbox" checked={quote.reviewed} disabled={Boolean(issues.length)}
              onChange={e => setData({ ...data, quote: { ...quote, reviewed: e.target.checked } })} />I checked the pricing, quantities, and scope against the proposal.</label>
            <button type="button" className="button secondary" onClick={() => setQuote(emptyQuote())}>Use without proposal</button>
          </div>}
        </fieldset>
      </section>
      <footer className={styles.actions}>
        <div>
          <button type="button" className="button secondary" disabled={!contact.clientName.trim() || busy} onClick={() => saveDraft(true)}>Save draft</button>
          <button type="button" className="button primary" ref={presentButton} disabled={!canGenerate}
            onClick={() => { if (saveDraft(false)) setPresent(true); }}>Open presentation</button>
          <button type="button" className="button secondary" disabled={!canGenerate || downloading} onClick={() => void download()}>
            {downloading ? "Preparing PDF…" : "Download client PDF"}</button>
        </div>
        <p role="status">{busy ? "Reading the proposal…" : status || (hasCommercialTerms(quote) && !canGenerate ? "Review the proposal before generating client materials." : "")}</p>
        {error && <p role="alert">{error}</p>}
      </footer>
    </div>
    {present && <CybersecurityFocusDeck company={contact.clientName.trim()} contact={contact.contactName.trim()} data={data}
      onClose={() => { setPresent(false); requestAnimationFrame(() => presentButton.current?.focus()); }} />}
  </>;
}
