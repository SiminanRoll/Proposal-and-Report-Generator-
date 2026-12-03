import type { Project } from "../projects/types";
import { ACKNOWLEDGEMENTS, CLIENT_NEXT_STEPS, IDENTITY_PATHS, WORKLOADS, includeServerRetirement, retirementReview, workloadAnswer } from "./review";

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}

export const SERVER_RETIREMENT_PDF_CSS = `
.sr-pdf {box-sizing:border-box; position:relative; display:flex; flex-direction:column; align-items:stretch; background:white; color:#17334b; padding:32px 40px; font:14px/1.4 Arial,sans-serif; overflow-wrap:anywhere; text-align:left}
.sr-pdf * {box-sizing:border-box}
.sr-pdf .sr-head {margin:0 0 18px; padding-bottom:12px; border-bottom:2px solid #267d78}
.sr-pdf .sr-head small {color:#176b62;font-weight:700;letter-spacing:.07em;text-transform:uppercase}
.sr-pdf h2 {margin:6px 0;color:#12354c;font-size:27px;line-height:1.12}
.sr-pdf .sr-head p {margin:3px 0;color:#365267}
.sr-pdf .sr-group {margin:0 0 14px}
.sr-pdf h3 {margin:0 0 4px;color:#174d54;font-size:17px}
.sr-pdf .sr-group[data-kind="verify"] h3 {color:#845c1b}
.sr-pdf dl {margin:0}
.sr-pdf .sr-row {display:grid;grid-template-columns:28% 1fr;gap:12px;padding:4px 0;border-bottom:1px solid #dbe5e8;break-inside:avoid}
.sr-pdf dt {font-weight:700}.sr-pdf dd {margin:0;white-space:pre-wrap}
.sr-pdf .sr-names {margin:4px 0}
.sr-pdf .pdf-page-footer {display:flex;align-items:center;justify-content:space-between;gap:12px;border-top:1px solid #cbdadc;padding-top:9px;margin-top:auto;font-size:10px;color:#405c6d}
.sr-pdf .pdf-brand-identity {display:inline-flex;align-items:center;gap:4px}
.sr-pdf .pdf-brand-mark {width:24px;height:24px}.sr-pdf .pdf-brand-wordmark {width:88px;height:auto}
@media print {.sr-pdf {break-before:page;break-inside:avoid}.sr-pdf:first-child {break-before:auto}}
`;

const CLOUD_DESTINATIONS = new Set(["Cloud practice software", "Cloud imaging service", "Online accounting", "Shared cloud folder", "Onsite and in the cloud", "Cloud backup"]);

type Row = { label: string; value: string };
type Group = { title: string; kind: string; rows: Row[] };
type Footer = (label: string) => string;

function groupHtml(group: Group): string {
  const rows = group.rows.map(({ label, value }) => label
    ? `<div class="sr-row"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`
    : `<div class="sr-names"><dd>${esc(value)}</dd></div>`).join("");
  return `<div class="sr-group" data-kind="${group.kind}"><h3>${esc(group.title)}</h3><dl>${rows}</dl></div>`;
}

function page(project: Project, title: string, caption: string, body: string, footer: Footer, folio: string): string {
  return `<section class="pdf-page sr-pdf" data-pdf-page="true"><header class="sr-head"><small>${esc(caption)}</small><h2>${esc(title)}</h2><p>${esc(project.client.name)}</p></header>${body}${footer(folio)}</section>`;
}

function recorded(label: string, value: string): Row[] {
  return value.trim() ? [{ label, value: value.trim() }] : [];
}

