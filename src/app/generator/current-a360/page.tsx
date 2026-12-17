"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { dollars, total, service, validLine, recognize, readAgreement, type Agreement, type ServiceLine } from "@/lib/current-a360";
import "./styles.css";

const key = "client-compass.current-a360.v1";
type Saved = Agreement & { id: string; date: string };
function saved(): Saved[] {
  const items = JSON.parse(localStorage.getItem(key) || "[]");
  if (!Array.isArray(items)) throw new Error("Could not read saved breakdowns.");
  return items;
}

function Slides({ data, close }: { data: Uint8Array; close: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [page, setPage] = useState(1);
  const [count, setCount] = useState(1);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    let dispose = () => {};
    async function draw() {
      const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
      if (cancelled) return;
      pdf.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      const task = pdf.getDocument({ data: data.slice(), isEvalSupported: false });
      dispose = () => { void task.destroy(); };
      const document = await task.promise;
      if (cancelled) return;
      setCount(document.numPages);
      const current = await document.getPage(page);
      if (cancelled || !canvas.current) return;
      const viewport = current.getViewport({ scale: 2 });
      const bitmap = window.document.createElement("canvas");
      bitmap.width = viewport.width;
      bitmap.height = viewport.height;
      await current.render({ canvasContext: bitmap.getContext("2d")!, viewport }).promise;
      if (!cancelled && canvas.current) canvas.current.getContext("2d")!.drawImage(bitmap, 0, 0);
    }
    void draw().catch(() => { if (!cancelled) setError("Slide unavailable. Download the PDF to view it."); });
    return () => { cancelled = true; dispose(); };
  }, [page, data]);
  useEffect(() => {
    function navigate(event: KeyboardEvent) {
      if (event.key === "Escape") close();
      if (event.key === "ArrowRight") setPage(p => Math.min(count, p+1));
      if (event.key === "ArrowLeft") setPage(p => Math.max(1, p-1));
    }
    window.addEventListener("keydown", navigate);
    return () => window.removeEventListener("keydown", navigate);
  }, [count, close]);
  return <section className="current-deck" role="dialog" aria-modal="true" aria-label="Advantage 360 presentation">
    {error || <canvas ref={canvas} width={1920} height={1080} aria-label={"Slide " + page} />}
    <div><button disabled={page === 1} onClick={() => setPage(page-1)}>Previous</button> {page} / {count} <button disabled={page === count} onClick={() => setPage(page+1)}>Next</button> <button onClick={close}>Close</button></div>
  </section>;
}

