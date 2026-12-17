"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { hardwareInventoryNarrative } from "../lib/outcomes/hardware-inventory-narrative";
import { APP_VERSION } from "@/lib/app-version";
import { compactCpuModel, compactRam } from "../lib/outcomes/hardware-specs";
import type { ChangeEvent, CSSProperties } from "react";
import type { Finding, Project } from "@/lib/projects/types";
import { categoryLabel, projectWithBuiltOutcome } from "@/lib/outcomes/builder";
import { clientFacingDocumentTitle, downloadOutcomePdf, outstandingHipaaQuestionCount } from "@/lib/outcomes/export-html";
import { downloadInventoryDiagnostics } from "@/lib/outcomes/inventory-diagnostics";
import { downloadPreMeetingOverviewPdf, openPreMeetingEmailDraft, preMeetingHipaaQuestionCount } from "@/lib/outcomes/pre-meeting";
import {
  clientReportAvailable,
  compassLocationSnapshots,
  compassProjectPackages,
  clientDeviceDisplayName,
  deviceTypeLabel,
  deviceTypeLabelForDevice,
  factNumber,
  formatMetric,
  graphicsSummary,
  physicalAssetCounts,
  inventoryReportDevices,
  inventoryReconciliation,
  reportableLifecycleDevices,
  isServerClassDevice,
  lifecycleStatusLabel,
  lifecycleSummary,
  osSupportReason,
  osSupportStatus,
  osSupportStatusLabel,
  osSupportSummary,
  reportReferenceDate,
  sortLifecycleDevices,
  sortLifecycleDevicesByPriority,
  storageAttentionSummary,
  storageStatus,
  storageStatusLabel,
  storageUsageSummary,
  technologyAssessmentAvailable,
  warrantyStatus,
  warrantyStatusLabel,
} from "@/lib/outcomes/client-report-data";
import { scoreHipaaAssessment } from "@/lib/hipaa/engine";
import "./workflow-controls.css";
import { hasHuntressMetrics, clientReportScores, scoreLabel, scoreTone } from "@/lib/outcomes/client-report-score";
import { clientReportPlanActions, technologyPlanningApproach } from "@/lib/outcomes/client-report-plan";
import { formatPlanningAppointment, planningConsultantSentence, scheduledPlanningAppointment } from "@/lib/outcomes/planning-appointment";
import { isNoActionNeeded, planningModeLabel, planningRecommendationMode, planningScheduledLabel, type PlanningRecommendationMode } from "@/lib/outcomes/planning-mode";
import { agingSystemsStatus, networkPresentationMessage, securityIncidentResponseMessage, securityPresentationMessage, securityProtectionStatement } from "@/lib/outcomes/client-report-messaging";
import { ArrowIcon, CheckIcon, SparkIcon } from "./icons";
import { HipaaReviewAndResultsPresentation } from "./hipaa-presentation";
import { RemoteAccessAuditPresentation, RemoteAccessSupportHandoffPresentation } from "./remote-access-audit-presentation";
import { hasRemoteAccessSource, remoteAccessRemovalEntries } from "@/lib/security/remote-access-audit";
import { hasFarPresentationItems } from "@/lib/far/far-review";
import { FarEvidencePresentation } from "./far-evidence-presentation";
import { farTopPriorities, farPriorityStatus } from "@/lib/far/far-priorities";
import { RecapVisual } from "./recap-visual";
import recapStyles from "./recap-visual.module.css";
import { FarTopPrioritiesPresentation } from "./far-top-priorities-presentation";
import { hasSecurityInsights, SecurityInsightsOverview } from "./security-insights-presentation";
import { AnimatedNumber } from "./animated-number";
import { organizationTerm } from "@/lib/projects/client-language";
import { OnsitePlanningScheduler } from "./onsite-planning-scheduler";
import { ReviewOutcomeEditor } from "./review-outcome-editor";
import { getProject } from "@/lib/projects/store";
import { INVENTORY_AGE_OPTIONS, INVENTORY_REVIEW_LABELS, hasReportedInventoryGraphics, inventoryAgeBand, inventoryAgeCounts, inventoryAgeLabel, inventoryReviewKey, inventoryReviewState, withInventoryReviewState, type InventoryReviewState } from "@/lib/outcomes/inventory-review";
import inventoryStyles from "./inventory-review.module.css";
import { HardwareInventoryEditor } from "./hardware-inventory-editor";
import { AgreementBreakdownEditor } from "./agreement-breakdown-editor";
import { AgreementBreakdownPresentation } from "./agreement-breakdown-presentation";
import { includedAgreement } from "@/lib/outcomes/agreement-breakdown";
import type { ProjectAgreementBreakdown } from "@/lib/projects/types";
import { BackupRecoveryPresentation } from "./backup-recovery-presentation";
import { ServerRetirementSlide, ServerRetirementToggle } from "./server-retirement-slide";
import { RETIREMENT_STEPS, includeServerRetirement, isRetirementStep, workloadTopics, type RetirementStep } from "@/lib/server-retirement/review";
import { TechnologyBudgetOutlookPresentation, TechnologyBudgetOutlookToggle } from "./technology-budget-outlook";
import { withManualInventory } from "@/lib/outcomes/manual-inventory";
import type { ProjectManualInventoryDevice } from "@/lib/projects/types";
import { hasAgreedReviewDecisions, hasAgreedReviewPlan } from "@/lib/review-outcomes/model";
import { loadCompassDataset, saveCompassDataset } from "@/lib/compass/store";
import {
  AdvantageStoryPresentation,
  ProposalAuthorizationPresentation,
  ProposalFindingsPresentation,
  ProposalInvestmentPresentation,
  ProposalInvestmentPreview,
  ProposalOverviewPresentation,
  ProposalPlanPresentation,
  ProposalPricingEditor,
  ProposalSecurityAssessmentPresentation,
} from "./proposal-experience";

const STANDARD_SECTIONS = ["overview", "findings", "plan", "recap"] as const;
const CLIENT_REPORT_SECTIONS = ["overview", "security", "backup", "lifecycle", "details", "plan", "recap"] as const;
type PresentationSection = (typeof CLIENT_REPORT_SECTIONS)[number] | (typeof STANDARD_SECTIONS)[number] | "advantage" | "investment" | "authorization" | "hipaa" | "remote-access" | "remote-access-handoff" | "far" | "priorities" | "agreement" | "budget" | RetirementStep;

function sectionsFor(project: Project, includeTechnologyBudgetOutlook = false): PresentationSection[] {
  const retirement = includeServerRetirement(project) ? RETIREMENT_STEPS.map((step) => step.id) : [];
  if (project.type === "inventory-report") return ["details"];
  if (project.type === "server-retirement") return retirement;
  const far: PresentationSection[] = hasFarPresentationItems(project) ? ["far"] : [];
  const hipaa: PresentationSection[] = project.hipaa.enabled ? ["hipaa"] : [];
  const access: PresentationSection[] = hasRemoteAccessSource(project) ? ["remote-access"] : [];
  const support: PresentationSection[] = hasRemoteAccessSource(project) && remoteAccessRemovalEntries(project).length > 0 ? ["remote-access-handoff"] : [];
  if (project.type === "client-report" && clientReportAvailable(project)) {
    const hasBdr = inventoryReportDevices(project).some((device) => device.type === "backup-server");
    const backup: PresentationSection[] = hasBdr ? ["backup"] : [];
    const monitoring: PresentationSection[] = hasHuntressMetrics(project) ? ["security"] : [];
    const beginning: PresentationSection[] = ["overview", ...monitoring, ...backup, "lifecycle", "details"];
    const budget: PresentationSection[] = includeTechnologyBudgetOutlook ? ["budget"] : [];
    const priorities: PresentationSection[] = farTopPriorities(project).length ? ["priorities"] : [];
    const agreement: PresentationSection[] = includedAgreement(project) ? ["agreement"] : [];
    const planning: PresentationSection[] = isNoActionNeeded(project) ? [] : ["plan"];
    return [...beginning, ...retirement, ...hipaa, ...access, ...planning, ...budget, ...priorities, ...agreement, "recap", ...support];
  }
  if (project.type !== "client-report") {
    const technical: PresentationSection[] = technologyAssessmentAvailable(project) ? ["security", "lifecycle", "details"] : [];
    return ["overview", ...far, ...technical, "advantage", "findings", ...hipaa, ...access, "plan", "investment", "authorization", ...support];
  }
  const base: PresentationSection[] = isNoActionNeeded(project)
    ? ["overview", "findings", "recap"]
    : [...STANDARD_SECTIONS];
  const revised: PresentationSection[] = [base[0], ...far, ...base.slice(1)];
  const reviewIndex = revised.includes("plan") ? revised.indexOf("plan") : revised.indexOf("recap");
  return [...revised.slice(0, reviewIndex), ...retirement, ...hipaa, ...access, ...revised.slice(reviewIndex), ...support];
}

function sectionLabel(value: PresentationSection): string {
  const retirementStep = RETIREMENT_STEPS.find((step) => step.id === value);
  if (retirementStep) return retirementStep.label;
  if (value === "overview") return "Introduction";
  if (value === "lifecycle") return "Equipment age";
  if (value === "security") return "Security";
  if (value === "backup") return "Backup & recovery";
  if (value === "details") return "Hardware inventory";
  if (value === "advantage") return "Why Advantage";
  if (value === "investment") return "Investment";
  if (value === "authorization") return "Authorize";
  if (value === "hipaa") return "Security questions";
  if (value === "far") return "Account highlights";
  if (value === "priorities") return "Top 3 priorities";
  if (value === "remote-access") return "Remote access";
  if (value === "remote-access-handoff") return "Access follow-up";
  if (value === "agreement") return "Your services";
  if (value === "budget") return "Budget outlook";
  if (value === "recap") return "Recap";
  return value === "findings" ? "What we found" : "Planning";
}

function presentationType(project: Project): string {
  if (project.type === "client-report") return "Client technology review";
  if (project.type === "legacy-modernization") return "Modernized proposal";
  return "Advantage 360 proposal";
}

function severityCount(findings: Finding[], severity: Finding["severity"]): number {
  return findings.filter((item) => item.severity === severity).length;
}

function preparedDate(project: Project): string {
  const source = project.presentation.publishedAt || project.updatedAt || project.createdAt;
  const value = new Date(source);
  if (Number.isNaN(value.getTime())) return "Prepared";
  return `Prepared ${new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(value)}`;
}

function LifecycleStatus({ value, label }: { value: "current" | "due-soon" | "overdue" | "unknown"; label?: string }) {
  return <span className={`device-status device-status-${value}`}>{label || lifecycleStatusLabel(value)}</span>;
}

function WarrantyStatusBadge({ device, project }: { device: ReturnType<typeof reportableLifecycleDevices>[number]; project: Project }) {
  const status = warrantyStatus(device, reportReferenceDate(project));
  return <span className={`warranty-status warranty-status-${status}`}><b>{warrantyStatusLabel(status)}</b><small>{device.warrantyExpires || "Warranty date not listed"}</small></span>;
}

function StorageStatusBadge({ device }: { device: ReturnType<typeof inventoryReportDevices>[number] }) {
  const status = storageStatus(device);
  const detail = storageUsageSummary(device);
  if (!detail) return <span className="storage-not-reported">—</span>;
  return <span className={`storage-status storage-status-${status}`}><b>{storageStatusLabel(status)}</b><small>{detail}</small></span>;
}

