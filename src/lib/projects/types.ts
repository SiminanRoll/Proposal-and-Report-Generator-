import type { ReviewNextStepMode, ReviewOutcome } from "@/lib/review-outcomes/types";
import type { CybersecurityFocus } from "@/lib/cybersecurity-focus/content";
import type { OwnershipAgreement } from "./ownership-handoff";
import type { ServerRetirementReview } from "../server-retirement/review";
import type { A360ProspectDiscovery, ProspectEstimate } from "@/lib/prospects/a360";

export const PROJECT_TYPES = [
  "client-report",
  "prospect-proposal",
  "legacy-modernization",
  "server-retirement",
  "inventory-report",
  "ownership-handoff",
  "cybersecurity-focus",
] as const;

export type ProjectType = (typeof PROJECT_TYPES)[number];
export type ProjectStatus =
  | "draft"
  | "sources-needed"
  | "ready-for-intelligence"
  | "analyzing"
  | "review-needed"
  | "intelligence-ready"
  | "published";
export type SourceStatus = "needed" | "attached" | "analyzing" | "processed" | "needs-review" | "failed";
export type Confidence = "high" | "medium" | "low";
export type IntelligenceCategory = "security" | "network" | "lifecycle" | "backup" | "operations" | "planning" | "pricing" | "client";

export function isProjectType(value: string): value is ProjectType {
  return PROJECT_TYPES.includes(value as ProjectType);
}

export interface ClientContact {
  id: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  primary: boolean;
}

export interface ProjectClient {
  /** Optional canonical CSOS company identity; standalone projects may not have this. */
  companyId?: string;
  name: string;
  industry: string;
  organizationTerm: string;
  locations: Array<{ id: string; name: string; address: string }>;
  contacts: ClientContact[];
}

export interface ExtractedFact {
  id: string;
  key: string;
  label: string;
  value: string | number | boolean | string[];
  category: IntelligenceCategory;
  confidence: Confidence;
  sourceFileId: string;
  evidence: string;
  requiresConfirmation?: boolean;
}

export interface FindingCandidate {
  id: string;
  category: Exclude<IntelligenceCategory, "pricing" | "client">;
  title: string;
  clientSummary: string;
  severity: "healthy" | "attention" | "priority";
  sourceFileId: string;
  evidence: string;
}

export interface FileAnalysis {
  sourceType:
    | "rft"
    | "scalepad"
    | "huntress"
    | "legacy-proposal"
    | "tc-notes"
    | "office-photo"
    | "supporting-document"
    | "generic-pdf"
    | "far-brief"
    | "remote-access"
    | "unknown";
  confidence: Confidence;
  title: string;
  summary: string;
  facts: ExtractedFact[];
  findingCandidates: FindingCandidate[];
  highlights: string[];
  warnings: string[];
  rawTextPreview: string;
  analyzedAt: string;
}

export interface SourceFileRecord {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  addedAt: string;
  status: Exclude<SourceStatus, "needed">;
  analysis?: FileAnalysis;
  error?: string;
}

export interface SourceDocument {
  id: string;
  kind: string;
  label: string;
  required: boolean;
  acceptedExtensions: string[];
  multiple: boolean;
  status: SourceStatus;
  files: SourceFileRecord[];
}

export interface IntelligenceException {
  id: string;
  key: string;
  prompt: string;
  reason: string;
  category: IntelligenceCategory;
  status: "open" | "resolved";
  suggestedValue: string;
  value: string;
  sourceFileIds: string[];
}

export interface SourceSummary {
  fileId: string;
  fileName: string;
  sourceType: FileAnalysis["sourceType"];
  confidence: Confidence;
  summary: string;
  highlights: string[];
  warnings: string[];
}

export interface ProjectIntelligence {
  status: "idle" | "processing" | "ready" | "review-needed" | "failed";
  overallConfidence: Confidence;
  facts: ExtractedFact[];
  exceptions: IntelligenceException[];
  sourceSummaries: SourceSummary[];
  findingCandidates: FindingCandidate[];
  lastRunAt: string;
}

export interface Finding {
  id: string;
  category: "security" | "network" | "lifecycle" | "backup" | "operations" | "planning";
  title: string;
  clientSummary: string;
  severity: "healthy" | "attention" | "priority";
  evidenceIds: string[];
}

export interface Recommendation {
  id: string;
  title: string;
  clientValue: string;
  findingIds: string[];
  itemIds: string[];
  optional: boolean;
}

export type HipaaOwnership = "client" | "joint" | "advantage-prefill";
export type HipaaResponse = "yes" | "partially" | "no" | "not-applicable" | "not-yet-assessed";
export type HipaaSafeguardCategory = "Administrative Safeguards" | "Technical Safeguards" | "Physical Safeguards" | "Organizational Requirements";
export type HipaaEvidenceSource = "Imported technical report" | "Advantage-managed system" | "Advantage technician verification" | "Client-provided documentation" | "Client verbal confirmation" | "Client questionnaire" | "Joint review" | "Vendor documentation" | "Not yet verified";
export type HipaaVerificationStatus = "not-reviewed" | "proposed" | "technically-verified" | "client-confirmed";
export type HipaaCompletionStatus = "not-started" | "open" | "in-progress" | "complete" | "deferred";
export type HipaaRiskSeverity = "none" | "low" | "moderate" | "high" | "critical";

