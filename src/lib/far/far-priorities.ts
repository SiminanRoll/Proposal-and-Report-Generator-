import type { FarReviewItem, Project } from "@/lib/projects/types";
import { farPresentationItems, farReviewEntry, farSourceFile, safeFarClientText } from "./far-review";

export type FarPriorityStatus = NonNullable<FarReviewItem["priorityStatus"]>;

export const FAR_PRIORITY_STATUSES: { value: FarPriorityStatus; label: string }[] = [
  { value: "plan", label: "Plan next step" },
  { value: "resolved", label: "Already resolved" },
  { value: "verify", label: "Needs verification" },
  { value: "later", label: "Revisit later" },
];

export function farPriorityStatus(item: FarReviewItem): FarPriorityStatus {
  return item.priorityStatus ?? "verify";
}

/** Only separately reviewed client-facing FAR statements may be priority candidates.
 * Selecting one explicit Top 3 checkbox makes the selection intentional; for
 * existing saved FARs without selection data, use up to three approved decisions.
 */
export function farTopPriorities(project: Project): FarReviewItem[] {
  const sourceId = farSourceFile(project)?.id;
  if (!sourceId) return [];
  // Explicit pre-generation picks must take precedence, regardless of category
  // display caps for ordinary account highlights. No attached FAR = no priorities.
  const selected = (project.farReview?.items ?? []).filter((item) =>
    item.sourceFileId === sourceId &&
    item.category !== "service-value" &&
    item.approved &&
    item.prioritySelected === true &&
    safeFarClientText(item.clientText));
  const groups = farPresentationItems(project);
  const fallback = [...groups["open-decision"], ...groups["potential-adjustment"]]
    .filter((item) => safeFarClientText(item.clientText) && item.prioritySelected !== false);
  const pool = selected.length ? selected : fallback;
  const seen = new Set<string>();
  return pool.filter((item) => {
    const key = item.clientText.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 3).map((item) => /^The FAR reports a fix or working state; confirm (?:continued stability|the current outcome)\.$/.test(item.priorityResolutionNote ?? "")
    ? farReviewEntry(project, item.id) ?? item : item);
}

export function farPriorityEligibleCount(project: Project): number {
  const groups = farPresentationItems(project);
  return [...groups["open-decision"], ...groups["potential-adjustment"]].length;
}

export function safeFarActionText(value: string, maxLength = 210): string {
  const text = value.trim().replace(/\s+/g, " ");
  if (text.length < 6 || text.length > maxLength || /\b(?:FAR|THR)\b/.test(text) || /\b(?:internal only|retention risk|retention concern|password|credential|product key|private IP)\b/i.test(text) || /\b(?:\d{1,3}\.){3}\d{1,3}\b/.test(text) || /@|\$\s*\d|\b(?:ticket|case|agreement|company|contact)\s*#?\d+|\bconfidential\b|\b(?:dr|mr|ms|mrs)\.\s+\w+/i.test(text)) return "";
  return text;
}

export function priorityActionSummary(item: FarReviewItem): string {
  const custom = safeFarActionText(item.priorityNextAction ?? "");
  const resolved = safeFarActionText(item.priorityResolutionNote ?? "", 420);
  const status = farPriorityStatus(item);
  if (status === "resolved") return resolved || "Resolution details to be confirmed.";
  if (status === "later") return custom || "Revisit at the next technology review.";
  return custom || (status === "verify" ? "Confirm whether this is still an active concern." : "Agree on scope, timing, and the next action.");
}

export function farPriorityScoreLink(project: Project, item: FarReviewItem): { area: string; note: string; scored: boolean } {
  const content = (item.clientText + " " + item.evidence).toLowerCase();
  const currentFacts = project.intelligence.facts.filter((fact) => {
    const source = project.sources.flatMap((group) => group.files).find((file) => file.id === fact.sourceFileId);
    return Boolean(source && source.status !== "failed" && source.analysis && source.analysis.sourceType !== "far-brief" && fact.confidence === "high");
  });
  if (/workstation|computer|device age|replacement|operating system|server lifecycle|warranty/.test(content)) {
    const measured = currentFacts.some((f) => f.key === "scalepad.inventory" || f.key === "scalepad.replacement.overdue");
    return { area: "Equipment health", note: measured ? "Related current lifecycle measure" : "Verify against current inventory", scored: measured };
  }
  if (/security|mfa|malware|antivirus|endpoint|phishing|firewall|threat/.test(content)) {
    const measured = currentFacts.some((f) => f.key === "huntress.eventsAnalyzed" || f.key === "huntress.entitiesProtected");
    return { area: "Security protection", note: measured ? "Related current monitoring measure" : "Verify security coverage", scored: measured };
  }
  if (/backup|restore|recovery|battery backup|ups|continuity/.test(content)) {
    return { area: "Recovery readiness", note: "Not separately scored by this FAR", scored: false };
  }
  return { area: "Operational improvement", note: "No automatic score impact", scored: false };
}
