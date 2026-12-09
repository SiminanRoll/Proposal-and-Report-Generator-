export interface OwnershipAgreementLine {
  id: string;
  service: string;
  quantity: string;
  description: string;
}

export interface OwnershipAgreement {
  lines: OwnershipAgreementLine[];
  monthlyTotal: number;
  terms: string;
}

export function ownershipAgreement(
  lines: OwnershipAgreementLine[],
  monthlyTotal: string,
  terms: string,
): OwnershipAgreement {
  const total = monthlyTotal.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(total) || !Number.isSafeInteger(Math.round(Number(total) * 100))) {
    throw new Error("Enter the monthly total shown on the agreement, with up to two decimal places.");
  }

  const populated = lines.map(({ id, service, quantity, description }) => ({
    id, service: service.trim(), quantity: quantity.trim(), description: description.trim(),
  })).filter((line) => line.service || line.quantity || line.description);

  if (!populated.length || populated.some((line) => !line.service)) {
    throw new Error("Add at least one included service and give each line you fill in a service name.");
  }

  return { lines: populated, monthlyTotal: Number(total), terms: terms.trim() };
}