export interface HipaaQuestionDefinition {
  id: string;
  originalControlMapId: string | null;
  regulationMappings: string[];
  category: HipaaSafeguardCategory;
  title: string;
  question: string;
  /** Optional short clarification for the client, never presenter instructions. */
  clientHint?: string;
  plainLanguageExplanation: string;
  ownership: HipaaOwnership;
  reviewPrompts: string[];
  clientConfirms: string[];
  advantageConfirms: string[];
  evidenceHints: string[];
  notes: string[];
}

export interface HipaaEvidenceAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  addedAt: string;
}

export interface HipaaAnswer {
  questionId: string;
  response: HipaaResponse;
  confidence: Confidence;
  verificationStatus: HipaaVerificationStatus;
  evidenceSource: HipaaEvidenceSource;
  evidenceDate: string;
  evidenceAttachment: HipaaEvidenceAttachment | null;
  internalNotes: string;
  clientVisibleObservation: string;
  riskSeverity: HipaaRiskSeverity;
  recommendedAction: string;
  responsibleParty: string;
  /** Who will verify a skipped or Not sure answer after the call. */
  followUpOwner?: "advantage" | "client";
  targetDate: string;
  completionStatus: HipaaCompletionStatus;
  clientConfirmationStatus: "pending" | "confirmed" | "deferred";
  clientConfirmer: string;
  confirmationDate: string;
  lastReviewedDate: string;
  includeInReport: boolean;
  deferred: boolean;
  deferredAt: string;
  deferredReason: string;
  /** Recorded training / service sourcing decision. Not a regulatory waiver. */
  serviceDisposition?: "" | "advantage" | "other-provider" | "planned-advantage" | "planned-elsewhere" | "declined" | "undecided";
  dispositionRecordedAt?: string;
}

export interface HipaaScoreSummary {
  overall: number;
  confirmedReadiness: number;
  completionPercentage: number;
  categories: Record<HipaaSafeguardCategory, number>;
  confirmedCategories: Record<HipaaSafeguardCategory, number>;
  categoryCompletion: Record<HipaaSafeguardCategory, number>;
  counts: Record<HipaaResponse, number>;
  confirmedQuestionCount: number;
  assessedQuestionCount: number;
  applicableQuestionCount: number;
  notYetAssessedCount: number;
  label: "Strong Readiness" | "Good Progress" | "Developing" | "Needs Attention" | "Critical Gaps" | "Incomplete Assessment";
}

export interface HipaaAssessmentSnapshot {
  id: string;
  createdAt: string;
  reportingPeriod: { start: string; end: string };
  scores: HipaaScoreSummary;
  answers: HipaaAnswer[];
  confirmedBy: string;
}

export interface HipaaAssessment {
  questionSetVersion: string;
  enabled: boolean;
  status: "not-started" | "in-progress" | "ready-for-confirmation" | "confirmed" | "confirmed-incomplete";
  reportingPeriod: { start: string; end: string };
  answers: HipaaAnswer[];
  clientConfirmation: { status: "pending" | "confirmed"; confirmer: string; confirmedAt: string; acceptedResponsibility: boolean };
  snapshots: HipaaAssessmentSnapshot[];
  includeDetailedAppendix: boolean;
  lastUpdatedAt: string;
  /** Previous questionnaire answers retained for traceability, never silently recast as new answers. */
  legacyAnswers?: HipaaAnswer[];
  legacyQuestionSetVersion?: string;
  legacyClientConfirmation?: { status: "pending" | "confirmed"; confirmer: string; confirmedAt: string; acceptedResponsibility: boolean };
}

export type CatalogCategory = "managed-services" | "hardware" | "labor" | "applications" | "onboarding" | "discount" | "other";

export interface CatalogLineItem {
  id: string;
  sku: string;
  name: string;
  description?: string;
  category?: CatalogCategory;
  quantity: number;
  unitPrice: number;
  billing: "monthly" | "one-time";
  included: boolean;
  requiresPrice?: boolean;
}

export interface PlanningAppointment {
  status: "scheduled";
  date: string;
  time: string;
  timeZone: string;
  consultantName: string;
  scheduledAt: string;
}

export interface A360ConversationReportCopy {
  title: string;
  executiveSummary: string;
  conversationSummary: string;
  nextStepSummary: string;
}

export interface A360ConversationRecord {
  kind: "a360-conversation";
  handoffId: string;
  discovery: A360ProspectDiscovery;
  estimate: ProspectEstimate;
  estimateCaptured?: boolean;
  recoveryEstimate?: unknown;
  appointment: PlanningAppointment | null;
  contactEmail: string;
  contactPhone: string;
  capturedAt: string;
  report: A360ConversationReportCopy;
  presentationIndex?: number;
  completedAt?: string;
}

