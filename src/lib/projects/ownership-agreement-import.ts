import type { OwnershipAgreementLine } from "./ownership-handoff";

const amount = String.raw`-?\$\s*(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}`;
const serviceRow = new RegExp(String.raw`^(\d+(?:\.\d+)?)\s+(A360\s*[-–—]\s*.+?)\s+(${amount})\s+(${amount})$`, "i");
const recurringTotal = new RegExp(String.raw`^Recurring Total\s*:\s*(${amount})$`, "i");
const advantageSubtotal = new RegExp(String.raw`^Advantage\s*360\s+Subtotal\s*:\s*(${amount})$`, "i");
const coverageHeader = /^qty\s+description\s+recurring\s+ext\.?\s*recurring$/i;

function cents(value: string): number {
  const parsed = Number(value.replace(/[$,\s.]/g, ""));
  if (!Number.isSafeInteger(parsed)) throw new Error("An agreement amount is outside the supported range.");
  return parsed;
}

export function readOwnershipAgreementText(text: string): {
  clientName: string;
  lines: OwnershipAgreementLine[];
  monthlyTotal: number;
} {
  const lines: OwnershipAgreementLine[] = [];
  const statedTotals = new Set<number>();
  let clientName = "";
  let inCoverage = false;
  let current: OwnershipAgreementLine | undefined;
  let combinedLineCents = 0;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+/g, " ").trim();
    if (!line) continue;
    if (!clientName) clientName = line.match(/^Prepared for:\s+(.+)$/i)?.[1] ?? "";

    const total = line.match(recurringTotal) ?? line.match(advantageSubtotal);
    if (total) statedTotals.add(cents(total[1]));
    if (total || /^\[\[PAGE \d+\]\]$/i.test(line)) {
      inCoverage = false;
      current = undefined;
      continue;
    }
    if (coverageHeader.test(line)) {
      inCoverage = true;
      current = undefined;
      continue;
    }
    if (!inCoverage) continue;

    const row = line.match(serviceRow);
    if (row) {
      const [, quantity, service, unitPrice, lineTotal] = row;
      const lineCents = cents(lineTotal);
      current = {
        id: `agreement-${lines.length + 1}`,
        service,
        quantity,
        unitPrice: cents(unitPrice) / 100,
        lineTotal: lineCents / 100,
        description: "",
      };
      lines.push(current);
      combinedLineCents += lineCents;
    } else if (/^\d+\s+/.test(line) && /\$\s*\d/.test(line)) {
      // Intro and unsupported rows are never used as descriptions.
      current = undefined;
    } else if (current && !/^(?:Page \d+ of \d+|Order ID\b)/i.test(line)) {
      current.description = [current.description, line].filter(Boolean).join(" ");
    }
  }

  if (!lines.length) throw new Error("No detailed Advantage 360 recurring service table was found.");
  const [statedMonthlyCents] = statedTotals;
  if (statedMonthlyCents === undefined) throw new Error("No stated recurring total was found in the agreement.");
  if (combinedLineCents < 0 || !Number.isSafeInteger(combinedLineCents) || statedTotals.size > 1 || statedMonthlyCents !== combinedLineCents) {
    throw new Error("The service rows did not match the stated recurring total. Check the complete agreement.");
  }
  return { clientName, lines, monthlyTotal: statedMonthlyCents / 100 };
}
