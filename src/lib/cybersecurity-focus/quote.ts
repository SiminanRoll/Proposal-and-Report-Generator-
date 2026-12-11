export const billingLabels = { monthly: "Monthly", oneTime: "One-time", hourly: "Hourly", coverage: "Confirmed coverage" } as const;
export type Billing = keyof typeof billingLabels;

export interface QuoteLine {
  title: string;
  billing: Billing;
  quantity: string;
  rate: string;
  total: string;
  detail: string;
  page: string;
}

export interface ReviewedQuote {
  reference: string;
  source: string;
  lines: QuoteLine[];
  monthly: string;
  oneTime: string;
  hourly: string;
  reviewed: boolean;
  warnings?: string[];
}

export const emptyQuote = (): ReviewedQuote => ({
  reference: "", source: "", lines: [], monthly: "", oneTime: "", hourly: "", reviewed: false,
});

export const emptyQuoteLine = (): QuoteLine => ({
  title: "", billing: "monthly", quantity: "", rate: "", total: "", detail: "", page: "",
});

const moneyPattern = /^-?\$?\s*(?:\d{1,9}|\d{1,3}(?:,\d{3}){1,2})(?:\.\d{1,2})?$/;

export function cents(value: string): number | null {
  const trimmed = value.trim();
  return moneyPattern.test(trimmed) ? Math.round(Number(trimmed.replace(/[$,\s]/g, "")) * 100) : null;
}

export function quoteMoney(value: string): string {
  const amount = cents(value);
  return amount === null ? "" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount / 100);
}

export function hasCommercialTerms(quote: ReviewedQuote): boolean {
  return Boolean(quote.source || quote.reference || quote.lines.length || quote.monthly || quote.oneTime || quote.hourly);
}

export function quoteIssues(quote: ReviewedQuote): string[] {
  const issues: string[] = [];
  const hasBadAmounts = [quote.monthly, quote.oneTime, quote.hourly, ...quote.lines.flatMap(line => [line.rate, line.total])]
    .some(value => value.trim() && cents(value) === null);
  if (hasBadAmounts) issues.push("Enter valid USD amounts or leave the field blank.");
  if (quote.lines.some(line => !line.title.trim())) issues.push("Name or remove each quote row before confirming.");
  return issues;
}

export function quoteReviewNotes(quote: ReviewedQuote): string[] {
  const recurring = quote.lines.filter(line => line.billing === "monthly");
  const stated = cents(quote.monthly);
  if (!recurring.length || stated === null || !recurring.every(line => cents(line.total) !== null)) return [];
  const sum = recurring.reduce((total, line) => total + (cents(line.total) ?? 0), 0);
  return sum === stated ? [] : ["The monthly rows differ from the stated total. Compare discounts, fees, and any missing rows against the proposal before confirming."];
}
