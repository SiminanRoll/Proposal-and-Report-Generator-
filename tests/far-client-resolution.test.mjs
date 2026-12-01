import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
function compile(path, deps = {}) {
  const js = ts.transpileModule(read(path), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  new Function("module", "exports", "require", js)(module, module.exports, (name) => {
    if (name in deps) return deps[name];
    throw Error("Unexpected dependency: " + name);
  });
  return module.exports;
}
const parser = compile("src/lib/intelligence/browser/far-evidence.ts");
const review = compile("src/lib/far/far-review.ts");
const priorities = compile("src/lib/far/far-priorities.ts", { "./far-review": review });
const pdf = compile("src/lib/outcomes/far-review-report.ts", { "@/lib/far/far-review": review, "@/lib/far/far-priorities": priorities });

const report = [
  "Top Three Things",
  "1. GREEN — Shared document access restored",
  "A missing trailing slash in the document path field on SAMPLE-LAPTOP. He repaired folder ownership/permissions, added the missing slash, and restored the display settings. The office confirmed files were accessible and staff could open documents. Final stability monitoring remains appropriate.",
  "2. AMBER — Validate the remaining email issue",
  "The proposed fix was not verified.",
  "3. GREEN — Application access restored",
  "The team planned to repair the configuration. Monitoring remains appropriate.",
  "Executive Snapshot",
].join("\n");
const candidates = parser.extractFarCandidates(report);
const project = {
  type: "client-report",
  sources: [{ kind: "far-brief", files: [{ id: "source", status: "processed", analysis: { sourceType: "far-brief", facts: [{ key: "far.candidates", value: candidates.map(JSON.stringify) }] } }] }],
  farReview: { items: [] }, intelligence: { facts: [] },
};

test("corrective actions and observed outcomes are extracted; unresolved and unspecified findings never invent a fix", () => {
  const [resolved, unresolved, unspecified] = candidates;
  assert.match(resolved.suggestedResolutionNote, /Our team repaired folder ownership and permissions/);
  assert.match(resolved.suggestedResolutionNote, /missing slash in the document path field/);
  assert.match(resolved.suggestedResolutionNote, /Your team confirmed files were accessible/);
  assert.doesNotMatch(resolved.suggestedResolutionNote, /SAMPLE-LAPTOP|FAR|monitoring/);
  assert.equal(resolved.suggestedNextAction, "Continue monitoring to confirm stability.");
  assert.equal(unresolved.suggestedPriorityStatus, "verify");
  assert.equal(unresolved.suggestedResolutionNote, undefined);
  assert.equal(unspecified.suggestedResolutionNote, undefined);
});

test("refresh replaces only the obsolete generated note, retains edits and publishes actual client wording", () => {
  const drafts = review.farCandidates(project).map(review.farCandidateReviewItem);
  const approved = review.applyFarGenerationReview(project, drafts);
  const first = approved.farReview.items[0];
  const stale = review.updateFarReviewItem(approved, { ...first, priorityResolutionNote: "The FAR reports a fix or working state; confirm continued stability.", priorityNextAction: undefined });
  const migrated = priorities.farTopPriorities(stale).find((row) => row.id === first.id);
  assert.match(migrated.priorityResolutionNote, /Our team repaired/);
  assert.equal(migrated.priorityNextAction, "Continue monitoring to confirm stability.");
  const edited = review.updateFarReviewItem(stale, { ...first, priorityResolutionNote: "We confirmed access with the office manager." });
  assert.equal(review.farReviewEntry(edited, first.id).priorityResolutionNote, "We confirmed access with the office manager.");
  const html = pdf.farPriorityActionPlanHtml(stale);
  assert.match(html, /What was fixed/);
  assert.match(html, /Our team repaired folder ownership and permissions/);
  assert.match(html, /Follow-up/);
  assert.match(html, /Continue monitoring to confirm stability/);
  assert.doesNotMatch(html, /FAR|THR score|SAMPLE-LAPTOP|Technical verification pending/);
});

test("presentation makes editable resolution full-width and removes internal scoring copy", () => {
  const ui = read("src/components/far-top-priorities-presentation.tsx");
  const css = read("src/components/far-top-priorities-presentation.module.css");
  assert.match(ui, /What was fixed/);
  assert.match(ui, /Follow-up \(if needed\)/);
  assert.match(ui, /maxLength=\{420\}/);
  assert.doesNotMatch(ui, /farPriorityScoreLink|Suggested from the FAR|THR score/);
  assert.match(css, /\.resolutionField,\.actionField\{grid-column:1\/-1/);
  assert.match(css, /font-size:clamp\(15px,1\.35vw,18px\)/);
});
