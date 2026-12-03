import { createId, createProject } from "../projects/factory";
import type { Project, SourceFileRecord } from "../projects/types";
import { inventoryReconciliation, inventoryReportDevices } from "./client-report-data";

export function inventoryFromSavedReview(review: Project): Project {
  const id = createId("inventory-source");
  const facts = review.intelligence.facts
    .filter((fact) => fact.key.startsWith("scalepad.") || fact.key.startsWith("compass.authoritativeInventory"))
    .map((fact) => ({ ...fact, sourceFileId: id }));
  const source: SourceFileRecord = {
    id, name: review.name, mimeType: "application/x-report-inventory", size: 0, addedAt: review.updatedAt, status: "processed",
    analysis: { sourceType: "scalepad", confidence: "high", title: review.name, summary: "Inventory from the saved Technology Health Review.",
      facts, highlights: [], warnings: [], findingCandidates: [], rawTextPreview: "", analyzedAt: review.updatedAt },
  };
  const report = createProject({ type: "inventory-report", clientName: review.client.name, organizationTerm: review.client.organizationTerm,
    sourceRecords: { "scalepad-pdf": [source] } });
  return { ...report, manualInventory: review.manualInventory, inventoryReviewMarks: { ...review.inventoryReviewMarks },
    intelligence: { ...report.intelligence, facts } };
}

export function inventoryStartError(project: Project): string {
  if (!inventoryReportDevices(project).length) return "No named devices were found. Choose another inventory file or saved review.";
  const reconciliation = inventoryReconciliation(project);
  return reconciliation.passed ? "" : reconciliation.messages.join(" ");
}
