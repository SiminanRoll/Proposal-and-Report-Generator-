const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright");

const origin = "http://127.0.0.1:4173";
const output = path.resolve("artifacts/server-retirement");
const storageKey = "advantage.proposal-report-generator.projects.v2";

async function download(page, button, name) {
  const [file] = await Promise.all([page.waitForEvent("download"), button.click()]);
  const destination = path.join(output, name);
  await file.saveAs(destination);
  return fs.readFile(destination);
}

async function pageHeading(page, text) {
  await page.getByRole("heading", { name: text, exact: true }).waitFor();
}

async function checkGuidedLayout(page, filename, mobile = false) {
  const stage = page.locator(".presentation-stage");
  await stage.evaluate((node) => { node.scrollTop = 0; });
  const shot = await page.screenshot({ path: path.join(output, filename), animations: "disabled" });
  const metrics = await stage.evaluate(async (node, png) => {
    const img = new Image();
    img.src = "data:image/png;base64," + png;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const luminance = (rgb) => rgb.slice(0, 3).map((v) => {
      const s = v / 255;
      return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
    }).reduce((total, value, i) => total + value * [.2126, .7152, .0722][i], 0);
    function contrast(el, x) {
      const r = el.getBoundingClientRect();
      const bg = luminance(Array.from(ctx.getImageData(Math.floor(x), Math.floor(r.top + r.height / 2), 1, 1).data));
      const fg = luminance(getComputedStyle(el).color.match(/[\d.]+/g).map(Number));
      return (Math.max(bg, fg) + .05) / (Math.min(bg, fg) + .05);
    }
    const header = node.querySelector("header");
    const panel = node.querySelector("#retirement-question");
    const panelBox = panel.getBoundingClientRect();
    const rail = node.querySelector('nav[aria-label="Discussion topics"]').getBoundingClientRect();
    const question = panel.querySelector("h3");
    const topics = node.querySelectorAll('nav[aria-label="Discussion topics"] button');
    return {
      contrast: [...header.querySelectorAll(":scope > span, h2, p")].map((el) => contrast(el, header.getBoundingClientRect().left - 3))
        .concat([contrast(question, panelBox.left + 5), contrast(panel.querySelector("p"), panelBox.left + 5)]),
      topics: topics.length, fits: node.scrollWidth <= node.clientWidth + 2 && document.documentElement.scrollWidth <= innerWidth + 2,
      stacked: rail.bottom <= panelBox.top + 1, visible: panelBox.bottom <= node.getBoundingClientRect().bottom + 1,
    };
  }, shot.toString("base64"));
  assert.ok(metrics.contrast.every((value) => value >= 4.5), `text contrast: ${metrics.contrast}`);
  assert.equal(metrics.topics, 4);
  assert.equal(metrics.stacked, mobile);
  assert.ok(metrics.fits, "no horizontal overflow");
  if (!mobile) assert.ok(metrics.visible, "question and answers fit above the footer");
  assert.equal(await stage.getByRole("textbox").count(), 0, "details are closed during the conversation");
}

