const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const origin = "http://127.0.0.1:4173";
const output = path.resolve("artifacts/server-retirement");
const storageKey = "advantage.proposal-report-generator.projects.v2";
const csv = [
  "Device Name,Device Type,Manufacturer,Model,Serial Number,Operating System,Age,Location,Primary User",
  "DEMO-FRONT,Workstation,Dell,OptiPlex 7010,SYN-FONT,Windows 11 Pro,3,Front Desk,Reception",
  "DEMO-IMAGING,Workstation,Lenovo,ThinkCentre,SYN-IMAGE,Windows 10 Pro,8,Imaging,Imaging",
  "DEMO-SPARE,Workstation,HP,ProDesk,SYN-SPARE,Windows 11 Pro,2,Office,Office",
].join("\n");

async function downloadInventory(page, filename) {
  await page.evaluate(() => {
    delete window.inventoryPdfProof;
    const capture = () => {
      for (const frame of document.querySelectorAll('iframe[aria-hidden="true"]')) {
        if (frame.contentDocument?.querySelector(".pdf-full-inventory-page")) {
          window.inventoryPdfProof = frame.contentDocument.documentElement.outerHTML;
          observer.disconnect();
          document.removeEventListener("load", capture, true);
        }
      }
    };
    const observer = new MutationObserver(capture);
    observer.observe(document.body, { childList: true });
    document.addEventListener("load", capture, true);
  });
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download PDF", exact: true }).click()]);
  await file.saveAs(path.join(output, filename));
  const bytes = await fs.readFile(path.join(output, filename));
  assert.equal(bytes.toString("ascii", 0, 5), "%PDF-");

  return { bytes: bytes.toString("latin1"), html: await page.evaluate(() => window.inventoryPdfProof) };
}

async function checkCenteredHeading(page, width, height) {
  await page.setViewportSize({ width, height });
  const report = page.getByRole("heading", { name: "Inventory Report", exact: true });
  const offset = await report.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return Math.abs((rect.left + rect.right) / 2 - window.innerWidth / 2);
  });
  assert.ok(offset < 2, "report heading should be centered at " + width + "px, offset " + offset);
}

