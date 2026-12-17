"use client";

import { matchesClient } from "@/lib/compass/client-search";
import { loadCompassDataset } from "@/lib/compass/store";
import type { CompassDataset } from "@/lib/compass/types";
import { createId } from "@/lib/projects/factory";
import { inventoryReportDevices } from "@/lib/outcomes/client-report-data";
import { compassRow, deviceCount, packLocations, practiceSites, readLocationFile, resolveLocations, type LocationRow } from "@/lib/outcomes/multi-practice-locations";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { listProjects } from "@/lib/projects/store";
import type { Project } from "@/lib/projects/types";
import { outcomeReady } from "@/lib/outcomes/builder";
import {
  buildMultiPracticeData, deleteMultiPracticeReview, listMultiPracticeReviews,
  newMultiPracticeReview, saveMultiPracticeReview, type MultiPracticeReview,
} from "@/lib/outcomes/multi-practice-review";
import { downloadMultiPracticePdf } from "@/lib/outcomes/multi-practice-html";
import { MultiPracticePresentation } from "./multi-practice-presentation";

export function MultiPracticeWorkspace() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [saved, setSaved] = useState<MultiPracticeReview[]>([]);
  const [rows, setRows] = useState<LocationRow[]>([]);
  const [query, setQuery] = useState("");
  const [dataset, setDataset] = useState<CompassDataset | null>(null);
  const [limit, setLimit] = useState(6);
  const [ownerLabel, setOwnerLabel] = useState("");
  const [title, setTitle] = useState("Multi-Practice Technology Health Review");
  const [includeBudget, setIncludeBudget] = useState(true);
  const [active, setActive] = useState<MultiPracticeReview | null>(null);
  const [presenting, setPresenting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void loadCompassDataset().then(setDataset).catch(() => setError("Compass data unavailable. Search saved reviews or add a location manually."));
    const all = listProjects();
    setProjects(all);
    const reviews = listMultiPracticeReviews();
    setSaved(reviews);
    const id = new URLSearchParams(window.location.search).get("id");
    const existing = reviews.find((r) => r.id === id);
    if (existing) setActive(existing);
  }, []);

  const eligible = useMemo(
    () => projects.filter((p) => p.type === "client-report" && outcomeReady(p))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [projects],
  );
  const sources = useMemo(() => active ? resolveLocations(active, projects) : [], [active, projects]);
  const report = useMemo(() => active ? buildMultiPracticeData(active, sources) : null, [active, sources]);
  const clients = useMemo(() => query.trim() && dataset ? dataset.clients.filter(c => matchesClient(c, query)) : [], [dataset, query]);
  const matches = useMemo(() => query.trim() ? eligible.filter(p =>
    (p.client.name + " " + p.name).toLowerCase().includes(query.trim().toLowerCase())) : [], [eligible, query]);
  const pending = rows.some(row => row.loading);
  const ready = rows.length > 0 && !pending && rows.every(row =>
    row.name.trim() && !row.error && (row.upload || row.snapshot || (row.original && inventoryReportDevices(row.original).length)));
  function launchPresentation() {
    setPresenting(true);
  }
  function closePresentation() {
    setPresenting(false);
  }

  function add(items: LocationRow[], owner: string) {
    if (rows.length + items.length > 5) { setError("Choose up to five locations."); return; }
    if (items.some(item => rows.some(row => row.id === item.id))) { setError("That location is already included."); return; }
    if (!ownerLabel.trim()) setOwnerLabel(owner);
    setRows(current => [...current, ...items]);
    setQuery("");
    setError("");
  }
  function update(id: string, patch: Partial<LocationRow>) {
    setRows(current => current.map(row => row.id === id ? { ...row, ...patch } : row));
    setError("");
  }
  async function attach(row: LocationRow, file: File) {
    update(row.id, { loading: true, error: "" });
    try {
      const upload = await readLocationFile(file);
      update(row.id, { upload, loading: false });
    } catch (cause) {
      update(row.id, { loading: false, error: cause instanceof Error ? cause.message : "Unable to read inventory." });
    }
  }
  function create() {
    if (!ready) return;
    try {
      const locations = packLocations(rows);
      const review = newMultiPracticeReview([], ownerLabel.trim() || rows[0].name, title, includeBudget);
      review.locationRecords = locations;
      review.projectIds = rows.map(row => row.id);
      const picked = resolveLocations(review, projects);
      review.sourceUpdatedAt = Object.fromEntries(picked.map(item => [item.id, item.updatedAt]));
      const missing = rows.find(row => !picked.some(item => item.id === row.id));
      if (missing) { setError("Check the device inventory for " + missing.name + ". No usable devices were found."); return; }
      const preflight = buildMultiPracticeData(review, picked);
      if (preflight.errors.length) { setError(preflight.errors.join(" ")); return; }
      saveMultiPracticeReview(review);
      setSaved(listMultiPracticeReviews());
      setActive(review);
      setError("");
      window.history.replaceState(null, "", "/generator/combined/?id=" + encodeURIComponent(review.id));
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The combined review could not be saved."); }
  }
  function open(review: MultiPracticeReview) {
    setActive(review);
    setPresenting(false);
    setError("");
    window.history.replaceState(null, "", "/generator/combined/?id=" + encodeURIComponent(review.id));
  }
  function close() {
    setActive(null);
    setPresenting(false);
    setError("");
    window.history.replaceState(null, "", "/generator/combined/");
  }
  function reconfirm() {
    if (!active) return;
    const newRevision: Record<string, string> = {};
    for (const id of active.projectIds) {
      const source = sources.find((p) => p.id === id);
      if (!source) { setError("A linked source report is missing. Restore it before reconfirming."); return; }
      newRevision[id] = source.updatedAt;
    }
    const revised = { ...active, sourceUpdatedAt: newRevision, updatedAt: new Date().toISOString() };
    const check = buildMultiPracticeData(revised, projects);
    if (check.errors.length) { setError(check.errors.join(" ")); return; }
    try {
      saveMultiPracticeReview(revised);
      setSaved(listMultiPracticeReviews());
      setActive(revised);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update report source dates."); }
  }
  function remove(id: string) {
    if (!window.confirm("Delete this combined review? The original practice reports will remain unchanged.")) return;
    deleteMultiPracticeReview(id);
    setSaved(listMultiPracticeReviews());
    if (active?.id === id) close();
  }
  async function download() {
    if (!report || report.errors.length) return;
    setBusy(true); setError("");
    try { await downloadMultiPracticePdf(report); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to generate the combined PDF."); }
    finally { setBusy(false); }
  }

  return <div className="multi-workspace">
    <header className="multi-workspace-head">
      <div><span className="multi-kicker">Client Compass · Report Generator</span><h1>Multi-Practice Technology Review</h1><p>Choose one to five locations for one presentation and PDF.</p></div>
      <Link className="multi-button ghost" href="/generator/">Back to Report Generator</Link>
    </header>
    {error && <p className="multi-error" role="alert">{error}</p>}
    {!active ? <>
      <section className="multi-card location-builder">
        <div className="location-line"><h2>Practice locations</h2><strong>{rows.length} of 5</strong></div>
        {rows.map((row, index) => {
          const file = row.upload || row.snapshot;
          const count = file ? deviceCount(file) : row.original ? inventoryReportDevices(row.original).length : 0;
          return <article className="location-row" key={row.id}>
            <div className="location-line">
              <strong>Location {index + 1}</strong>
              <button className="location-link" disabled={row.loading} onClick={() => {
                setRows(current => current.filter(item => item.id !== row.id));
                if (rows.length === 1) setOwnerLabel("");
                setError("");
              }}>Remove</button>
            </div>
            {row.original ? <b>{row.name}</b> : <input aria-label={`Location ${index + 1} name`} value={row.name}
              placeholder="Location name" onChange={e => update(row.id, { name: e.target.value })} />}
            <div className="location-line">
              <div role="status">
                <b>{row.loading ? "Reading inventory…" : row.upload ? row.upload.name : row.snapshot ? "Compass inventory" : row.original ? "Saved review · " + new Date(row.original.updatedAt).toLocaleDateString() : "Inventory required"}</b>
                <small>{count} {count === 1 ? 'device' : 'devices'}{row.upload ? " · Used only for this location" : ""}</small>
              </div>
              <div className="location-line">
                {row.upload && <button className="location-link" disabled={row.loading} onClick={() => update(row.id, { upload: undefined, error: "" })}>{row.original || row.snapshot ? "Restore original" : "Remove file"}</button>}
                <button className="multi-button" disabled={row.loading} onClick={() => document.getElementById("site-file-" + index)?.click()}>
                  {row.upload ? "Replace file" : count ? "Override inventory" : "Attach inventory"}
                </button>
                <input id={"site-file-" + index} type="file" hidden aria-label={`Location ${index + 1} inventory`} accept=".pdf,.csv,.tsv,.xls,.xlsx,.xlsm,.xlsb"
                  onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void attach(row, file); }} />
              </div>
            </div>
            {row.error && <div className="multi-error" role="alert">{row.error} <button className="location-link" onClick={() => update(row.id, { error: "" })}>Keep current inventory</button></div>}
          </article>;
        })}
        {rows.length < 5 && <>
          <label htmlFor="practice-search">{rows.length ? "Add another location" : "Find a practice"}</label>
          <div className="location-line">
            <input id="practice-search" type="search" placeholder="Search Compass or saved reviews" value={query}
              onChange={e => { setQuery(e.target.value); setLimit(6); }} />
            <button className="multi-button" onClick={() => add([{ id: createId("office"), name: query.trim() }], query.trim())}>+ Add manually</button>
          </div>
          {query.trim() && <div className="location-results">
            {dataset && clients.slice(0, limit).map(client => {
              const sites = practiceSites(dataset, client.id);
              const available = sites.filter(site => !rows.some(row => row.id === "site-" + JSON.stringify([client.id, site.id])));
              return <div key={client.id}>
                <b>{client.name}</b><small>Compass · {[client.city, client.state, client.primaryContact].filter(Boolean).join(" · ")}</small>
                {available.length > 1 && available.length + rows.length <= 5 && <button className="multi-button" onClick={() => add(available.map(site => compassRow(dataset, client.id, site)), client.name)}>Add all {available.length} locations</button>}
                {available.map(site => <button className="multi-button" key={site.id} onClick={() => add([compassRow(dataset, client.id, site)], client.name)}>+ {site.name || client.name}</button>)}
                {!available.length && <small>Already added</small>}
              </div>;
            })}
            {matches.slice(0, limit).map(project => <button className="location-result" key={project.id}
              disabled={rows.some(row => row.id === project.id)}
              onClick={() => add([{ id: project.id, name: project.client.name, original: project }], project.client.name)}>
              <b>{project.client.name}</b><small>Saved review · {project.name} · {new Date(project.updatedAt).toLocaleString()}</small>
            </button>)}
            {!clients.length && !matches.length && <p>No matches. Add this location manually and attach its inventory.</p>}
            {Math.max(clients.length, matches.length) > limit && <button className="location-link" onClick={() => setLimit(limit + 6)}>More results</button>}
          </div>}
        </>}
        <small>Use the existing inventory or attach one Excel spreadsheet, Ninja CSV/TSV export or ScalePad lifecycle PDF per location. Original records stay unchanged.</small>
        {rows.length > 0 && <>
          <div className="multi-fields">
            <label>Practice or owner name<input value={ownerLabel} placeholder={rows[0].name} onChange={event => setOwnerLabel(event.target.value)} /></label>
            <label>Presentation title<input value={title} onChange={event => setTitle(event.target.value)} /></label>
            <label className="multi-inline"><input type="checkbox" checked={includeBudget} onChange={event => setIncludeBudget(event.target.checked)} /> Include location budgets and combined estimate</label>
          </div>
          <div className="location-line">
            <small>{ready ? "Confirm all locations may be shared with this owner." : pending ? "Checking files…" : "Each location needs a name and inventory."}</small>
            <button className="multi-button primary" disabled={!ready} onClick={create}>Create review</button>
          </div>
        </>}
      </section>
      {saved.length > 0 && <section className="multi-card">
        <h2>Saved combined reviews</h2>
        <div className="multi-saved">{saved.map((item) => <div key={item.id} className="multi-saved-row"><div><b>{item.ownerLabel}</b><small>{item.projectIds.length} {item.projectIds.length === 1 ? 'location' : 'locations'} · {item.title}</small></div><div><button className="multi-button" onClick={() => open(item)}>Open</button><button className="multi-button ghost" onClick={() => remove(item.id)}>Delete</button></div></div>)}</div>
      </section>}
    </> : <>
      <section className="multi-card">
        <div className="multi-active-head"><div><span className="multi-kicker">Saved ownership review</span><h2>{active.ownerLabel}</h2><p>{active.title} · {active.projectIds.length} {active.projectIds.length === 1 ? 'location' : 'locations'}</p></div>
          <div className="multi-toolbar"><button className="multi-button ghost" onClick={close}>All combined reviews</button><button className="multi-button" onClick={reconfirm}>Reconfirm source versions</button></div>
        </div>
        {report && <>
          <div className="multi-practice-list">{report.practices.map((p) => <div className="multi-practice-summary" key={p.id}><strong>{p.name}</strong><span>{p.assetCount} {p.assetCount === 1 ? 'asset entry' : 'asset entries'} · {p.lifecycle.overdue} replace now · {p.lifecycle.dueSoon} plan soon · {p.os.attention} OS concerns</span><small>Source updated {new Date(p.sourceUpdatedAt).toLocaleDateString()}</small></div>)}</div>
          {report.errors.length > 0 && <div className="multi-error"><strong>Review not ready:</strong> {report.errors.map((message, index) => <p key={index}>{message}</p>)}</div>}
          {report.warnings.length > 0 && <details className="multi-warnings"><summary>{report.warnings.length} source disclosure(s) to review</summary>{report.warnings.map((message, index) => <p key={index}>{message}</p>)}</details>}
          <div className="multi-toolbar bottom">
            <button type="button" className="multi-button primary" disabled={Boolean(report.errors.length)} onClick={launchPresentation}>Open full-screen presentation</button>
            <button type="button" className="multi-button" disabled={Boolean(report.errors.length) || busy} onClick={() => void download()}>{busy ? "Generating PDF..." : "Download one combined PDF"}</button>
            <span>Original practice workspaces remain unchanged.</span>
          </div>
        </>}
      </section>
      {presenting && report && !report.errors.length && typeof document !== "undefined" && createPortal(
        <MultiPracticePresentation
          data={report}
          projects={sources}
          onClose={closePresentation}
          onDownloadPdf={() => void download()}
          pdfBusy={busy}
        />,
        document.body
      )}
    </>}
  </div>;
}
