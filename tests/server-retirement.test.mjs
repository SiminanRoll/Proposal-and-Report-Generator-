import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { transpileTestModule } from "./test-transpile-helper.mjs";

const { module: model, file } = await transpileTestModule("../src/lib/server-retirement/review.ts", import.meta.url, { returnFile: true });
const pdf = await transpileTestModule("../src/lib/server-retirement/pdf.ts", import.meta.url, {
  replacements: { '"./review"': JSON.stringify(pathToFileURL(file).href) },
});
const project = { type: "client-report", client: { name: "Example Office" } };
const footer = () => "<footer>Example Office</footer>";

test("legacy and unchecked THRs omit the entire discussion; standalone always includes it", () => {
  for (const value of [undefined, false, "true"]) {
    assert.equal(pdf.serverRetirementPdfPages({ ...project, includeServerRetirement: value }, footer), "");
  }
  for (const type of ["prospect-proposal", "legacy-modernization"]) {
    assert.equal(pdf.serverRetirementPdfPages({ ...project, type, includeServerRetirement: true }, footer), "");
  }
  assert.equal(model.includeServerRetirement({ ...project, includeServerRetirement: true, newOwnership: { enabled: true } }), false);
  const standalone = pdf.serverRetirementPdfPages({ ...project, type: "server-retirement" }, footer);
  const integrated = pdf.serverRetirementPdfPages({ ...project, includeServerRetirement: true }, footer);
  assert.equal(integrated, "");
  assert.match(standalone, /Internal · Systems Engineering/);
  assert.doesNotMatch(standalone, /Where would|Not recorded|Worksheet details/);
  assert.equal((standalone.match(/data-pdf-page="true"/g) || []).length, 1);
  for (const item of model.WORKLOADS) assert.ok(standalone.includes(item.label));
});

test("unknown answers, a cloud preference, or a saved incomplete destination cannot establish retirement readiness", () => {
  const review = model.retirementReview({ ...project, serverRetirement: {
    direction: "cloud", identity: "invalid", acknowledgement: "invalid", costsReviewed: "true",
    workloads: { accounting: { status: "confirmed", destination: " " }, printers: { status: "invalid" }, recovery: {status: "planned", destination: ""} },
  } });
  const result = model.retirementSummary(review);
  assert.equal(review.identity, "undecided");
  assert.equal(review.acknowledgement, "needed");
  assert.equal(result.open.length, model.WORKLOADS.length);
  assert.equal(result.accounted, 0);
  assert.equal(review.costsReviewed, false);
  assert.equal(result.ready, false);
  assert.match(result.headline, /Technology Consultant/);
  review.workloads.printers = { status: "local", current: "Server print queue", destination: "" };
  assert.deepEqual(model.retirementSummary(review).local.map((item) => item.id), ["printers"]);
  assert.match(pdf.serverRetirementPdfPages({ ...project, type: "server-retirement", serverRetirement: review }, footer), /Still needs the onsite server/);
});

test("identity, decline acknowledgement, and client preference remain distinct after review", () => {
  const review = model.retirementReview(project);
  for (const item of model.WORKLOADS) review.workloads[item.id] = { status: "unused", current: "", destination: "" };
  assert.ok(model.retirementSummary(review).pending.some((item) => item.includes("sign-in")));
  review.identity = "domain";
  assert.match(model.retirementHandoff("Example", review), /Staff access: Local Active Directory/);
  review.identity = "workgroup";
  assert.match(model.retirementHandoff("Example", review), /Signature needed/);
  review.acknowledgement = "signed";
  review.direction = "onsite";
  assert.match(model.retirementSummary(review).followUp, /replacement costs/);
  const html = pdf.engineeringBriefPages({ ...project, includeServerRetirement: true, serverRetirement: review }, footer);
  assert.match(html, /Signed form confirmed/);
  assert.doesNotMatch(html, /Advantage 360/);
  review.identity = "entra";
  const entra = pdf.serverRetirementPdfPages({ ...project, type: "server-retirement", serverRetirement: review }, footer);
  assert.match(entra, /Microsoft Entra ID/);
  assert.doesNotMatch(entra, /Signed form confirmed/);
});

test("only an informed request for planning with a plan for every area is ready for Engineering", () => {
  const review = model.retirementReview(project);
  Object.assign(review, { direction: "proceed", identity: "entra", costNotes: "$300 setup and $20 per month", costsReviewed: true,
    engineeringNotes: "Verify read-only access to the old records.", licensing: "Two named users" });
  for (const item of model.WORKLOADS) review.workloads[item.id] = { status: "unused", current: "", destination: "" };
  review.workloads["practice-management"] = { status: "planned", current: "Local software", destination: "Cloud edition plus a read-only archive" };
  review.workloads.printers = { status: "local", current: "Server queue", destination: "Keep the print server" };
  const ready = model.retirementSummary(review);
  assert.equal(ready.ready, true);
  assert.equal(ready.planned.length, 1);
  assert.deepEqual(ready.pending, []);
  for (const direction of ["undecided", "cloud", "onsite", "later"]) {
    assert.equal(model.retirementSummary({ ...review, direction }).ready, false);
  }
  for (const change of [{ costsReviewed: false }, { costNotes: " " }, { identity: "undecided" }, { workloads: {} }]) {
    const pending = model.retirementSummary({ ...review, ...change });
    assert.equal(pending.ready, false);
    assert.ok(pending.pending.length > 0);
    assert.match(pending.followUp, /Technology Consultant/);
  }
  const notes = model.retirementHandoff("Example Office", review);
  for (const expected of ["Example Office", ready.headline, "Proposed, needs verification", "Keep the print server", "Two named users", review.costNotes, review.engineeringNotes, "Follow-up owner: Technology Consultant"]) assert.ok(notes.includes(expected));
  const html = pdf.serverRetirementPdfPages({ ...project, type: "server-retirement", serverRetirement: review }, footer);
  for (const expected of [model.CLIENT_NEXT_STEPS.proceed.label, review.engineeringNotes, "Still needs the onsite server", "Needs confirmation", "Keep the print server"]) assert.ok(html.includes(expected));
  assert.ok(!html.includes(model.CLIENT_NEXT_STEPS.proceed.detail));
  assert.doesNotMatch(html, /areas reviewed|Before handoff|Ready for Engineering review/);
});