async function verify() {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
  const { transpileTestModule } = await import("./test-transpile-helper.mjs");
  const { decodeProjectStorage } = await transpileTestModule("../src/lib/projects/storage-codec.ts", pathToFileURL(__filename).href);
  const readProjects = async () => JSON.parse(decodeProjectStorage(await page.evaluate(key => localStorage.getItem(key), storageKey)));
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("dialog", async dialog => { errors.push(dialog.message()); await dialog.dismiss(); });
  try {
    await page.goto(origin + "/generator/");
    await page.getByRole("link", { name: /Inventory Report/ }).click();
    await page.getByLabel("Inventory source").selectOption("upload");
    await page.getByLabel("Client name", { exact: true }).fill("Inventory Review Walkthrough");
    const picker = page.getByLabel("Device spreadsheet or ScalePad PDF");
    await picker.setInputFiles({ name: "empty.csv", mimeType: "text/csv", buffer: Buffer.from("Name,Other\nA,B") });
    await page.getByRole("button", { name: "Open inventory" }).click();
    await page.getByRole("alert").filter({ hasText: /no identifiable device rows/ }).waitFor();
    await picker.setInputFiles({ name: "sample-devices.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await page.getByRole("button", { name: "Open inventory" }).click();
    const rows = page.locator(".presentation-device-table tbody tr");
    await rows.first().waitFor();
    assert.equal(await rows.count(), 3);
    const url = page.url();
    const id = new URL(url).searchParams.get("id");
    const mark = name => page.getByRole("combobox", { name: new RegExp("Review action for " + name) });
    const reviewFilter = page.getByRole("combobox", { name: /^Review status/ });
    const ageFilters = page.getByRole("group", { name: "Filter equipment by age" });
    const healthFilter = page.getByRole("combobox", { name: /^Health checks/ });
    assert.equal(await page.locator(".presentation-section-heading,.hardware-summary-ribbon,.inventory-health-panels").count(), 0);
    assert.equal(await ageFilters.getByRole("button").count(), 5);
    const liveCounts = await ageFilters.getByRole("button").evaluateAll(buttons =>
      buttons.map(button => [button.dataset.age, button.querySelector("strong").textContent]));
    await checkCenteredHeading(page, 1920, 1080);
    const cellWidths = await ageFilters.getByRole("button").evaluateAll(buttons => buttons.map(b => b.getBoundingClientRect().width));
    assert.ok(Math.max(...cellWidths) - Math.min(...cellWidths) < 1);
    await checkCenteredHeading(page, 1280, 720);
    assert.equal(await page.locator(".presentation-progress-nav").count(), 0);
    assert.equal(await page.getByRole("button", { name: "Next", exact: true }).count(), 0);
    assert.equal(await rows.filter({ hasText: "DEMO-FRONT" }).locator("td").last().textContent(), "Current");
    assert.equal(await rows.locator(".presentation-model-gpu").count(), 0, "omit graphics when the source has no model");
    const wordLines = await rows.first().locator("td").nth(1).locator("span").evaluate(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getClientRects().length;
    });
    assert.equal(wordLines, 1, "a device type fits the laptop column");
    const openingRows = await rows.evaluateAll(list => list.slice(0, 2).map(row => row.getBoundingClientRect().bottom));
    assert.ok(openingRows.length === 2 && openingRows.every(bottom => bottom <= 720), "the first two devices are readable when the report opens on a laptop");
    await page.screenshot({ path: path.join(output, "inventory-review-laptop.png") });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await mark("DEMO-IMAGING").selectOption("retire");
    await mark("DEMO-SPARE").selectOption("remove");
    await rows.locator("td").first().waitFor();
    assert.equal(await page.locator('tr[data-review="retire"]').count(), 1);
    const colors = await rows.evaluateAll(list => Object.fromEntries(list.map(row => [row.dataset.review, getComputedStyle(row.cells[0]).backgroundColor])));
    assert.notEqual(colors.retire, colors.keep);
    await page.screenshot({ path: path.join(output, "inventory-review.png") });
    const dropdownSizes = await rows.getByRole("combobox").evaluateAll(selects =>
      selects.map(select => [select.offsetWidth, select.offsetHeight, getComputedStyle(select).borderRadius]));
    assert.ok(dropdownSizes.every(size => JSON.stringify(size) === JSON.stringify(dropdownSizes[0])));
    await reviewFilter.selectOption("retire");
    assert.equal(await rows.count(), 1);
    assert.equal(await mark("DEMO-IMAGING").inputValue(), "retire");
    await ageFilters.getByRole("button", { name: /Replace now/ }).click();
    await healthFilter.selectOption("os");
    assert.equal(await rows.count(), 1);
    await ageFilters.getByRole("button", { name: /Current/ }).click();
    assert.equal(await rows.getByRole("combobox").count(), 0);
    await page.getByRole("button", { name: "Clear filters" }).click();
    assert.equal(await rows.count(), 3);
    await page.getByRole("searchbox").fill("Front");
    assert.equal(await rows.count(), 1);
    await page.getByRole("searchbox").fill("");
    await page.reload();
    await mark("DEMO-IMAGING").waitFor();
    assert.equal(await mark("DEMO-IMAGING").inputValue(), "retire");
    assert.equal(await mark("DEMO-SPARE").inputValue(), "remove");
    await checkCenteredHeading(page, 390, 844);
    const fits = await page.locator(".presentation-device-table-wrap").evaluate(el =>
      document.documentElement.scrollWidth <= innerWidth + 2 && el.scrollWidth > el.clientWidth && getComputedStyle(el).overflowX === "auto");
    assert.ok(fits, "the device table scrolls within a narrow viewport");
    await page.screenshot({ path: path.join(output, "inventory-review-mobile.png") });
    await page.setViewportSize({ width: 1440, height: 1000 });
    const { bytes, html: exported } = await downloadInventory(page, "standalone-inventory.pdf");
    assert.equal((bytes.match(/\/Type \/Page\b/g) || []).length, 1);
    assert.match(bytes, /\/Subtype \/Link/);
    assert.match(bytes, /mailto:patric\.beckman@adv-tech\.com/);
    assert.ok(exported, "captured the printed inventory document");
    const preview = await browser.newPage({ viewport: { width: 850, height: 1100 } });
    await preview.setContent(exported);
    assert.equal(await preview.getByRole("heading", { name: "Inventory Report", exact: true }).count(), 1);
    assert.equal(await preview.locator("section[data-pdf-page]").count(), 1);
    assert.equal(await preview.locator("[data-inventory-device]").count(), 3);
    assert.equal(await preview.locator('tr[data-review="retire"]').count(), 1);
    assert.equal(await preview.locator('tr[data-review="remove"]').count(), 1);
    const printedCounts = await preview.locator(".pdf-inventory-ages [data-age]").evaluateAll(cells =>
      cells.map(cell => [cell.dataset.age, cell.querySelector("strong").textContent]));
    assert.deepEqual(printedCounts, liveCounts);
    assert.match(await preview.locator(".pdf-inventory-notes").innerText(), /1 device has reached replacement age/);
    assert.equal(await preview.getByRole("link", { name: "patric.beckman@adv-tech.com" }).getAttribute("href"), "mailto:patric.beckman@adv-tech.com");
    await preview.locator(".pdf-full-inventory-page").screenshot({ path: path.join(output, "inventory-pdf.png") });
    await preview.close();
    await page.goto(url);
    await mark("DEMO-IMAGING").selectOption("keep");
    assert.equal(await page.locator('tr[data-review="retire"]').count(), 0);
    // This isolated browser has synthetic records only. Seed a saved THR to exercise the second source path.
    const records = await readProjects();
    const source = records.find(item => item.id === id);
    const thr = structuredClone(source);
    Object.assign(thr, { id: "inventory-source-thr", type: "client-report", name: "Saved inventory fixture" });
    thr.client.name = "Saved review example";
    thr.intelligence.facts.push({ id: "private", key: "huntress.privateFixture", value: "unrelated synthetic data", label: "Synthetic", category: "security", sourceFileId: "ignore", confidence: "high", evidence: "Example" });
    await page.evaluate(([key, value]) => localStorage.setItem(key, value), [storageKey, JSON.stringify([...records, thr])]);
    await page.goto(origin + "/create/?type=inventory-report");
    await page.getByLabel("Inventory source").selectOption("review:inventory-source-thr");
    await page.getByRole("button", { name: "Open inventory" }).click();
    await mark("DEMO-SPARE").waitFor();
    assert.equal(await rows.count(), 3);
    assert.equal(await mark("DEMO-SPARE").inputValue(), "remove");
    const copiedId = new URL(page.url()).searchParams.get("id");
    await mark("DEMO-SPARE").selectOption("keep");
    const saved = await readProjects();
    assert.deepEqual(saved.find(item => item.id === copiedId).inventoryReviewMarks, {});
    assert.ok(Object.values(saved.find(item => item.id === "inventory-source-thr").inventoryReviewMarks).includes("remove"));
    assert.ok(!JSON.stringify(saved.find(item => item.id === copiedId)).includes("unrelated synthetic data"));
    // Exercise the current Compass source with one synthetic managed device.
    await page.evaluate(() => {
      const clientId = "example-compass";
      const client = { id: clientId, name: "Current inventory example", aliases: [], tags: [] };
      const device = { id: "example-agent", clientId, locationId: "main", name: "DEMO-COMPASS", organization: client.name,
        deviceType: "physical-workstation", isVirtual: false, virtualizationPlatform: "", model: "Dell OptiPlex",
        videoCard: "", osName: "Windows 11 Pro", status: "Active", memoryGiB: 16, diskVolumes: [], diskVolumeSource: "",
        warrantyStart: "2024-01-01", warrantyEnd: "2027-01-01", lastUptime: "", lastLogin: "", lifecycle: "current", source: "Synthetic inventory" };
      const snapshot = { schemaVersion: 1, clients: [client], devices: [device], locations: [{ id: "main", clientId, name: "Main office" }],
        findings: [], summaries: [{ clientId, clientName: client.name, priorityScore: 0, priorityTier: "Monitor", totalEstimatedValue: 0, topDrivers: [], opportunities: [] }],
        importedAt: "2026-12-01T12:00:00Z", importSourceName: "Synthetic device fixture", importSummary: {} };
      localStorage.setItem("client-compass.current-dataset.v1", JSON.stringify(snapshot));
    });
    await page.goto(origin + "/create/?type=inventory-report");
    await page.getByLabel("Inventory source").selectOption("compass:example-compass");
    await page.getByRole("button", { name: "Open inventory" }).click();
    await mark("DEMO-COMPASS").waitFor();
    assert.equal(await rows.count(), 1);
    await mark("DEMO-COMPASS").selectOption("retire");
    await page.reload();
    assert.equal(await mark("DEMO-COMPASS").inputValue(), "retire");
    await page.goto(origin + "/create/?type=inventory-report");
    await page.getByLabel("Inventory source").selectOption("upload");
    await page.getByLabel("Client name", { exact: true }).fill("Multi-page planning example");
    const header = csv.split("\n")[0];
    const many = [header, ...Array.from({ length: 28 }, (_, i) =>
      ["DEMO-ROOM-" + i, "Workstation", "Dell", "OptiPlex 7480 All-in-One", "SYN-ROOM-" + i, "Windows 11 Pro", [2, 4, 9][i % 3], "Main office", "Office"].join(",")
    )].join("\n");
    await page.getByLabel("Device spreadsheet or ScalePad PDF").setInputFiles({ name: "planning.csv", mimeType: "text/csv", buffer: Buffer.from(many) });
    await page.getByRole("button", { name: "Open inventory" }).click();
    await mark("DEMO-ROOM-0").waitFor();
    const largeReport = await downloadInventory(page, "multi-page-inventory.pdf");
    const print = await browser.newPage({ viewport: { width: 816, height: 1056 } });
    await print.setContent(largeReport.html);
    await print.emulateMedia({ media: "print" });
    const sheets = print.locator(".pdf-full-inventory-page");
    const sheetCount = await sheets.count();
    assert.ok(sheetCount > 1);
    assert.equal((largeReport.bytes.match(/\/Type \/Page\b/g) || []).length, sheetCount);
    assert.equal(await print.locator("[data-inventory-device]").count(), 28);
    const layouts = await sheets.evaluateAll(pages => pages.map(p => {
      const bottom = (p.querySelector(".pdf-inventory-contact") || p.querySelector("table")).getBoundingClientRect().bottom;
      return { bottom, footer: p.querySelector(".pdf-page-footer").getBoundingClientRect().top, height: p.getBoundingClientRect().height };
    }));
    assert.ok(layouts.every(p => p.bottom <= p.footer + 1), "table and contact should clear every footer: " + JSON.stringify(layouts));
    assert.equal(await sheets.last().locator(".pdf-inventory-contact").count(), 1);
    await print.close();
    assert.deepEqual(errors, []);
    console.log("Verified inventory-only creation, filtering, review marks, persistence, mobile layout, PDF and independent saved-THR imports.");
  } catch (error) {
    console.error("Inventory route", page.url(), "Visible alerts", await page.getByRole("alert").allTextContents(), "Errors", errors);
    await page.screenshot({ path: path.join(output, "inventory-failure.png") });
    throw error;
  } finally { await browser.close(); }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