function OsSupportBadge({ device }: { device: ReturnType<typeof inventoryReportDevices>[number] }) {
  const status = osSupportStatus(device);
  const visualStatus = /Windows\s*10/i.test(device.os || "") ? "unsupported" : /Windows\s*11/i.test(device.os || "") ? "supported" : status;
  return <span className={`os-support-status os-support-status-${visualStatus}`}><b>{device.os || "Not reported"}</b><small>{osSupportStatusLabel(status)} · {osSupportReason(device)}</small></span>;
}

function HealthStatusCard({ status, label, detail, className = "", tone = "good" }: { status: string; label: string; detail: string; className?: string; tone?: string }) {
  return <article className={`health-score-card status-only ${tone} ${className}`}><span>{label}</span><strong>{status}</strong><small>{detail}</small></article>;
}


function AgingSystemsCard({ detail, tone }: { detail: string; tone: "healthy" | "attention" | "priority" }) {
  return <article className={`aging-systems-card ${tone}`}><span className="aging-systems-icon" aria-hidden="true">↻</span><strong>{tone === "healthy" ? "Healthy Systems" : "Aging Systems"}</strong><small>{detail}</small></article>;
}

function ClientReportOverview({ project }: { project: Project }) {
  const lifecycle = lifecycleSummary(project);
  const hipaa = scoreHipaaAssessment(project.hipaa);
  const scores = clientReportScores(project);
  const incidents = factNumber(project, "huntress.incidentsReported");
  const agingSystems = agingSystemsStatus(project);
  const healthPriorities = lifecycle.overdue + lifecycle.dueSoon;
  const scope = scores.security === null ? "Equipment age, infrastructure health, and next-step priorities." : project.hipaa.enabled
    ? "Security, equipment age, protection checkpoints, and next-step priorities."
    : "Security, equipment age, infrastructure health, and next-step priorities.";
  return (
    <div className="presentation-health-cover">
      <div className="health-cover-main">
        <section className="health-cover-intro">
          <span className="presentation-kicker">Technology overview · Prepared for {project.client.name}</span>
          <h1>Technology<br />Health Review</h1>
          <p>{scope}</p>
          <div className="presentation-periods"><span>{preparedDate(project)}</span></div>
        </section>
        <article className={`overall-health-score ${scoreTone(scores.overall)}`} style={{ "--score-value": scores.overall } as CSSProperties}>
          <span>{scores.provisional ? "Provisional score" : "Overall technology health"}</span>
          <div><strong><AnimatedNumber value={scores.overall} delay={180} duration={1050} /></strong><em>/100</em></div>
          <b>{scoreLabel(scores.overall)}</b>
          <small>{scores.security === null ? "Based on equipment health and any completed safeguards review." : scores.provisional ? "The technology baseline will update after the security conversation is completed." : "A combined view of protection, equipment health, and the completed security review."}</small>
        </article>
        <div className={`health-score-card-grid ${project.hipaa.enabled ? "" : "without-hipaa"}`}>
          {scores.security !== null && <HealthStatusCard status={scoreLabel(scores.security)} label="Security protection" detail="Monitoring, response, and reported incidents" className="security" tone={scoreTone(scores.security)} />}
          <HealthStatusCard status={scoreLabel(scores.network)} label="Network & equipment age" detail={`${lifecycle.current} healthy · ${healthPriorities} aging systems · critical systems weighted`} className="network" tone={scoreTone(scores.network)} />
          {project.hipaa.enabled && <HealthStatusCard status={`${hipaa.assessedQuestionCount} reviewed`} label="Security questions" detail={`${hipaa.notYetAssessedCount} questions awaiting follow-up`} className="compliance" tone={scoreTone(hipaa.completionPercentage)} />}
          <AgingSystemsCard detail={agingSystems.detail} tone={agingSystems.tone} />
        </div>
      </div>
      <div className="health-evidence-strip four-up">
        <span><strong><AnimatedNumber value={lifecycle.inventoryTotal} delay={410} /></strong> managed assets</span>
        <span className="healthy"><strong><AnimatedNumber value={lifecycle.current} delay={470} /></strong> healthy</span>
        <span className="attention"><strong><AnimatedNumber value={healthPriorities} delay={530} /></strong> health priorities</span>
        {scores.security !== null && <span className={incidents ? "risk" : "healthy"}><strong><AnimatedNumber value={incidents} delay={590} /></strong> security incidents</span>}
      </div>
    </div>
  );
}

function SecurityPresentation({ project }: { project: Project }) {
  if (hasSecurityInsights(project)) return <SecurityInsightsOverview project={project} />;
  const events = factNumber(project, "huntress.eventsAnalyzed");
  const signals = factNumber(project, "huntress.signalsDetected");
  const investigated = factNumber(project, "huntress.signalsInvestigated");
  const incidents = factNumber(project, "huntress.incidentsReported");
  const entities = factNumber(project, "huntress.entitiesProtected");
  const canaries = factNumber(project, "huntress.canaryFiles");
  const endpoints = factNumber(project, "huntress.canaryEndpoints");
  const malware = factNumber(project, "huntress.malwareFilesBlocked");
  const antivirusEvents = factNumber(project, "huntress.antivirusEvents");
  const autorunEvents = factNumber(project, "huntress.autorunEvents");
  const autorunSignals = factNumber(project, "huntress.autorunSignals");
  const processEvents = factNumber(project, "huntress.processEvents");
  const processSignals = factNumber(project, "huntress.processSignals");
  const message = securityPresentationMessage(project);
  const incidentResponse = securityIncidentResponseMessage(project);
  return (
    <div className={`presentation-section-layout message-${message.tone}`}>
      <div className="presentation-section-heading"><span className="presentation-kicker">Security protection</span><h2>{message.title}</h2><p>{message.subtitle}</p></div>
      <div className="security-funnel-visual" aria-label={`${events} events became ${signals} signals and ${incidents} incidents`}>
        <div className="security-funnel-step events"><strong><AnimatedNumber value={events} delay={210} duration={1100} format={(current) => formatMetric(Math.round(current))} /></strong><span>Events analyzed</span><small>Across <AnimatedNumber value={entities} delay={360} /> protected entities</small></div>
        <div className="security-funnel-arrow">→</div>
        <div className="security-funnel-step signals"><strong><AnimatedNumber value={signals} delay={430} /></strong><span>Signals detected</span><small><AnimatedNumber value={investigated} delay={560} /> required investigation</small></div>
        <div className="security-funnel-arrow">→</div>
        <div className={`security-funnel-step incidents ${incidents ? "risk" : "healthy"}`}><strong><AnimatedNumber value={incidents} delay={650} /></strong><span>Incidents reported</span><small>{incidents ? incidentResponse.status : "No targeted attacks reported"}</small></div>
      </div>
      <div className="security-feature-grid">
        <article className="ransomware-feature"><div className="security-feature-icon">R</div><div><span>Ransomware early warning</span><div className="security-feature-metrics"><div><strong><AnimatedNumber value={canaries} delay={520} /></strong><small>Canary files monitored</small></div><i aria-hidden="true" /><div><strong><AnimatedNumber value={endpoints || entities} delay={610} /></strong><small>Protected endpoints</small></div></div><p>Hidden early-warning files are monitored for changes associated with ransomware, helping isolate activity before it spreads.</p></div></article>
        <article className="antivirus-feature"><div className="security-feature-icon">AV</div><div><span>Managed antivirus</span><h3><AnimatedNumber value={malware} delay={590} /> malware file{malware === 1 ? "" : "s"} automatically blocked</h3><p><AnimatedNumber value={antivirusEvents} delay={680} /> antivirus event{antivirusEvents === 1 ? " was" : "s were"} processed, with protection acting before a blocked file could execute.</p></div></article>
      </div>
      <div className={`security-monitoring-row ${incidentResponse.visible ? "with-incident" : "without-incident"}`}>
        <div className="security-activity-strip"><span><strong><AnimatedNumber value={autorunEvents} delay={700} format={(current) => formatMetric(Math.round(current))} /></strong><small>Autorun events</small><em><AnimatedNumber value={autorunSignals} delay={780} /> signals</em></span><span><strong><AnimatedNumber value={processEvents} delay={760} format={(current) => formatMetric(Math.round(current))} /></strong><small>Process events</small><em><AnimatedNumber value={processSignals} delay={840} /> signals</em></span>{!incidentResponse.visible && <p>Additional monitoring looks for persistence and suspicious processes that may appear before a larger incident.</p>}</div>
        {incidentResponse.visible && <article className={`security-incident-response ${incidentResponse.actions.length ? "completed" : "reviewed"}`}><div className="security-response-copy"><span>Security team response</span><h3>{incidentResponse.title}</h3><p>{incidentResponse.summary}</p></div><div className="security-response-details">{incidentResponse.device && <div><small>Affected computer</small><strong>{incidentResponse.device}</strong></div>}{incidentResponse.threat && <div><small>Threat identified</small><strong>{incidentResponse.threat}</strong></div>}<div className="response-status"><small>Outcome</small><strong>{incidentResponse.status}</strong></div></div>{incidentResponse.actions.length > 0 && <div className="security-response-actions"><span>Actions taken</span><div>{incidentResponse.actions.map((action) => <small key={action}><b>✓</b>{action}</small>)}</div></div>}</article>}
      </div>
      <aside className="security-protection-statement"><span>Keeping your protection complete</span><p>{securityProtectionStatement(project)}</p></aside>
    </div>
  );
}

