import type { Project } from "../projects/types";

export const RETIREMENT_STEPS = [
  { id: "server-roles", label: "Server roles", title: "What still runs on your server?", prompt: "If your server were unavailable tomorrow, which parts of the workday would stop?" },
  { id: "server-options", label: "Compare options", title: "Keep a server or move to the cloud?", prompt: "Compare the two options against the way your team works, what it can spend, and how it handles an outage." },
  { id: "server-applications", label: "Applications", title: "Where will your applications run?", prompt: "For each application, record what you use today, the proposed destination, and what still needs verification." },
  { id: "server-resources", label: "Office resources", title: "What else depends on the server?", prompt: "Walk through a normal workday, from opening a shared file to printing, sending reminders, and recovering data." },
  { id: "server-identity", label: "Staff access", title: "How will staff sign in?", prompt: "Application hosting and staff access are separate decisions. Which approach fits your office?" },
  { id: "server-decision", label: "Next step", title: "What would you like to do next?", prompt: "Your Technology Consultant reviews the options and costs with you. If you choose to proceed, our systems engineers verify the details and prepare a migration plan." },
] as const;

export type RetirementStep = (typeof RETIREMENT_STEPS)[number]["id"];

export const SERVER_ROLES = [
  { title: "Applications and imaging", detail: "Practice software, image databases, licensing services, and older applications may run on the server." },
  { title: "Files and printing", detail: "Shared folders and printer queues may still send each request through the server." },
  { title: "Sign-in and permissions", detail: "A local domain can manage staff accounts, workstations, and access to shared resources." },
  { title: "Backup and recovery", detail: "Find out which systems the server protects and how the office would recover its data after a move." },
];
export const OPENING = "Moving practice management software to the cloud changes one part of the office. Before retiring the onsite server, trace each job it still performs.";

export const SERVER_COMPARISON = [
  { topic: "Daily work", local: "Keep vendor-supported local applications, imaging, and shared resources close to the team.", cloud: "Use cloud applications and files across offices. Check compatibility for imaging, 3D equipment, and older integrations." },
  { topic: "Internet outages", local: "Local applications may keep working when the internet is down. Check which functions still need an online service.", cloud: "Cloud applications depend on the internet and the provider. Agree on what staff can do during an outage." },
  { topic: "Cost over time", local: "Budget for hardware up front and for its eventual replacement, support, and backup. Existing capacity may serve additional staff.", cloud: "Retiring hardware can lower replacement costs. Compare recurring fees as users, storage, and services grow." },
  { topic: "Growth and support", local: "Plan capacity, remote access, and connections between locations. The server still needs maintenance and recovery coverage.", cloud: "Providers maintain the hosted infrastructure. Plan licensing, device management, user access, backup, and recovery for your office." },
];

export const WORKLOADS = [
  { id: "practice-management", step: "server-applications", label: "Practice management", prompt: "Which system or cloud edition supports your schedule, charts, and integrations? How will staff get read-only access to older records?" },
  { id: "imaging-2d", step: "server-applications", label: "2D imaging", prompt: "Where will images and the database live? Ask the vendor about capture devices and licensing keys." },
  { id: "imaging-3d", step: "server-applications", label: "3D imaging", prompt: "Confirm the supported host for the scanner, viewer, and 3D data. Check workstation or NAS support with the vendor." },
  { id: "accounting", step: "server-applications", label: "Accounting", prompt: "Who uses the company file? Check local hosting or a supported move to QuickBooks Online or Sage Online." },
  { id: "documents", step: "server-resources", label: "Shared documents", prompt: "Where will shared folders and files stored only on PCs live? Consider SharePoint, OneDrive, Google Drive, Dropbox, a NAS, or a supported workstation." },
  { id: "printers", step: "server-resources", label: "Printers", prompt: "Can staff print directly over the network? For a workstation share, check the connecting devices against Windows limits." },
  { id: "integrations", step: "server-resources", label: "Other applications and devices", prompt: "Check patient reminders, Weave, licensing services, and any other add-ons with the software vendor." },
  { id: "recovery", step: "server-resources", label: "Backup and recovery", prompt: "Who protects each remaining data set, where are the copies, and how would the office recover it?" },
] as const;