async function verify() {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(18000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("dialog", async (dialog) => { errors.push(dialog.message()); await dialog.dismiss(); });
  try {
    await page.goto(origin + "/generator/");
    await page.getByRole("link", { name: /Server Retirement/ }).click();
    await page.getByLabel("Client name", { exact: true }).fill("Example Office");
    await page.getByRole("button", { name: "Start presentation" }).click();
    await pageHeading(page, "What still runs on your server?");
    const standaloneUrl = page.url();
    const nav = page.locator(".presentation-progress-nav");
    const next = page.getByRole("button", { name: "Next", exact: true });
    const previous = page.getByRole("button", { name: "Previous", exact: true });
    const topics = page.getByRole("navigation", { name: "Discussion topics" });
    const quick = (name) => page.getByRole("group", { name: "Possible answers" }).getByRole("button", { name, exact: true });
    const disclosure = (name) => page.locator("summary").filter({ hasText: name });
    await nav.getByRole("button", { name: "Compare options" }).click();
    await page.getByRole("button", { name: "Cost over time" }).click();
    await page.getByText(/Compare the cost of moving with monthly fees/).waitFor();
    await page.screenshot({ path: path.join(output, "server-options.png"), animations: "disabled" });
    await page.keyboard.press("ArrowRight");
    await pageHeading(page, "Where will your applications run?");
    await pageHeading(page, "Where would you like to manage schedules and charts?");
    await checkGuidedLayout(page, "desktop-worksheet.png");
    await page.setViewportSize({ width: 1280, height: 720 });
    await checkGuidedLayout(page, "laptop-worksheet.png");
    await quick("Cloud practice software").click();
    await disclosure("Worksheet details").click();
    assert.equal(await page.getByLabel("Review status").inputValue(), "planned");
    await page.getByLabel("After the change").fill("Cloud service plus a read-only archive");
    await page.getByLabel("After the change").press("Tab");
    await next.click();
    await pageHeading(page, "Where should staff open everyday X-rays?");
    assert.equal(await page.getByRole("textbox").count(), 0);
    await quick("We don’t use this").click();
    await page.keyboard.press("ArrowRight");
    await pageHeading(page, "Where should staff view 3D scans?");
    await disclosure("Worksheet details").click();
    await page.getByLabel("Today", { exact: true }).fill("Local scanner workstation");
    await page.getByLabel("After the change").fill("Vendor-supported imaging host");
    await page.getByLabel("After the change").press("Tab");
    await page.getByLabel("Review status").selectOption("confirmed");
    await next.click();
    await quick("We don’t use this").click();
    await next.click();
    await pageHeading(page, "Where should your team find shared files?");
    await previous.click();
    await pageHeading(page, "Where would you like to keep the books?");
    await next.click();
    await checkGuidedLayout(page, "laptop-resources.png");
    for (const label of ["Shared documents", "Printers", "Other applications and devices", "Backup and recovery"]) {
      assert.equal(await topics.getByRole("button", { name: label, exact: true }).getAttribute("aria-current"), "step");
      await quick("We don’t use this").click();
      await next.click();
    }
    await pageHeading(page, "How would you like staff to sign in?");
    assert.equal(await page.getByRole("radio").count(), 3);
    assert.equal(await page.getByRole("textbox").count(), 0);
    await page.getByRole("radio", { name: "Use accounts on each PC" }).check();
    await page.getByText(/For Advantage 360, we’ll review the form/).waitFor();
    await page.screenshot({ path: path.join(output, "staff-sign-in.png"), animations: "disabled" });
    await disclosure("Sign-in details").click();
    await page.getByLabel("Acknowledgement form").selectOption("requested");
    await next.click();
    await pageHeading(page, "What would you like to do next?");
    assert.equal(await page.getByRole("radio").count(), 3);
    assert.equal(await page.getByRole("textbox").count(), 0);
    assert.equal(await page.getByRole("checkbox").count(), 0);
    assert.equal(await page.getByRole("combobox").count(), 0);
    const unselected = await page.getByRole("radio", { name: "Keep our server" }).evaluate((input) => ({
      background: getComputedStyle(input).backgroundColor,
      width: input.getBoundingClientRect().width,
    }));
    assert.equal(unselected.background, "rgba(0, 0, 0, 0)", "unselected choices have hollow indicators");
    assert.ok(unselected.width >= 14 && unselected.width <= 20, "radio indicators fit inside each clickable card");
    await page.screenshot({ path: path.join(output, "client-next-step.png"), animations: "disabled" });
    await page.getByRole("radio", { name: "Keep our server" }).check();
    await page.getByText(/review support, replacement timing/).waitFor();
    await page.getByRole("radio", { name: "Revisit later" }).check();
    await page.getByText(/check back when the timing works/).waitFor();
    await page.getByRole("radio", { name: "Plan to retire server", exact: true }).check();
    assert.equal(await page.getByRole("heading", { name: "Migration plan requested" }).count(), 0);
    await page.getByRole("button", { name: "Request a migration plan" }).click();
    await pageHeading(page, "Migration plan requested");
    await page.getByRole("button", { name: "Keep exploring" }).click();
    await page.getByRole("button", { name: "Request a migration plan" }).click();
    assert.equal(await page.getByRole("heading", { name: "Complete the discussion before Engineering review" }).count(), 0);
    await disclosure("Consultant notes").click();
    await pageHeading(page, "Complete the discussion before Engineering review");
    await page.getByLabel("One-time and recurring costs discussed").fill("$500 setup and $60 per month");
    await page.getByLabel("Client understands the costs discussed").check();
    await page.getByLabel("Questions for Engineering").fill("Verify the historical records viewer with the vendor.");
    await page.getByLabel("Agreed next step").fill("Confirm the licensing key with the imaging vendor");
    await page.getByLabel("Follow-up owner").fill("Office manager");
    await page.getByLabel("Timing", { exact: true }).fill("Next Tuesday");
    await page.getByLabel("Timing", { exact: true }).press("Tab");
    await pageHeading(page, "Ready for Engineering review");
    await page.getByLabel("One-time and recurring costs discussed").fill("$600 setup and $60 per month");
    await page.getByLabel("One-time and recurring costs discussed").press("Tab");
    assert.equal(await page.getByLabel("Client understands the costs discussed").isChecked(), false);
    await pageHeading(page, "Complete the discussion before Engineering review");
    await page.getByLabel("Client understands the costs discussed").check();
    const handoff = await page.getByRole("textbox", { name: "Engineering handoff" }).inputValue();
    for (const text of ["Example Office", "Cloud service plus a read-only archive", "$600 setup and $60 per month", "Verify the historical records viewer", "Form requested", "Next Tuesday"]) assert.ok(handoff.includes(text));
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin });
    await page.getByRole("button", { name: "Copy notes" }).click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), handoff);
    await disclosure("Consultant notes").click();
    const standalone = await download(page, page.getByRole("button", { name: "Download SE brief" }), "server-retirement.pdf");
    assert.ok(standalone.toString("ascii", 0, 5) === "%PDF-");
    assert.equal((standalone.toString("latin1").match(/\/Type \/Page\b/g) || []).length, 1);
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("link", { name: /Example Office/ }).click();
    await pageHeading(page, "What still runs on your server?");
    assert.equal(page.url(), standaloneUrl);
    await nav.getByRole("button", { name: "Applications", exact: true }).click();
    await topics.getByRole("button", { name: "3D imaging", exact: true }).click();
    const custom = quick("Vendor-supported imaging host");
    assert.equal(await custom.getAttribute("aria-pressed"), "true");
    await disclosure("Worksheet details").click();
    assert.equal(await page.getByLabel("Review status").inputValue(), "confirmed");
    await disclosure("Worksheet details").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await topics.getByRole("button", { name: "Practice management", exact: true }).click();
    await checkGuidedLayout(page, "mobile-worksheet.png", true);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(origin + "/generator/");
    const backup = JSON.parse((await download(page, page.getByRole("button", { name: "Export report backup" }), "synthetic-backup.json")).toString());
    const project = backup.projects.find((item) => item.type === "server-retirement");
    assert.equal(project.serverRetirement.acknowledgement, "requested");
    assert.equal(project.serverRetirement.timing, "Next Tuesday");
    assert.equal(project.serverRetirement.direction, "proceed");
    assert.equal(project.serverRetirement.costsReviewed, true);
    const thr = { ...project, id: "synthetic-thr", type: "client-report", name: "Example THR", status: "published",
      client: { ...project.client, name: "Example THR" },
      presentation: { ...project.presentation, title: "Technology Health Review", executiveSummary: "Synthetic review." },
      findings: [{ id: "fixture", category: "planning", severity: "healthy", title: "Reviewed", clientSummary: "Reviewed together." }],
      recommendations: [{ id: "fixture", title: "Review again", clientValue: "Follow up." }],
      intelligence: { ...project.intelligence, facts: [{ id: "fixture", key: "huntress.eventsAnalyzed", label: "Events", value: 10, confidence: "high", category: "security", sourceFileId: "fixture", evidence: "Synthetic data" }] },
    };
    thr.serverRetirement = { direction: "cloud", engineeringNotes: "Verify the legacy archive in Engineering." };
    await page.evaluate(([key, records]) => localStorage.setItem(key, JSON.stringify(records)), [storageKey, [project, thr]]);
    const reviewUrl = origin + "/project/?id=synthetic-thr";
    await page.goto(reviewUrl);
    await page.getByRole("heading", { name: "Inventory required" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Generate client report" }).isDisabled(), true);
    const inventory = { id: "inventory", category: "lifecycle", confidence: "high", sourceFileId: "fixture", evidence: "Synthetic" };
    thr.intelligence.facts = [
      { ...inventory, key: "scalepad.workstations", value: 1 },
      { ...inventory, key: "scalepad.totalAssets", value: 1 },
      { ...inventory, key: "scalepad.inventory", value: [JSON.stringify({ name: "FRONT-01", type: "workstation", lifecycleStatus: "current", os: "Windows 11", age: 2 })] },
    ];
    await page.evaluate(([key, records]) => localStorage.setItem(key, JSON.stringify(records)), [storageKey, [project, thr]]);
    await page.reload();
    await page.getByText("Report sections and pricing", { exact: true }).click();
    const toggle = page.getByLabel("Include server retirement discussion");
    await toggle.waitFor();
    assert.equal(await toggle.isChecked(), false);
    await toggle.check();
    await page.getByRole("button", { name: "Open server worksheet" }).click();
    await pageHeading(page, "Where will your applications run?");
    await topics.getByRole("button", { name: "3D imaging", exact: true }).click();
    await disclosure("Worksheet details").click();
    assert.equal(await page.getByLabel("After the change").inputValue(), "");
    await page.getByLabel("Today", { exact: true }).fill("Example on-premises host");
    await quick("Needs our server").click();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Present", exact: true }).click();
    await nav.getByRole("button", { name: "Server retirement", exact: true }).click();
    await pageHeading(page, "What still runs on your server?");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await pageHeading(page, "Keep a server or move to the cloud?");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    const internal = await download(page, page.getByRole("button", { name: "Download SE brief" }), "thr-internal-se-brief.pdf");
    assert.equal((internal.toString("latin1").match(/\/Type \/Page\b/g) || []).length, 1);
    const included = await download(page, page.getByRole("button", { name: "Download PDF", exact: true }), "thr-with-retirement.pdf");
    const pageCount = (pdf) => (pdf.toString("latin1").match(/\/Type \/Page\b/g) || []).length;
    await page.goto(origin + "/project/pdf-editor/?id=synthetic-thr");
    const preview = page.frameLocator("iframe.pdf-editor-frame");
    await preview.getByRole("heading", { name: "Your next step" }).waitFor({ state: "attached" });
    assert.equal(await preview.locator(".sr-pdf").count(), 1);
    assert.equal(await preview.locator(".pdf-security-statement").count(), 0);
    assert.equal(await preview.locator(".pdf-full-inventory-page").count() > 0, true);
    const recap = await preview.locator(".sr-pdf").textContent();
    assert.ok(recap.includes("Plan to retire server"));
    assert.doesNotMatch(recap, /Example on-premises host|legacy archive|Internal|Systems Engineering/);
    await preview.locator(".sr-pdf").screenshot({ path: path.join(output, "thr-pdf-outcome.png") });
    await page.goto(reviewUrl);
    await page.getByText("Report sections and pricing", { exact: true }).click();
    await toggle.uncheck();
    await page.reload();
    await page.getByText("Report sections and pricing", { exact: true }).click();
    assert.equal(await toggle.isChecked(), false);
    await page.getByRole("button", { name: "Present", exact: true }).click();
    await nav.waitFor();
    assert.equal(await nav.getByRole("button", { name: "Security", exact: true }).count(), 0);
    assert.equal(await nav.getByRole("button", { name: "Server retirement", exact: true }).count(), 0);
    await page.getByRole("button", { name: "Close", exact: true }).click();
    const excluded = await download(page, page.getByRole("button", { name: "Download PDF", exact: true }), "thr-without-retirement.pdf");
    assert.equal(pageCount(included) - pageCount(excluded), 1);
    await toggle.check();
    await page.getByRole("button", { name: "Open server worksheet" }).click();
    await topics.getByRole("button", { name: "3D imaging", exact: true }).click();
    assert.equal(await quick("Needs our server").getAttribute("aria-pressed"), "true");
    await disclosure("Worksheet details").click();
    assert.equal(await page.getByLabel("Today", { exact: true }).inputValue(), "Example on-premises host");
    assert.deepEqual(errors, []);
    await page.evaluate(() => {
      const clientId = "example-compass";
      const client = { id: clientId, name: "Current inventory example", aliases: [], tags: [], city: "Madison", industry: "Legal",
        primaryContact: "Casey Example", primaryContactPhone: "555-0100", primaryContactRole: "Manager", primaryContactEmail: "casey@example.test" };
      const device = { id: "example-agent", clientId, locationId: "main", name: "DEMO-COMPASS", organization: client.name,
        deviceType: "physical-workstation", isVirtual: false, virtualizationPlatform: "", model: "Dell OptiPlex",
        videoCard: "", osName: "Windows 11 Pro", status: "Active", memoryGiB: 16, diskVolumes: [], diskVolumeSource: "",
        warrantyStart: "2024-01-01", warrantyEnd: "2027-01-01", lastUptime: "", lastLogin: "", lifecycle: "current", source: "Synthetic inventory" };
      const snapshot = { schemaVersion: 1, clients: [client], devices: [device], locations: [{ id: "main", clientId, name: "Main office" }],
        findings: [], summaries: [{ clientId, clientName: client.name, priorityScore: 0, priorityTier: "Monitor", totalEstimatedValue: 0, topDrivers: [], opportunities: [] }],
        importedAt: "2026-12-01T12:00:00Z", importSourceName: "Synthetic device fixture", importSummary: {} };
      const group = { ...client, id: "office-group", name: "Five office group", city: "Franklin", primaryContact: "Sam" };
      snapshot.clients.push(group);
      snapshot.summaries.push({ ...snapshot.summaries[0], clientId: group.id, clientName: group.name });
      for (let i = 0; i < 5; i++) {
        const site = { id: "office-" + i, name: "Office " + i, clientId: group.id };
        snapshot.locations.push(site);
        snapshot.devices.push({ ...device, clientId: group.id, locationId: site.id, id: "agent-" + i, name: "OFFICE-" + i });
      }
      localStorage.setItem("client-compass.current-dataset.v1", JSON.stringify(snapshot));
    });
    await page.goto(origin + "/create/?type=client-report");
    const recent = page.locator(".recent-projects li a");
    await recent.first().waitFor();
    assert.equal(await recent.count(), 1);
    assert.equal(await recent.first().getAttribute("href"), "/project/?id=synthetic-thr");
    const contacts = page.locator(".client-contact-fields");
    assert.equal(await contacts.evaluate(el => el.open), false);
    await contacts.locator("summary").click();
    for (const width of [1440, 1024, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const geometry = await page.locator(".client-setup-card").evaluate(card => {
        const bounds = card.getBoundingClientRect();
        const fields = Array.from(card.querySelectorAll(".client-contact-fields input"), el => el.getBoundingClientRect());
        return {
          inputs: fields.map(field => Math.round(field.width)),
          inside: fields.every(field => field.left >= bounds.left && field.right <= bounds.right + 1),
          checkbox: card.querySelector('input[type="checkbox"]').getBoundingClientRect().width,
          overflow: card.scrollWidth - card.clientWidth,
        };
      });
      console.log("Review layout", width, JSON.stringify(geometry));
      assert.equal(geometry.inputs.length, 5);
      assert.ok(geometry.inputs.every(size => size >= 160) && geometry.inside);
      assert.ok(geometry.checkbox <= 24 && geometry.overflow <= 1);
      await page.locator(".client-setup-card").screenshot({ path: path.join(output, "setup-" + width + ".png") });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: "New Ownership", exact: true }).click();
    await page.locator('input[type="url"]').waitFor();
    await page.getByRole("button", { name: "Standard review", exact: true }).click();
    await page.locator(".optional-files summary").click();
    await page.getByRole("heading", { name: "Huntress report" }).waitFor();
    await recent.first().click();
    await page.waitForURL("**/project/?id=synthetic-thr");
    await page.goto(origin + "/create/?type=inventory-report");
    await page.getByText("No saved inventory reports on this device yet.").waitFor();
    await page.goto(origin + "/create/?type=client-report");
    await page.getByPlaceholder("Search by company, contact, email or city").fill("Madison Casey");
    await page.getByRole("button", { name: /Current inventory example/ }).click();
    await page.getByText("Client Compass inventory connected", { exact: true }).waitFor();
    assert.equal(await page.getByLabel("Inventory source", { exact: true }).inputValue(), "snapshot");
    assert.equal(await page.getByLabel("How to refer to the organization", { exact: true }).inputValue(), "firm");
    await page.locator("summary").filter({ hasText: "Workspace and contact details" }).click();
    assert.equal(await page.getByLabel("Contact email", { exact: true }).inputValue(), "casey@example.test");
    await page.getByRole("button", { name: "Create review", exact: true }).click();
    await page.getByRole("button", { name: "Generate client report" }).click();
    await page.getByRole("button", { name: /Monitoring omitted/ }).waitFor();
    await page.getByRole("button", { name: "Present", exact: true }).click();
    await nav.waitFor();
    assert.equal(await nav.getByRole("button", { name: "Security", exact: true }).count(), 0);
    assert.deepEqual(errors, []);
    console.log("Verified saved client selection, contact and industry prefill, inventory-only creation and presentation.");
    await page.goto(origin + "/generator/combined/");
    const search = page.getByLabel("Find a practice");
    await search.waitFor();
    const originalStore = await page.evaluate(key => localStorage.getItem(key), storageKey);
    const upload = n => page.getByLabel("Location " + n + " inventory", { exact: true });
    const row = n => page.locator(".location-row").nth(n - 1);
    const button = name => page.getByRole("button", { name, exact: true });
    const header = "Organization,Location,Device Name,Device Type,Manufacturer,Model,Serial Number,Operating System";
    const data = ["Example,North,NORTH-A,Workstation,Dell,OptiPlex,SYN-NORTH-A,Windows 11 Pro",
      "Example,North,NORTH-B,Workstation,Dell,OptiPlex,SYN-NORTH-B,Windows 11 Pro"];
    const csvFile = rows => ({ name: "Ninja.csv", mimeType: "text/csv", buffer: Buffer.from([header, ...rows].join("\n")) });
    await search.fill("Current inventory example");
    await button("+ Main office").click();
    await row(1).getByText("Compass inventory").waitFor();
    await upload(1).setInputFiles(csvFile([data[0], data[1].replace("Example", "Other")]));
    await row(1).getByText(/Multiple practices found/).waitFor();
    assert.ok(await button("Create review").isDisabled());
    await upload(1).setInputFiles(csvFile(data));
    await row(1).getByText(/2 devices/).waitFor();
    await button("Restore original").click();
    await row(1).getByText(/1 device\b/).waitFor();
    await upload(1).setInputFiles(csvFile(data));
    await row(1).getByText(/2 devices/).waitFor();
    await page.locator("#practice-search").fill("South");
    await button("+ Add manually").click();
    const XLSX = require("xlsx");
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([header.split(","), "Example,South,SOUTH-PC,Workstation,HP,ProDesk,SYN-SOUTH,Windows 11 Pro".split(",")]), "Inventory");
    await upload(2).setInputFiles({ name: "South.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) });
    await row(2).getByText(/1 device\b/).waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.locator(".location-builder").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: path.join(output, "location-builder.png"), fullPage: true });
    await button("Create review").click();
    const summary = page.locator(".multi-practice-summary");
    await summary.first().waitFor();
    await page.reload();
    await summary.first().waitFor();
    assert.match(await summary.nth(0).innerText(), /2 asset entries/);
    assert.match(await summary.nth(1).innerText(), /1 asset entry/);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), storageKey), originalStore);
    await button("Open full-screen presentation").click();
    await page.getByRole("dialog", { name: "Multi-practice Technology Health Review" }).waitFor();
    await page.reload();
    const combined = await download(page, button("Download one combined PDF"), "combined-inventory.pdf");
    assert.equal(combined.toString("ascii", 0, 5), "%PDF-");
    console.log("Verified isolated Compass overrides, mixed-organization rejection, restore, Excel, Ninja, reopen, presentation and PDF.");
    await button("All combined reviews").click();
    await page.goto(origin + "/generator/combined/");
    await search.fill("West");
    await button("+ Add manually").click();
    const sample = await browser.newPage();
    await sample.setContent('<style>body{font:10px Arial}</style><div style="break-after:page">ScalePad Hardware Lifecycle Report<br>Warranty<br>0 1 0<br>Servers Workstations VMs</div><div>Workstations User Last Check-In Make Serial<br>WEST-PC Jane 12/01/2026 Dell SYNWEST OptiPlex Windows 11 Pro 3 01/01/2023 01/01/2027 16 GB Intel Core i5 512 GB</div>');
    const pdfBuffer = await sample.pdf();
    await sample.close();
    await upload(1).setInputFiles({ name: "ScalePad.pdf", mimeType: "application/pdf", buffer: pdfBuffer });
    await row(1).getByText(/1 device\b/).waitFor();
    await button("Create review").click();
    await summary.first().waitFor();
    assert.equal(await summary.count(), 1);
    assert.deepEqual(errors, []);
    console.log("Verified single-location ScalePad lifecycle PDF.");
    await page.goto(origin + "/generator/combined/");
    await search.fill("Five office group");
    await button("Add all 5 locations").click();
    assert.equal(await page.locator(".location-row").count(), 5);
    assert.equal(await button("+ Add manually").count(), 0);
    await upload(3).setInputFiles(csvFile(data));
    await row(3).getByText(/2 devices/).waitFor();
    await button("Create review").click();
    await summary.first().waitFor();
    assert.deepEqual((await summary.allInnerTexts()).map(t => Number(t.match(/(\d+) asset/)[1])), [1, 1, 2, 1, 1]);
    await page.goto(origin + "/generator/combined/");
    await search.fill("Current inventory example");
    await page.locator(".location-result").first().click();
    await upload(1).setInputFiles(csvFile(data));
    await row(1).getByText(/2 devices/).waitFor();
    await button("Create review").click();
    await summary.first().waitFor();
    assert.match(await summary.first().innerText(), /2 asset entries/);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), storageKey), originalStore);
    assert.deepEqual(errors, []);
    console.log("Verified five-site Compass selection, isolated override and unchanged original saved review.");
    await page.goto(origin + "/generator/current-a360/");
    await page.getByLabel("Client name", {exact:true}).fill("Example Practice");
    const snip = await browser.newPage({viewport:{width:950,height:230}});
    await snip.setContent('<body style="font:20px Arial;line-height:36px">Advantage 360 - Example Practice<br>Additions 3<br>A360-site 1.00 Managed site $125.00<br>A360-ws 8.00 Workstation management $50.00<br>A360-serverdiscount 1.00 Server discount -$100.00</body>');
    const png = await snip.screenshot();
    await snip.close();
    await page.locator('input[type=file]').last().setInputFiles({name:"table.png",mimeType:"image/png",buffer:png});
    await page.getByText(/Read \d+ lines|No matching rows|Unable to read the image/).waitFor({timeout:45000});
    console.log("Synthetic agreement", await page.locator(".current-plan").innerText(), await page.locator(".cp-line input").evaluateAll(items => items.map(i=>i.value)));
    await page.getByText(/Monthly total \$425.00/).waitFor();
    assert.equal(await button("Present").isDisabled(), true);
    await page.getByLabel(/I verified the client/).check();
    const plan = await download(page, button("Download PDF"), "agreement.pdf");
    assert.equal(plan.toString("ascii",0,5), "%PDF-");
    const renderer = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const agreement = await renderer.getDocument({data:new Uint8Array(plan),isEvalSupported:false}).promise;
    assert.equal(agreement.numPages,3);
    for (let n=1;n<=agreement.numPages;n++) {
      const sheet = await agreement.getPage(n);
      assert.deepEqual(sheet.view,[0,0,612,792]);
      const copy = (await sheet.getTextContent()).items.map(item=>item.str).join(" ");
      assert.doesNotMatch(copy,/standby server|30 minutes/i);
      assert.doesNotMatch(copy,/four s|\b0[1-4]\b/i);
      assert.ok((await sheet.getOperatorList()).fnArray.filter(op=>op===renderer.OPS.paintImageXObject).length >= 2);
      if (n===1) for (const word of ["Simple","Stable","Secure","Supported"]) assert.ok(copy.includes(word));
      if (n===3) assert.ok(copy.includes("$425.00") && !copy.includes("$50.00"));
    }
    await agreement.destroy();
    console.log("Verified portrait agreement, embedded THR brand, unnumbered headings and extended pricing.");
    await button("Present").click();
    const currentDeck = page.locator(".current-a360");
    await currentDeck.locator(".presentation-health-cover").waitFor();
    assert.equal(await currentDeck.locator("canvas").count(),0);
    assert.equal(await button("Recovery").count(),0);
    await button("Next").click();
    await currentDeck.getByText("Simple",{exact:true}).waitFor();
    await button("Agreement").click();
    assert.equal(await currentDeck.locator(".agreement-presentation-service").count(),3);
    assert.match(await currentDeck.innerText(),/\$425\.00/);
    assert.doesNotMatch(await currentDeck.innerText(),/\$50\.00/);
    await page.keyboard.press("ArrowLeft");
    await currentDeck.getByText("How we support your team").waitFor();
    const inDeck = await download(page, button("Download PDF"), "in-deck.pdf");
    assert.equal(inDeck.toString("ascii",0,5), "%PDF-");
    await button("Close").click();
    assert.deepEqual(errors, []);
    await button("+ Add line").click();
    const bdr = page.locator(".cp-line").last();
    await bdr.getByLabel("Service",{exact:true}).fill("Backup and disaster recovery");
    await bdr.getByLabel("Description").fill("Managed BDR device");
    await bdr.getByLabel("Extended price ($)",{exact:true}).fill("100");
    await page.getByLabel(/I verified the client/).check();
    const protectedPlan = await download(page, button("Download PDF"), "bdr.pdf");
    const protectedPdf = await renderer.getDocument({data:new Uint8Array(protectedPlan),isEvalSupported:false}).promise;
    const guide = (await (await protectedPdf.getPage(2)).getTextContent()).items.map(item=>item.str).join(" ").replace(/\s+/g," ");
    assert.match(guide,/standby server/i);
    assert.match(guide,/30 minutes/);
    assert.match(guide,/less than an hour/);
    await protectedPdf.destroy();
    await button("Present").click();
    await button("Recovery").click();
    await currentDeck.getByText(/30 minutes/).waitFor();
    await page.setViewportSize({width:390,height:844});
    for(const section of ["Overview","Your plan","Services","Recovery","Agreement"]) {
      await button(section).click();
      assert.ok(await currentDeck.locator(".presentation-stage").evaluate(el=>el.scrollWidth<=el.clientWidth+2),section);
    }
    await page.keyboard.press("Escape");
    await button("Present").waitFor();
    console.log("Verified conditional BDR standby and recovery target.");
    console.log("Verified local agreement OCR, quantity multiplication, credit, verification, PDF and slides.");
    console.log("Verified standalone, reopened worksheet, mobile width, optional THR navigation, PDF preview, and all three PDF downloads.");
  } catch (error) {
    await page.screenshot({ path: path.join(output, "failure.png") });
    console.error("Last route", page.url(), "Visible headings", await page.locator("h1,h2,h3,.multi-error,.location-row").allTextContents(), "Runtime errors", errors);
    throw error;
  } finally { await browser.close(); }
}

verify().catch((error) => { console.error(error); process.exitCode = 1; });
