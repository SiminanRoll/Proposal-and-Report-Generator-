import { PATRIC_CONTACT } from "./consultant-contacts";
import type { WarrantyStatus } from "./client-report-data-core";
import { INVENTORY_AGE_OPTIONS, INVENTORY_REVIEW_LABELS, inventoryAgeCounts, type InventoryAgeBand } from "./inventory-review";

export const INVENTORY_PDF_CSS = `
.pdf-full-inventory-page .pdf-section-header{margin-bottom:.12in!important}
.pdf-full-inventory-page .pdf-section-header h2{font-size:23pt!important}
.pdf-full-inventory-page .pdf-section-header p{font-size:8.5pt!important}
.pdf-full-inventory-summary{display:flex;flex-wrap:wrap;gap:7px;margin:0 0 12px}
.pdf-full-inventory-summary span{display:flex;gap:6px;align-items:baseline;border:1px solid #dce5ef;border-radius:9px;padding:6px 9px;background:#f4f8fc;color:#50647b;font-size:6.4pt;font-weight:800;text-transform:uppercase}
.pdf-full-inventory-summary strong{font-size:13pt;color:#173c62}
.pdf-full-inventory-summary .priority{background:#fff1ee;border-color:#efc7bd}
.pdf-full-inventory-summary .attention{background:#fff9ea;border-color:#f0dda3}
.pdf-full-inventory-summary .current{background:#eff9f5;border-color:#cee5db}
.pdf-full-inventory-table{width:100%;table-layout:fixed;border-collapse:collapse;border:1px solid #dbe5ef;font-size:7pt}
.pdf-full-inventory-table th{background:#edf4fb;color:#516981;font-size:6.4pt;text-align:left;text-transform:uppercase;padding:8px 7px;border-bottom:1px solid #dbe5ef}
.pdf-full-inventory-table th:nth-child(1){width:22%}
.pdf-full-inventory-table th:nth-child(2){width:26%}
.pdf-full-inventory-table th:nth-child(3){width:19%}
.pdf-full-inventory-table th:nth-child(4){width:14%}
.pdf-full-inventory-table th:nth-child(5){width:19%}
.pdf-full-inventory-table td{vertical-align:top;padding:7px 7px;border-bottom:1px solid #e6ecf3;color:#33465b;overflow-wrap:anywhere;line-height:1.3}
.pdf-full-inventory-table td strong{display:block;color:#123354;font-size:7.2pt;line-height:1.2}
.pdf-full-inventory-table td small{display:block;color:#637a90;font-size:6.3pt;line-height:1.25;margin-top:3px}
.pdf-full-inventory-table .pdf-inventory-hardware-specs{font-size:6.15pt!important;line-height:1.2!important;color:#305779!important;overflow-wrap:anywhere}
.pdf-full-inventory-table tr{break-inside:avoid;page-break-inside:avoid}
.pdf-full-inventory-table tr:nth-child(even){background:#f9fbfe}
.pdf-full-inventory-table tr.priority td:first-child{border-left:3px solid #d95f43}
.pdf-full-inventory-table tr.attention td:first-child{border-left:3px solid #d59a25}
.pdf-inventory-status{display:inline-block;border-radius:6px;background:#eaf4f0;color:#19745b;padding:3px 5px;font-size:6.5pt}
.pdf-inventory-status.priority{background:#ffe4de;color:#a63822}
.pdf-inventory-status.attention{background:#fff1c9;color:#8c6218}
.pdf-inventory-status.informational{background:#eef1f5;color:#5a6d83}
.pdf-inventory-empty{border:1px dashed #b7cadc;border-radius:12px;background:#f6f9fd;padding:23px;color:#566b80;font-size:9pt}
.pdf-inventory-empty strong{display:block;color:#123354;font-size:12pt;margin-bottom:6px}
.pdf-inventory-empty p{margin:0;line-height:1.5}
.pdf-full-inventory-table tr[data-review] td{background:#e9edf0;color:#475663}.pdf-full-inventory-table tr[data-review] td:first-child{border-left:3px solid #697681}.pdf-full-inventory-table .pdf-review-label{display:inline-block;font-size:7pt;font-weight:700;color:#314b5b}
.inventory-only-pdf{position:relative}
.inventory-only-pdf .pdf-section-header{text-align:center;border-bottom:2px solid #25465e;padding-bottom:10px;margin-bottom:12px!important}
.inventory-only-pdf .pdf-section-header h2{margin:0;font-size:22pt!important;letter-spacing:-.03em;line-height:1.05}
.inventory-only-pdf .pdf-section-header p{margin:4px 0 0;font-size:10pt!important;color:#476277}
.pdf-inventory-ages{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));border:1px solid #b8cbd7;border-radius:7px;overflow:hidden;background:#f1f5f8;margin:0 0 10px}
.pdf-inventory-ages>div{padding:7px 10px;border-right:1px solid #c6d5de}
.pdf-inventory-ages>div:last-child{border-right:0}
.pdf-inventory-ages strong,.pdf-inventory-ages span{display:block}
.pdf-inventory-ages strong{font-size:15pt;line-height:1.1;color:#173b51}
.pdf-inventory-ages span{margin-top:3px;font-size:8pt;color:#3c5669}
.pdf-inventory-ages [data-age="due-soon"] strong{color:#805c18}.pdf-inventory-ages [data-age="overdue"] strong{color:#983e2b}
.pdf-inventory-notes{border-left:3px solid #b88438;padding:2px 10px;margin:0 0 9px;font-size:8.4pt;line-height:1.4}
.pdf-inventory-notes h3{font-size:9pt;margin:0 0 2px;color:#553c1c}.pdf-inventory-notes p,.pdf-inventory-contact p{margin:0}
.pdf-inventory-marks{margin:0 0 8px;color:#4a6070;font-size:8pt}
.inventory-only-pdf .pdf-full-inventory-table .pdf-review-label{padding:1px 4px;border-radius:3px;background:#e6f0ee;color:#285351;font-size:7pt;font-weight:650}
.inventory-only-pdf .pdf-full-inventory-table [data-review="retire"] .pdf-review-label{background:#f8ecd3;color:#67450d}
.inventory-only-pdf .pdf-full-inventory-table [data-review="remove"] .pdf-review-label{background:#f4e4e9;color:#68354a}
.pdf-inventory-contact{margin-top:12px;padding:9px 11px;border:1px solid #c3d6d9;border-left:3px solid #287a73;border-radius:4px;background:#f2f7f7;font-size:8.5pt;color:#244153}
.pdf-inventory-contact p+p{margin-top:3px}.pdf-inventory-contact a{color:#155f69;text-decoration:underline}
`;

