import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import mammoth from "mammoth";
import JSZip from "jszip";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
function compile(path, deps = {}) {
  const js = ts.transpileModule(read(path), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  new Function("module", "exports", "require", js)(module, module.exports, (name) => {
    if (name in deps) return deps[name];
    throw Error("Unexpected import: " + name);
  });
  return module.exports;
}
const parser = compile("src/lib/intelligence/browser/far-evidence.ts");
const review = compile("src/lib/far/far-review.ts");
const priorities = compile("src/lib/far/far-priorities.ts", { "./far-review": review });

// Synthetic report uses the same Word XML shape (title, w:br, body in one
// table-cell paragraph) as the reported defect. No customer content is stored.
const headings = [
  "1. GREEN — Document sharing was restored",
  "2. AMBER — The retention concern is now the support experience and stability",
  "3. RED — Restore access to the accounting application",
];
const descriptions = [
  "The team corrected the configuration and confirmed normal operation. Continue monitoring. " + "Additional technical detail stays internal. ".repeat(9),
  "Follow up on the recent service experience and confirm stability during normal use. " + "The source includes supporting context. ".repeat(8),
  "Access remains unresolved and requires a documented next step. " + "Internal troubleshooting evidence is retained. ".repeat(7),
];
const expected = [
  "Document sharing was restored",
  "Review support experience and stability",
  "Restore access to the accounting application",
];
function xmlText(value) { return value.replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
async function makeDocx() {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file("_rels/.rels", '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  const paragraph = (text) => '<w:p><w:r><w:t>' + xmlText(text) + '</w:t></w:r></w:p>';
  const tables = headings.map((title, i) => '<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="8000"/></w:tblGrid><w:tr><w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>' + xmlText(title) + '</w:t><w:br/></w:r><w:r><w:t>' + xmlText(descriptions[i]) + '</w:t></w:r></w:p></w:tc></w:tr></w:tbl>').join("");
  zip.file("word/document.xml", '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + paragraph("FULL ACCOUNT REVIEW") + paragraph("Status Legend") + paragraph("GREEN") + paragraph("Fix applied") + paragraph("Top Three Things") + tables + paragraph("Executive Snapshot") + paragraph("INTERNAL ONLY: next section must not enter priority evidence") + '</w:body></w:document>');
  return zip.generateAsync({ type: "nodebuffer" });
}

test("real Mammoth DOCX extraction preserves inline breaks lost by the raw-text API", async () => {
  const buffer = await makeDocx();
  const raw = await mammoth.extractRawText({ buffer });
  assert.ok(raw.value.includes(headings[0] + descriptions[0]), "reproduce the dropped Word break");
  const structured = await parser.extractFarWordText((options) => mammoth.convertToHtml({ buffer }, options));
  assert.ok(structured.includes(headings[0] + "\n" + descriptions[0]));
  const found = parser.extractFarCandidates(structured).filter((item) => item.id.startsWith("far_top_"));
  assert.deepEqual(found.map((item) => item.suggestion), expected);
  assert.deepEqual(found.map((item) => item.sourceStatus), ["GREEN", "AMBER", "RED"]);
  assert.deepEqual(found.map((item) => item.suggestedPriorityStatus), ["resolved", "verify", "plan"]);
  assert.match(found[0].suggestedResolutionNote, /corrected the configuration and confirmed normal operation/);
  assert.equal(found[0].suggestedNextAction, "Continue monitoring to confirm stability.");
  assert.ok(found.every((item) => !item.evidence.includes("INTERNAL ONLY: next section")));
  assert.ok(found.every((item) => item.evidence.includes("internal") || item.evidence.includes("Internal") || item.evidence.includes("supporting context")));
  assert.ok(found.every((item) => review.safeFarClientText(item.suggestion)));
});

test("explicit priorities remain source-bound and unapproved until review; resolution is retained", () => {
  const text = ["Top 3 Priorities", ...headings.flatMap((title, i) => [title, descriptions[i]]), "Executive Snapshot"].join("\n");
  const found = parser.extractFarCandidates(text);
  const project = {
    type: "client-report",
    sources: [{ kind: "far-brief", files: [{ id: "source", status: "processed", analysis: { sourceType: "far-brief", facts: [{ key: "far.candidates", value: found.map((item) => JSON.stringify(item)) }] } }] }],
    farReview: { items: [] },
    intelligence: { facts: [] },
  };
  const drafts = review.farCandidates(project).map(review.farCandidateReviewItem);
  assert.equal(drafts.length, 3);
  assert.ok(drafts.every((row) => !row.approved));
  assert.deepEqual(priorities.farTopPriorities(project), []);
  const approved = review.applyFarGenerationReview(project, drafts);
  const top = priorities.farTopPriorities(approved);
  assert.deepEqual(top.map((row) => row.clientText), expected);
  assert.deepEqual(top.map((row) => row.priorityStatus), ["resolved", "verify", "plan"]);
  assert.match(priorities.priorityActionSummary(top[0]), /corrected the configuration and confirmed normal operation/);
  assert.equal(top[0].priorityNextAction, "Continue monitoring to confirm stability.");
  assert.deepEqual(priorities.farTopPriorities({ ...approved, sources: [] }), []);
  assert.deepEqual(priorities.farTopPriorities(review.applyFarGenerationReview(approved, [], true)), []);
});

test("alternate priority forms and lengthy titles do not disappear", () => {
  const found = parser.extractFarCandidates(["Top Concerns", "GREEN: File service restored", "Monitoring remains appropriate.", "YELLOW — Review backup verification", "Confirm recovery readiness.", "RED: Restore access to the shared application " + "and review related configuration ".repeat(10), "Executive Summary", "Do not include this."].join("\n"));
  assert.equal(found.length, 3);
  assert.deepEqual(found.map((item) => item.sourceStatus), ["GREEN", "AMBER", "RED"]);
  assert.ok(found[2].suggestion.length <= 165);
  assert.match(found[2].suggestion, /^Restore access/);
  assert.ok(found.every((item) => !item.evidence.includes("Do not include this")));
});

test("browser upload and stale analysis refresh use the structured extraction and preserve the review gate", () => {
  const analyzer = read("src/lib/intelligence/browser/analyze-file.ts");
  const workspace = read("src/components/project-workspace.tsx");
  const modal = read("src/components/far-generation-review-dialog.tsx");
  assert.match(analyzer, /extractFarWordText\(\(options\) => mammoth\.convertToHtml/);
  assert.match(analyzer, /key: "far\.parserVersion"[^}]*value: FAR_PARSER_VERSION/);
  assert.match(workspace, /parserVersion === FAR_PARSER_VERSION && farCandidates\(currentProject\)\.length > 0/);
  assert.match(workspace, /getLocalSourceFile\(far\.id\)/);
  assert.match(modal, /farReviewEntry\(project, candidate\.recordId\) \?\? farCandidateReviewItem\(candidate\)/);
  assert.match(modal, /item\.id\.includes\(":far_top_"\) \|\| safeFarClientText\(item\.clientText\)/);
  assert.match(modal, /hasUnsafeSelection/);
});
