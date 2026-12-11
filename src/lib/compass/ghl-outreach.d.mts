export interface GhlOutreachItem {
  date: string;
  kind: "Email" | "Call" | "Text";
}
export interface GhlOutreachSummary {
  lastOutreach: GhlOutreachItem | null;
  lastEmail: GhlOutreachItem | null;
}
export interface GhlCompletedTaskSummary {
  title: string;
  date: string;
  dateKind: "completed" | "due" | "unknown";
}
export function summarizeGhlOutreach(messages: unknown[], now?: number): GhlOutreachSummary;
export function summarizeCompletedGhlTasks(tasks: Array<{ completed: boolean; title: string; dueDate?: string | null; completedAt?: string | null }>, now?: number): GhlCompletedTaskSummary | null;
