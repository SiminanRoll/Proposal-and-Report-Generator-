import type { Project } from "../projects/types";
import type { ClientReportDevice } from "./client-report-data-core";

export type InventoryReviewState = "keep" | "retire" | "remove";
export const INVENTORY_REVIEW_LABELS = { keep: "In inventory", retire: "To retire", remove: "To remove" } as const;

export const INVENTORY_AGE_OPTIONS = [
  { key: "all", label: "All devices" },
  { key: "current", label: "Current" },
  { key: "due-soon", label: "Plan soon" },
  { key: "overdue", label: "Replace now" },
  { key: "unknown", label: "Verify age" },
] as const;
export type InventoryAgeBand = ClientReportDevice["lifecycleStatus"];

export function inventoryAgeBand(device: ClientReportDevice): InventoryAgeBand | undefined {
  return device.type === "workstation" || device.type === "server" || device.type === "backup-server"
    ? device.lifecycleStatus : undefined;
}

export function inventoryAgeLabel(band?: InventoryAgeBand): string | undefined {
  return INVENTORY_AGE_OPTIONS.find(({ key }) => key === band)?.label;
}

export function hasReportedInventoryGraphics(value?: string): value is string {
  const name = value?.trim();
  return Boolean(name && !/^(not reported|not included in source export|unknown)$/i.test(name));
}

export function inventoryAgeCounts(bands: (InventoryAgeBand | undefined)[]) {
  const counts = { all: bands.length, current: 0, "due-soon": 0, overdue: 0, unknown: 0 };
  for (const band of bands) if (band) counts[band]++;
  return counts;
}

export function inventoryReviewKey(device: ClientReportDevice): string {
  if (device.sourceDeviceId) return "id:" + device.sourceDeviceId;
  const normalize = (value: string) => (value || "").trim().toLowerCase();
  return JSON.stringify(["device", device.type, normalize(device.location), normalize(device.sourceDeviceName || device.name), normalize(device.serial)]);
}

export function inventoryReviewState(project: Project, device: ClientReportDevice): InventoryReviewState {
  const mark = project.inventoryReviewMarks?.[inventoryReviewKey(device)];
  return mark === "retire" || mark === "remove" ? mark : "keep";
}

export function withInventoryReviewState(project: Project, device: ClientReportDevice, state: InventoryReviewState): Project {
  const marks = { ...project.inventoryReviewMarks };
  const key = inventoryReviewKey(device);
  if (state === "keep") delete marks[key];
  else marks[key] = state;
  return { ...project, inventoryReviewMarks: marks, updatedAt: new Date().toISOString() };
}