function LifecyclePresentation({ project }: { project: Project }) {
  const lifecycle = lifecycleSummary(project);
  const devices = sortLifecycleDevices(reportableLifecycleDevices(project));
  const replacements = devices.filter((device) => device.lifecycleStatus === "overdue");
  const sourceReportedReplacementCount = Math.max(lifecycle.overdue, replacements.length);
  const unmatchedReplacementCount = Math.max(0, sourceReportedReplacementCount - replacements.length);
  const nextDevices = devices.filter((device) => device.lifecycleStatus === "due-soon").slice(0, 4);
  const inventory = inventoryReportDevices(project);
  const { workstations, servers, backupServers } = physicalAssetCounts(project);
  const vms = inventory.filter((device) => device.type === "vm").length;
  const network = factNumber(project, "scalepad.networkDevices");
  const message = networkPresentationMessage(project);
  const segment = (count: number) => lifecycle.total ? `${Math.max(0, (count / lifecycle.total) * 100)}%` : "0%";
  return (
    <div className={`presentation-section-layout message-${message.tone}`}>
      <div className="presentation-section-heading network-health-heading"><span className="presentation-kicker">Equipment age & replacement planning</span><h2>{message.title}</h2><p>{message.subtitle}</p></div>
      <div className="network-health-overview">
        <div className="lifecycle-health-score"><strong><AnimatedNumber value={lifecycle.healthyPercentage} delay={180} suffix="%" /></strong><span>currently healthy</span><small><AnimatedNumber value={lifecycle.current} delay={300} /> of <AnimatedNumber value={lifecycle.assessed} delay={360} /> age-assessed physical assets are healthy{lifecycle.unknown ? <> · <AnimatedNumber value={lifecycle.unknown} delay={390} /> need age data</> : null}</small></div>
        <div className="lifecycle-story">
          <div className="lifecycle-segmented-bar"><span className="current" style={{ width: segment(lifecycle.current) }} /><span className="due-soon" style={{ width: segment(lifecycle.dueSoon) }} /><span className="overdue" style={{ width: segment(lifecycle.overdue) }} /><span className="unknown" style={{ width: segment(lifecycle.unknown) }} /></div>
          <div className="lifecycle-legend"><span className="current"><b><AnimatedNumber value={lifecycle.current} delay={430} /></b> Healthy now</span><span className="due-soon"><b><AnimatedNumber value={lifecycle.dueSoon} delay={500} /></b> Plan soon</span><span className="overdue"><b><AnimatedNumber value={lifecycle.overdue} delay={570} /></b> Replace now</span><span className="unknown"><b><AnimatedNumber value={lifecycle.unknown} delay={640} /></b> Age to verify</span></div>
        </div>
      </div>
      <div className="environment-count-strip server-first"><span className="server-count"><strong><AnimatedNumber value={servers} delay={520} /></strong>Primary server{servers === 1 ? "" : "s"}</span>{backupServers > 0 && <span className="backup-server-count"><strong><AnimatedNumber value={backupServers} delay={560} /></strong>Cloud Plus backup server{backupServers === 1 ? "" : "s"}</span>}<span><strong><AnimatedNumber value={workstations} delay={600} /></strong>Workstations</span>{vms > 0 && <span><strong><AnimatedNumber value={vms} delay={650} /></strong>Virtual machines</span>}{network > 0 && <span><strong><AnimatedNumber value={network} delay={700} /></strong>Network devices</span>}</div>
      {sourceReportedReplacementCount > 0 && <section className="replacement-overview"><div><span className="presentation-kicker">Replace now</span><h3>{sourceReportedReplacementCount} system{sourceReportedReplacementCount === 1 ? " is" : "s are"} at replacement age</h3><p>Server-class systems require a next-step decision: replace, migrate, or safely retire. Other aged computers can be included in the same plan.{unmatchedReplacementCount ? ` ${replacements.length} named system${replacements.length === 1 ? " was" : "s were"} matched safely to the current inventory; ${unmatchedReplacementCount} source-reported priorit${unmatchedReplacementCount === 1 ? "y remains" : "ies remain"} unmatched and should be confirmed before sharing.` : ""}</p></div>{replacements.length > 0 && <div className="replacement-device-grid">{replacements.map((device, index) => <article className={device.type === "server" ? "priority-server" : device.type === "backup-server" ? "priority-backup-server" : ""} key={`${device.type}-${device.name}`}><b>{String(index + 1).padStart(2, "0")}</b><div><span>{device.type === "server" ? "Primary server" : device.type === "backup-server" ? "Cloud Plus backup server" : deviceTypeLabel(device.type)}</span><h4>{clientDeviceDisplayName(device)}</h4><p>{device.make} {device.model}</p><small>{[device.location, device.age && device.age > 0 ? `${device.age} years old` : "Original ship date not listed", device.warrantyExpires ? `Warranty ${device.warrantyExpires}` : "", osSupportStatus(device) === "unsupported" ? "OS end of support" : osSupportStatus(device) === "ending-soon" ? "OS planning concern" : ""].filter(Boolean).join(" · ")}</small></div><LifecycleStatus value={device.lifecycleStatus} label={isServerClassDevice(device) ? "Plan next step" : undefined} /></article>)}</div>}</section>}
      {nextDevices.length > 0 && <div className="next-device-strip"><span>Plan soon by age</span><div>{nextDevices.map((device) => <article key={`${device.type}-${device.name}`}><div><h3>{clientDeviceDisplayName(device)}</h3><LifecycleStatus value={device.lifecycleStatus} /></div><small>{device.age ? `${device.age} years old` : device.type}</small></article>)}</div></div>}
    </div>
  );
}

function DeviceDetailPresentation({ project, onUpdate }: { project: Project; onUpdate?: (project: Project) => void }) {
  const standaloneInventory = project.type === "inventory-report";
  const [healthFilter, setHealthFilter] = useState<"all" | "storage" | "os">("all");
  const [reviewFilter, setReviewFilter] = useState<"all" | "retire" | "remove">("all");
  const [search, setSearch] = useState("");
  const editable = Boolean(onUpdate);
  const [filter, setFilter] = useState<"all" | "current" | "due-soon" | "overdue" | "unknown" | "storage" | "os">("all");
  const devices = useMemo(() => sortLifecycleDevicesByPriority(inventoryReportDevices(project)), [project]);
  const lifecycle = lifecycleSummary(project);
  const storage = storageAttentionSummary(project);
  const osSupport = osSupportSummary(project);
  const hasServer = devices.some(isServerClassDevice);
  const hardwareNarrative = hardwareInventoryNarrative({
    totalAssets: devices.length,
    physicalAssets: lifecycle.total,
    virtualAssets: devices.filter((device) => device.type === "vm").length,
    healthyNow: lifecycle.current,
    planSoon: lifecycle.dueSoon,
    replaceNow: lifecycle.overdue,
    ageToVerify: lifecycle.unknown,
    osAttention: osSupport.attention,
    storageAttention: storage.attention,
    storageReported: storage.reported,
  });
  const ageCounts = inventoryAgeCounts(devices.map(inventoryAgeBand));
  const filteredDevices = useMemo(() => {
    const ageDevices = filter === "all" || filter === "storage" || filter === "os" ? devices
      : devices.filter((device) => (standaloneInventory ? inventoryAgeBand(device) : device.lifecycleStatus) === filter);
    const health = standaloneInventory ? healthFilter : filter;
    if (health === "storage") {
      const storageDevices = ageDevices.filter((device) => {
        const status = storageStatus(device);
        return storage.attention ? status === "watch" || status === "critical" : status !== "unknown";
      });
      return storageDevices.sort((a, b) => {
        const aStatus = storageStatus(a) === "critical" ? 0 : storageStatus(a) === "watch" ? 1 : 2;
        const bStatus = storageStatus(b) === "critical" ? 0 : storageStatus(b) === "watch" ? 1 : 2;
        if (aStatus !== bStatus) return aStatus - bStatus;
        return (b.storagePercent || 0) - (a.storagePercent || 0);
      });
    }
    if (health === "os") {
      const osDevices = ageDevices.filter((device) => {
        const status = osSupportStatus(device);
        return osSupport.attention ? status === "unsupported" || status === "ending-soon" : status !== "unknown";
      });
      return osDevices.sort((a, b) => {
        const priority = (device: (typeof devices)[number]) => osSupportStatus(device) === "unsupported" ? 0 : osSupportStatus(device) === "ending-soon" ? 1 : 2;
        const status = priority(a) - priority(b);
        return status || a.name.localeCompare(b.name);
      });
    }
    return ageDevices;
  }, [devices, filter, healthFilter, standaloneInventory, osSupport.attention, storage.attention]);
  const term = search.trim().toLowerCase();
  const visibleDevices = filteredDevices.filter((device) =>
    (reviewFilter === "all" || inventoryReviewState(project, device) === reviewFilter) &&
    (!term || [device.name, device.serial, device.location, device.user, device.model].some((field) => field?.toLowerCase().includes(term))));
  const markedCounts = { retire: 0, remove: 0 };
  for (const device of devices) {
    const state = inventoryReviewState(project, device);
    if (state !== "keep") markedCounts[state]++;
  }
  const filterLabel = filter === "all" ? "all assets" : filter === "current" ? "healthy assets" : filter === "due-soon" ? "plan-soon assets" : filter === "overdue" ? "replace-now assets" : filter === "unknown" ? "assets needing age data" : filter === "os" ? osSupport.attention ? "operating-system concerns" : "assets with reported operating systems" : storage.attention ? "storage-attention assets" : "assets with reported storage";
  const cards = [
    { key: "all" as const, label: "Total assets", value: devices.length, className: "" },
    { key: "current" as const, label: "Healthy now", value: lifecycle.current, className: "healthy" },
    { key: "due-soon" as const, label: "Plan soon", value: lifecycle.dueSoon, className: "attention" },
    { key: "overdue" as const, label: "Replace now", value: lifecycle.overdue, className: "risk" },
    { key: "unknown" as const, label: "Age to verify", value: lifecycle.unknown, className: "unknown" },
  ];
  return (
    <div className="presentation-section-layout">
      {standaloneInventory ? <div className={inventoryStyles.toolbar} data-presentation-interactive="true">
        <div className={inventoryStyles.ageStrip} role="group" aria-label="Filter equipment by age">
          {INVENTORY_AGE_OPTIONS.map(({ key, label }) => <button key={key} type="button" data-age={key}
            aria-pressed={filter === key} onClick={() => setFilter(key)}>
            <strong>{ageCounts[key]}</strong><span>{label}</span>
          </button>)}
        </div>
        <div className={inventoryStyles.tools}>
          <label className={inventoryStyles.search}>Find a device
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, serial, user or location" />
          </label>
          {(storage.reported > 0 || osSupport.reported > 0) && <label className={inventoryStyles.toolSelect}>Health checks
            <select value={healthFilter} onChange={(event) => setHealthFilter(event.target.value as typeof healthFilter)}>
              <option value="all">All checks</option>
              {storage.reported > 0 && <option value="storage">Storage · {storage.attention ? storage.attention + " to review" : storage.reported + " reported"}</option>}
              {osSupport.reported > 0 && <option value="os">OS support · {osSupport.attention ? osSupport.attention + " to review" : osSupport.reported + " reported"}</option>}
            </select></label>}
          <label className={inventoryStyles.toolSelect}>Review status
            <select value={reviewFilter} onChange={(event) => setReviewFilter(event.target.value as typeof reviewFilter)}>
              <option value="all">All statuses</option>
              <option value="retire">To retire ({markedCounts.retire})</option>
              <option value="remove">To remove ({markedCounts.remove})</option>
            </select></label>
        </div>
      </div> : <>
      <div className="presentation-section-heading"><span className="presentation-kicker">Hardware inventory</span><h2>{hardwareNarrative.title}</h2><p>{hardwareNarrative.subtitle}</p></div>
      <div className="hardware-summary-ribbon five-up" role="group" aria-label="Filter hardware inventory by age status">{cards.map((card) => <button type="button" key={card.key} className={`${card.className} ${filter === card.key ? "active" : ""}`.trim()} aria-pressed={filter === card.key} onClick={() => setFilter(card.key)}><strong>{card.value}</strong><span>{card.label}</span></button>)}</div>
      <div className="inventory-health-panels">
        {storage.reported > 0 && <button type="button" className={`storage-attention-panel ${storage.attention ? "has-attention" : "healthy"} ${filter === "storage" ? "active" : ""}`} aria-pressed={filter === "storage"} onClick={() => setFilter("storage")}><div><span className="presentation-kicker">Storage capacity</span><strong>{storage.attention ? `${storage.attention} device${storage.attention === 1 ? " needs" : "s need"} storage attention` : "Reported storage capacity is healthy"}</strong><small>Storage pressure is tracked separately from age-based replacement planning and does not change a replacement status by itself.</small></div><div className="storage-attention-metrics"><span className="critical"><b>{storage.critical}</b>Critical</span><span className="watch"><b>{storage.watch}</b>Watch</span><span className="healthy"><b>{storage.healthy}</b>Healthy</span></div></button>}
        {osSupport.reported > 0 && <button type="button" className={`os-support-panel ${osSupport.attention ? "has-attention" : "healthy"} ${filter === "os" ? "active" : ""}`} aria-pressed={filter === "os"} onClick={() => setFilter("os")}><div><span className="presentation-kicker">OS support</span><strong>{osSupport.attention ? `${osSupport.attention} device${osSupport.attention === 1 ? " needs" : "s need"} operating-system attention` : "Reported operating systems are supported"}</strong><small>Windows 8 / 8.1, Windows 10, and Server 2012 are end-of-support concerns. Server 2016 and Windows 11 Home are highlighted for planning.</small></div><div className="os-support-metrics"><span className="unsupported"><b>{osSupport.endOfSupport}</b>End of support</span><span className="planning"><b>{osSupport.planning}</b>Planning</span><span className="supported"><b>{osSupport.supported}</b>Supported</span></div></button>}
      </div>
      {editable && <div className={inventoryStyles.reviewTools} data-presentation-interactive="true">
        <label className={inventoryStyles.search}>Find a device<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, serial, user or location" /></label>
        <div className={inventoryStyles.filters} role="group" aria-label="Filter inventory review marks">
          {(["all", "retire", "remove"] as const).map((value) => <button key={value} type="button" aria-pressed={reviewFilter === value}
            onClick={() => setReviewFilter(value)}>{value === "all" ? "All devices" : INVENTORY_REVIEW_LABELS[value]}<span>{value === "all" ? devices.length : markedCounts[value]}</span></button>)}
        </div>
      </div>}
      </>}
      {standaloneInventory ? (filter !== "all" || healthFilter !== "all" || reviewFilter !== "all" || Boolean(term)) &&
        <div className={inventoryStyles.resultCount}><span>Showing {visibleDevices.length} of {devices.length} devices</span>
          <button type="button" onClick={() => { setFilter("all"); setHealthFilter("all"); setReviewFilter("all"); setSearch(""); }}>Clear filters</button>
        </div> : <div className="inventory-filter-status"><strong>Showing {visibleDevices.length}</strong><span>{filterLabel}, sorted by priority</span></div>}
      {!devices.length ? <div className="hardware-empty-state"><strong>The inventory summary was read, but the detailed device rows could not be structured.</strong><p>Attach a ScalePad PDF or supported device spreadsheet to populate the named inventory. The summary counts remain available for the review.</p></div> : visibleDevices.length ? <div className={`presentation-device-table-wrap ${inventoryStyles.tableWrap}`}><table className="presentation-device-table"><thead><tr><th>Device</th><th>Type</th><th>Device model</th><th>CPU / RAM</th><th>Storage</th><th>Operating system & support</th><th>Age</th><th>Warranty status</th><th>Last check-in</th><th>Age status</th></tr></thead><tbody>{visibleDevices.map((device, index) => {
        const state = inventoryReviewState(project, device);
        const showGraphics = standaloneInventory ? hasReportedInventoryGraphics(device.graphics) : Boolean(device.graphics);
        const ageLabel = device.type === "vm" ? "Virtual machine" : standaloneInventory
          ? inventoryAgeLabel(inventoryAgeBand(device)) ?? "Not age-rated" : undefined;
        return <tr data-review={state} className={`device-row-${device.lifecycleStatus} device-row-type-${device.type} device-row-os-${osSupportStatus(device)}`} style={{ "--row-delay": `${Math.min(index, 18) * 38}ms` } as CSSProperties} key={inventoryReviewKey(device)}><td><strong>{clientDeviceDisplayName(device)}</strong><small>{[device.location, device.user || device.serial].filter(Boolean).join(" · ")}</small>
          {editable ? <label className={inventoryStyles.mark} data-state={state} data-presentation-interactive="true">
            <select aria-label={`Review action for ${device.name}${device.location ? " at " + device.location : ""}`} value={state}
              onChange={(event) => onUpdate?.(withInventoryReviewState(getProject(project.id) ?? project, device, event.target.value as InventoryReviewState))}>
              {(["keep", "retire", "remove"] as const).map((option) => <option key={option} value={option}>{INVENTORY_REVIEW_LABELS[option]}</option>)}
            </select></label> : state !== "keep" && <small>{INVENTORY_REVIEW_LABELS[state]}</small>}</td><td><span className={standaloneInventory ? inventoryStyles.deviceType : `device-type-badge ${device.type}`}>{deviceTypeLabelForDevice(device)}</span></td><td><span>{`${device.make} ${device.model}`.trim() || (device.type === "vm" ? "Virtual Machine" : "Not included in source export")}</span>{showGraphics && <small className="presentation-model-gpu" title={device.graphics}>GPU · {graphicsSummary(device.graphics)}</small>}</td><td><span className="presentation-compute-specs" title={device.cpu || undefined}><strong>CPU {compactCpuModel(device.cpu) || "—"}</strong><small>RAM {compactRam(device.ram) || "—"}</small></span></td><td><StorageStatusBadge device={device} /></td><td><OsSupportBadge device={device} /></td><td>{device.type === "vm" ? device.age ? `${device.age} years (VM)` : "Host dependent" : device.age && device.age > 0 ? `${device.age} years` : "Original ship date not listed"}</td><td>{device.type === "vm" ? <span className="warranty-status warranty-status-unknown"><b>Virtual machine</b><small>Host hardware determines age planning</small></span> : <WarrantyStatusBadge device={device} project={project} />}</td><td>{device.lastCheckIn || "—"}</td><td><LifecycleStatus value={device.lifecycleStatus} label={ageLabel} /></td></tr>;
      })}</tbody></table></div> : <div className="hardware-empty-state filtered"><strong>No devices match this filter.</strong><p>Adjust the filters or search to see other devices.</p></div>}
    </div>
  );
}