export type WorkloadId = (typeof WORKLOADS)[number]["id"];
export const WORKLOAD_STATUS = { open: "To confirm", planned: "Proposed, needs verification", confirmed: "Destination confirmed", local: "Server still required", unused: "Not in use" } as const;
export type WorkloadAnswer = { current: string; destination: string; status: keyof typeof WORKLOAD_STATUS };
export const IDENTITY_PATHS = {
  undecided: { label: "Still discussing", detail: "Identify how users, devices, and permissions are managed today.", next: "Choose how staff accounts and workstations will be managed." },
  domain: { label: "Local Active Directory", detail: "Keep a domain controller for local sign-in, Group Policy, and domain resources. Existing workflows may change little. Budget for hardware, support, replacement, and access from other offices.", next: "Confirm where the domain controller will run and which systems still depend on it." },
  entra: { label: "Microsoft Entra ID", detail: "Use cloud identity for named users. Plan device management, staff sign-in changes, Microsoft 365 licensing and sharing rules. Verify each local application separately.", next: "Schedule a consulting call to review licenses, device management, and the transition to named users." },
  workgroup: { label: "Workgroup", detail: "Manage accounts on individual devices. If all server dependencies are resolved, this can reduce immediate cost. The office still needs a plan for access, security, and recovery.", next: "Review the acknowledgement for declining centralized identity. Clients can participate in Advantage 360 with the signed form. Adding a domain or Entra later requires a fresh assessment." },
} as const;
export const IDENTITY_CONTROLS = "Discuss named accounts, permissions, workstation auditing, staff settings or roaming profiles, and multifactor authentication. Available controls depend on the platform, licenses, management tools, and configuration.";
export const COMPLIANCE_NOTE = "For offices subject to HIPAA, identity is one part of the security program. Risk analysis, risk management, and administrative, physical, and technical safeguards also apply.";
export const ACKNOWLEDGEMENTS = { needed: "Signature needed", requested: "Form requested", signed: "Signed form confirmed" } as const;
export const CLIENT_DIRECTIONS = { undecided: "Still deciding", onsite: "Keep or replace the onsite server", cloud: "Explore moving to the cloud", proceed: "Proceed to Engineering planning", later: "Revisit later" } as const;
export type ServerRetirementReview = {
  workloads: Partial<Record<WorkloadId, WorkloadAnswer>>;
  identity: keyof typeof IDENTITY_PATHS;
  acknowledgement: keyof typeof ACKNOWLEDGEMENTS;
  licensing: string;
  direction: keyof typeof CLIENT_DIRECTIONS;
  costsReviewed: boolean;
  costNotes: string;
  engineeringNotes: string;
  nextStep: string;
  owner: string;
  timing: string;
};

