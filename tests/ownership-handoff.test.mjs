import assert from "node:assert/strict";
import test from "node:test";
import { readOwnershipAgreementText } from "../src/lib/projects/ownership-agreement-import.ts";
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

const pdfOrderText = `[[PAGE 1]]
Prepared for: Example Dental
[[PAGE 2]]
Advantage 360
Qty Description Recurring Ext. Recurring
1 Advantage 360 $0.00 $0.00
Program overview
[[PAGE 3]]
Advantage 360
Qty Description Recurring Ext. Recurring
1 A360 - Site $100.00 $100.00
Network management and support
8 A360 - Workstation $45.00 $360.00
Workstation management
Updates and monitoring
1 A360 - Managed Switch $4.50 $4.50
Software updates
Advantage 360 Subtotal: $464.50
[[PAGE 4]]
Advantage 360 Managed IT Summary
Recurring Total: $464.50
[[PAGE 5]]
Order Approval and Financing
Signature:
`;

test("the agreement document prefills the client, recurring details, descriptions and exact total", () => {
  const result = readOwnershipAgreementText(pdfOrderText);
  assert.equal(result.clientName, "Example Dental");
  assert.equal(result.monthlyTotal, 464.5);
  assert.equal(result.lines.length, 3);
  assert.deepEqual(result.lines[1], {
    id: "agreement-2", service: "A360 - Workstation", quantity: "8",
    unitPrice: 45, lineTotal: 360, description: "Workstation management Updates and monitoring",
  });
  assert.deepEqual(ownershipAgreement(result.lines, "464.50", "").lines, result.lines);
});

test("a conflicting total or missing detail cannot produce a partial presentation", () => {
  assert.throws(() => readOwnershipAgreementText(pdfOrderText.replace("Recurring Total: $464.50", "Recurring Total: $468.50")), /did not match/);
  assert.throws(() => readOwnershipAgreementText(pdfOrderText.replace(/8 A360.*\n/, "")), /did not match/);
  assert.throws(() => readOwnershipAgreementText("Prepared for: Example Dental\nRecurring Total: $464.50"), /service table/);
});