test("worksheet and PDF preserve client-entered answers across opt-out and a JSON round trip", () => {
  const review = model.retirementReview(project);
  review.workloads["imaging-3d"] = { current: "Local <scanner>", destination: "Vendor A & B", status: "confirmed" };
  Object.assign(review, { identity: "entra", licensing: "$25/user/month, quoted", direction: "cloud", owner: "Office manager", timing: "Next Tuesday", nextStep: "Confirm the scanner's licensing key", costNotes: "A & B", costsReviewed: true, engineeringNotes: "Verify <archive>" });
  const off = JSON.parse(JSON.stringify({ ...project, serverRetirement: review, includeServerRetirement: false }));
  assert.equal(pdf.serverRetirementPdfPages(off, footer), "");
  assert.deepEqual(model.retirementReview(off), review);
  const html = pdf.serverRetirementPdfPages({ ...off, includeServerRetirement: true }, footer);
  for (const value of ["Plan to retire server", "Office manager", "Next Tuesday", "A &amp; B"]) assert.ok(html.includes(value));
  const internal = pdf.engineeringBriefPages({ ...off, includeServerRetirement: true }, footer);
  for (const value of ["Local &lt;scanner&gt;", "Vendor A &amp; B", "$25/user/month, quoted", "Confirmed destinations", "Verify &lt;archive&gt;"]) assert.ok(internal.includes(value));
  assert.doesNotMatch(html, /Vendor A|Systems Engineering|licensing, quoted/);
  assert.doesNotMatch(html, /<scanner>|archive|Questions for Engineering/i);
  assert.ok(model.retirementHandoff("Example", review).includes("Verify <archive>"));
});

test("a new possible home needs verification even when the previous destination was confirmed", () => {
  const saved = { current: "Office host", destination: "Approved viewer", status: "confirmed" };
  assert.deepEqual(model.reviseWorkload(saved, { destination: "Cloud viewer" }), { current: "Office host", destination: "Cloud viewer", status: "planned" });
  assert.equal(model.reviseWorkload(saved, { destination: saved.destination }).status, "confirmed");
  assert.equal(model.reviseWorkload(saved, { destination: "  " }).status, "open");
  const unused = model.reviseWorkload(saved, { status: "unused" });
  assert.equal(unused.destination, saved.destination);
  const html = pdf.serverRetirementPdfPages({ ...project, type: "server-retirement", serverRetirement: { workloads: { "imaging-2d": unused } } }, footer);
  assert.doesNotMatch(html, /2D imaging|We don’t use this/);
  assert.ok(!html.includes(saved.destination));
  const notes = model.retirementHandoff("Example", model.retirementReview({ ...project, serverRetirement: { workloads: { "imaging-2d": unused } } }));
  assert.ok(notes.includes("2D imaging | Not in use"));
  assert.ok(!notes.includes(saved.destination));
});

test("engineering can distinguish cloud, onsite, proposed and unknown answers without placeholder prompts", () => {
  const workloads = {
    accounting: { status: "confirmed", destination: "Online accounting" },
    recovery: { status: "planned", current: "Backup server", destination: "Cloud backup" },
    printers: { status: "local", current: "Print server" },
    documents: { status: "open", current: "PC files", destination: "Stale guess" },
  };
  const html = pdf.engineeringBriefPages({ ...project, type: "server-retirement", serverRetirement: { workloads } }, footer);
  assert.match(html, /data-kind="cloud"[^]*?Accounting<\/dt><dd>Online accounting/);
  assert.match(html, /data-kind="onsite"[^]*?Printers<\/dt><dd>Print server/);
  assert.match(html, /data-kind="verify"[^]*?Backup server → Cloud backup/);
  assert.match(html, /Currently PC files\. Destination unknown/);
  assert.doesNotMatch(html, /Stale guess|Where should|Where would|Not recorded|What would you like/);
});

test("portable backup schema recognizes the standalone type and all worksheet choices", () => {
  const schema = JSON.parse(fs.readFileSync(new URL("../schemas/project.schema.json", import.meta.url)));
  assert.ok(schema.properties.type.enum.includes("server-retirement"));
  const fields = schema.properties.serverRetirement.properties;
  assert.deepEqual(fields.workloads.propertyNames.enum, model.WORKLOADS.map((item) => item.id));
  assert.deepEqual(fields.workloads.additionalProperties.properties.status.enum, Object.keys(model.WORKLOAD_STATUS));
  assert.deepEqual(fields.identity.enum, Object.keys(model.IDENTITY_PATHS));
  assert.deepEqual(fields.direction.enum, Object.keys(model.CLIENT_DIRECTIONS));
  assert.equal(fields.costsReviewed.type, "boolean");
  assert.equal(fields.costNotes.type, "string");
  assert.equal(fields.engineeringNotes.type, "string");
});