function LocationPresentation({ project }: { project: Project }) {
  const locations = compassLocationSnapshots(project);
  const projects = compassProjectPackages(project);
  const devices = inventoryReportDevices(project);
  return <div className="presentation-section-layout location-presentation">
    <div className="presentation-section-heading"><span className="presentation-kicker">Location-specific review</span><h2>Each site stays distinct.</h2><p>Named locations are shown separately so server, workstation, equipment-age, operating-system, storage, and agreed-plan details do not get mixed into one oversized list.</p></div>
    <div className="presentation-location-grid">{locations.map((location) => {
      const ids = new Set(location.deviceIds);
      const locationDevices = devices.filter((device) => device.sourceDeviceId ? ids.has(device.sourceDeviceId) : device.location === location.name);
      const locationProjects = projects.filter((item) => item.locationIds.includes(location.id));
      return <article key={location.id}>
        <header><div><span>Location</span><h3>{location.name}</h3></div><strong>{location.deviceIds.length} devices</strong></header>
        <div className="presentation-location-metrics"><span><b>{location.physicalServers}</b>Physical servers</span><span><b>{location.virtualServers}</b>Virtual servers</span><span><b>{location.replaceNow}</b>Replace now</span><span><b>{location.planSoon}</b>Plan soon</span><span><b>{location.windows10}</b>Windows 10</span><span><b>{location.storageAttention}</b>Storage</span></div>
        {locationProjects.length > 0 && <div className="presentation-location-projects"><span className="presentation-location-subhead">Location project plan</span>{locationProjects.slice(0, 4).map((item) => <div key={item.id}><strong>{item.title}</strong><small>{item.source === "review-outcome" ? "Agreed plan" : "Technical finding"} · {item.timing} · {item.quoted ? "Quoted" : "Not quoted"}</small></div>)}{locationProjects.length > 4 && <small className="presentation-location-more">+ {locationProjects.length - 4} additional grouped projects in the plan</small>}</div>}
        <div className="presentation-location-device-list">{locationDevices.slice(0, 8).map((device) => <span key={device.sourceDeviceId || `${device.type}-${device.name}`}><strong>{clientDeviceDisplayName(device)}</strong><small>{deviceTypeLabelForDevice(device)} · {device.lifecycleStatus === "overdue" ? "Replace now" : device.lifecycleStatus === "due-soon" ? "Plan soon" : device.type === "vm" ? "Virtual" : "Current"}</small></span>)}</div>
        {locationDevices.length > 8 && <small className="presentation-location-more">+ {locationDevices.length - 8} additional devices in the detailed inventory</small>}
      </article>;
    })}</div>
  </div>;
}

