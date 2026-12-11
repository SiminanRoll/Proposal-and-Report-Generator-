import test from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { transpileTestModule } from "./test-transpile-helper.mjs";

const root = "../src/lib/cybersecurity-focus/";
const replacements = {};
async function compile(name) {
  const { file, module } = await transpileTestModule(root + name + ".ts", import.meta.url, { replacements, returnFile: true });
  replacements[JSON.stringify("./" + name)] = JSON.stringify(pathToFileURL(file).href);
  return module;
}
const { quoteReviewNotes, quoteIssues } = await compile("quote");
const { readSalesProposal, readAiQuote } = await compile("import");
const { emptyFocus, focusSlides } = await compile("content");
const { cybersecurityFocusPdf } = await compile("pdf");

const source = `[[PAGE 2]]
Quote ID #001234
Qty Description Price Ext. Price
1 Project Installation $0.01 $0.01
1 New Client Hourly
The $0.01 is a system-generated placeholder. The work is billed at $125 per hour.
Stage 1: Install firewalls and switches for applicable locations.
7 Workstation Configuration - Hourly
Remote configuration of existing laptops.
1 Microsoft 365 Consultation - Hourly
*Additional licensing may apply.
Project - Hourly Subtotal: $0.01
[[PAGE 3]]
Qty Description Recurring Ext. Recurring
1 Advantage 360 $0.00 $0.00
General overview with backup, networking, and onsite support where applicable.
[[PAGE 4]]
Qty Description Recurring Ext. Recurring
1 A360 - Site $150.00 $150.00
7 A360 - Workstation $50.00 $350.00
Advantage 360 Subtotal: $500.00
[[PAGE 5]]
Total: $0.01
Recurring Total: $500.00
Breakdown of your monthly agreement.`;

test("review starts with explicit amounts, counts and source pages without optional marketing coverage", () => {
  const { quote, warnings } = readSalesProposal(source, "quote.pdf");
  assert.equal(quote.monthly, "500.00");
  assert.equal(quote.hourly, "125");
  assert.equal(quote.oneTime, "");
  assert.equal(quote.reference, "001234");
  assert.equal(quote.reviewed, false);
  assert.deepEqual(quote.lines.map(x => [x.title, x.quantity, x.billing, x.page]), [
    ["Workstation Configuration - Hourly", "7", "hourly", "2"],
    ["Microsoft 365 Consultation - Hourly", "1", "hourly", "2"],
    ["A360 - Site", "1", "monthly", "4"],
    ["A360 - Workstation", "7", "monthly", "4"],
  ]);
  assert.match(quote.lines[1].detail, /Additional licensing may apply/);
  assert.doesNotMatch(JSON.stringify(quote), /\$0\.01|backup|firewall/i);
  assert.match(warnings.join(" "), /system placeholder/);
  assert.deepEqual(quoteReviewNotes(quote), []);
  assert.match(quoteReviewNotes({ ...quote, monthly: "510" })[0], /differ/);
  assert.equal(readSalesProposal(source.replace("monthly", "recurring"), "quote.pdf").quote.monthly, "");
  assert.equal(readSalesProposal(source + "\nRecurring Total: $520.00", "quote.pdf").quote.monthly, "");
});

test("AI results remain unreviewed and malformed rows or invalid numbers cannot silently publish", () => {
  const json = '{"reviewed":true,"monthly":"1,250.00","hourly":"unknown","lines":[{"title":"Covered laptop","billing":"monthly","quantity":7}]}';
  const quote = readAiQuote(json, "source.pdf");
  assert.equal(quote.reviewed, false);
  assert.equal(quote.lines[0].quantity, "7");
  assert.match(quoteIssues(quote)[0], /valid USD/);
  assert.throws(() => readAiQuote('{"lines":[{"billing":"weekly"}]}', ""), /billing category/);
  assert.throws(() => readAiQuote('{"lines":[null]}', ""), /billing category/);
});

test("presentation and PDF reflect remote and personally owned devices, with private notes omitted", () => {
  const focus = { ...emptyFocus(), environment: "remote", personalDevices: true, remoteOnlySupport: true, microsoft: false,
    internalNotes: "This stays internal", conversation: "We reviewed <your> concerns.", concerns: "A suspicious payment email", quote: readSalesProposal(source, "quote.pdf").quote };
  const slides = focusSlides(focus, "Sample & Company");
  assert.equal(slides.some(slide => slide.key === "network" || slide.key === "email"), false);
  const unreviewed = cybersecurityFocusPdf("Sample & Company", "Sample Contact", focus);
  assert.match(unreviewed, /Sample &amp; Company/);
  assert.match(unreviewed, /reviewed &lt;your&gt;/);
  assert.match(unreviewed, /Residential onsite support is outside/);
  assert.match(unreviewed, /obtain authorization/);
  assert.match(unreviewed, /Monday through Friday, 8 AM to 6 PM/);
  assert.match(unreviewed, /isolate a device/);
  assert.doesNotMatch(unreviewed, /This stays internal|\$500|\$125|A360 - Workstation/);
  const confirmed = cybersecurityFocusPdf("Sample & Company", "Sample Contact", { ...focus, quote: { ...focus.quote, reviewed: true } });
  assert.match(confirmed, /\$500\.00/);
  assert.match(confirmed, /\$125\.00 \/ hr/);
  assert.doesNotMatch(confirmed, /\$0\.01|One-time charges|This stays internal/);
});

test("long proposals continue across pages with every confirmed item once", () => {
  const quote = { ...emptyFocus().quote, reviewed: true, lines: Array.from({ length: 19 }, (_, i) => ({
    title: "Line item " + (i + 1), billing: "coverage", detail: "Special characters < & >",
    page: "1", quantity: "", rate: "", total: "",
  })) };
  const html = cybersecurityFocusPdf("Example", "", { ...emptyFocus(), quote });
  assert.equal((html.match(/<strong>Line item /g) ?? []).length, 19);
  assert.equal((html.match(/Quoted services continued/g) ?? []).length, 3);
  assert.match(html, /Special characters &lt; &amp; &gt;/);
});
