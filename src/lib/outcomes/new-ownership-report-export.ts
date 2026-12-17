import { hasHuntressMetrics } from "./client-report-score";
import type { Project } from "@/lib/projects/types";
import {
  clientDeviceDisplayName,
  factNumber,
  formatMetric,
  inventoryReportDevices,
  lifecycleSummary,
  osSupportSummary,
  sortLifecycleDevicesByPriority,
  storageAttentionSummary,
} from "./client-report-data";
import { securityIncidentResponseMessage, securityPresentationMessage } from "./client-report-messaging";
import { downloadFillableClientPdf } from "./fillable-client-pdf";
import { ADVANTAGE_MARK_DATA_URI, ADVANTAGE_WORDMARK_DATA_URI } from "./pdf-assets";
import {
  newOwnershipAgreementSummary,
  newOwnershipMoney,
  normalizedAgreementAuthorizationUrl,
} from "@/lib/projects/new-ownership";

function escapeHtml(value: string): string {
  return value.replace(/[&<>'\"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '\"': "&quot;" })[character] ?? character);
}

function preparedDate(project: Project): string {
  const value = new Date(project.updatedAt || project.createdAt);
  if (Number.isNaN(value.getTime())) return "Prepared";
  return `Prepared ${new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(value)}`;
}

function brandIdentityHtml(): string {
  return `<span class="brand-identity"><img class="brand-mark" src="${ADVANTAGE_MARK_DATA_URI}" alt=""><img class="brand-wordmark" src="${ADVANTAGE_WORDMARK_DATA_URI}" alt="Advantage Technologies"></span>`;
}

function pageFooter(label: string): string {
  return `<footer class="page-footer"><span>Advantage Technologies</span><span>${escapeHtml(label)}</span></footer>`;
}

function reportAge(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)} yr`;
}

function technologyHealthIntro(total: number, agingCount: number): string {
  if (agingCount > 0) {
    return `You are taking over ${total} technology asset${total === 1 ? "" : "s"}, and ${agingCount} ${agingCount === 1 ? "is" : "are"} aging. As equipment gets older, the chance of an unexpected failure increases. You do not need to replace everything at once — Advantage will help you decide what matters most and plan what comes next.`;
  }
  return `You are taking over ${total} technology asset${total === 1 ? "" : "s"}. Nothing in the current lifecycle review stands out as an aging-system concern, so you can move forward with a clear picture of the technology supporting the practice today.`;
}

function agreementRows(project: Project): string {
  const agreement = newOwnershipAgreementSummary(project);
  const lines = agreement.lines.filter((line) => line.billing === "monthly");
  if (!lines.length) {
    return `<div class="empty"><strong>Agreement details are being finalized</strong><span>Your Advantage Technologies contact can review the monthly services with you.</span></div>`;
  }
  return `<div class="agreement-table"><div class="agreement-head"><span>Service</span><span>Qty</span><span>Price / each</span><span>Monthly total</span></div>${lines.slice(0, 12).map((line) => `<div class="agreement-row"><strong>${escapeHtml(line.label)}</strong><span>${line.quantity ?? 1}</span><span>${escapeHtml(newOwnershipMoney(line.unitPrice ?? line.amount))}</span><b>${escapeHtml(newOwnershipMoney(line.amount))}</b></div>`).join("")}${lines.length > 12 ? `<div class="agreement-more">+ ${lines.length - 12} additional monthly service${lines.length - 12 === 1 ? "" : "s"}</div>` : ""}</div>`;
}

export function newOwnershipDocumentTitle(project: Project): string {
  return project.client.name.trim()
    ? `Advantage 360 - ${project.client.name.trim()}`
    : "Advantage 360";
}

function newOwnershipPdfFileTitle(project: Project): string {
  return project.client.name.trim()
    ? `Advantage 360 - ${project.client.name.trim()}`
    : "Advantage 360";
}

export function newOwnershipPdfHtml(project: Project): string {
  const agreement = newOwnershipAgreementSummary(project);
  const lifecycle = lifecycleSummary(project);
  const os = osSupportSummary(project);
  const storage = storageAttentionSummary(project);
  const events = factNumber(project, "huntress.eventsAnalyzed");
  const signals = factNumber(project, "huntress.signalsDetected");
  const investigated = factNumber(project, "huntress.signalsInvestigated");
  const incidents = factNumber(project, "huntress.incidentsReported");
  const entities = factNumber(project, "huntress.entitiesProtected");
  const canaries = factNumber(project, "huntress.canaryFiles");
  const malware = factNumber(project, "huntress.malwareFilesBlocked");
  const networkDevices = factNumber(project, "scalepad.networkDevices");
  const response = securityIncidentResponseMessage(project);
  const securityMessage = securityPresentationMessage(project);
  const agingCount = lifecycle.overdue + lifecycle.dueSoon;
  const agingDevices = sortLifecycleDevicesByPriority(inventoryReportDevices(project))
    .filter((device) => device.type !== "vm" && (device.lifecycleStatus === "overdue" || device.lifecycleStatus === "due-soon"))
    .slice(0, 8);
  const authorizationUrl = normalizedAgreementAuthorizationUrl(project.newOwnership?.agreementAuthorizationUrl);
  const authorization = authorizationUrl
    ? `<a class="authorize" href="${escapeHtml(authorizationUrl)}">Review and authorize the IT agreement</a><div class="authorization-url">${escapeHtml(authorizationUrl)}</div>`
    : `<div class="missing-link"><strong>Authorization link pending</strong><span>Your Advantage Technologies contact will provide the authorization link when it is ready.</span></div>`;
  const deviceRows = agingDevices.length
    ? agingDevices.map((device) => `<article class="device-row"><div><strong>${escapeHtml(clientDeviceDisplayName(device))}</strong><small>${escapeHtml(`${device.make} ${device.model}`.trim() || "Business computer")}${device.age ? ` · ${escapeHtml(reportAge(device.age))}` : ""}</small></div><span>${device.lifecycleStatus === "overdue" ? "Aging" : "Planning window"}</span></article>`).join("")
    : `<div class="empty compact"><strong>No aging systems to call out</strong><span>The technology shown here is currently within the normal lifecycle range.</span></div>`;
  const incidentStory = response.visible
    ? `<div class="incident-story"><article><span>What happened</span><strong>${escapeHtml(response.threat || "Security incident detected")}</strong><p>${response.device ? `Affected computer: ${escapeHtml(response.device)}. ` : ""}${escapeHtml(response.status || "The incident was investigated and documented.")}</p></article><article class="response"><span>What Advantage did</span><strong>${escapeHtml(response.title)}</strong><p>${escapeHtml(response.summary)}</p>${response.actions.length ? `<div class="chips">${response.actions.map((action) => `<b>${escapeHtml(action)}</b>`).join("")}</div>` : ""}</article></div>`
    : `<div class="security-value-grid"><article><span>Layered protection</span><strong>${entities || "Your"} protected endpoint${entities === 1 ? "" : "s"}</strong><p>Endpoint security, antivirus, ransomware defenses, updates, and network protection work together.</p></article><article><span>Ransomware early warning</span><strong>${canaries} canary files monitored</strong><p>Early-warning protection helps suspicious encryption activity get escalated quickly.</p></article><article><span>Managed response</span><strong>${malware} malware file${malware === 1 ? "" : "s"} blocked</strong><p>Advantage reviews the activity that needs human attention so the practice can keep moving.</p></article></div>`;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="adv-pdf-layout" content="portrait"><title>${escapeHtml(newOwnershipDocumentTitle(project))}</title><style>
:root{--navy:#071a34;--blue:#1766de;--blue2:#2d7ff5;--teal:#20aeb9;--green:#15977f;--gold:#c68a18;--red:#d95f43;--ink:#0b1830;--muted:#62748a;--line:#d9e3ee;--soft:#f6f9fc}*{box-sizing:border-box}html,body{margin:0;background:#fff;color:var(--ink);font-family:Arial,"Segoe UI",sans-serif}.print-report{width:816px;margin:0}.pdf-page{position:relative;isolation:isolate;display:flex;flex-direction:column;width:816px;height:1056px;padding:54px 56px 42px;background:#fff;overflow:hidden}.pdf-page:before{content:"";position:absolute;z-index:0;left:-12px;right:-12px;top:-7px;height:18px;background:linear-gradient(90deg,var(--blue),var(--teal) 58%,#36b996);border-radius:0 0 55% 45%/0 0 100% 100%}.pdf-page:after{content:"";position:absolute;z-index:0;right:-35px;top:42px;width:160px;height:160px;border-radius:50%;background:radial-gradient(circle,rgba(32,174,185,.1) 0 2px,transparent 2.5px) 0 0/12px 12px,radial-gradient(circle at center,transparent 0 54%,rgba(23,102,222,.06) 55% 56%,transparent 57%)}.pdf-page>*{position:relative;z-index:1}.brandline{display:flex;align-items:center;justify-content:space-between;gap:20px;min-height:48px;padding:4px 0 14px;border-bottom:1px solid #e2e9f1;color:#6f7f93;font-size:11px}.brand-identity{display:flex;align-items:center;gap:8px}.brand-mark{width:42px;height:42px;object-fit:contain}.brand-wordmark{width:154px;object-fit:contain}.kicker{display:block;color:#2873cf;font-size:9px;font-weight:900;letter-spacing:.12em;text-transform:uppercase}.section-header{max-width:690px;margin:32px auto 22px;text-align:center}.section-header h2{margin:7px 0 10px;font-size:37px;line-height:1.02;letter-spacing:-.045em}.section-header p{margin:0;color:var(--muted);font-size:13px;line-height:1.5}.page-footer{position:absolute;left:56px;right:56px;bottom:24px;display:flex;justify-content:space-between;padding-top:10px;border-top:1px solid #e4ebf2;color:#8290a2;font-size:8px}.cover{background:linear-gradient(145deg,#f8fbff,#fff 52%,#f3faf8)}.cover-title{margin-top:72px;max-width:650px}.cover-title h1{margin:10px 0 14px;font-size:61px;line-height:.93;letter-spacing:-.06em}.cover-title p{max-width:600px;margin:0;color:#536b87;font-size:16px;line-height:1.5}.prepared-pill{display:inline-flex;margin-top:17px;padding:7px 10px;border-radius:999px;background:#e8f2ff;color:#2569bd;font-size:9px;font-weight:850}.ownership-band{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:46px}.ownership-band article{min-height:126px;padding:16px;border:1px solid var(--line);border-top:5px solid var(--blue2);border-radius:15px;background:#fff;box-shadow:0 10px 24px rgba(25,53,87,.05)}.ownership-band article:nth-child(2){border-top-color:var(--teal)}.ownership-band article:nth-child(3){border-top-color:#6c63d9}.ownership-band article:nth-child(4){border-top-color:var(--green)}.ownership-band strong{display:block;font-size:19px}.ownership-band span{display:block;margin-top:5px;color:#527190;font-size:8px;font-weight:850;text-transform:uppercase}.ownership-band p{margin:8px 0 0;color:#708095;font-size:9px;line-height:1.4}.cover-close{display:grid;grid-template-columns:.8fr 1.2fr;gap:18px;align-items:center;margin-top:20px;padding:17px 18px;border:1px solid #cfe0f2;border-radius:16px;background:linear-gradient(115deg,#eef6ff,#effaf7)}.cover-close strong{font-size:17px}.cover-close span{color:#57718c;font-size:10px;line-height:1.45}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:9px;margin:8px 0 18px}.metrics article{padding:14px;border:1px solid var(--line);border-radius:13px;background:var(--soft)}.metrics strong{display:block;font-size:25px}.metrics span{display:block;margin-top:4px;color:#3371b4;font-size:7px;font-weight:900;letter-spacing:.07em;text-transform:uppercase}.metrics small{display:block;margin-top:5px;color:#718096;font-size:7px;line-height:1.35}.metrics .good{border-top:4px solid var(--green)}.metrics .attention{border-top:4px solid var(--gold)}.metrics .risk{border-top:4px solid var(--red)}.security-summary{margin-bottom:15px;padding:13px 15px;border:1px solid #cfe0f2;border-radius:13px;background:#f4f9ff}.security-summary strong{display:block;font-size:13px}.security-summary p{margin:5px 0 0;color:#5e7289;font-size:9px;line-height:1.45}.incident-story{display:grid;grid-template-columns:.86fr 1.14fr;gap:11px}.incident-story article,.security-value-grid article{padding:17px;border:1px solid var(--line);border-radius:14px;background:#fff}.incident-story article span,.security-value-grid article span{color:#3476bd;font-size:7px;font-weight:900;letter-spacing:.08em;text-transform:uppercase}.incident-story article strong,.security-value-grid article strong{display:block;margin:7px 0 6px;font-size:14px}.incident-story article p,.security-value-grid article p{margin:0;color:#65758a;font-size:9px;line-height:1.45}.incident-story .response{border-color:#aedfd3;background:#eff9f6}.chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:10px}.chips b{padding:5px 7px;border-radius:999px;background:#dff4ed;color:#147b67;font-size:7px}.security-value-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.health-summary{display:grid;grid-template-columns:.88fr 1.12fr;gap:12px;margin-top:2px}.health-note{padding:17px;border:1px solid #ead2a5;border-left:5px solid var(--gold);border-radius:14px;background:#fff9ec}.health-note strong{display:block;font-size:14px}.health-note p{margin:6px 0 0;color:#705f3f;font-size:9px;line-height:1.5}.signal-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}.signal-chips span{padding:6px 8px;border-radius:999px;background:#f3ead5;color:#7c622f;font-size:7px;font-weight:850}.device-list{display:grid;grid-template-columns:repeat(2,1fr);gap:7px;align-content:start}.device-row{display:flex;justify-content:space-between;gap:8px;padding:10px 11px;border:1px solid var(--line);border-radius:11px;background:#fff}.device-row strong,.device-row small{display:block}.device-row strong{font-size:8px}.device-row small{margin-top:3px;color:#728196;font-size:6.5px}.device-row>span{align-self:center;color:#9a6c1f;font-size:6px;font-weight:900;text-transform:uppercase;white-space:nowrap}.agreement-page .section-header{margin-bottom:18px}.agreement-total{display:flex;align-items:center;justify-content:space-between;gap:20px;margin:0 0 17px;padding:15px 17px;border:1px solid #c8d9ec;border-radius:14px;background:linear-gradient(115deg,#eef6ff,#f6fbff)}.agreement-total span{color:#5d7188;font-size:9px;font-weight:850;text-transform:uppercase}.agreement-total strong{font-size:27px;color:#0d315f}.agreement-table{border:1px solid #cfdbe8;border-radius:14px;overflow:hidden;background:#fff}.agreement-head,.agreement-row{display:grid;grid-template-columns:minmax(0,1.55fr) 58px 105px 118px;gap:8px;align-items:center}.agreement-head{padding:10px 12px;background:#1f67ad;color:#fff;font-size:7px;font-weight:900;text-transform:uppercase}.agreement-row{min-height:49px;padding:9px 12px;border-top:1px solid #dde6ef;font-size:8.5px}.agreement-row:nth-child(odd){background:#f7f9fb}.agreement-row b,.agreement-head span:last-child{text-align:right}.agreement-row strong{font-size:8.5px}.agreement-more{padding:9px 12px;border-top:1px solid #dde6ef;color:#6f7f93;font-size:7px}.next-page{background:linear-gradient(145deg,#f7fbff,#fff 54%,#f2faf7)}.next-hero{margin-top:54px;max-width:650px}.next-hero h2{margin:8px 0 11px;font-size:43px;line-height:1;letter-spacing:-.05em}.next-hero p{max-width:610px;margin:0;color:#5d7188;font-size:13px;line-height:1.5}.next-steps{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:31px}.next-steps article{padding:15px;border:1px solid var(--line);border-radius:14px;background:#fff}.next-steps b{display:grid;place-items:center;width:29px;height:29px;border-radius:9px;background:var(--blue);color:#fff;font-size:8px}.next-steps strong{display:block;margin-top:10px;font-size:12px}.next-steps p{margin:5px 0 0;color:#6a7b90;font-size:8px;line-height:1.42}.authorization-box{margin-top:21px;padding:19px 20px;border-radius:16px;background:linear-gradient(120deg,#082c5c,#1766de);color:#fff}.authorization-box>span{display:block;color:#a9cbf5;font-size:8px;font-weight:900;text-transform:uppercase}.authorization-box h3{margin:5px 0 8px;font-size:20px}.authorization-box p{margin:0 0 12px;color:#d8e7f8;font-size:9px;line-height:1.45}.authorize{display:inline-block;padding:10px 13px;border-radius:10px;background:#fff;color:#0b3f7f;font-size:9px;font-weight:900;text-decoration:none}.authorization-url{margin-top:8px;color:#c9ddf8;font-size:7px;word-break:break-all}.missing-link{padding:12px;border:1px solid #efc075;border-radius:11px;background:#fff4dc;color:#775414}.missing-link strong,.missing-link span{display:block}.missing-link span{margin-top:4px;font-size:8px}.contact-card{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:center;margin-top:20px;padding:17px 18px;border:1px solid #cfe1ee;border-radius:15px;background:#fff}.contact-card h3{margin:5px 0 2px;font-size:21px}.contact-card p{margin:0;color:#65778d;font-size:9px}.contact-details{display:grid;gap:6px}.contact-details strong{color:#173c69;font-size:10px}.empty{padding:20px;border:1px dashed #bacbdd;border-radius:13px;background:var(--soft)}.empty strong,.empty span{display:block}.empty span{margin-top:5px;color:#697a8e;font-size:9px}.empty.compact{grid-column:1/-1;padding:16px}
</style></head><body><main class="print-report">
<section class="pdf-page cover" data-pdf-page="true"><header class="brandline"><span>${brandIdentityHtml()}</span><span>Advantage 360</span></header><div class="cover-title"><span class="kicker">Prepared for ${escapeHtml(project.client.name)}</span><h1>Advantage 360</h1><p>Your technology, security, support, and planning are managed together by one team, with the reliability and guidance your practice depends on.</p><span class="prepared-pill">${escapeHtml(preparedDate(project))}</span></div><div class="ownership-band"><article><strong>Simple</strong><span>One IT team</span><p>Support, vendors, planning, and day-to-day technology stay coordinated.</p></article><article><strong>Stable</strong><span>Built for reliability</span><p>Proactive maintenance and lifecycle visibility reduce surprises.</p></article><article><strong>Secure</strong><span>Protection built in</span><p>Layered endpoint, network, ransomware, backup, and monitoring safeguards work together.</p></article><article><strong>Supported</strong><span>People who know the practice</span><p>Remote support, local engineers, and ongoing guidance stay connected.</p></article></div><div class="cover-close"><strong>One partner. One plan. All handled.</strong><span>Advantage 360 keeps support, security, backups, network management, cloud systems, vendor coordination, and technology guidance under one relationship.</span></div>${pageFooter("Advantage 360")}</section>
${hasHuntressMetrics(project) ? `<section class="pdf-page" data-pdf-page="true"><header class="brandline"><span>${brandIdentityHtml()}</span><span>Security</span></header><header class="section-header"><span class="kicker">Security protection</span><h2>${escapeHtml(response.visible && response.actions.length ? "When a threat showed up, we acted before your team had to." : response.visible ? "When security activity needs attention, there is a team behind the tools." : "Your team can focus on the practice. We watch the security.")}</h2><p>${escapeHtml(response.visible ? securityMessage.subtitle : "Advantage 360 combines layered protection with human monitoring and response so security work stays off your staff's plate.")}</p></header><div class="metrics"><article><strong>${formatMetric(events)}</strong><span>Events analyzed</span><small>Background activity reviewed</small></article><article><strong>${signals}</strong><span>Signals detected</span><small>Activity elevated for review</small></article><article><strong>${investigated}</strong><span>Investigated</span><small>Signals receiving human attention</small></article><article class="${incidents ? "risk" : "good"}"><strong>${incidents}</strong><span>Reported incidents</span><small>${incidents ? "Documented security response" : "No incident required response"}</small></article></div><aside class="security-summary"><strong>Protection is active in the background.</strong><p>Monitoring filters routine activity from the events that deserve investigation so the practice does not have to manage another stream of technical alerts.</p></aside>${incidentStory}${pageFooter("Security")}</section>` : ""}
<section class="pdf-page" data-pdf-page="true"><header class="brandline"><span>${brandIdentityHtml()}</span><span>Technology Health</span></header><header class="section-header"><span class="kicker">Your technology</span><h2>Here’s where your technology stands today.</h2><p>${escapeHtml(technologyHealthIntro(lifecycle.inventoryTotal, agingCount))}</p></header><div class="metrics"><article><strong>${lifecycle.inventoryTotal}</strong><span>Technology assets</span><small>Supporting the practice today</small></article><article class="good"><strong>${lifecycle.current}</strong><span>Healthy assets</span><small>Within the normal age range</small></article><article class="${agingCount ? "attention" : "good"}"><strong>${agingCount}</strong><span>Aging systems</span><small>${agingCount ? "Higher failure risk as they age" : "No aging concern identified"}</small></article><article><strong>${networkDevices || "-"}</strong><span>Network devices</span><small>Supporting your connectivity</small></article></div><div class="health-summary"><aside class="health-note"><strong>${agingCount ? "Planning ahead" : "What this means for you"}</strong><p>${agingCount ? "The goal is to avoid surprises, not create a shopping list. Advantage can help you decide which systems deserve attention first, what can wait, and how to plan replacements around the needs and budget of the practice." : "Your current technology picture gives you a solid starting point. We will continue watching the environment and help you plan ahead as equipment ages or your needs change."}</p><div class="signal-chips"><span>${os.attention ? `${os.attention} operating system item${os.attention === 1 ? " may" : "s may"} need attention` : "Operating systems are current"}</span><span>${storage.attention ? `${storage.attention} storage item${storage.attention === 1 ? " is" : "s are"} worth reviewing` : "Storage looks healthy"}</span></div></aside><div class="device-list">${deviceRows}</div></div>${pageFooter("Technology Health")}</section>
<section class="pdf-page agreement-page" data-pdf-page="true"><header class="brandline"><span>${brandIdentityHtml()}</span><span>IT Agreement</span></header><header class="section-header"><span class="kicker">Advantage 360 IT Agreement</span><h2>Your monthly IT services.</h2><p>The line items below are the services that make up the monthly agreement total.</p></header><div class="agreement-total"><span>Monthly agreement total</span><strong>${escapeHtml(newOwnershipMoney(agreement.monthlyTotal))}</strong></div>${agreementRows(project)}${pageFooter("IT Agreement")}</section>
<section class="pdf-page next-page" data-pdf-page="true"><header class="brandline"><span>${brandIdentityHtml()}</span><span>Next Steps</span></header><div class="next-hero"><span class="kicker">Next steps</span><h2>A clear handoff from here.</h2><p>You now have the technology baseline, the security picture, and the monthly IT agreement in one place. When everything looks right, the last step is to authorize the agreement so Advantage can keep the transition moving.</p></div><div class="next-steps"><article><b>01</b><strong>Review the monthly services</strong><p>Confirm the line items and monthly total match what you expect for the practice.</p></article><article><b>02</b><strong>Ask anything you want clarified</strong><p>We can walk through the technology, agreement, or transition details before you decide.</p></article><article><b>03</b><strong>Authorize when ready</strong><p>Use the agreement link below when you are comfortable moving forward.</p></article></div><section class="authorization-box"><span>Agreement authorization</span><h3>${escapeHtml(newOwnershipMoney(agreement.monthlyTotal))} monthly</h3><p>Review and authorize the Advantage 360 IT agreement using the link below.</p>${authorization}</section><section class="contact-card"><div><span class="kicker">Questions?</span><h3>Patric Beckman</h3><p>Client Success Manager · Advantage Technologies</p></div><div class="contact-details"><strong>877.723.8832 x511</strong><strong>patric.beckman@adv-tech.com</strong><strong>adv.tech</strong></div></section>${pageFooter("Next Steps")}</section>
</main></body></html>`;
}