function PlanPresentation({ project, onUpdate }: { project: Project; onUpdate: (project: Project) => void }) {
  if (project.type !== "client-report") return <ProposalPlanPresentation project={project} />;
  if (project.type !== "client-report") {
    return <div className="presentation-section-layout"><div className="presentation-section-heading"><span className="presentation-kicker">Planning</span><h2>Turn the review into a practical roadmap.</h2><p>A focused plan connected directly to the security, network-health, and readiness findings.</p></div><div className="presentation-plan">{project.recommendations.map((item, index) => <article key={item.id}><b>{String(index + 1).padStart(2, "0")}</b><div><h3>{item.title}</h3><p>{item.clientValue}</p></div></article>)}</div>{(project.pricing.monthly > 0 || project.pricing.oneTime > 0) && <div className="presentation-investment"><span><small>Monthly investment</small><strong>${project.pricing.monthly.toLocaleString("en-US", { minimumFractionDigits: 2 })}</strong></span><span><small>One-time investment</small><strong>${project.pricing.oneTime.toLocaleString("en-US", { minimumFractionDigits: 2 })}</strong></span></div>}</div>;
  }
  const actions = clientReportPlanActions(project);
  const projectPackages = compassProjectPackages(project);
  const locationNameById = new Map(compassLocationSnapshots(project).map((location) => [location.id, location.name]));
  const lifecycle = lifecycleSummary(project);
  const hipaa = scoreHipaaAssessment(project.hipaa);
  const incidents = factNumber(project, "huntress.incidentsReported");
  const incidentResponse = securityIncidentResponseMessage(project);
  const healthPriorities = lifecycle.overdue + lifecycle.dueSoon;
  const osSupport = osSupportSummary(project);
  const approach = technologyPlanningApproach(project);
  const securityFollowUps = incidents && !incidentResponse.actions.length ? incidents : 0;
  const hipaaFollowUps = project.hipaa.enabled ? hipaa.notYetAssessedCount + hipaa.counts.no + hipaa.counts.partially : 0;
  const agreedPlan = hasAgreedReviewPlan(project.reviewOutcome);
  const agreedDecisions = agreedPlan && hasAgreedReviewDecisions(project.reviewOutcome);
  const noActionNeeded = isNoActionNeeded(project);
  const hasActionItems = !noActionNeeded && (agreedPlan || healthPriorities > 0 || osSupport.attention > 0 || securityFollowUps > 0 || hipaaFollowUps > 0);
  const hasHardwareActions = healthPriorities > 0;
  const headline = noActionNeeded ? "No immediate technology project needed" : agreedPlan ? agreedDecisions ? "Agreed technology roadmap" : "Agreed next step" : hasHardwareActions ? approach.title : hasActionItems ? "What should happen next" : approach.title;
  const intro = noActionNeeded
    ? "Your technology environment is currently in good health. No immediate hardware or technology project is needed. Routine administrative or compliance follow-up identified in the report can still be addressed without creating a major project."
    : agreedPlan
    ? project.reviewOutcome.meetingSummary || "The technical findings were reviewed and converted into the plan agreed with the client."
    : hasHardwareActions
      ? approach.intro
      : hasActionItems
        ? "A guided planning session with Advantage's Technology Consultant team will turn the findings into clear decisions and next steps."
        : approach.intro;
  return <div className={`presentation-section-layout client-action-plan ${hasActionItems ? "action-mode" : "healthy-mode"}`}>
    <div className="planning-hero-grid">
      <div className="presentation-section-heading"><span className="presentation-kicker">Planning</span><h2>{headline}</h2><p>{intro}</p></div>
      {noActionNeeded ? <section className="planning-consultation-banner">
        <div><span className="presentation-kicker">Review outcome</span><h3>No immediate technology project needed</h3><p>Continue normal monitoring, maintenance, security protection, and support, address routine follow-up identified in the report, then revisit the environment at the next scheduled review.</p></div>
      </section> : agreedPlan ? <section className="planning-consultation-banner agreed-plan-banner">
        <div><span className="presentation-kicker">{project.reviewOutcome.status === "confirmed" ? "Confirmed with client" : "Draft client plan"}</span><h3>Agreed next step</h3><p>{project.reviewOutcome.agreedNextStep || "Complete the recorded decisions and confirm progress at the next review checkpoint."}</p></div>
        <div className="planning-session-outcomes">{actions.slice(0, 4).map((item) => <span key={item.id}>{item.title}</span>)}</div>
      </section> : hasHardwareActions && (approach.mode === "onsite-project" || approach.mode === "remote-estimate") ? <OnsitePlanningScheduler
        project={project}
        onUpdate={onUpdate}
        title={approach.consultationTitle}
        copy={approach.consultationCopy}
        outcomes={approach.sessionOutcomes}
      /> : <section className="planning-consultation-banner">
        <div><span className="presentation-kicker">{hasActionItems ? "Recommended next step" : "Current recommendation"}</span><h3>{hasHardwareActions ? approach.consultationTitle : hasActionItems ? "Meet with your Technology Consultant" : approach.consultationTitle}</h3><p>{hasHardwareActions ? approach.consultationCopy : hasActionItems ? "Your consultant will review the open findings, answer questions, and confirm the appropriate next steps." : approach.consultationCopy}</p></div>
        <div className="planning-session-outcomes">{(hasHardwareActions ? approach.sessionOutcomes : hasActionItems ? ["Review findings", "Confirm owners", "Agree on actions", "Set follow-up"] : approach.sessionOutcomes).map((item) => <span key={item}>{item}</span>)}</div>
      </section>}
    </div>
    <div className={`planning-context-strip ${project.hipaa.enabled ? "with-hipaa" : ""}`}>
      <span className="healthy"><strong><AnimatedNumber value={lifecycle.current} delay={440} /></strong><b>Healthy assets</b></span>
      <span className={lifecycle.overdue ? "risk" : "healthy"}><strong><AnimatedNumber value={lifecycle.overdue} delay={510} /></strong><b>Replace now</b></span>
      {project.hipaa.enabled && <span className={hipaaFollowUps ? "attention" : "healthy"}><div className="planning-context-value"><strong><AnimatedNumber value={hipaa.assessedQuestionCount} delay={580} /></strong><em>/{hipaa.applicableQuestionCount}</em></div><b>Security checks</b></span>}
      <span className={osSupport.attention ? "risk" : "healthy"}><strong><AnimatedNumber value={osSupport.attention} delay={620} /></strong><b>OS concerns</b></span>
      {hasHuntressMetrics(project) && <span className={securityFollowUps ? "attention" : "healthy"}><strong><AnimatedNumber value={securityFollowUps} delay={650} /></strong><b>Security follow-ups</b></span>}
    </div>
    {noActionNeeded ? null : projectPackages.length ? <div className="presentation-project-package-grid">{projectPackages.map((item, index) => <article key={item.id} className={`project-package-${item.source === "review-outcome" ? "agreed" : "technical"}`}><div className="project-package-number">{String(index + 1).padStart(2, "0")}</div><div><div className="plan-action-meta"><span>{item.timing}</span><span>{item.quoted ? "Quoted" : "Not quoted"}</span><span>{item.deviceIds.length} device{item.deviceIds.length === 1 ? "" : "s"}</span>{item.locationIds.length > 0 && <span>{item.locationIds.map((id) => locationNameById.get(id)).filter(Boolean).join(" · ")}</span>}</div><h3>{item.title}</h3><p>{item.technicalDrivers.join(" · ") || "Packaged from the current technology findings."}</p><div className="presentation-project-owners"><span><small>Client</small>{item.clientResponsibility}</span><span><small>Advantage</small>{item.advantageResponsibility}</span></div></div></article>)}</div> : <div className="presentation-plan action-plan-grid">{actions.map((item, index) => <article className={`plan-action-${item.tone}`} key={item.id}><b>{String(index + 1).padStart(2, "0")}</b><div><div className="plan-action-meta"><span>{item.timing}</span><span>{item.owner}</span></div><h3>{item.title}</h3><p>{item.detail}</p></div></article>)}</div>}
  </div>;
}

function RecapPresentation({ project, onUpdate }: { project: Project; onUpdate: (project: Project) => void }) {
  const isThrRecap = project.type === "client-report" && clientReportAvailable(project);
  const lifecycle = lifecycleSummary(project);
  const incidents = factNumber(project, "huntress.incidentsReported");
  const incidentResponse = securityIncidentResponseMessage(project);
  const hipaa = scoreHipaaAssessment(project.hipaa);
  const incomplete = project.hipaa.enabled && hipaa.notYetAssessedCount > 0;
  const healthPriorities = lifecycle.overdue + lifecycle.dueSoon;
  const osSupport = osSupportSummary(project);
  const approach = technologyPlanningApproach(project);
  const securityFollowUps = incidents && !incidentResponse.actions.length ? incidents : 0;
  const hipaaFollowUps = project.hipaa.enabled ? hipaa.notYetAssessedCount + hipaa.counts.no + hipaa.counts.partially : 0;
  const agreedPlan = hasAgreedReviewPlan(project.reviewOutcome);
  const agreedDecisions = agreedPlan && hasAgreedReviewDecisions(project.reviewOutcome);
  const agreedActions = agreedPlan ? clientReportPlanActions(project) : [];
  const farActions = farTopPriorities(project);
  const noActionNeeded = isNoActionNeeded(project);
  const hasOpenFarDecisions = isThrRecap && farActions.some((item) => farPriorityStatus(item) === "plan" || farPriorityStatus(item) === "verify");
  const hasActionItems = !noActionNeeded && (agreedPlan || healthPriorities > 0 || osSupport.attention > 0 || securityFollowUps > 0 || hipaaFollowUps > 0 || hasOpenFarDecisions);
  const appointment = noActionNeeded || approach.mode === "purchase-planning" ? null : scheduledPlanningAppointment(project);
  const canSchedulePlanning = !noActionNeeded && healthPriorities > 0 && !agreedPlan && (approach.mode === "onsite-project" || approach.mode === "remote-estimate");
  return <div className={`presentation-recap ${isThrRecap ? recapStyles.presentationSlide : ""} ${hasActionItems ? "action-mode" : "healthy-mode"}`}>
    <div className="recap-heading-row">
      <div><span className="presentation-kicker">Final recap</span><h2>Today&apos;s takeaways</h2><p>{noActionNeeded ? "No immediate hardware or technology project is needed. Continue the current support and monitoring cadence while addressing any routine administrative or compliance follow-up identified in the report." : agreedPlan ? project.reviewOutcome.meetingSummary || "The review findings and client decisions are documented in one agreed roadmap." : healthPriorities ? approach.intro : hasActionItems ? "Most of the environment is healthy. The items that need attention are documented, and the next conversation can focus on practical decisions." : "The environment reviewed is in a healthy position, with no immediate replacement or corrective action recommended from this report."}</p></div>
      {canSchedulePlanning ? <OnsitePlanningScheduler
        project={project}
        onUpdate={onUpdate}
        title={approach.consultationTitle}
        copy={approach.consultationCopy}
        outcomes={approach.sessionOutcomes}
        variant="compact"
      /> : noActionNeeded ? null : <aside className={`recap-next-step ${appointment ? "scheduled" : agreedPlan && !noActionNeeded ? "agreed" : hasActionItems ? "" : "healthy"}`}><span className="presentation-kicker">{noActionNeeded ? "Review outcome" : agreedPlan ? "Agreed next step" : appointment ? planningScheduledLabel(project) : hasActionItems ? "Recommended next step" : "Looking ahead"}</span><h3>{noActionNeeded ? "No immediate technology project needed" : agreedPlan ? agreedDecisions ? "Follow the agreed technology roadmap" : "Follow the agreed next step" : appointment ? formatPlanningAppointment(appointment) : healthPriorities ? approach.consultationTitle : hasActionItems ? "Schedule a Technology Consultant session" : "Continue the current review cadence"}</h3><p>{noActionNeeded ? "Keep current monitoring in place, address routine follow-up identified in the report, and revisit technology health at the next scheduled review checkpoint." : agreedPlan ? project.reviewOutcome.agreedNextStep || "Complete the recorded decisions and confirm progress at the next review checkpoint." : appointment ? planningConsultantSentence(project, appointment) : healthPriorities ? approach.consultationCopy : hasActionItems ? "Review the findings together, confirm the open priorities, and agree on practical next steps." : "Keep current monitoring in place and revisit technology health at the next scheduled review."}</p></aside>}
    </div>
    {isThrRecap ? <RecapVisual project={project} /> : <>    <div className="recap-score-grid"><article><strong><AnimatedNumber value={lifecycle.inventoryTotal} delay={280} /></strong><span>Managed assets</span><small>Full inventory included in the review</small></article><article className="healthy"><strong><AnimatedNumber value={lifecycle.current} delay={350} /></strong><span>Healthy assets</span><small>Systems that can remain in service</small></article><article className={lifecycle.overdue ? "risk" : "healthy"}><strong><AnimatedNumber value={lifecycle.overdue} delay={420} /></strong><span>Replace now</span><small>{lifecycle.overdue ? "Systems at replacement age" : "No systems at replacement age"}</small></article><article className={osSupport.attention ? "risk" : "healthy"}><strong><AnimatedNumber value={osSupport.attention} delay={455} /></strong><span>OS concerns</span><small>{osSupport.endOfSupport ? `${osSupport.endOfSupport} end of support · ${osSupport.planning} planning` : osSupport.planning ? `${osSupport.planning} planning concern${osSupport.planning === 1 ? "" : "s"}` : "Reported systems supported"}</small></article>{hasHuntressMetrics(project) && <article className={incidents && securityFollowUps ? "risk" : "healthy"}><strong><AnimatedNumber value={incidents} delay={490} /></strong><span>Security incidents</span><small>{incidents ? incidentResponse.status : "No incidents reported"}</small></article>}</div>
    {project.hipaa.enabled && <div className={`recap-hipaa-status ${incomplete ? "attention" : "healthy"}`}><div><span className="presentation-kicker">Security questions review</span><strong><AnimatedNumber value={hipaa.assessedQuestionCount} delay={520} />/{hipaa.applicableQuestionCount}</strong></div><p>{incomplete ? `${hipaa.notYetAssessedCount} question${hipaa.notYetAssessedCount === 1 ? " remains" : "s remain"} skipped or unanswered and should be revisited during the follow-up process.` : `All applicable security checkpoints have recorded answers. This is not a compliance certification.`}</p></div>}
    </>}
    {!noActionNeeded && !isThrRecap && <div className="recap-roadmap">{agreedPlan ? <>{agreedActions.slice(0, 3).map((item, index) => <article key={item.id}><b>{String(index + 1).padStart(2, "0")}</b><div><span>{item.title}</span>{item.detail && <p>{item.detail}</p>}</div></article>)}</> : healthPriorities && approach.mode === "purchase-planning" ? <><article><b>01</b><div><span>Plan the purchase</span><p>Keep the identified computer replacements in the technology budget and timeline.</p></div></article><article><b>02</b><div><span>Let us help confirm the fit</span><p>Advantage can help with business-class equipment and software requirements whenever you are ready.</p></div></article><article><b>03</b><div><span>Coordinate when ready</span><p>Choose a comfortable purchase and installation timeline without pressure.</p></div></article></> : healthPriorities && approach.mode === "hourly-service" ? <><article><b>01</b><div><span>Complete the onsite work</span><p>Use the hourly service visit for the work discussed during the review.</p></div></article><article><b>02</b><div><span>Confirm scheduling</span><p>Our team will coordinate the service date and time.</p></div></article><article><b>03</b><div><span>Verify completion</span><p>Confirm the agreed work is complete and document any follow-up.</p></div></article></> : healthPriorities && approach.mode === "onsite-project" ? <><article><b>01</b><div><span>Review onsite</span><p>Review the server, backup, applications, computers, and connected equipment.</p></div></article><article><b>02</b><div><span>Confirm the complete scope</span><p>Include every item that needs replacement, while keeping budget and timing flexible.</p></div></article><article><b>03</b><div><span>Build the project plan</span><p>Prepare the estimate, installation plan, responsibilities, and timing.</p></div></article></> : healthPriorities ? <><article><b>01</b><div><span>Review remotely</span><p>Confirm the affected computer or computers with your Technology Consultant.</p></div></article><article><b>02</b><div><span>Prepare the estimate</span><p>Validate equipment requirements and replacement options.</p></div></article><article><b>03</b><div><span>Choose timing</span><p>Agree on the practical replacement date and next review checkpoint.</p></div></article></> : hasActionItems ? <><article><b>01</b><div><span>Review together</span><p>Walk through the report and answer remaining questions.</p></div></article><article><b>02</b><div><span>Confirm owners</span><p>Validate the open findings and responsible parties.</p></div></article><article><b>03</b><div><span>Agree on actions</span><p>Set timing and the next follow-up checkpoint.</p></div></article></> : <><article><b>01</b><div><span>Maintain the baseline</span><p>Keep healthy systems protected and within the normal age-planning range.</p></div></article><article><b>02</b><div><span>Continue monitoring</span><p>Watch for meaningful security, capacity, or support changes.</p></div></article><article><b>03</b><div><span>Schedule the next review</span><p>Revisit the environment during the annual technology review.</p></div></article></>}</div>}
    {!isThrRecap && incomplete && <div className="recap-warning"><strong>Security conversation incomplete</strong><span>{hipaa.notYetAssessedCount} question{hipaa.notYetAssessedCount === 1 ? " was" : "s were"} skipped or remain unanswered. Review the information when available; these items do not change the objective technology-health score.</span></div>}
    <div className="recap-close"><CheckIcon /><div><strong>Thank you for reviewing your technology health with us.</strong><span>{noActionNeeded ? "Advantage Technologies will continue monitoring the environment, support routine follow-up, and revisit technology health at the next scheduled review." : approach.mode === "purchase-planning" ? "Advantage Technologies is available to help plan and coordinate the computer purchases whenever the practice is ready." : hasActionItems ? "Advantage Technologies will use these findings to guide the next planning conversation." : "Advantage Technologies will continue monitoring the environment and support the next scheduled review."}</span></div></div>
  </div>;
}

