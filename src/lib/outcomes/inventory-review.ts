import type { Project } from "../projects/types";
import type { ClientReportDevice } from "./client-report-data-core";

export type InventoryReviewState = "keep" | "retire" | "remove";
export const INVENTORY_REVIEW_LABELS = { keep: "In inventory", retire: "To retire", remove: "To remove" } as const;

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