export default function CurrentA360() {
  const [client, setClient] = useState("");
  const [lines, setLines] = useState<ServiceLine[]>([]);
  const [recent, setRecent] = useState<Saved[]>([]);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState("");
  const [data, setData] = useState<Uint8Array | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const valid = Boolean(client.trim() && lines.length && lines.every(validLine));
  useEffect(() => {
    try { setRecent(saved()); } catch { setMessage("Saved breakdowns unavailable on this device."); }
  }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function append(text: string) {
    const result = readAgreement(text);
    if (client.trim() && result.client && result.client.toLowerCase() !== client.trim().toLowerCase()
      && !window.confirm("The snip says " + result.client + ". Add these lines to " + client + "?")) return;
    if (!client) setClient(result.client);
    setChecked(false);
    setLines([...lines, ...result.lines]);
    setMessage(result.lines.length ? "Read " + result.lines.length + " lines" + (result.expected ? " (" + result.expected + " additions shown in the header)" : "") +
      ". Check for missing or repeated rows. Where only a unit price was visible, the extended price was calculated from quantity." :
      "No matching rows found. Include product ID, quantity and prices, or enter lines manually.");
  }
  async function read(file: File) {
    if (busy || data) return;
    setBusy(true);
    setChecked(false);
    setMessage("Reading the agreement on this device…");
    setPreview(URL.createObjectURL(file));
    try { append(await recognize(file)); }
    catch { setMessage("Unable to read the image. Try a clearer snip or enter lines manually."); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    function paste(event: ClipboardEvent) {
      const file = event.clipboardData?.files[0];
      if (file?.type.startsWith("image/")) { event.preventDefault(); void read(file); }
      else if (!busy && !data && !(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) {
        const text = event.clipboardData?.getData("text/plain");
        if (text) append(text);
      }
    }
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  });
  function update(next: ServiceLine[]) { setChecked(false); setLines(next); }
  function load(item?: Agreement) {
    if ((client || lines.length) && !window.confirm("Replace this draft? Save any changes you want to keep first.")) return;
    setClient(item?.client || ""); update(item?.lines || []); setPreview(""); setMessage("");
    window.scrollTo(0, 0);
  }
  async function output(present: boolean) {
    setBusy(true);
    try {
      const { agreementPdf } = await import("@/lib/current-a360-pdf");
      const pdf = agreementPdf({ client, lines }, present);
      if (present) setData(new Uint8Array(pdf.output("arraybuffer")));
      else pdf.save(client.replace(/[^a-z0-9-]+/gi, "-") + "-Advantage-360.pdf");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Could not generate the report."); }
    finally { setBusy(false); }
  }
  function save() {
    try {
      const items = [{ client, lines, date: new Date().toISOString(), id: crypto.randomUUID() }, ...saved()];
      localStorage.setItem(key, JSON.stringify(items)); setRecent(items); setMessage("Saved on this device.");
    } catch { setMessage("Could not save locally. Check available browser storage."); }
  }
  if (data) return <Slides data={data} close={() => setData(null)} />;
  return <AppShell><main className="current-plan">
    <Link href="/generator/">← Report Generator</Link>
    <h1>Current Client Advantage 360</h1>
    <fieldset disabled={busy}>
      <div className="cp-head"><b>Paste an agreement snip</b><button onClick={() => input.current?.click()}>Choose image</button>
        <input ref={input} hidden type="file" accept="image/*" onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void read(file); }} />
        <button onClick={() => load()}>Start over</button></div>
      <p>Copy the ConnectWise Additions table and press Ctrl+V or ⌘V here. Include the quantity and price columns. Additional snips append rows.</p>
      {preview && <details open><summary>Compare with the latest snip</summary><img src={preview} alt="Agreement source" /></details>}
      <p role="status">{message}</p>
      <label>Client name<input value={client} maxLength={90} onChange={e => { setClient(e.target.value); setChecked(false); }} /></label>
      {lines.map((line, index) => {
        const edit = (change: Partial<ServiceLine>) => update(lines.map((value, i) => i === index ? { ...value, ...change } : value));
        return <div className="cp-line" key={index}>
          <label>Service<input maxLength={52} value={line.name} onChange={e => edit({ name: e.target.value })} /></label>
          <label>Description<textarea maxLength={155} rows={3} value={line.description} onChange={e => edit({ description: e.target.value })} /></label>
          <label>Qty<input inputMode="decimal" value={line.quantity} onChange={e => edit({ quantity: e.target.value })} /></label>
          <label>Extended price ($)<input value={line.extended} onChange={e => edit({ extended: e.target.value.replace(/[$,]/g,"") })} /></label>
          <button onClick={() => update(lines.filter((_, i) => i !== index))} aria-label={"Remove line " + (index+1)}>Remove</button>
        </div>;
      })}
      <div className="cp-head"><button onClick={() => update([...lines, service("")])}>+ Add line</button>
        <strong>{lines.length} lines · Monthly total {lines.every(validLine) ? dollars(total(lines)) : "pending"}</strong></div>
      {lines.length > 0 && <p>Enter credits as negative amounts. Editing quantity leaves the extended price unchanged. Complete each service, description, quantity and extended price.</p>}
      <label className="cp-verify"><input type="checkbox" disabled={!valid} checked={checked} onChange={e => setChecked(e.target.checked)} /> I verified the client, coverage, quantities, credits and monthly total against the agreement.</label>
      <div className="cp-head"><button disabled={!client.trim() || !lines.length} onClick={save}>Save copy</button>
        <button disabled={!valid || !checked} onClick={() => void output(true)}>Present</button>
        <button className="cp-primary" disabled={!valid || !checked} onClick={() => void output(false)}>Download PDF</button></div>
    </fieldset>
    <h2>Recent Advantage 360 breakdowns</h2>
    {recent.length ? recent.map(item => <button key={item.id} onClick={() => load(item)} disabled={busy}>{item.client} · {new Date(item.date).toLocaleString()}</button>) : <p>No saved breakdowns on this device yet.</p>}
  </main></AppShell>;
}
