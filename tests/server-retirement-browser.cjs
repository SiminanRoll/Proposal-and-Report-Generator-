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

async function verify() {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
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
    await imaging.getByLabel("Today").fill("Local scanner workstation");
    await imaging.getByLabel("After the change").fill("Vendor-supported imaging host");
    await imaging.getByLabel("After the change").press("Tab");
    await imaging.getByLabel("Review status").selectOption("confirmed");
    await nav.getByRole("button", { name: "Staff access" }).click();
    await page.getByRole("radio", { name: /Workgroup/ }).check();
    await page.getByLabel("Acknowledgement form").selectOption("requested");
    await nav.getByRole("button", { name: "Next step" }).click();
    await page.getByLabel("Client preference").selectOption("cloud");
    await page.getByLabel("Agreed next step").fill("Confirm the licensing key with the imaging vendor");
    await page.getByLabel("Follow-up owner").fill("Office manager");
    await page.getByLabel("Timing", { exact: true }).fill("Next Tuesday");
    await page.getByLabel("Timing", { exact: true }).press("Tab");
    await pageHeading(page, "Confirm the remaining dependencies before planning retirement.");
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
    await page.screenshot({ path: path.join(output, "mobile-worksheet.png") });
    assert.ok(await page.evaluate(() => {
      const stage = document.querySelector(".presentation-stage");
      return stage.scrollWidth <= stage.clientWidth + 2 && document.documentElement.scrollWidth <= innerWidth + 2;
    }), "worksheet fits the mobile viewport");
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto(origin + "/generator/");
    const backup = JSON.parse((await download(page, page.getByRole("button", { name: "Export report backup" }), "synthetic-backup.json")).toString());
    const project = backup.projects.find((item) => item.type === "server-retirement");
    assert.equal(project.serverRetirement.acknowledgement, "requested");
    assert.equal(project.serverRetirement.timing, "Next Tuesday");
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
