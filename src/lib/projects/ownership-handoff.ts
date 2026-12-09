export interface OwnershipAgreementLine {
  id: string;
  service: string;
  quantity: string;
  description: string;
  unitPrice?: number;
  lineTotal?: number;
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

  const populated = lines.map((line) => ({
    ...line, service: line.service.trim(), quantity: line.quantity.trim(), description: line.description.trim(),
  })).filter((line) => line.service || line.quantity || line.description || line.unitPrice !== undefined || line.lineTotal !== undefined);

  if (!populated.length || populated.some((line) => !line.service)) {
    throw new Error("Add at least one included service and give each line you fill in a service name.");
  }

  const invalidPrice = populated.some(({ unitPrice, lineTotal }) => [unitPrice, lineTotal].some((value) => {
    if (value === undefined) return false;
    const cents = Math.round(value * 100);
    return !Number.isSafeInteger(cents) || Math.abs(value * 100 - cents) > 0.000001;
  }));
  if (invalidPrice) throw new Error("Enter service prices with up to two decimal places.");

  return { lines: populated, monthlyTotal: Number(total), terms: terms.trim() };
}
