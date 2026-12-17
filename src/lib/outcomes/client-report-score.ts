import type { Project } from "@/lib/projects/types";
import { scoreHipaaAssessment } from "@/lib/hipaa/engine";
import { factNumber, inventoryReportDevices, lifecycleSummary, osSupportStatus, osSupportSummary, reportableLifecycleDevices } from "./client-report-data";

export interface ClientReportScores {
  security: number | null;
  network: number;
  hipaa: number | null;
  overall: number;
  provisional: boolean;
  /** Objective managed-security and lifecycle score before the live safeguards discussion. */
  baselineOverall: number;
  /** True only when the full security review has been recorded. */
  securityReviewIncluded: boolean;
  /** Client-reported safeguard outcome. Not a regulatory or independently verified score. */
  securityReviewScore: number | null;
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function scoreLabel(value: number): "Strong" | "Good" | "Developing" | "Needs Attention" | "Critical" {
  if (value >= 90) return "Strong";
  if (value >= 75) return "Good";
  if (value >= 60) return "Developing";
  if (value >= 40) return "Needs Attention";
  return "Critical";
}

export function scoreTone(value: number): "strong" | "good" | "developing" | "attention" | "critical" {
  if (value >= 90) return "strong";
  if (value >= 75) return "good";
  if (value >= 60) return "developing";
  if (value >= 40) return "attention";
  return "critical";
}

export function hasHuntressMetrics(project: Project): boolean {
  return Boolean(project.intelligence?.facts.some(({ key, value }) =>
    /^huntress\.(eventsAnalyzed|entitiesProtected|canaryFiles|signalsInvestigated|incidentsReported|signalsDetected)$/.test(key)
    && (typeof value === "number" || (typeof value === "string" && value.trim() !== ""))
    && Number.isFinite(Number(value))));
}

export function clientReportScores(project: Project): ClientReportScores {
  const lifecycle = lifecycleSummary(project);
  const events = factNumber(project, "huntress.eventsAnalyzed");
  const entities = factNumber(project, "huntress.entitiesProtected");
  const canaries = factNumber(project, "huntress.canaryFiles");
  const investigated = factNumber(project, "huntress.signalsInvestigated");
  const incidents = factNumber(project, "huntress.incidentsReported");

  let security = 100;
  if (events <= 0) security -= 30;
  if (entities <= 0) security -= 25;
  if (canaries <= 0) security -= 10;
  security -= Math.min(60, incidents * 25);
  security -= Math.min(20, investigated * 5);
  security = clamp(security);

  const lifecycleDevices = reportableLifecycleDevices(project);
  const osSupport = osSupportSummary(project);
  const osDevices = inventoryReportDevices(project).filter((device) => device.type !== "network");
  const statusScore = { current: 100, "due-soon": 60, overdue: 10, unknown: 35 } as const;
  const businessImpactWeight = { workstation: 1, server: 5, "backup-server": 4.5, vm: 2, network: 2.5 } as const;
  const weightedLifecycleBase = lifecycleDevices.length
    ? lifecycleDevices.reduce((sum, device) => sum + (statusScore[device.lifecycleStatus] * businessImpactWeight[device.type]), 0)
      / lifecycleDevices.reduce((sum, device) => sum + businessImpactWeight[device.type], 0)
    : lifecycle.assessed
      ? ((lifecycle.current * 100) + (lifecycle.dueSoon * 60) + (lifecycle.overdue * 10)) / lifecycle.assessed
      : 0;
  const overdueServer = lifecycleDevices.some((device) => (device.type === "server" || device.type === "backup-server") && device.lifecycleStatus === "overdue");
  const dueSoonServer = lifecycleDevices.some((device) => (device.type === "server" || device.type === "backup-server") && device.lifecycleStatus === "due-soon");
  const server2012 = osDevices.some((device) => osSupportStatus(device) === "unsupported" && /Server\s*2012/i.test(device.os));
  const osPenalty = Math.min(30, (osSupport.endOfSupport * 7) + (osSupport.planning * 2));
  const lifecycleAndOsBase = Math.max(0, weightedLifecycleBase - osPenalty);
  const network = clamp(server2012
    ? Math.min(lifecycleAndOsBase, 69)
    : overdueServer || osSupport.endOfSupport > 0
      ? Math.min(lifecycleAndOsBase, 79)
      : dueSoonServer || osSupport.planning > 0
        ? Math.min(lifecycleAndOsBase, 88)
        : lifecycleAndOsBase);

  const hipaa = project.hipaa.enabled ? scoreHipaaAssessment(project.hipaa) : null;
  // The existing objective score is kept intact until the client completes the
  // safeguards conversation. A fully recorded review contributes only 15% to
  // technology health, so unverified self-reports cannot dominate device facts.
  // Unknown and not-applicable answers are NEVER treated as failed controls.
  const monitored = hasHuntressMetrics(project);
  const weighted = monitored ? (security * 0.5) + (network * 0.5) : network;
  const baselineOverall = clamp(weighted);
  const reviewComplete = Boolean(project.type === "client-report" && hipaa
    && hipaa.notYetAssessedCount === 0 && hipaa.assessedQuestionCount > 0);
  const reviewScore = reviewComplete ? hipaa!.confirmedReadiness : null;
  const overall = reviewScore === null
    ? baselineOverall
    : clamp((baselineOverall * 0.85) + (reviewScore * 0.15));

  return {
    security: monitored ? security : null,
    network,
    hipaa: hipaa?.overall ?? null,
    overall,
    baselineOverall,
    securityReviewIncluded: reviewScore !== null,
    securityReviewScore: reviewScore,
    provisional: Boolean(project.type === "client-report" && project.hipaa.enabled && !reviewComplete),
  };
}