export function engineeringBriefPages(project: Project, footer: Footer): string {
  if (!includeServerRetirement(project)) return "";
  const review = retirementReview(project);
  const cloud: Row[] = [], confirmed: Row[] = [], onsite: Row[] = [], verify: Row[] = [], unknown: Row[] = [];
  const unnamed: string[] = [];
  for (const { id, label } of WORKLOADS) {
    const row = workloadAnswer(review, id);
    const current = row.current.trim(), target = row.destination.trim();
    const route = current && current !== target ? current + " → " + target : target;
    switch (row.status) {
      case "confirmed": (CLOUD_DESTINATIONS.has(target) ? cloud : confirmed).push({ label, value: route }); break;
      case "planned": verify.push({ label, value: route }); break;
      case "local": onsite.push({ label, value: target && current && target !== "Onsite server" ? route : current || target || "Onsite server" }); break;
      case "open":
        if (current) unknown.push({ label, value: "Currently " + current + ". Destination unknown." });
        else unnamed.push(label);
        break;
      case "unused": break;
    }
  }
  if (review.identity === "undecided") unnamed.push("Staff sign-in");
  else {
    const notes: string[] = [IDENTITY_PATHS[review.identity].label];
    if (review.identity === "entra" && review.licensing.trim()) notes.push(review.licensing.trim());
    if (review.identity === "workgroup") notes.push(ACKNOWLEDGEMENTS[review.acknowledgement]);
    verify.push({ label: "Proposed staff sign-in", value: notes.join(" · ") });
  }
  if (unnamed.length) unknown.push({ label: "", value: unnamed.join(" · ") });
  const followUp = [
    ...recorded("SE investigation", review.engineeringNotes), ...recorded("Agreed next step", review.nextStep),
    ...recorded("Follow-up", [review.owner.trim(), review.timing.trim()].filter(Boolean).join(" · ")),
  ];
  const groups: Group[] = [
    { title: "Still needs the onsite server", kind: "onsite", rows: onsite },
    { title: "Needs confirmation", kind: "verify", rows: verify },
    { title: "Unknown", kind: "unknown", rows: unknown },
    { title: "Confirmed cloud dependencies", kind: "cloud", rows: cloud },
    { title: "Confirmed destinations", kind: "confirmed", rows: confirmed },
    { title: "Follow-up", kind: "notes", rows: followUp },
  ];
  // The PDF renderer captures fixed portrait sheets. Budget wrapped rows so long recorded notes continue on a fresh sheet.
  const sheets: Group[][] = [[]];
  let used = 0;
  for (const group of groups) {
    for (const row of group.rows) {
      let sheet = sheets[sheets.length - 1];
      const lines = row.value.split(/\r?\n/).reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 61)), 0);
      const cost = Math.max(lines, Math.ceil(row.label.length / 22)) + .8;
      if (sheet.length && used + cost + (sheet.at(-1)?.kind === group.kind ? 0 : 2) > 37) {
        sheet = []; sheets.push(sheet); used = 0;
      }
      if (sheet.at(-1)?.kind !== group.kind) { sheet.push({ ...group, rows: [] }); used += 2; }
      sheet[sheet.length - 1].rows.push(row); used += cost;
    }
  }
  const decision = review.direction === "undecided" ? "" : `<p><strong>Client direction</strong> · ${esc(CLIENT_NEXT_STEPS[review.direction].label)}</p>`;
  return sheets.map((groupsOnPage, index) => page(project, index ? "Server retirement · continued" : "Server retirement",
    "Internal · Systems Engineering", (index === 0 ? decision : "") + groupsOnPage.map(groupHtml).join(""),
    footer, "Internal SE brief · " + (index + 1) + " / " + sheets.length)).join("");
}

// The client-facing THR gets only an agreed outcome. Technical investigation notes belong in the separate internal download.
export function serverRetirementPdfPages(project: Project, footer: Footer): string {
  if (!includeServerRetirement(project)) return "";
  if (project.type === "server-retirement") return engineeringBriefPages(project, footer);
  const review = retirementReview(project);
  const rows = [
    ...(review.direction === "undecided" ? [] : recorded("Client direction", CLIENT_NEXT_STEPS[review.direction].label)),
    ...recorded("Agreed next step", review.nextStep), ...recorded("Costs discussed", review.costNotes),
    ...recorded("Follow-up contact", review.owner), ...recorded("Timing", review.timing),
  ];
  return rows.length ? page(project, "Your next step", "Server retirement", groupHtml({ title: "Discussion outcome", kind: "decision", rows }), footer, "Server retirement") : "";
}