function StandardOverview({ project }: { project: Project }) {
  return <div className="presentation-overview"><div className="presentation-overview-copy"><span className="presentation-kicker">{presentationType(project)} · Prepared for {project.client.name}</span><h1>{project.presentation.title}</h1><p>{project.presentation.executiveSummary}</p></div><div className="presentation-score-stack"><div className="presentation-score priority"><strong><AnimatedNumber value={severityCount(project.findings, "priority")} delay={240} /></strong><span>Priority</span></div><div className="presentation-score attention"><strong><AnimatedNumber value={severityCount(project.findings, "attention")} delay={320} /></strong><span>Attention</span></div><div className="presentation-score healthy"><strong><AnimatedNumber value={severityCount(project.findings, "healthy")} delay={400} /></strong><span>Healthy</span></div></div>{project.painPoints.length > 0 && <div className="presentation-pain"><span>What matters most</span><strong>{project.painPoints[0]}</strong></div>}</div>;
}

export function ClientPresentation({ project, onUpdate, onClose, onDownloadPdf, pdfBusy, includeTechnologyBudgetOutlook, initialSection, saveError }: {
  project: Project; onUpdate: (project: Project) => void; onClose: () => void; onDownloadPdf: () => Promise<void>;
  pdfBusy: boolean; includeTechnologyBudgetOutlook: boolean; initialSection?: RetirementStep; saveError?: string;
}) {
  const sections = useMemo(() => sectionsFor(project, includeTechnologyBudgetOutlook), [project, includeTechnologyBudgetOutlook]);
  const [section, setSection] = useState<PresentationSection>(initialSection && sections.includes(initialSection) ? initialSection : sections[0]);
  const [topicIndex, setTopicIndex] = useState(0);
  const standalone = project.type === "server-retirement";
  const inventoryOnly = project.type === "inventory-report";
  const navSections = standalone ? sections : sections.filter((item) => !isRetirementStep(item) || item === "server-roles");
  const activeNav = !standalone && isRetirementStep(section) ? "server-roles" : section;
  const [direction, setDirection] = useState<"forward" | "backward">("forward");
  const sectionIndex = Math.max(0, sections.indexOf(section));
  const presentationDocumentTitle = clientFacingDocumentTitle(project);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = presentationDocumentTitle;
    return () => {
      document.title = previousTitle;
    };
  }, [presentationDocumentTitle]);

  const navigateTo = useCallback((next: PresentationSection, topic = 0) => {
    const nextIndex = Math.max(0, sections.indexOf(next));
    setDirection(nextIndex < sectionIndex ? "backward" : "forward");
    setTopicIndex(topic);
    setSection(next);
  }, [sectionIndex, sections]);

  const advance = useCallback((delta: -1 | 1) => {
    const topic = topicIndex + delta;
    if (topic >= 0 && topic < workloadTopics(section).length) {
      setTopicIndex(topic);
      return;
    }
    const next = sections[sectionIndex + delta];
    if (next) navigateTo(next, delta < 0 ? Math.max(0, workloadTopics(next).length - 1) : 0);
  }, [navigateTo, section, sectionIndex, sections, topicIndex]);

  useEffect(() => {
    if (!sections.includes(section)) {
      setDirection("backward");
      setSection(sections[0]);
    }
  }, [section, sections]);
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-presentation-interactive="true"]')) return;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (event.key === "ArrowRight") {
        advance(1);
      }
      if (event.key === "ArrowLeft") {
        advance(-1);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, advance]);

  return <div className="presentation-overlay" role="dialog" aria-modal="true" aria-label="Client presentation"><div className={inventoryOnly ? `presentation-shell ${inventoryStyles.reportShell}` : "presentation-shell"}><header className="presentation-topbar"><div className="presentation-brand"><img src="/advantage-mark.png" alt="" /><img className="presentation-wordmark" src="/advantage-wordmark-no-a.png" alt="Advantage Technologies" /></div>{inventoryOnly ? <div className={inventoryStyles.reportTitle}><h1>Inventory Report</h1><span>{project.client.name}</span></div> : <nav className="presentation-progress-nav" data-section-count={navSections.length} style={{ "--presentation-progress": `${sections.length > 1 ? (sectionIndex / (sections.length - 1)) * 100 : 100}%` } as CSSProperties}>{navSections.map((item) => <button key={item} type="button" className={activeNav === item ? "active" : sections.indexOf(item) < sectionIndex ? "complete" : "upcoming"} aria-current={activeNav === item ? "step" : undefined} onClick={() => navigateTo(item)}>{item === "server-roles" && !standalone ? "Server retirement" : sectionLabel(item)}</button>)}</nav>}<div className="presentation-topbar-actions"><button className="presentation-pdf" type="button" disabled={pdfBusy} onClick={onDownloadPdf} title={standalone ? "Download the internal Systems Engineering brief" : "Download the report PDF"}>{pdfBusy ? "Preparing PDF…" : standalone ? "Download SE brief" : "Download PDF"}</button><button className="presentation-close" type="button" onClick={onClose}>Close</button></div></header><main className={`presentation-stage presentation-stage-${section}`} aria-live="polite">{saveError && <p className="workspace-save-error" role="alert">{saveError}</p>}<div key={section} className={`presentation-slide-motion motion-${direction}`}>
    {isRetirementStep(section) && <ServerRetirementSlide stepId={section} project={project} onUpdate={onUpdate} topicIndex={topicIndex} onTopic={setTopicIndex} />}
    {section === "far" && <FarEvidencePresentation project={project} />}
    {section === "priorities" && <FarTopPrioritiesPresentation project={project} onUpdate={onUpdate} />}
    {section === "overview" && (project.type === "client-report" && clientReportAvailable(project) ? <ClientReportOverview project={project} /> : project.type !== "client-report" ? <ProposalOverviewPresentation project={project} /> : <StandardOverview project={project} />)}
    {section === "advantage" && <AdvantageStoryPresentation project={project} />}
    {section === "security" && (project.type === "client-report" ? <SecurityPresentation project={project} /> : <ProposalSecurityAssessmentPresentation project={project} />)}
    {section === "backup" && <BackupRecoveryPresentation project={project} />}
    {section === "lifecycle" && <LifecyclePresentation project={project} />}
    {section === "details" && <DeviceDetailPresentation project={project} onUpdate={inventoryOnly || project.type === "client-report" ? onUpdate : undefined} />}
    {section === "hipaa" && <HipaaReviewAndResultsPresentation project={project} onUpdate={onUpdate} />}
    {section === "remote-access" && <RemoteAccessAuditPresentation project={project} onUpdate={onUpdate} />}
    {section === "remote-access-handoff" && <RemoteAccessSupportHandoffPresentation project={project} />}
    {section === "agreement" && <AgreementBreakdownPresentation project={project} />}
    {section === "findings" && (project.type !== "client-report" ? <ProposalFindingsPresentation project={project} /> : <div className="presentation-section-layout"><div className="presentation-section-heading"><span className="presentation-kicker">The review</span><h2>What we found</h2><p>Clear priorities, without the technical noise.</p></div><div className="presentation-findings">{project.findings.map((item) => <article className={`presentation-finding ${item.severity}`} key={item.id}><div><span>{categoryLabel(item.category)}</span><em>{item.severity}</em></div><h3>{item.title}</h3><p>{item.clientSummary}</p></article>)}</div></div>)}
    {section === "plan" && <PlanPresentation project={project} onUpdate={onUpdate} />}
    {section === "investment" && <ProposalInvestmentPresentation project={project} />}
    {section === "authorization" && <ProposalAuthorizationPresentation project={project} onUpdate={onUpdate} />}
    {section === "budget" && <TechnologyBudgetOutlookPresentation project={project} />}
    {section === "recap" && <RecapPresentation project={project} onUpdate={onUpdate} />}
  </div></main>{!inventoryOnly && <footer className="presentation-footer"><span>{sectionIndex + 1} / {sections.length} <small className="presentation-version" aria-label={`Application version ${APP_VERSION}`}>· v{APP_VERSION}</small></span><div><button type="button" disabled={sectionIndex === 0} onClick={() => advance(-1)}>Previous</button><button className="next" type="button" disabled={sectionIndex === sections.length - 1} onClick={() => advance(1)}>Next <ArrowIcon /></button></div></footer>}</div></div>;
}

