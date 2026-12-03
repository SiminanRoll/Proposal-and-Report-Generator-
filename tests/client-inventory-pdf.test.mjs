import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { transpileTestModule } from "./test-transpile-helper.mjs";

const replacements = {};
for (const name of ["consultant-contacts", "inventory-review"]) {
  const { file } = await transpileTestModule("../src/lib/outcomes/" + name + ".ts", import.meta.url, { returnFile: true });
  replacements[JSON.stringify("./" + name)] = JSON.stringify(pathToFileURL(file).href);
}
const renderer = await transpileTestModule("../src/lib/outcomes/client-inventory-pdf.ts", import.meta.url, { replacements });
const exportHtml = fs.readFileSync(new URL("../src/lib/outcomes/export-html.ts", import.meta.url), "utf8");
function item(index, overrides = {}) {
  return {
    name: "EQUIPMENT-" + index, deviceType: "Workstation", location: "Operatory " + index, user: "User " + index,
    model: "Dell OptiPlex 7010", cpu: "i5-10500", serial: "SN-" + index, operatingSystem: "Windows 11 Pro",
    ram: "16 GB", storage: "256 GB SSD", age: "2 years", warranty: "In warranty",
    status: "Current", tone: "current", concerns: [], ...overrides,
  };
}
const footer = () => "<footer>Advantage Technologies</footer>";

test("all recorded devices appear even when everything is healthy", () => {
  const html = renderer.clientInventoryPdfPages([item(1), item(2), item(3)], footer);
  assert.match(html, /Your equipment inventory/);
  assert.equal((html.match(/data-inventory-device="true"/g) || []).length, 3);
  assert.equal((html.match(/pdf-full-inventory-page/g) || []).length, 1);
  assert.match(html, /EQUIPMENT-1/);
  assert.match(html, /EQUIPMENT-2/);
  assert.match(html, /EQUIPMENT-3/);
  assert.match(html, /<th>Equipment \/ specs<\/th>/, "CPU and RAM fit the existing equipment column");
  assert.match(html, /CPU i5-10500 · RAM 16 GB/, "both hardware specifications are visible");
  assert.doesNotMatch(html, /<th>CPU<\/th>|<th>RAM<\/th>/, "no extra PDF columns");
  assert.match(html, /3<\/strong>Devices recorded/);
  assert.match(html, /0<\/strong>Priority/);
});

test("priority and follow-up flags are visible beside the complete inventory", () => {
  const html = renderer.clientInventoryPdfPages([
    item(1, { status:"Priority review", tone:"priority", concerns:["OS end of support", "Storage critical"] }),
    item(2, { status:"Plan / review", tone:"attention", concerns:["Approaching replacement age"] }),
    item(3),
    item(4, { deviceType:"Virtual server", status:"Recorded", tone:"informational", concerns:[] }),
  ], footer);
  assert.equal((html.match(/data-inventory-device="true"/g) || []).length, 4);
  assert.match(html, /class="pdf-inventory-status priority"/);
  assert.match(html, /OS end of support/);
  assert.match(html, /Storage critical/);
  assert.match(html, /Approaching replacement age/);
  assert.match(html, /Lifecycle not rated for this device type/);
});

test("large inventories paginate, preserve every row, and repeat headings", () => {
  const rows = Array.from({ length: 38 }, (_, i) => item(i+1));
  const html = renderer.clientInventoryPdfPages(rows, footer);
  assert.equal((html.match(/data-inventory-device="true"/g) || []).length, 38);
  assert.ok((html.match(/class="pdf-page pdf-full-inventory-page"/g) || []).length >= 4);
  assert.match(html, /Equipment inventory continued/);
  assert.equal((html.match(/<thead>/g) || []).length, (html.match(/class="pdf-page pdf-full-inventory-page"/g) || []).length);
});

test("missing inventory is disclosed instead of silently skipping a page", () => {
  const html = renderer.clientInventoryPdfPages([], footer);
  assert.match(html, /Detailed equipment inventory not available/);
  assert.match(html, /No individual device records were supplied/);
  assert.equal((html.match(/pdf-full-inventory-page/g) || []).length, 1);
});