export async function downloadNewOwnershipPdf(project: Project): Promise<void> {
  await downloadFillableClientPdf(newOwnershipPdfHtml(project), newOwnershipPdfFileTitle(project));
}

export function openNewOwnershipEmailDraft(project: Project): void {
  const agreement = newOwnershipAgreementSummary(project);
  const authorizationUrl = normalizedAgreementAuthorizationUrl(project.newOwnership?.agreementAuthorizationUrl);
  const recipient = project.client.contacts.find((contact) => contact.primary)?.email || project.client.contacts[0]?.email || "";
  const subject = `New Ownership Technology & IT Overview - ${project.client.name}`;
  const body = [
    `Hi${project.client.contacts.find((contact) => contact.primary)?.name ? ` ${project.client.contacts.find((contact) => contact.primary)?.name}` : ""},`,
    "",
    `I attached the New Ownership Technology & IT Overview we reviewed. It brings the current technology environment, security, and the ${newOwnershipMoney(agreement.monthlyTotal)} monthly IT agreement into one place.`,
    authorizationUrl ? "" : "The agreement authorization link is still being added to the report.",
    authorizationUrl ? "You can review and authorize the monthly IT agreement here:" : "",
    authorizationUrl,
    "",
    "If you have any questions about the technology, the agreement, or the transition, just let me know.",
    "",
    "Patric",
  ].filter((line, index, lines) => line !== "" || index === 1 || index === lines.length - 3).join("\n");
  window.location.href = `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