function CompactHardwareInventory({ project }: { project: Project }) {
  const devices = useMemo(() => sortLifecycleDevicesByPriority(inventoryReportDevices(project)), [project]);
  const lifecycle = lifecycleSummary(project);
  const physical = physicalAssetCounts(project);
  return <section className="report-compact-inventory" aria-label="Hardware included in the report">
    <div className="report-compact-inventory-header">
      <div><span className="section-kicker">Hardware inventory</span><h3>{devices.length} assets included in the presentation</h3></div>
      <div className="report-compact-inventory-stats"><span><strong>{lifecycle.current}</strong> healthy</span><span><strong>{lifecycle.dueSoon + lifecycle.overdue}</strong> priorities</span><span><strong>{physical.total}</strong> physical</span><span><strong>{devices.filter((device) => device.type === "vm").length}</strong> virtual</span></div>
    </div>
    {devices.length ? <div className="report-compact-inventory-list">
      <div className="report-compact-inventory-row header" aria-hidden="true"><span>Device</span><span>Type</span><span>Model</span><span>Operating system</span><span>Age</span><span>Status</span></div>
      {devices.map((device) => <div className={`report-compact-inventory-row lifecycle-${device.lifecycleStatus}`} key={`${device.type}-${device.name}-${device.serial}`}>
        <span className="device"><strong>{clientDeviceDisplayName(device)}</strong><small>{device.location || device.user || device.serial || "Managed asset"}</small></span>
        <span><b className={`device-type-badge ${device.type}`}>{deviceTypeLabelForDevice(device)}</b></span>
        <span>{`${device.make} ${device.model}`.trim() || (device.type === "vm" ? "Virtual Machine" : "Not reported")}</span>
        <span>{device.os || "Not reported"}</span>
        <span>{device.type === "vm" ? "Host dependent" : device.age && device.age > 0 ? `${device.age} yr` : "Original ship date not listed"}</span>
        <span><LifecycleStatus value={device.lifecycleStatus} label={device.type === "vm" ? "Virtual machine" : undefined} /></span>
      </div>)}
    </div> : <div className="report-compact-inventory-empty">No structured hardware inventory is currently included in the presentation.</div>}
  </section>;
}

function ClientReportPreview({ project, editing, updatePresentation }: { project: Project; editing: boolean; updatePresentation: (field: "title" | "executiveSummary", value: string) => void }) {
  const planActions = clientReportPlanActions(project);
  const noActionNeeded = isNoActionNeeded(project);
  const agreedPlan = !noActionNeeded && hasAgreedReviewPlan(project.reviewOutcome);
  const agreedDecisions = agreedPlan && hasAgreedReviewDecisions(project.reviewOutcome);
  const events = factNumber(project, "huntress.eventsAnalyzed");
  const incidents = factNumber(project, "huntress.incidentsReported");
  const canaries = factNumber(project, "huntress.canaryFiles");
  const malware = factNumber(project, "huntress.malwareFilesBlocked");
  return <div className="report-single-pane">
    <div className="report-main-cards">
      <article className="report-summary-card">
        <div className="report-summary-copy">
          <span className="report-card-kicker">{hasHuntressMetrics(project) || project.hipaa.enabled ? "Technology & security review" : "Technology review"}</span>
          {editing ? <input value={project.presentation.title} onChange={(event: ChangeEvent<HTMLInputElement>) => updatePresentation("title", event.target.value)} aria-label="Presentation title" /> : <h2>{project.presentation.title}</h2>}
          {editing ? <textarea rows={5} value={project.presentation.executiveSummary} onChange={(event: ChangeEvent<HTMLTextAreaElement>) => updatePresentation("executiveSummary", event.target.value)} aria-label="Executive summary" /> : <p>{project.presentation.executiveSummary}</p>}
          <small className="report-prepared-date">{preparedDate(project)}</small>
        </div>
        {hasHuntressMetrics(project) && <div className="report-security-stack" aria-label="Security protection summary">
          <div><strong>{formatMetric(events)}</strong><span>Events analyzed</span></div>
          <div><strong>{canaries}</strong><span>Ransomware canaries</span></div>
          {hasSecurityInsights(project) ? <div><strong>{factNumber(project, "huntress.filteredActivity")}</strong><span>Filtered for review</span></div> : <div><strong>{malware}</strong><span>Malware files blocked</span></div>}
          <div><strong>{incidents}</strong><span>Incidents reported</span></div>
        </div>}
      </article>
      <article className="report-plan-card">
        <span className="section-kicker">{noActionNeeded ? "Technology status" : agreedPlan ? agreedDecisions ? "Agreed plan" : "Agreed next step" : "Recommended plan"}</span>
        {noActionNeeded
          ? <div className="report-plan-list"><div><CheckIcon /><span><strong>No immediate technology project needed</strong><small>Continue normal monitoring, maintenance, security protection, and support, address routine follow-up identified in the report, then revisit the environment at the next scheduled review.</small></span></div></div>
          : <div className="report-plan-list">{planActions.slice(0, 4).map((item) => <div key={item.id}><CheckIcon /><span><strong>{item.title}</strong><small>{item.detail}</small></span></div>)}</div>}
      </article>
    </div>
    <CompactHardwareInventory project={project} />
  </div>;
}