test("unknown hardware specs are explicit, while long spec values paginate safely", () => {
  const absent = renderer.clientInventoryPdfPages([item(1, { cpu:"", ram:"" })], footer);
  assert.match(absent, /CPU — · RAM —/);
  const verbose = Array.from({length: 25}, (_, i) => item(i+1, {
    cpu:"Unusual multi-socket processor description with detailed clock information and stepping codes",
    model:"Unusually long enterprise equipment model " + i,
  }));
  const html = renderer.clientInventoryPdfPages(verbose, footer);
  assert.equal((html.match(/data-inventory-device="true"/g) ?? []).length, 25);
  assert.ok((html.match(/class="pdf-page pdf-full-inventory-page"/g) ?? []).length > 2);
});

test("client-entered inventory values are escaped and no private sync is needed", () => {
  const html = renderer.clientInventoryPdfPages([item(1, {name:"EQUIPMENT <1> & dental", location:"<Front Desk>", serial:"A&B"})], footer);
  assert.match(html, /EQUIPMENT &lt;1&gt; &amp; dental/);
  assert.match(html, /&lt;Front Desk&gt;/);
  assert.match(html, /Serial A&amp;B/);
  assert.match(exportHtml, /cpu: compactCpuModel\(device\.cpu\)/);
  assert.match(exportHtml, /ram: compactRam\(device\.ram\)/);
  assert.doesNotMatch(html, /<Front Desk>|EQUIPMENT <1>/);
  assert.match(exportHtml, /sortLifecycleDevicesByPriority\(devices\)\.map/);
  assert.match(exportHtml, /clientInventoryPdfPages\(inventoryPdfRows\(project, lifecycleDevices\(project\)\), pdfFooter\)/);
  assert.match(exportHtml, /\$\{printInventory\}/);
});
test("standalone equipment PDF retains decisions, client identity and every device exactly once", () => {
  const html = renderer.clientInventoryPdfPages([item(1), item(2, {reviewState:"retire"}), item(3, {reviewState:"remove"})], footer, {client:"Example & Co."});
  assert.match(html, /Inventory Report/);
  assert.match(html, /Example &amp; Co./);
  assert.equal((html.match(/data-inventory-device="true"/g) || []).length, 3);
  assert.match(html, /data-review="retire"/);
  assert.match(html, /data-review="remove"/);
  assert.match(html, /To retire \(1\) · To remove \(1\)/);
  assert.doesNotMatch(html, /Technology Health Review|Plan \/ review<\/span>|Lifecycle concerns/);
  assert.match(html, /plan for new computers/);
  assert.match(html, /Patric Beckman/);
  assert.match(html, /data-pdf-link="mailto:patric.beckman@adv-tech.com"/);
});

test("standalone pages share the live age bands and flag only recorded lifecycle concerns", () => {
  const rows = Array.from({ length: 28 }, (_, i) => item(i + 1, { ageBand: "current", graphics: "Intel UHD Graphics 630", lastCheckIn: "2026-10-20" }));
  Object.assign(rows[0], { ageBand: "overdue", warrantyState: "out-of-warranty", concerns: ["Replacement age", "Out of warranty"] });
  Object.assign(rows[1], { ageBand: "due-soon", warrantyState: "ending-soon", concerns: ["Approaching replacement age"] });
  Object.assign(rows[2], { ageBand: "unknown" });
  Object.assign(rows[3], { ageBand: undefined, deviceType: "Virtual server" });
  const html = renderer.clientInventoryPdfPages(rows, footer, { client: "Example office" });
  const pages = html.split("</section>").filter(Boolean);
  assert.ok(pages.length > 1);
  for (const [key, value] of Object.entries({ all: 28, current: 24, "due-soon": 1, overdue: 1, unknown: 1 })) {
    assert.ok(pages[0].includes('<div data-age="' + key + '"><strong>' + value + '</strong>'));
  }
  assert.match(pages[0], /1 device has reached replacement age/);
  assert.match(pages[0], /1 device is approaching replacement age/);
  assert.match(pages[0], /Verify the age of 1 device/);
  assert.match(pages[0], /1 device is out of warranty/);
  assert.match(pages[0], /Warranty coverage is ending soon for 1 device/);
  assert.match(pages[0], /Last check-in 2026-10-20/);
  assert.match(pages[0], /2 years · Replace now/);
  assert.match(pages[0], /2 years · Verify age/);
  assert.equal((html.match(/<h2>Inventory Report<\/h2>/g) ?? []).length, pages.length);
  assert.equal((html.match(/class="pdf-inventory-contact"/g) ?? []).length, 1);
  assert.match(pages.at(-1), /plan for new computers/);
  for (const row of rows) assert.equal(html.split("<strong>" + row.name + "</strong>").length, 2);
});
