import { focusSlides } from "./content";
import type { CybersecurityFocus } from "./content";
import { billingLabels, hasCommercialTerms, quoteIssues, quoteMoney } from "./quote";
import type { ReviewedQuote, QuoteLine } from "./quote";

const escape = (value: string) => value.replace(/[&<>"']/g, char =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

export function investment(quote: ReviewedQuote) {
  return [
    { label: "Monthly investment", amount: quoteMoney(quote.monthly) },
    { label: "One-time charges", amount: quoteMoney(quote.oneTime) },
    { label: "Hourly labor", amount: quoteMoney(quote.hourly) ? quoteMoney(quote.hourly) + " / hr" : "" },
  ].filter(item => item.amount);
}

export function quoteLineAmount(line: QuoteLine): string {
  return [quoteMoney(line.rate) && quoteMoney(line.rate) + (line.billing === "hourly" ? " / hr" : " per unit"),
    quoteMoney(line.total) && quoteMoney(line.total) + " extended"].filter(Boolean).join(" · ");
}

export function cybersecurityFocusPdf(company: string, contact: string, data: CybersecurityFocus): string {
  const pages: { label: string; title: string; introduction: string; body: string }[] = [];
  const quote = data.quote;
  for (const slide of focusSlides(data, company)) {
    const points = slide.points.map(point =>
      `<article><h3>${escape(point.title)}</h3><p>${escape(point.detail)}</p></article>`).join("");
    const discussion = slide.question ? `<aside>${escape(slide.question)}</aside>` : "";
    const previous = pages.at(-1);
    const canPair = (slide.key === "protection" && previous?.label === "Risks")
      || ((slide.key === "network" || slide.key === "support") && previous?.label === "Microsoft 365");
    if (canPair && previous) {
      previous.label += " · " + slide.tab;
      previous.body += `<section class="second-topic"><div class="label">${escape(slide.tab)}</div><h2>${escape(slide.title)}</h2><p class="intro">${escape(slide.intro)}</p>${points}${discussion}</section>`;
    } else {
      pages.push({ label: slide.tab, title: slide.title, introduction: slide.intro, body: points + discussion });
    }
    if (slide.key !== "quote" || !quote.reviewed || quoteIssues(quote).length || !hasCommercialTerms(quote)) continue;
    const amounts = investment(quote).map(item => `<div><span>${escape(item.label)}</span><strong>${escape(item.amount)}</strong></div>`).join("");
    const summary = (quote.reference ? `<p class="reference">Proposal ${escape(quote.reference)}</p>` : "")
      + (amounts ? `<div class="amounts">${amounts}</div>` : "");
    const row = (line: QuoteLine) => `<tr><td><strong>${escape(line.title)}</strong>${line.detail ? `<small>${escape(line.detail)}</small>` : ""}</td><td>${escape(billingLabels[line.billing])}</td><td>${escape(line.quantity || "—")}</td><td>${escape(quoteLineAmount(line) || "—")}</td></tr>`;
    const table = (lines: QuoteLine[]) => lines.length ? `<table><thead><tr><th>Service or equipment</th><th>Billing</th><th>Qty</th><th>Quoted amount</th></tr></thead><tbody>${lines.map(row).join("")}</tbody></table>` : "";
    pages.at(-1)!.body = summary + table(quote.lines.slice(0, 5));
    for (let offset = 5; offset < quote.lines.length; offset += 6) {
      pages.push({ label: "Proposal", title: "Quoted services continued", introduction: "", body: table(quote.lines.slice(offset, offset + 6)) });
    }
  }
  const html = pages.map((page, i) => `<section data-pdf-page="true" class="pdf-page${i === 0 ? " cover" : ""}">
    <div class="mast"><b>ADVANTAGE TECHNOLOGIES</b><span>Advantage 360 · Cybersecurity Focus</span></div>
    <div class="label">${escape(page.label)}</div>
    <h1>${escape(page.title)}</h1>
    ${i === 0 && contact ? `<p class="recipient">Prepared for ${escape(contact)}</p>` : ""}
    ${page.introduction ? `<p class="intro">${escape(page.introduction)}</p>` : ""}
    ${page.body}
    <footer class="pdf-page-footer"><span>${escape(company)}</span><span>${i + 1} / ${pages.length}</span></footer>
  </section>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="adv-pdf-layout" content="portrait">
    <title>${escape(company)} | Advantage 360</title><style>
    *{box-sizing:border-box}body{margin:0;color:#1c354a;font:15px/1.46 Arial,sans-serif;background:#fff}
    .pdf-page{position:relative;display:flex;flex-direction:column;background:white;padding:42px 48px 62px;min-height:1056px;overflow-wrap:anywhere;break-after:page}
    .mast{display:flex;align-items:center;justify-content:space-between;gap:18px;border-bottom:2px solid #196b71;padding-bottom:14px;margin-bottom:34px;color:#153959;font-size:12px}
    .mast b,.label{font-weight:800;letter-spacing:.1em}.mast span{color:#426175}
    .label{font-size:11px;text-transform:uppercase;color:#12665e;margin-bottom:6px}
    h1,h2{color:#0f2b48;font-size:34px;line-height:1.1;margin:0 0 12px;letter-spacing:-.035em}
    .cover h1{font-size:44px;max-width:23ch}
    .cover .intro{margin-bottom:30px;font-size:16px}
    .second-topic{border-top:2px solid #2b827a;margin-top:22px;padding-top:18px}
    .second-topic h2{font-size:26px}
    .second-topic .intro{margin-bottom:12px}
    .recipient{font-size:13px;margin:0 0 9px;color:#426175}.intro{font-size:15px;white-space:pre-line;margin:0 0 20px}
    article{border-top:1px solid #d3e2e9;padding:13px 0}article h3{font-size:16px;color:#163955;margin:0 0 4px}
    article p,aside{white-space:pre-line;margin:0}aside{border-left:3px solid #2b827a;background:#eef8f6;padding:12px 15px;margin-top:12px;color:#21524f}
    .reference{font-size:13px;color:#37566d;margin:0 0 10px}.amounts{display:flex;gap:10px;margin-bottom:14px}
    .amounts div{background:#eaf4f6;border:1px solid #cadddf;border-radius:8px;padding:8px 12px;flex:1}
    .amounts span,.amounts strong{display:block}.amounts strong{font-size:18px;color:#173e50}
    table{width:100%;table-layout:fixed;border-collapse:collapse;text-align:left;font-size:13px}
    th{background:#173951;color:white}th:first-child{width:49%}th:nth-child(2){width:17%}th:nth-child(3){width:8%}
    th,td{padding:8px;vertical-align:top}td{border-bottom:1px solid #d1e0e8}td small{display:block;font-size:12px;color:#3f5d70;margin-top:2px}
    .pdf-page-footer{display:flex;justify-content:space-between;gap:20px;border-top:1px solid #d3e2e9;margin-top:auto;padding:7px 30px 5px;color:#466478;font-size:11px}
    </style></head><body><main class="print-report">${html}</main></body></html>`;
}
