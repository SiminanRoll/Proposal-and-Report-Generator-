import assert from "node:assert/strict";
import test from "node:test";
import { ownershipAgreement } from "../src/lib/projects/ownership-handoff.ts";

test("the handoff preserves the recorded total and agreement quantities", () => {
  const lines = [
    { id: "1", service: " Managed firewall ", quantity: "2 sites", description: "Monitoring and maintenance" },
    { id: "2", service: "Support", quantity: "", description: "" },
    { id: "3", service: "", quantity: "", description: "" },
  ];
  assert.deepEqual(ownershipAgreement(lines, "1836.75", " Contract terms "), {
    lines: [{ ...lines[0], service: "Managed firewall" }, lines[1]],
    monthlyTotal: 1836.75,
    terms: "Contract terms",
  });
});

test("zero is a recorded amount while missing and invalid totals are rejected", () => {
  const lines = [{ id: "1", service: "Support", quantity: "", description: "" }];
  assert.equal(ownershipAgreement(lines, "0", "").monthlyTotal, 0);
  for (const total of ["", "-5", "1e3", "2.345", "Infinity"]) {
    assert.throws(() => ownershipAgreement(lines, total, ""), /monthly total/);
  }
  assert.throws(() => ownershipAgreement([], "20", ""), /included service/);
  assert.throws(() => ownershipAgreement([{ ...lines[0], service: "", quantity: "1 site" }], "20", ""), /service name/);
});
