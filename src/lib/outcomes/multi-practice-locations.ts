import type { CompassDataset } from "@/lib/compass/types";
import { buildCompassGeneratorPrefill } from "@/lib/compass/generator-bridge";
import { analyzeBrowserFile, projectWithRebuiltIntelligence, sourceFileRecord } from "@/lib/intelligence/client";
import { createId, createProject, withSourceFiles } from "@/lib/projects/factory";
import { decodeProjectStorage, encodeProjectStorage } from "@/lib/projects/storage-codec";
import type { Project, SourceFileRecord } from "@/lib/projects/types";
import { projectWithBuiltOutcome } from "./builder";
import { inventoryReportDevices } from "./client-report-data";
import type { MultiPracticeReview } from "./multi-practice-review";

export interface LocationRow {
  id: string;
  name: string;
  original?: Project;
  snapshot?: SourceFileRecord;
  upload?: SourceFileRecord;
  loading?: boolean;
  error?: string;
}

export function practiceSites(dataset: CompassDataset, clientId: string) {
  const sites = new Map(dataset.locations.filter(site => site.clientId === clientId).map(site => [site.id, site.name]));
  for (const device of dataset.devices) {
    if (device.clientId === clientId && !sites.has(device.locationId)) sites.set(device.locationId, device.locationId || "Unassigned");
  }
  if (!sites.size) sites.set("", "");
  return Array.from(sites, ([id, name]) => ({ id, name }));
}

export function compassRow(dataset: CompassDataset, clientId: string, site: { id: string; name: string }): LocationRow {
  const client = dataset.clients.find(item => item.id === clientId)!;
  // Exclude account-wide recommendations and other offices before deriving inventory facts.
  const scoped = {
    ...dataset,
    clients: [client],
    locations: dataset.locations.filter(item => item.clientId === clientId && item.id === site.id),
    devices: dataset.devices.filter(item => item.clientId === clientId && item.locationId === site.id),
    findings: [],
  };
  const snapshot = buildCompassGeneratorPrefill(scoped, clientId)?.sourceRecords["scalepad-pdf"]?.[0];
  const name = site.name && site.name !== client.name ? client.name + " · " + site.name : client.name;
  return { id: "site-" + JSON.stringify([clientId, site.id]), name, snapshot };
}

export function deviceCount(record: SourceFileRecord) {
  const rows = record.analysis?.facts.find(fact => fact.key === "scalepad.inventory")?.value;
  return Array.isArray(rows) ? rows.length : 0;
}

export async function readLocationFile(file: File) {
  const fileId = createId("location");
  const analysis = await analyzeBrowserFile({ file, fileId, expectedKind: "scalepad-pdf" });
  const record = sourceFileRecord(file, analysis, undefined, fileId);
  if (!deviceCount(record)) throw new Error("No device rows found. Choose a detailed device export or ScalePad lifecycle PDF.");
  const sites = analysis.facts.find(fact => fact.key === "scalepad.locations")?.value;
  if (Array.isArray(sites) && sites.length > 1) throw new Error("Multiple locations found. Export just this location and try again.");
  if (analysis.facts.some(fact => fact.key === "inventory.multipleOrganizations")) throw new Error("Multiple practices found. Export just this practice and try again.");
  return record;
}

// Only the selected inventory analysis travels with this review. Linked originals remain version checked.
export function packLocations(rows: LocationRow[]) {
  const records: Record<string, string> = {};
  for (const row of rows) {
    const inventory = row.upload || row.snapshot;
    if (!inventory) continue;
    records[row.id] = encodeProjectStorage(JSON.stringify({ name: row.name.trim(), linked: Boolean(row.original), inventory }));
  }
  return records;
}

export function resolveLocations(review: MultiPracticeReview, projects: Project[]) {
  const resolved: Project[] = [];
  for (const id of review.projectIds) {
    const original = projects.find(project => project.id === id);
    const packed = review.locationRecords?.[id];
    if (!packed) {
      if (original) resolved.push(original);
      continue;
    }
    try {
      const { name, linked, inventory } = JSON.parse(decodeProjectStorage(packed)) as {
        name: string; linked: boolean; inventory: SourceFileRecord;
      };
      if (!deviceCount(inventory) || (linked && !original)) continue;
      const base = linked && original ? projectWithRebuiltIntelligence({
        ...original, manualInventory: undefined, inventoryReviewMarks: undefined,
        sources: original.sources.map(source => source.kind === "scalepad-pdf" ? withSourceFiles(source, [inventory]) : source),
      }) : createProject({ type: "client-report", clientName: name, sourceRecords: { "scalepad-pdf": [inventory] } });
      const next = projectWithBuiltOutcome({ ...base, id });
      if (!inventoryReportDevices(next).length) continue;
      resolved.push({ ...next, updatedAt: linked && original ? original.updatedAt : inventory.addedAt });
    } catch {
      // Missing or damaged evidence must trigger the shared missing-source gate.
    }
  }
  return resolved;
}
