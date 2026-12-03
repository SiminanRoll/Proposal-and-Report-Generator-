import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { transpileTestModule } from "./test-transpile-helper.mjs";
const marks = await transpileTestModule("../src/lib/outcomes/inventory-review.ts", import.meta.url);
test("device marks survive reordering, renaming sourced devices and clearing a single decision", () => {
  const a = { sourceDeviceId: "1", name: "Room", type: "workstation" };
  const b = { ...a, sourceDeviceId: "2" };
  const original = { client: { name: "Example" } };
  const saved = marks.withInventoryReviewState(marks.withInventoryReviewState(original, a, "retire"), b, "remove");
  const reopened = JSON.parse(JSON.stringify(saved));
  assert.equal(marks.inventoryReviewState(reopened, { ...b, name: "Renamed" }), "remove");
  const edited = marks.withInventoryReviewState(reopened, a, "keep");
  assert.equal(marks.inventoryReviewState(edited, b), "remove");
  assert.equal(marks.inventoryReviewState(edited, a), "keep");
  assert.equal(marks.inventoryReviewState(original, a), "keep");
  assert.equal(Object.keys(edited.inventoryReviewMarks).length, 1);
  const first = { name: "FRONT", location: "North", type: "workstation" };
  assert.notEqual(marks.inventoryReviewKey(first), marks.inventoryReviewKey({ ...first, location: "South" }));
  assert.notEqual(marks.inventoryReviewKey({ ...first, serial: "OEM" }), marks.inventoryReviewKey({ ...first, name: "SPARE", serial: "OEM" }));
  const schema = JSON.parse(fs.readFileSync(new URL("../schemas/project.schema.json", import.meta.url)));
  assert.ok(schema.properties.type.enum.includes("inventory-report"));
  assert.deepEqual(schema.properties.inventoryReviewMarks.additionalProperties.enum, ["retire", "remove"]);
});

test("physical age totals exclude virtual or unrated equipment and include unknown physical ages", () => {
  const devices = [
    { type: "workstation", lifecycleStatus: "overdue" },
    { type: "backup-server", lifecycleStatus: "due-soon" },
    { type: "server", lifecycleStatus: "unknown" },
    { type: "workstation", lifecycleStatus: "current" },
    { type: "virtual-server", lifecycleStatus: "unknown" },
  ];
  assert.deepEqual(marks.inventoryAgeCounts(devices.map(marks.inventoryAgeBand)), { all: 5, overdue: 1, "due-soon": 1, unknown: 1, current: 1 });
});
