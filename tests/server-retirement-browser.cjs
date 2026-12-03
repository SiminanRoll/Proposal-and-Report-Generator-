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

async function checkWorksheetLayout(page, filename, expectedColumns = 1) {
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
    const contrast = (element, sampleX) => {
      const rect = element.getBoundingClientRect();
      const y = Math.floor(rect.top + rect.height / 2);
      const background = luminance(Array.from(ctx.getImageData(Math.floor(sampleX), y, 1, 1).data));
      const foreground = luminance(getComputedStyle(element).color.match(/[\d.]+/g).map(Number));
      return (Math.max(background, foreground) + .05) / (Math.min(background, foreground) + .05);
    };
    const heading = node.querySelector("header");
    const headerX = heading.getBoundingClientRect().left - 4;
    const cards = [...node.querySelectorAll('[role="group"]')];
    const boxes = cards.map((card) => card.getBoundingClientRect());
    const first = boxes[0];
    const columns = Math.abs(first.top - boxes[1].top) < 2 ? 2 : 1;
    const stageBox = node.getBoundingClientRect();
    return {
      contrast: [...heading.querySelectorAll(":scope > span, h2, p")].map((el) => contrast(el, headerX))
        .concat(contrast(cards[0].querySelector("h3"), first.x + 7)),
      cards: cards.map((card) => {
        const box = card.getBoundingClientRect();
        const title = card.querySelector("h3").getBoundingClientRect();
        const prompt = card.querySelector("p").getBoundingClientRect();
        const fields = card.querySelector("label").getBoundingClientRect();
        return [title.top - box.top, title.left - box.left, prompt.top - title.bottom, fields.top - prompt.bottom];
      }),
      columns,
      rowGap: boxes[columns].top - first.bottom,
      columnGap: columns === 2 ? boxes[1].left - first.right : null,
      entireWorksheetVisible: boxes.every((box) => box.top >= stageBox.top && box.bottom <= stageBox.bottom + 1),
      fits: node.scrollWidth <= node.clientWidth + 2 && document.documentElement.scrollWidth <= innerWidth + 2,
    };
  }, shot.toString("base64"));
  assert.equal(metrics.cards.length, 4);
  assert.ok(metrics.contrast.every((ratio) => ratio >= 4.5), `worksheet contrast: ${metrics.contrast}`);
  assert.ok(metrics.cards.every(([top, left, promptGap, fieldGap]) => top >= 12 && left >= 12 && promptGap >= 3 && fieldGap >= 8), `worksheet spacing: ${metrics.cards}`);
  assert.equal(metrics.columns, expectedColumns);
  assert.ok(metrics.rowGap >= 12);
  if (expectedColumns === 2) {
    assert.ok(metrics.columnGap >= 12);
    assert.ok(metrics.entireWorksheetVisible, "all four cards fit above the presentation footer");
  }
  assert.ok(metrics.fits, "worksheet fits viewport width");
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
    await nav.getByRole("button", { name: "Compare options" }).click();
    await page.screenshot({ path: path.join(output, "server-options.png") });
    await page.keyboard.press("ArrowRight");
    await pageHeading(page, "Where will your applications run?");
    const imaging = page.getByRole("group", { name: "3D imaging", exact: true });
    await checkWorksheetLayout(page, "desktop-worksheet.png");
    await page.setViewportSize({ width: 1280, height: 720 });
    await checkWorksheetLayout(page, "laptop-worksheet.png", 2);
    const practice = page.getByRole("group", { name: "Practice management", exact: true });
    await practice.getByLabel("After the change").fill("Cloud service plus a read-only archive");
    await practice.getByLabel("After the change").press("Tab");
    await practice.getByLabel("Review status").selectOption("planned");
    await imaging.getByLabel("Today").fill("Local scanner workstation");
    await imaging.getByLabel("After the change").fill("Vendor-supported imaging host");
    await imaging.getByLabel("After the change").press("Tab");
    await imaging.getByLabel("Review status").selectOption("confirmed");
    await nav.getByRole("button", { name: "Staff access" }).click();
    await page.getByRole("radio", { name: /Workgroup/ }).check();
    await page.getByLabel("Acknowledgement form").selectOption("requested");
    await nav.getByRole("button", { name: "Next step" }).click();
    await page.getByLabel("Client preference").selectOption("cloud");
    await pageHeading(page, "Continue with your Technology Consultant");
    await page.getByLabel("Client preference").selectOption("proceed");
    await pageHeading(page, "Complete the discussion before Engineering review");
    await page.getByLabel("One-time and recurring costs discussed").fill("$500 setup and $60 per month");
    await page.getByLabel("Client understands the costs discussed").check();
    await page.getByLabel("Questions for Engineering").fill("Verify the historical records viewer with the vendor.");
    await page.getByLabel("Agreed next step").fill("Confirm the licensing key with the imaging vendor");
    await page.getByLabel("Follow-up owner").fill("Office manager");
    await page.getByLabel("Timing", { exact: true }).fill("Next Tuesday");
    await page.getByLabel("Timing", { exact: true }).press("Tab");
    await nav.getByRole("button", { name: "Applications", exact: true }).click();
    for (const name of ["2D imaging", "Accounting"]) {
      await page.getByRole("group", { name, exact: true }).getByLabel("Review status").selectOption("unused");
    }
    await nav.getByRole("button", { name: "Office resources", exact: true }).click();
    await checkWorksheetLayout(page, "laptop-resources.png", 2);
    for (const select of await page.getByLabel("Review status").all()) await select.selectOption("unused");
    await nav.getByRole("button", { name: "Next step" }).click();
    await pageHeading(page, "Ready for Engineering review");
    await page.getByLabel("One-time and recurring costs discussed").fill("$600 setup and $60 per month");
    await page.getByLabel("One-time and recurring costs discussed").press("Tab");
    assert.equal(await page.getByLabel("Client understands the costs discussed").isChecked(), false);
    await pageHeading(page, "Complete the discussion before Engineering review");
    await page.getByLabel("Client understands the costs discussed").check();
    await pageHeading(page, "Ready for Engineering review");
    await page.getByText("Engineering handoff notes", { exact: true }).click();
    const handoff = await page.getByLabel("Notes from this discussion").inputValue();
    for (const text of ["Example Office", "Cloud service plus a read-only archive", "$600 setup and $60 per month", "Verify the historical records viewer", "Form requested", "Next Tuesday"]) assert.ok(handoff.includes(text));
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin });
    await page.getByRole("button", { name: "Copy notes" }).click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), handoff);
    await page.getByText("Engineering handoff notes", { exact: true }).click();
    await page.locator(".presentation-stage").evaluate((node) => { node.scrollTop = 0; });
    await page.screenshot({ path: path.join(output, "engineering-review.png"), animations: "disabled" });
    const standalone = await download(page, page.getByRole("button", { name: "Download PDF" }), "server-retirement.pdf");
    assert.ok(standalone.toString("ascii", 0, 5) === "%PDF-");
    assert.equal((standalone.toString("latin1").match(/\/Type \/Page\b/g) || []).length, 5);
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("link", { name: /Example Office/ }).click();
    await pageHeading(page, "What still runs on your server?");
    assert.equal(page.url(), standaloneUrl);
    await nav.getByRole("button", { name: "Applications", exact: true }).click();
    assert.equal(await imaging.getByLabel("Review status").inputValue(), "confirmed");
    assert.equal(await imaging.getByLabel("After the change").inputValue(), "Vendor-supported imaging host");
    await page.setViewportSize({ width: 390, height: 844 });
    await checkWorksheetLayout(page, "mobile-worksheet.png");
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
    delete thr.serverRetirement;
    await page.evaluate(([key, records]) => localStorage.setItem(key, JSON.stringify(records)), [storageKey, [project, thr]]);
    const reviewUrl = origin + "/project/?id=synthetic-thr";
    await page.goto(reviewUrl);
    const toggle = page.getByLabel("Include server retirement discussion");
    await toggle.waitFor();
    assert.equal(await toggle.isChecked(), false);
    await toggle.check();
    await page.getByRole("button", { name: "Open server worksheet" }).click();
    await pageHeading(page, "Where will your applications run?");
    assert.equal(await imaging.getByLabel("After the change").inputValue(), "");
    await imaging.getByLabel("Today").fill("Example on-premises host");
    await imaging.getByLabel("Review status").selectOption("local");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Present", exact: true }).click();
    await nav.getByRole("button", { name: "Server retirement", exact: true }).click();
    await pageHeading(page, "What still runs on your server?");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await pageHeading(page, "Keep a server or move to the cloud?");
    await page.getByRole("button", { name: "Close", exact: true }).click();
    const included = await download(page, page.getByRole("button", { name: "Download PDF", exact: true }), "thr-with-retirement.pdf");
    const pageCount = (pdf) => (pdf.toString("latin1").match(/\/Type \/Page\b/g) || []).length;
    await page.goto(origin + "/project/pdf-editor/?id=synthetic-thr");
    const preview = page.frameLocator("iframe.pdf-editor-frame");
    await preview.getByRole("heading", { name: "Application worksheet" }).waitFor({ state: "attached" });
    assert.equal(await preview.locator(".sr-pdf").count(), 5);
    assert.ok((await preview.locator(".sr-pdf").allTextContents()).join(" ").includes("Example on-premises host"));
    assert.ok((await preview.locator(".sr-pdf").allTextContents()).join(" ").includes("Server still required"));
    const closing = preview.locator(".sr-pdf").last();
    assert.ok((await closing.textContent()).includes("Continue with your Technology Consultant"));
    assert.ok((await closing.textContent()).includes("Questions for Engineering"));
    assert.ok(!(await closing.textContent()).includes("Ready for Engineering review"));
    await preview.locator(".sr-pdf").nth(1).screenshot({ path: path.join(output, "thr-pdf-worksheet.png") });
    await page.goto(reviewUrl);
    await toggle.uncheck();
    await page.reload();
    assert.equal(await toggle.isChecked(), false);
    await page.getByRole("button", { name: "Present", exact: true }).click();
    await nav.waitFor();
    assert.equal(await nav.getByRole("button", { name: "Server retirement", exact: true }).count(), 0);
    await page.getByRole("button", { name: "Close", exact: true }).click();
    const excluded = await download(page, page.getByRole("button", { name: "Download PDF", exact: true }), "thr-without-retirement.pdf");
    assert.equal(pageCount(included) - pageCount(excluded), 5);
    await toggle.check();
    await page.getByRole("button", { name: "Open server worksheet" }).click();
    assert.equal(await imaging.getByLabel("Review status").inputValue(), "local");
    assert.equal(await imaging.getByLabel("Today").inputValue(), "Example on-premises host");
    assert.deepEqual(errors, []);
    console.log("Verified standalone, reopened worksheet, mobile width, optional THR navigation, PDF preview, and all three PDF downloads.");
  } catch (error) {
    await page.screenshot({ path: path.join(output, "failure.png") });
    console.error("Last route", page.url(), "Visible headings", await page.locator("h1,h2,h3").allTextContents(), "Runtime errors", errors);
    throw error;
  } finally { await browser.close(); }
}

verify().catch((error) => { console.error(error); process.exitCode = 1; });
