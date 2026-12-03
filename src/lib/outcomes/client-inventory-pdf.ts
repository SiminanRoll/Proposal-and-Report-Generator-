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
}
function escapeHtml(value: string | number): string {
  return String(value).replace(/[&<>"\x27]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "\x27": "&#39;" })[c] ?? c);
}

/** The report is printed in portrait. Budget row heights rather than clipping long descriptions. */
function paginate(rows: ClientInventoryPdfRow[]): ClientInventoryPdfRow[][] {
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
    const cost = 1 + extra + (row.reviewState === "remove" || row.reviewState === "retire" ? .35 : 0);
    const budget = pages.length === 0 ? 9.9 : 11.8;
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
function rowHtml(row: ClientInventoryPdfRow): string {
  const identity = [row.location, row.user].filter(Boolean).join(" · ");
  const systemDetail = row.storage ? "Storage " + row.storage : "";
  const statusDetail = row.concerns.join(" · ") || (row.tone === "informational"
    ? "Lifecycle not rated for this device type"
    : "No flagged concerns in available data");
  const mark = row.reviewState === "retire" ? "To retire" : row.reviewState === "remove" ? "To remove" : "";
  return `<tr${mark ? ` data-review="${row.reviewState}"` : ""} class="pdf-inventory-row ${row.tone}" data-inventory-device="true" data-inventory-status="${row.tone}">
    <td><strong>${cellText(row.name)}</strong>${mark ? `<small class="pdf-review-label">${mark}</small>` : ""}<small>${cellText(row.deviceType)}</small>${identity ? `<small>${escapeHtml(identity)}</small>` : ""}</td>
    <td><strong>${cellText(row.model)}</strong><small class="pdf-inventory-hardware-specs">CPU ${cellText(row.cpu, "—")} · RAM ${cellText(row.ram, "—")}</small>${row.serial ? `<small>Serial ${escapeHtml(row.serial)}</small>` : ""}</td>
    <td><strong>${cellText(row.operatingSystem)}</strong>${systemDetail ? `<small>${escapeHtml(systemDetail)}</small>` : ""}</td>
    <td><strong>${cellText(row.age)}</strong><small>${cellText(row.warranty, "Warranty not reported")}</small></td>
    <td><b class="pdf-inventory-status ${row.tone}">${cellText(row.status)}</b><small>${escapeHtml(statusDetail)}</small></td>
  </tr>`;
}

export function clientInventoryPdfPages(rows: ClientInventoryPdfRow[], footer: (label: string) => string, standalone?: { client: string }): string {
  const pages = paginate(rows);
  const priority = rows.filter((row) => row.tone === "priority").length;
  const attention = rows.filter((row) => row.tone === "attention").length;
  const current = rows.filter((row) => row.tone === "current").length;
  const informational = rows.filter((row) => row.tone === "informational").length;
  return pages.map((pageRows, index) => {
    const continued = index > 0;
    const summary = !continued && standalone ? `<div class="pdf-full-inventory-summary"><span><strong>${rows.length}</strong>Devices</span><span><strong>${rows.filter(row => row.reviewState === "retire").length}</strong>To retire</span><span><strong>${rows.filter(row => row.reviewState === "remove").length}</strong>To remove</span></div>` : !continued ? `<div class="pdf-full-inventory-summary">
      <span><strong>${rows.length}</strong>Devices recorded</span>
      <span class="${priority ? "priority" : ""}"><strong>${priority}</strong>Priority</span>
      <span class="${attention ? "attention" : ""}"><strong>${attention}</strong>Plan / review</span>
      <span class="current"><strong>${current}</strong>Current</span>
      ${informational ? `<span><strong>${informational}</strong>Other / unrated</span>` : ""}
    </div>` : "";
    const details = rows.length
      ? `<table class="pdf-full-inventory-table"><thead><tr><th>Device / location</th><th>Equipment / specs</th><th>OS / storage</th><th>Age / warranty</th><th>Condition</th></tr></thead><tbody>${pageRows.map(rowHtml).join("")}</tbody></table>`
      : `<div class="pdf-inventory-empty"><strong>Detailed equipment inventory not available.</strong>
          <p>No individual device records were supplied with this review. Summary totals elsewhere in the report may come from separate source reports.</p></div>`;
    return `<section class="pdf-page pdf-full-inventory-page" data-pdf-page="true">
      <header class="pdf-section-header"><span class="kicker">Equipment inventory${pages.length > 1 ? ` · ${index + 1} of ${pages.length}` : ""}</span>
      <h2>${standalone ? "Inventory Report" : continued ? "Equipment inventory continued" : "Your equipment inventory"}</h2>
      ${standalone ? `<p>${escapeHtml(standalone.client)}</p>` : continued ? "" : "<p>All recorded devices are listed here, including healthy equipment. Items requiring attention are highlighted based on the available information.</p>"}
      </header>${summary}${details}${footer("Equipment Inventory")}</section>`;
  }).join("");
}
