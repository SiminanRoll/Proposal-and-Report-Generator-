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
  assert.equal(standalone, integrated);
  assert.equal((standalone.match(/data-pdf-page="true"/g) || []).length, 5);
  for (const item of model.WORKLOADS) assert.ok(standalone.includes(item.label));
});

test("unknown answers, a cloud preference, or a saved incomplete destination cannot establish retirement readiness", () => {
  const review = model.retirementReview({ ...project, serverRetirement: {
    direction: "cloud", identity: "invalid", acknowledgement: "invalid",
    workloads: { accounting: { status: "confirmed", destination: " " }, printers: { status: "invalid" } },
  } });
  const result = model.retirementSummary(review);
  assert.equal(review.identity, "undecided");
  assert.equal(review.acknowledgement, "needed");
  assert.equal(result.open.length, model.WORKLOADS.length);
  assert.equal(result.accounted, 0);
  assert.match(result.headline, /Confirm the remaining dependencies/);
  review.workloads.printers = { status: "local", current: "Server print queue", destination: "" };
  assert.deepEqual(model.retirementSummary(review).local.map((item) => item.id), ["printers"]);
  assert.match(model.retirementSummary(review).headline, /onsite server is still needed/);
});

test("identity, decline acknowledgement, and client preference remain distinct after review", () => {
  const review = model.retirementReview(project);
  for (const item of model.WORKLOADS) review.workloads[item.id] = { status: "unused", current: "", destination: "" };
  assert.match(model.retirementSummary(review).headline, /how staff will sign in/);
  review.identity = "domain";
  assert.match(model.retirementSummary(review).headline, /domain controller/);
  review.identity = "workgroup";
  assert.match(model.retirementSummary(review).headline, /sign the centralized identity acknowledgement/);
  review.acknowledgement = "signed";
  review.direction = "onsite";
  assert.match(model.retirementSummary(review).headline, /next replacement/);
  const html = pdf.serverRetirementPdfPages({ ...project, includeServerRetirement: true, serverRetirement: review }, footer);
  assert.match(html, /Signed form confirmed/);
  assert.match(html, /Advantage 360/);
  review.identity = "entra";
  const entra = pdf.serverRetirementPdfPages({ ...project, type: "server-retirement", serverRetirement: review }, footer);
  assert.match(entra, /Schedule a consulting call/);
  assert.doesNotMatch(entra, /Signed form confirmed/);
});

test("worksheet and PDF preserve client-entered answers across opt-out and a JSON round trip", () => {
  const review = model.retirementReview(project);
  review.workloads["imaging-3d"] = { current: "Local <scanner>", destination: "Vendor A & B", status: "confirmed" };
  Object.assign(review, { identity: "entra", licensing: "$25/user/month, quoted", direction: "cloud", owner: "Office manager", timing: "Next Tuesday", nextStep: "Confirm the scanner's licensing key" });
  const off = JSON.parse(JSON.stringify({ ...project, serverRetirement: review, includeServerRetirement: false }));
  assert.equal(pdf.serverRetirementPdfPages(off, footer), "");
  assert.deepEqual(model.retirementReview(off), review);
  const html = pdf.serverRetirementPdfPages({ ...off, includeServerRetirement: true }, footer);
  for (const value of ["Local &lt;scanner&gt;", "Vendor A &amp; B", "Explore moving to the cloud", "Office manager", "Next Tuesday", "$25/user/month, quoted", "Destination confirmed"]) assert.ok(html.includes(value));
  assert.ok(!html.includes("<scanner>"));
});

test("portable backup schema recognizes the standalone type and all worksheet choices", () => {
  const schema = JSON.parse(fs.readFileSync(new URL("../schemas/project.schema.json", import.meta.url)));
  assert.ok(schema.properties.type.enum.includes("server-retirement"));
  const fields = schema.properties.serverRetirement.properties;
  assert.deepEqual(fields.workloads.propertyNames.enum, model.WORKLOADS.map((item) => item.id));
  assert.deepEqual(fields.workloads.additionalProperties.properties.status.enum, Object.keys(model.WORKLOAD_STATUS));
  assert.deepEqual(fields.identity.enum, Object.keys(model.IDENTITY_PATHS));
  assert.deepEqual(fields.direction.enum, Object.keys(model.CLIENT_DIRECTIONS));
});