export function includeServerRetirement(project: Project): boolean {
  return project.type === "server-retirement" || (project.type === "client-report" && !project.newOwnership?.enabled && project.includeServerRetirement === true);
}
export function isRetirementStep(id: string): id is RetirementStep {
  return RETIREMENT_STEPS.some((step) => step.id === id);
}
function choice<T extends Record<string, unknown>>(labels: T, value: unknown, fallback: keyof T): keyof T {
  return typeof value === "string" && Object.hasOwn(labels, value) ? value as keyof T : fallback;
}
function field(value: unknown): string {
  return typeof value === "string" ? value : "";
}
export function workloadAnswer(review: ServerRetirementReview, id: WorkloadId): WorkloadAnswer {
  const row = review.workloads[id];
  const destination = field(row?.destination);
  const status = choice(WORKLOAD_STATUS, row?.status, "open");
  return { current: field(row?.current), destination, status: needsDestination(status) && !destination.trim() ? "open" : status };
}
export function needsDestination(status: WorkloadAnswer["status"]): boolean {
  return status === "planned" || status === "confirmed";
}
export function retirementReview(project: Project): ServerRetirementReview {
  const value = project.serverRetirement;
  return {
    workloads: value?.workloads ?? {},
    identity: choice(IDENTITY_PATHS, value?.identity, "undecided"),
    acknowledgement: choice(ACKNOWLEDGEMENTS, value?.acknowledgement, "needed"),
    licensing: field(value?.licensing), direction: choice(CLIENT_DIRECTIONS, value?.direction, "undecided"),
    costsReviewed: value?.costsReviewed === true, costNotes: field(value?.costNotes), engineeringNotes: field(value?.engineeringNotes),
    nextStep: field(value?.nextStep), owner: field(value?.owner), timing: field(value?.timing),
  };
}
export function retirementSummary(review: ServerRetirementReview) {
  const open = WORKLOADS.filter(({ id }) => workloadAnswer(review, id).status === "open");
  const local = WORKLOADS.filter(({ id }) => workloadAnswer(review, id).status === "local");
  const planned = WORKLOADS.filter(({ id }) => workloadAnswer(review, id).status === "planned");
  const accounted = WORKLOADS.length - open.length;
  const pending: string[] = [];
  if (open.length) pending.push("Identify a high-level plan for each open worksheet item.");
  if (review.identity === "undecided") pending.push("Choose a proposed sign-in approach for staff.");
  if (!review.costNotes.trim()) pending.push("Record the one-time and recurring amounts discussed.");
  if (!review.costsReviewed) pending.push("Confirm that the client understands the costs.");
  const ready = review.direction === "proceed" && pending.length === 0;
  let headline = "Continue with your Technology Consultant";
  let followUp = "Your Technology Consultant will work through the open questions with you and confirm whether you want Engineering to prepare a plan.";
  if (ready) {
    headline = "Ready for Engineering review";
    followUp = "Your Technology Consultant can give Engineering this worksheet. Engineering will verify the proposed destinations and remaining server dependencies with vendors as needed, then scope the migration and any server retirement.";
  } else if (review.direction === "proceed") {
    headline = "Complete the discussion before Engineering review";
    followUp = "Your Technology Consultant will close the items below with you before handing the worksheet to Engineering.";
  } else if (review.direction === "onsite") {
    headline = "Keep or replace the onsite server";
    followUp = "Your Technology Consultant will review support, replacement costs, and timing with you.";
  } else if (review.direction === "later") {
    headline = "Revisit the decision later";
    followUp = "Your Technology Consultant will follow up at the time you agree on.";
  }
  return { open, local, planned, accounted, pending, ready, headline, followUp };
}

export function retirementHandoff(client: string, review: ServerRetirementReview): string {
  const summary = retirementSummary(review);
  const notes = [
    `${client} | Server retirement`, summary.headline, summary.followUp,
    `Client preference: ${CLIENT_DIRECTIONS[review.direction]}`, "",
    ...WORKLOADS.map(({ id, label }) => {
      const row = workloadAnswer(review, id);
      const fallback = row.status === "unused" ? "Not applicable" : "To confirm";
      return `${label} | Today: ${row.current || fallback} | After the change: ${row.destination || fallback} | ${WORKLOAD_STATUS[row.status]}`;
    }),
    "", `Staff access: ${IDENTITY_PATHS[review.identity].label}`,
  ];
  if (review.identity === "entra") notes.push(`Licensing: ${review.licensing || "To confirm"}`);
  if (review.identity === "workgroup") notes.push(`Centralized identity acknowledgement: ${ACKNOWLEDGEMENTS[review.acknowledgement]}`);
  notes.push(`Costs understood by client: ${review.costsReviewed ? "Yes" : "To confirm"}`,
    `Costs discussed: ${review.costNotes || "To confirm"}`, `Questions for Engineering: ${review.engineeringNotes || "None recorded"}`);
  if (review.direction === "proceed" && !summary.ready) notes.push("Before handoff", ...summary.pending);
  notes.push(`Agreed next step: ${review.nextStep || "To confirm"}`, `Follow-up owner: ${review.owner || "Technology Consultant"}`,
    `Timing: ${review.timing || "To confirm"}`);
  return notes.join("\n");
}