/** Client-facing full device inventory, independent of whether any concerns exist. */
export type InventoryPdfTone = "priority" | "attention" | "current" | "informational";
export interface ClientInventoryPdfRow {
  name: string;
  deviceType: string;
  location: string;
  user: string;
  model: string;
  cpu: string;
  serial: string;
  operatingSystem: string;
  ram: string;
  storage: string;
  age: string;
  warranty: string;
  status: string;
  tone: InventoryPdfTone;
  concerns: string[];
  reviewState?: "keep" | "retire" | "remove";
  ageBand?: InventoryAgeBand;
  warrantyState?: WarrantyStatus;
  lastCheckIn?: string;
  graphics?: string;
}
function escapeHtml(value: string | number): string {
  return String(value).replace(/[&<>"\x27]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "\x27": "&#39;" })[c] ?? c);
}

/** The report is printed in portrait. Budget row heights rather than clipping long descriptions. */
function paginate(rows: ClientInventoryPdfRow[], standalone: boolean): ClientInventoryPdfRow[][] {
  if (!rows.length) return [[]];
  const pages: ClientInventoryPdfRow[][] = [];
  let current: ClientInventoryPdfRow[] = [];
  let weight = 0;
  for (const row of rows) {
    const extra = Math.max(0, Math.ceil(row.name.length / 27) - 1) * 0.38
      + Math.max(0, Math.ceil(row.model.length / 34) - 1) * 0.26
      + Math.max(0, Math.ceil((row.cpu.length + row.ram.length + 9) / 34) - 1) * 0.30
      + Math.max(0, Math.ceil(row.operatingSystem.length / 28) - 1) * 0.26
      + Math.max(0, Math.ceil(row.concerns.join(" · ").length / 33) - 1) * 0.32;
    const detail = standalone ? .3 + (row.lastCheckIn ? .15 : 0) + Math.ceil((row.graphics?.length ?? 0) / 34) * .22
      : row.reviewState === "remove" || row.reviewState === "retire" ? .35 : 0;
    const cost = 1 + extra + detail;
    const budget = pages.length === 0 ? (standalone ? 8.4 : 9.9) : (standalone ? 10.8 : 11.8);
    if (current.length && (current.length >= 12 || weight + cost > budget)) {
      pages.push(current); current = []; weight = 0;
    }
    current.push(row); weight += cost;
  }
  if (current.length) pages.push(current);
  return pages;
}

function cellText(value: string, fallback = "Not reported"): string {
  return escapeHtml(value.trim() || fallback);
}
function rowHtml(row: ClientInventoryPdfRow, standalone: boolean): string {
  const identity = [row.location, row.user].filter(Boolean).join(" · ");
  const systemDetail = row.storage ? "Storage " + row.storage : "";
  const statusDetail = row.concerns.join(" · ") || (row.tone === "informational"
    ? "Lifecycle not rated for this device type"
    : "No flagged concerns in available data");
  const ageLabel = standalone && INVENTORY_AGE_OPTIONS.find(({ key }) => key === row.ageBand)?.label;
  const mark = INVENTORY_REVIEW_LABELS[row.reviewState ?? "keep"];
  const marked = row.reviewState === "retire" || row.reviewState === "remove";
  return `<tr${marked ? ` data-review="${row.reviewState}"` : ""} class="pdf-inventory-row ${row.tone}" data-inventory-device="true" data-inventory-status="${row.tone}">
    <td><strong>${cellText(row.name)}</strong>${standalone || marked ? `<small class="pdf-review-label">${mark}</small>` : ""}<small>${cellText(row.deviceType)}</small>${identity ? `<small>${escapeHtml(identity)}</small>` : ""}${standalone && row.lastCheckIn ? `<small>Last check-in ${escapeHtml(row.lastCheckIn)}</small>` : ""}</td>
    <td><strong>${cellText(row.model)}</strong><small class="pdf-inventory-hardware-specs">CPU ${cellText(row.cpu, "—")} · RAM ${cellText(row.ram, "—")}</small>${row.serial ? `<small>Serial ${escapeHtml(row.serial)}</small>` : ""}${standalone && row.graphics ? `<small>GPU ${escapeHtml(row.graphics)}</small>` : ""}</td>
    <td><strong>${cellText(row.operatingSystem)}</strong>${systemDetail ? `<small>${escapeHtml(systemDetail)}</small>` : ""}</td>
    <td><strong>${cellText(row.age)}${ageLabel ? ` · ${ageLabel}` : ""}</strong><small>${cellText(row.warranty, "Warranty not reported")}</small></td>
    <td><b class="pdf-inventory-status ${row.tone}">${cellText(row.status)}</b>${!standalone || row.concerns.length ? `<small>${escapeHtml(statusDetail)}</small>` : ""}</td>
  </tr>`;
}

function inventoryPlanningSummary(rows: ClientInventoryPdfRow[]): string {
  const counts = inventoryAgeCounts(rows.map((row) => row.ageBand));
  const expired = rows.filter((row) => row.warrantyState === "out-of-warranty").length;
  const expiring = rows.filter((row) => row.warrantyState === "ending-soon").length;
  const notes = [
    counts.overdue && `${counts.overdue} device${counts.overdue === 1 ? " has" : "s have"} reached replacement age.`,
    counts["due-soon"] && `${counts["due-soon"]} device${counts["due-soon"] === 1 ? " is" : "s are"} approaching replacement age.`,
    counts.unknown && `Verify the age of ${counts.unknown} device${counts.unknown === 1 ? "" : "s"} before setting a replacement date.`,
    expired && `${expired} device${expired === 1 ? " is" : "s are"} out of warranty.`,
    expiring && `Warranty coverage is ending soon for ${expiring} device${expiring === 1 ? "" : "s"}.`,
  ].filter(Boolean);
  const strip = INVENTORY_AGE_OPTIONS.map(({ key, label }) =>
    `<div data-age="${key}"><strong>${counts[key]}</strong><span>${label}</span></div>`).join("");
  const marks = (["retire", "remove"] as const).flatMap((state) => {
    const count = rows.filter((row) => row.reviewState === state).length;
    return count ? [`${INVENTORY_REVIEW_LABELS[state]} (${count})`] : [];
  });
  return `<div class="pdf-inventory-ages">${strip}</div>` +
    (notes.length ? `<div class="pdf-inventory-notes"><h3>Lifecycle concerns</h3><p>${notes.join(" ")}</p></div>` : "") +
    (marks.length ? `<p class="pdf-inventory-marks">${marks.join(" · ")}</p>` : "");
}

function planningContact(): string {
  const { name, role, email, phone } = PATRIC_CONTACT;
  const address = email ? `<a href="mailto:${escapeHtml(email)}" data-pdf-link="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>` : "";
  const details = [escapeHtml(role), address, phone && escapeHtml(phone)].filter(Boolean).join(" · ");
  return `<aside class="pdf-inventory-contact"><p>If you’d like to plan for new computers, reach out to me. We can talk through timing and budget for your office.</p><p><strong>${escapeHtml(name)}</strong> · ${details}</p></aside>`;
}

export function clientInventoryPdfPages(rows: ClientInventoryPdfRow[], footer: (label: string) => string, standalone?: { client: string }): string {
  const pages = paginate(rows, Boolean(standalone));
  const priority = rows.filter((row) => row.tone === "priority").length;
  const attention = rows.filter((row) => row.tone === "attention").length;
  const current = rows.filter((row) => row.tone === "current").length;
  const informational = rows.filter((row) => row.tone === "informational").length;
  return pages.map((pageRows, index) => {
    const continued = index > 0;
    const summary = !continued && standalone ? inventoryPlanningSummary(rows) : !continued ? `<div class="pdf-full-inventory-summary">
      <span><strong>${rows.length}</strong>Devices recorded</span>
      <span class="${priority ? "priority" : ""}"><strong>${priority}</strong>Priority</span>
      <span class="${attention ? "attention" : ""}"><strong>${attention}</strong>Plan / review</span>
      <span class="current"><strong>${current}</strong>Current</span>
      ${informational ? `<span><strong>${informational}</strong>Other / unrated</span>` : ""}
    </div>` : "";
    const details = rows.length
      ? `<table class="pdf-full-inventory-table"><thead><tr><th>Device / location</th><th>Equipment / specs</th><th>OS / storage</th><th>Age / warranty</th><th>Condition</th></tr></thead><tbody>${pageRows.map((row) => rowHtml(row, Boolean(standalone))).join("")}</tbody></table>`
      : `<div class="pdf-inventory-empty"><strong>Detailed equipment inventory not available.</strong>
          <p>${standalone ? "No device records were supplied." : "No individual device records were supplied with this review. Summary totals elsewhere in the report may come from separate source reports."}</p></div>`;
    const header = standalone
      ? `<header class="pdf-section-header"><h2>Inventory Report</h2><p>${escapeHtml(standalone.client)}</p></header>`
      : `<header class="pdf-section-header"><span class="kicker">Equipment inventory${pages.length > 1 ? ` · ${index + 1} of ${pages.length}` : ""}</span>
        <h2>${continued ? "Equipment inventory continued" : "Your equipment inventory"}</h2>
        ${continued ? "" : "<p>All recorded devices are listed here, including healthy equipment. Items requiring attention are highlighted based on the available information.</p>"}</header>`;
    const contact = standalone && index === pages.length - 1 ? planningContact() : "";
    const folio = standalone ? `Inventory Report · ${index + 1} of ${pages.length}` : "Equipment Inventory";
    return `<section class="pdf-page pdf-full-inventory-page${standalone ? " inventory-only-pdf" : ""}" data-pdf-page="true">
      ${header}${summary}${details}${contact}${footer(folio)}</section>`;
  }).join("");
}