export type PlanningRecommendationMode = ReviewNextStepMode;

export interface ProjectManualInventoryDevice {
  id: string;
  type: "server" | "backup-server" | "workstation" | "vm" | "network";
  name: string;
  user: string;
  lastCheckIn: string;
  make: string;
  serial: string;
  model: string;
  os: string;
  age: number;
  purchased: string;
  warrantyExpires: string;
  ram: string;
  cpu: string;
  storage: string;
  storageUsage: string;
  storagePercent: number;
  storageFreeGb: number;
  graphics: string;
  location: string;
  lifecycleStatus: "current" | "due-soon" | "overdue" | "unknown";
}

export interface ProjectManualInventory {
  updatedAt: string;
  devices: ProjectManualInventoryDevice[];
}

export interface NewOwnershipSettings {
  enabled: boolean;
  agreementAuthorizationUrl: string;
}


export type ProjectAgreementBillingPeriod = "monthly" | "quarterly" | "annually" | "one-time" | "other";
export type ProjectAgreementCategory = "support" | "security" | "backup" | "network" | "cloud" | "planning" | "other";
export interface ProjectAgreementLineItem {
  id: string;
  /** Source agreement product code; not an entitlement verification. */
  productId?: string;
  name: string;
  description: string;
  category: ProjectAgreementCategory;
  quantity: number;
  unitPrice: number | null;
  billingPeriod: ProjectAgreementBillingPeriod;
}
export interface ProjectAgreementBreakdown {
  /** Explicit opt-in. Never infer entitlements from marketing copy or a SKU name. */
  includeInReport: boolean;
  /** User chooses whether the client PDF shows agreement prices. */
  showPricing: boolean;
  /** Optional calendar date from the source agreement or invoice, YYYY-MM-DD. */
  asOfDate: string;
  /** Description of the source reviewed, not an uploaded document. */
  sourceLabel: string;
  /** Reset whenever a row or its price is edited. */
  verifiedAt: string;
  notes: string;
  items: ProjectAgreementLineItem[];
}

export interface FarReviewItem {
  id: string;
  sourceFileId: string;
  category: "service-value" | "open-decision" | "potential-adjustment";
  clientText: string;
  evidence: string;
  /** Selection is explicit; imported internal evidence is never published automatically. */
  approved: boolean;
  /** Optional curated Top 3 selection. Undefined preserves earlier reviewed FAR entries. */
  prioritySelected?: boolean;
  priorityStatus?: "plan" | "resolved" | "verify" | "later";
  priorityOwner?: "advantage" | "client";
  priorityNextAction?: string;
  priorityTargetDate?: string;
  /** An account-reported resolution is not technical verification. */
  priorityResolutionNote?: string;
}

export interface FarReview {
  items: FarReviewItem[];
  updatedAt: string;
}

export type RemoteAccessAuditStatus = "unreviewed" | "needed" | "remove";

export interface RemoteAccessAuditEntry {
  id: string;
  software: string;
  account: string;
  assignedTo: string;
  status: RemoteAccessAuditStatus;
  notes: string;
  reviewedAt: string;
  /** Only set after someone separately confirms access was actually revoked. */
  removalVerifiedAt: string;
}

export interface RemoteAccessAudit {
  entries: RemoteAccessAuditEntry[];
  updatedAt: string;
}

export interface Project {
  schemaVersion: 2;
  id: string;
  type: ProjectType;
  name: string;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
  client: ProjectClient;
  sources: SourceDocument[];
  painPoints: string[];
  environment: Record<string, unknown>;
  manualInventory?: ProjectManualInventory;
  inventoryReviewMarks?: Record<string, "retire" | "remove">;
  agreementBreakdown?: ProjectAgreementBreakdown;
  intelligence: ProjectIntelligence;
  findings: Finding[];
  recommendations: Recommendation[];
  catalogItems: CatalogLineItem[];
  pricing: {
    monthly: number;
    oneTime: number;
    currency: "USD";
  };
  presentation: {
    title: string;
    executiveSummary: string;
    publishedAt: string;
    publicSlug: string;
  };
  newOwnership?: NewOwnershipSettings;
  ownershipAgreement?: OwnershipAgreement;
  cybersecurityFocus?: CybersecurityFocus;
  planningRecommendationMode?: PlanningRecommendationMode;
  planningAppointment?: PlanningAppointment;
  a360Conversation?: A360ConversationRecord;
  reviewOutcome: ReviewOutcome;
  signature: {
    status: "not-required" | "draft" | "sent" | "signed" | "declined";
    signerName: string;
    signerTitle?: string;
    acceptedTerms?: boolean;
    signedAt: string;
  };
  hipaa: HipaaAssessment;
  /** Optional reference sheet, independent of the security assessment. */
  includeCyberInsuranceReference?: boolean;
  includeServerRetirement?: boolean;
  serverRetirement?: ServerRetirementReview;
  remoteAccessAudit?: RemoteAccessAudit;
  farReview?: FarReview;
  handoff: {
    status: "not-ready" | "ready" | "exported";
    notes: string;
  };
}
