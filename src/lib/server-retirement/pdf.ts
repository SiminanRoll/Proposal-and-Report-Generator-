import type { Project } from "../projects/types";
import {
  ACKNOWLEDGEMENTS, CLIENT_NEXT_STEPS, COMPLIANCE_NOTE, IDENTITY_CONTROLS, IDENTITY_PATHS, OPENING,
  SERVER_COMPARISON, SERVER_ROLES, SIGN_IN_CHOICES, WORKLOADS, WORKLOAD_STATUS,
  includeServerRetirement, retirementReview, workloadAnswer,
} from "./review";

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}
function entry(label: string, value: string): string {
  return `<div class="sr-entry"><b>${esc(label)}</b><span>${esc(value.trim() || "To confirm")}</span></div>`;
}

export const SERVER_RETIREMENT_PDF_CSS = `
.sr-pdf {box-sizing:border-box; position:relative; flex-direction:column; align-items:stretch; background:white; color:#17334b; padding:24px 32px 48px; font:15px/1.4 Arial,sans-serif; overflow-wrap:anywhere; text-align:left}
.sr-pdf * {box-sizing:border-box}
.sr-pdf .sr-head {margin:0 0 16px; padding:0 0 12px; border-bottom:2px solid #267d78}
.sr-pdf .sr-head small {color:#176b62; font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:.08em}
.sr-pdf h2 {margin:5px 0; color:#10354c; font-size:29px; line-height:1.13}
.sr-pdf h3 {margin:10px 0 5px; color:#153f50; font-size:18px}
.sr-pdf p {margin:5px 0 10px; font-size:14px; line-height:1.42; color:#354f61}
.sr-pdf table {width:100%; table-layout:fixed; border-collapse:collapse; margin:10px 0; font-size:13px; line-height:1.4}
.sr-pdf th,.sr-pdf td {text-align:left; vertical-align:top; padding:8px; border-bottom:1px solid #d5e2e5}
.sr-pdf thead th {background:#173d50; color:white; font-weight:700}
.sr-pdf th:first-child {width:17%}
.sr-pdf .sr-item {padding:9px 12px; margin:0 0 8px; background:#f1f7f7; border-left:3px solid #6eaba2; break-inside:avoid}
.sr-pdf .sr-item h3 {margin:0 0 2px; font-size:16px}
.sr-pdf .sr-item p {margin:3px 0 6px; font-size:13px}
.sr-pdf .sr-answers {display:grid; grid-template-columns:1fr 1fr .7fr; gap:10px}
.sr-pdf .sr-entry {min-width:0; margin-bottom:4px}
.sr-pdf .sr-entry b,.sr-pdf .sr-entry span {display:block}
.sr-pdf .sr-entry b {color:#32645f; font-size:11px}
.sr-pdf .sr-entry span {font-size:14px; line-height:1.35; white-space:pre-wrap}
.sr-pdf .sr-followup {display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:7px 16px; margin:12px 0}
.sr-pdf .sr-decision {margin:16px 0; padding:16px 20px; background:#edf6f4; border-left:4px solid #32867a}
.sr-pdf .sr-decision h3 {margin:0 0 5px}.sr-pdf .sr-decision p {margin:0}
.sr-pdf .pdf-page-footer {display:flex; align-items:center; justify-content:space-between; gap:12px; border-top:1px solid #cbdadc; padding-top:8px; margin-top:16px; font-size:10px; color:#405c6d}
.sr-pdf .pdf-brand-identity {display:inline-flex; align-items:center; gap:4px}
.sr-pdf .pdf-brand-mark {width:24px; height:24px}
.sr-pdf .pdf-brand-wordmark {width:88px; height:auto}
@media print { .sr-pdf {break-before:page; break-inside:avoid} .sr-pdf:first-child {break-before:auto} }
`;

export function serverRetirementPdfPages(project: Project, footer: (label: string) => string): string {
  if (!includeServerRetirement(project)) return "";
  const review = retirementReview(project);
  const selected = CLIENT_NEXT_STEPS[review.direction];
  const page = (heading: string, body: string) => `<section class="pdf-page sr-pdf" data-pdf-page="true"><header class="sr-head"><small>Server retirement</small><h2>${esc(heading)}</h2></header>${body}${footer("Server retirement")}</section>`;
  const comparison = page("Should we keep the onsite server?", `<p>${esc(OPENING)}</p><h3>What the server handles today</h3><p>${SERVER_ROLES.map((role) => esc(role.title)).join(" · ")}</p>
    <table><thead><tr><th>Consideration</th><th>Onsite server</th><th>Cloud services</th></tr></thead><tbody>${SERVER_COMPARISON.map((row) =>
      `<tr><th>${esc(row.topic)}</th><td>${esc(row.local)}</td><td>${esc(row.cloud)}</td></tr>`).join("")}</tbody></table>`);
  const worksheets = (["server-applications", "server-resources"] as const).map((step) =>
    page(step === "server-applications" ? "Application worksheet" : "Office resources worksheet",
      WORKLOADS.filter((item) => item.step === step).map((item) => {
        const row = workloadAnswer(review, item.id);
        const answers = row.status === "unused" ? entry("Your answer", "We don’t use this") :
          entry("Today", row.current) + entry("After the change", row.destination) + entry("Review status", WORKLOAD_STATUS[row.status]);
        return `<article class="sr-item"><h3>${esc(item.label)}</h3><p>${esc(item.question)} ${esc(item.hint)}</p><div class="sr-answers">${answers}</div></article>`;
      }).join(""))
  ).join("");
  const identity = page("How staff will sign in", (["domain", "entra", "workgroup"] as const).map((key) =>
    `<article class="sr-item"><h3>${esc(SIGN_IN_CHOICES[key].label)}</h3><p>${esc(SIGN_IN_CHOICES[key].detail)} (${esc(IDENTITY_PATHS[key].label)})</p></article>`).join("")
    + entry("Selected identity path", IDENTITY_PATHS[review.identity].label)
    + `<p>${esc(IDENTITY_PATHS[review.identity].next)}</p>`
    + (review.identity === "entra" ? entry("Licensing estimate and billing period", review.licensing) : "")
    + (review.identity === "workgroup" ? entry("Acknowledgement form", ACKNOWLEDGEMENTS[review.acknowledgement]) : "")
    + `<p>${esc(IDENTITY_CONTROLS)}</p><p>${esc(COMPLIANCE_NOTE)}</p>`);
  const decision = page("Your next step", `<div class="sr-decision"><h3>${esc(selected.label)}</h3><p>${esc(selected.detail)}</p></div>
    <div class="sr-followup">${review.nextStep ? entry("Agreed next step", review.nextStep) : ""}
    ${review.costNotes ? entry("Costs discussed", review.costNotes) : ""}
    ${review.owner ? entry("Follow-up contact", review.owner) : ""}${review.timing ? entry("When we’ll follow up", review.timing) : ""}</div>`);
  return comparison + worksheets + identity + decision;
}