export function OutcomeExperience({
  project,
  onUpdate,
  onOpenSources,
  onOpenHipaa,
  onDelete,
  onReprocessSources,
  reprocessingSources,
  canReprocessSources,
  onSetPlanningMode,
  initialPresent = false,
  saveError,
}: {
  project: Project;
  onUpdate: (project: Project) => void;
  onOpenSources: () => void;
  onOpenHipaa: () => void;
  onDelete: () => Promise<void>;
  onReprocessSources: () => void;
  reprocessingSources: boolean;
  canReprocessSources: boolean;
  onSetPlanningMode: (mode: PlanningRecommendationMode) => void;
  initialPresent?: boolean;
  saveError?: string;
}) {
  const [presenting, setPresenting] = useState(initialPresent);
  const [initialRetirementStep, setInitialRetirementStep] = useState<RetirementStep>();
  const [editing, setEditing] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [includeTechnologyBudgetOutlook, setIncludeTechnologyBudgetOutlook] = useState(true);
  const [preMeetingPdfBusy, setPreMeetingPdfBusy] = useState(false);
  const [emailDrafted, setEmailDrafted] = useState(false);
  const [tailorOpen, setTailorOpen] = useState(false);
  const [inventoryEditOpen, setInventoryEditOpen] = useState(false);
  const [agreementEditOpen, setAgreementEditOpen] = useState(false);
  const topFindings = useMemo(() => project.findings.slice(0, 4), [project.findings]);
  const richClientReport = project.type === "client-report" && clientReportAvailable(project);
  const proposalProject = project.type !== "client-report";
  const proposalLifecycle = lifecycleSummary(project);
  const proposalOs = osSupportSummary(project);
  const proposalStorage = storageAttentionSummary(project);
  const proposalAssessment = proposalProject && technologyAssessmentAvailable(project);
  const outstandingHipaa = outstandingHipaaQuestionCount(project);
  const preMeetingHipaa = preMeetingHipaaQuestionCount(project);
  const planningMode = planningRecommendationMode(project);
  const reportReconciliation = richClientReport ? inventoryReconciliation(project) : null;
  const attachedSources = project.sources.filter((source) => source.files.length > 0).length;
  const hipaaScore = scoreHipaaAssessment(project.hipaa);

  useEffect(() => {
    if (presenting && reportReconciliation && !reportReconciliation.passed) setPresenting(false);
  }, [presenting, reportReconciliation?.passed]);

  function updatePresentation(field: "title" | "executiveSummary", value: string) {
    onUpdate({ ...project, presentation: { ...project.presentation, [field]: value }, updatedAt: new Date().toISOString() });
  }

  async function downloadFinishedPdf() {
    if (reportReconciliation && !reportReconciliation.passed) return;
    setPdfBusy(true);
    try { await downloadOutcomePdf(project, { includeTechnologyBudgetOutlook }); } finally { setPdfBusy(false); }
  }

  async function downloadPreMeeting() {
    setPreMeetingPdfBusy(true);
    try { await downloadPreMeetingOverviewPdf(project); } finally { setPreMeetingPdfBusy(false); }
  }

  function draftPreMeetingEmail() {
    openPreMeetingEmailDraft(project);
    setEmailDrafted(true);
    window.setTimeout(() => setEmailDrafted(false), 3500);
  }

  async function saveTailoredReport(value: { outcome: Project["reviewOutcome"]; presentation?: { title: string; executiveSummary: string }; planningMode?: PlanningRecommendationMode }) {
    const nextPlanningMode = value.outcome.nextStepMode ?? value.planningMode ?? planningMode;
    onUpdate({
      ...project,
      planningRecommendationMode: nextPlanningMode,
      planningAppointment: nextPlanningMode === planningMode ? project.planningAppointment : undefined,
      reviewOutcome: value.outcome,
      presentation: value.presentation ? { ...project.presentation, ...value.presentation } : project.presentation,
      updatedAt: new Date().toISOString(),
    });
    const compassClientId = project.intelligence.facts.find((fact) => fact.key === "compass.clientId")?.value;
    if (typeof compassClientId === "string" && compassClientId) {
      try {
        const dataset = await loadCompassDataset();
        if (dataset?.clients.some((client) => client.id === compassClientId)) {
          await saveCompassDataset({ ...dataset, clients: dataset.clients.map((client) => client.id === compassClientId ? { ...client, reviewOutcome: value.outcome } : client) });
        }
      } catch {
        // The report workspace remains saved even when the current Compass snapshot is unavailable.
      }
    }
    setTailorOpen(false);
  }

  function saveAgreementBreakdown(value: ProjectAgreementBreakdown) {
    onUpdate({ ...project, agreementBreakdown: value, updatedAt: new Date().toISOString() });
    setAgreementEditOpen(false);
  }

  function toggleAgreement(enabled: boolean) {
    const previous = project.agreementBreakdown;
    if (enabled && (!previous?.verifiedAt || !previous.items.length)) {
      setAgreementEditOpen(true);
      return;
    }
    if (previous) onUpdate({
      ...project, agreementBreakdown: { ...previous, includeInReport: enabled },
      updatedAt: new Date().toISOString(),
    });
  }

  function saveManualInventory(devices: ProjectManualInventoryDevice[]) {
    const corrected = withManualInventory(project, devices);
    const rebuilt = projectWithBuiltOutcome({ ...corrected, findings: [], recommendations: [], presentation: { ...corrected.presentation, executiveSummary: "" } });
    onUpdate(rebuilt);
    setInventoryEditOpen(false);
  }

  const retirementControls = project.type === "client-report" && <><ServerRetirementToggle checked={includeServerRetirement(project)}
    onChange={(checked) => onUpdate({ ...project, includeServerRetirement: checked })} />
    {includeServerRetirement(project) && <><button className="button secondary compact" type="button" disabled={Boolean(reportReconciliation && !reportReconciliation.passed)}
      onClick={() => { setInitialRetirementStep("server-applications"); setPresenting(true); }}>Open server worksheet</button>
      <button className="button secondary compact" type="button" disabled={pdfBusy} onClick={async () => {
        setPdfBusy(true);
        try { await downloadOutcomePdf(project, { engineeringBrief: true }); } finally { setPdfBusy(false); }
      }}>{pdfBusy ? "Preparing PDF…" : "Download SE brief"}</button></>}
  </>;

  return <>
    {proposalProject && <details className="workflow-options" open>
      <summary>Proposal scope and pricing</summary>
      <ProposalPricingEditor project={project} onUpdate={onUpdate} />
    </details>}

    {richClientReport ? <>
      <section className="report-workspace-toolbar" aria-label="Report controls">
        <div className="workflow-actions">
          <button className="button secondary compact" type="button" onClick={onOpenSources}>
            Sources ({attachedSources}) · {reprocessingSources ? "Refreshing…" : hasHuntressMetrics(project) ? "Monitoring included" : "Monitoring omitted"}
          </button>
          <button className="button secondary compact" type="button" onClick={onOpenHipaa}>
            Security questions · {project.hipaa.enabled ? hipaaScore.notYetAssessedCount ? `${hipaaScore.notYetAssessedCount} remaining` : "Complete" : "Off"}
          </button>
          <button className="button secondary report-tailor-button" type="button" onClick={() => setTailorOpen(true)}>
            Finalize review · {planningModeLabel(project)}
          </button>
          <button className="button secondary report-present-button" type="button" disabled={Boolean(reportReconciliation && !reportReconciliation.passed)} title={reportReconciliation && !reportReconciliation.passed ? "Resolve the inventory mismatch before presenting." : "Present report"} onClick={() => setPresenting(true)}>Present</button>
          <button className="button primary report-download-button" type="button" disabled={pdfBusy || Boolean(reportReconciliation && !reportReconciliation.passed)} title={reportReconciliation && !reportReconciliation.passed ? "Resolve the inventory mismatch before downloading." : "Download finished PDF"} onClick={downloadFinishedPdf}>{pdfBusy ? "Preparing PDF…" : "Download PDF"} <ArrowIcon /></button>
        </div>
        <details className="workflow-options">
          <summary>Report sections and pricing</summary>
          <div className="workflow-actions">
          <TechnologyBudgetOutlookToggle checked={includeTechnologyBudgetOutlook} onChange={setIncludeTechnologyBudgetOutlook} />
          {retirementControls}
          <label className="agreement-toolbar-toggle"><input type="checkbox" checked={Boolean(includedAgreement(project))} onChange={(event) => toggleAgreement(event.target.checked)}/><span>Include agreement breakdown</span></label>
          <button className="button secondary compact agreement-edit-button" type="button" onClick={() => setAgreementEditOpen(true)}>Edit services &amp; pricing</button>
          </div>
        </details>
        <details className="workflow-options">
          <summary>Meeting prep and workspace tools</summary>
          <div className="workflow-actions" data-company-tools>
              <button className="button secondary compact" type="button" disabled={preMeetingPdfBusy} onClick={downloadPreMeeting}>{preMeetingPdfBusy ? "Preparing…" : preMeetingHipaa ? "Pre-meeting packet" : "Pre-meeting overview"}</button>
              <button className="button secondary compact" type="button" onClick={draftPreMeetingEmail}>Draft pre-meeting email</button>
              <button className="button secondary compact" type="button" onClick={() => setInventoryEditOpen(true)}>Edit hardware inventory</button>
              <button className="button secondary compact" type="button" onClick={() => downloadInventoryDiagnostics(project)}>Inventory diagnostics</button>
              <button className="button secondary compact" type="button" disabled={!canReprocessSources || reprocessingSources} onClick={onReprocessSources}>{reprocessingSources ? "Refreshing sources…" : "Refresh source data"}</button>
              <button className="button secondary compact danger" type="button" onClick={() => void onDelete()}>Delete workspace</button>
          </div>
        </details>
        {emailDrafted && <div className="report-inline-confirmation"><CheckIcon /> Email draft opened.</div>}
      </section>

      {reportReconciliation && !reportReconciliation.passed && <aside className="inventory-integrity-panel compact" role="alert">
        <div><span className="section-kicker">Inventory check</span><h3>{reportReconciliation.suspiciousNames.length ? "One or more source device records needs identity review." : "Source totals do not match the hardware list."}</h3><p>{reportReconciliation.messages.join(" ")}</p></div>
        <div className="inventory-integrity-actions"><button className="button secondary compact" type="button" onClick={() => setInventoryEditOpen(true)}>Review inventory</button><button className="button secondary compact" type="button" onClick={() => downloadInventoryDiagnostics(project)}>Download diagnostics</button><button className="button secondary compact" type="button" disabled={!canReprocessSources || reprocessingSources} onClick={onReprocessSources}>{reprocessingSources ? "Refreshing…" : "Refresh sources"}</button></div>
      </aside>}

      <section id="client-experience" className="report-preview-shell"><ClientReportPreview project={project} editing={editing} updatePresentation={updatePresentation} /></section>
    </> : <>
      <section className="generator-command-center outcome-command-center" aria-label="Generator controls">
        {retirementControls}
        <div className="generator-command-group"><span>1 · Data</span><div><button className="button secondary compact" type="button" onClick={onOpenSources}>Sources & attachments</button><button className="button secondary compact" type="button" disabled={!canReprocessSources || reprocessingSources} onClick={onReprocessSources}><SparkIcon />{reprocessingSources ? "Refreshing…" : "Refresh source data"}</button></div></div>
        <div className="generator-command-group planning-mode-group"><span>2 · Planned next step</span><div className="planning-mode-toggle" role="group" aria-label="Recommended planning format"><button type="button" className={planningMode === "onsite-review" ? "active" : ""} aria-pressed={planningMode === "onsite-review"} onClick={() => onSetPlanningMode("onsite-review")}>Onsite review</button><button type="button" className={planningMode === "remote-consultation" ? "active" : ""} aria-pressed={planningMode === "remote-consultation"} onClick={() => onSetPlanningMode("remote-consultation")}>Remote consultation</button><button type="button" className={planningMode === "hourly-onsite-service" ? "active" : ""} aria-pressed={planningMode === "hourly-onsite-service"} onClick={() => onSetPlanningMode("hourly-onsite-service")}>Hourly onsite</button><button type="button" className={planningMode === "no-action-needed" ? "active" : ""} aria-pressed={planningMode === "no-action-needed"} onClick={() => onSetPlanningMode("no-action-needed")}>No immediate project</button></div></div>
        <div className="generator-command-group generator-output-group"><span>3 · Finalize & deliver</span><div><button className="button secondary compact" type="button" onClick={() => setEditing((value) => !value)}>{editing ? "Done editing" : "Edit summary"}</button><button className="button secondary compact" type="button" onClick={() => setPresenting(true)}>Present package</button><button className="button primary compact" type="button" disabled={pdfBusy} onClick={downloadFinishedPdf}>{pdfBusy ? "Preparing PDF…" : "Download PDF"} <ArrowIcon /></button></div><details className="workflow-options"><summary>Meeting prep</summary><div className="workflow-actions"><button className="button secondary compact" type="button" disabled={preMeetingPdfBusy} onClick={downloadPreMeeting}>{preMeetingPdfBusy ? "Preparing…" : preMeetingHipaa ? "Download pre-meeting packet" : "Download pre-meeting overview"}</button><button className="button secondary compact" type="button" onClick={draftPreMeetingEmail}>Draft pre-meeting email</button></div><small className="generator-command-guidance">{project.hipaa.enabled ? "The pre-meeting packet includes only unanswered client-facing questions." : "HIPAA questions are omitted while the HIPAA review is off."}</small></details>{emailDrafted && <small className="generator-command-status"><CheckIcon /> Email draft opened.</small>}</div>
      </section>
      <section className="workspace-card outcome-card" id="client-experience"><div className="outcome-card-header"><div><span className="section-kicker"><SparkIcon /> Finished package</span><h2>The package is assembled and ready to present.</h2><p>Use the controls above to review, present, and deliver the finished proposal.</p></div></div>{project.hipaa.enabled && <div className={`pdf-handoff-status ${outstandingHipaa ? "open" : "complete"}`}><CheckIcon /><span><strong>{outstandingHipaa ? `${outstandingHipaa} HIPAA question${outstandingHipaa === 1 ? "" : "s"} will be included for the client to complete.` : "The HIPAA review is complete."}</strong><small>{outstandingHipaa ? "The finished PDF includes fillable questions and return instructions." : "No HIPAA follow-up pages will be added to the client PDF."}</small></span></div>}<div className="outcome-preview"><div className="outcome-preview-hero"><span>{proposalProject ? `Prepared for ${project.client.name}` : `${presentationType(project)} · ${project.client.name}`}</span>{proposalProject ? <h3>Advantage 360</h3> : editing ? <input value={project.presentation.title} onChange={(event: ChangeEvent<HTMLInputElement>) => updatePresentation("title", event.target.value)} aria-label="Presentation title" /> : <h3>{project.presentation.title}</h3>}{proposalProject ? <p>{project.presentation.executiveSummary || `We reviewed the technology supporting your ${organizationTerm(project)} using the RFT as the primary technical assessment.`}</p> : editing ? <textarea rows={5} value={project.presentation.executiveSummary} onChange={(event: ChangeEvent<HTMLTextAreaElement>) => updatePresentation("executiveSummary", event.target.value)} aria-label="Executive summary" /> : <p>{project.presentation.executiveSummary}</p>}</div><div className="outcome-preview-metrics">{proposalAssessment ? <><div><strong>{proposalLifecycle.total}</strong><span>Assets reviewed</span></div><div className="priority"><strong>{proposalLifecycle.overdue + proposalLifecycle.dueSoon}</strong><span>Age priorities</span></div><div className="attention"><strong>{proposalOs.attention + proposalStorage.attention}</strong><span>OS & storage concerns</span></div></> : <><div className="priority"><strong>{severityCount(project.findings, "priority")}</strong><span>{proposalProject ? "Needs attention now" : "priority"}</span></div><div className="attention"><strong>{severityCount(project.findings, "attention")}</strong><span>{proposalProject ? "Plan for" : "attention"}</span></div><div className="healthy"><strong>{severityCount(project.findings, "healthy")}</strong><span>{proposalProject ? "In good shape" : "healthy"}</span></div></>}</div><div className="outcome-preview-findings">{topFindings.map((item) => <article className={item.severity} key={item.id}><span>{categoryLabel(item.category)}</span><h4>{item.title}</h4><p>{item.clientSummary}</p></article>)}</div><div className="outcome-preview-plan"><span className="section-kicker">Recommended plan</span>{project.recommendations.slice(0, 4).map((item) => <div key={item.id}><CheckIcon /><span><strong>{item.title}</strong><small>{item.clientValue}</small></span></div>)}</div>{proposalProject && <ProposalInvestmentPreview project={project} />}</div></section>
    </>}

    {agreementEditOpen && <AgreementBreakdownEditor value={project.agreementBreakdown} onSave={saveAgreementBreakdown} onClose={() => setAgreementEditOpen(false)} />}
    {inventoryEditOpen && <HardwareInventoryEditor project={project} onClose={() => setInventoryEditOpen(false)} onSave={saveManualInventory} />}
    {tailorOpen && <ReviewOutcomeEditor outcome={project.reviewOutcome} presentation={{ title: project.presentation.title, executiveSummary: project.presentation.executiveSummary }} planningMode={planningMode} heading="Finalize client review" description="Capture the client summary, choose what happens next, and include only actions that were actually agreed." onClose={() => setTailorOpen(false)} onSave={saveTailoredReport} />}
    {presenting && <ClientPresentation project={project} onUpdate={onUpdate} initialSection={initialRetirementStep} saveError={saveError} onClose={() => { setPresenting(false); setInitialRetirementStep(undefined); }} onDownloadPdf={downloadFinishedPdf} pdfBusy={pdfBusy} includeTechnologyBudgetOutlook={includeTechnologyBudgetOutlook} />}
  </>;
}
// Native Technology Health Review sections reused by the multi-practice presenter.
export { SecurityPresentation as MultiPracticeSecuritySection, LifecyclePresentation as MultiPracticeLifecycleSection, DeviceDetailPresentation as MultiPracticeInventorySection };
