import { emptyQuote, hasCommercialTerms } from "./quote";
import type { ReviewedQuote } from "./quote";

export interface CybersecurityFocus {
  conversation: string;
  concerns: string;
  goals: string;
  discovery: string;
  internalNotes: string;
  environment: "unknown" | "remote" | "office";
  personalDevices: boolean;
  remoteOnlySupport: boolean;
  microsoft: boolean;
  network: boolean;
  quote: ReviewedQuote;
}

export const emptyFocus = (): CybersecurityFocus => ({
  conversation: "", concerns: "", goals: "", discovery: "", internalNotes: "",
  environment: "unknown", personalDevices: false, remoteOnlySupport: false, microsoft: true, network: true, quote: emptyQuote(),
});

type Icon = "workstations" | "network" | "security" | "support" | "server" | "guidance" | "software" | "onsite";
export interface FocusPoint { title: string; detail: string; icon: Icon; lead?: string }
export interface FocusSlide {
  key: "intro" | "landscape" | "protection" | "email" | "network" | "support" | "quote" | "onboarding";
  tab: string;
  title: string;
  intro: string;
  points: FocusPoint[];
  question?: string;
}

export function focusSlides(focus: CybersecurityFocus, company: string): FocusSlide[] {
  const introPoints: FocusPoint[] = [];
  if (focus.concerns.trim()) introPoints.push({ title: "What prompted the conversation", detail: focus.concerns, icon: "security" });
  if (focus.goals.trim()) introPoints.push({ title: "What we want to accomplish", detail: focus.goals, icon: "guidance" });
  if (focus.discovery.trim()) introPoints.push({ title: "What you shared about your environment", detail: focus.discovery, icon: "workstations" });
  const slides: FocusSlide[] = [
    { key: "intro", tab: "Welcome", title: `A security plan for ${company}`,
      intro: focus.conversation.trim() || "Let’s walk through the risks your team faces and how Advantage 360 could help protect the people, devices, and applications you rely on.",
      points: introPoints },
    { key: "landscape", tab: "Risks", title: "A convincing email can start it all",
      intro: "An invoice, document link, or change in payment instructions can look routine. A stolen sign-in can put email and connected cloud apps at risk.",
      points: [
        { title: "A fraudulent request", detail: "Treat a new payment destination as something to verify. Call a known number or use a contact you already trust before sending money.", icon: "software" },
        { title: "A stolen sign-in", detail: "Someone with access to a mailbox may read conversations or impersonate staff. Protect sign-ins and limit each account to the access it needs.", icon: "security" },
        { title: "Ransomware", detail: "Ransomware can lock files and interrupt work. Device protection, prompt updates, and a recovery plan each address a different part of that risk.", icon: "workstations" },
      ],
      question: "Who does your team call when a payment request or a sign-in looks unusual?" },
    { key: "protection", tab: "Protection", title: "Detection is one part of the response",
      intro: "Advantage 360 pairs managed security tools with human oversight for covered devices. We confirm capabilities against the operating system, configuration, and quoted service.",
      points: [
        { title: "Protect the device", lead: "Watch for suspicious behavior", detail: "Managed endpoint protection can monitor unusual activity. AI-assisted detection can help surface patterns for review, such as unexpected changes to many files.", icon: "workstations" },
        { title: "Contain the threat", lead: "Limit what an incident can reach", detail: "Where supported, tools can quarantine a suspicious file or isolate a device from the network. Automated remediation depends on the protection platform and policy.", icon: "security" },
        { title: "Investigate and follow up", lead: "Put people behind the alerts", detail: "Analysts can review alerts and decide what needs action. We'll confirm how incidents are escalated and how your team will be contacted.", icon: "support" },
      ],
      question: "Multiple layers can reduce risk. Your quote defines which protections are in scope." },
  ];
  if (focus.microsoft) slides.push({
    key: "email", tab: "Microsoft 365", title: "Protect who can sign in and what they can access",
    intro: "Managing Microsoft 365 starts with how accounts are configured and who is allowed to use them. Recommended changes and licenses are confirmed during scoping.",
    points: [
      { title: "Secure sign-ins", detail: "Multifactor authentication adds a second check at sign-in. Review protection for staff accounts and administrators.", icon: "security" },
      { title: "Email protection", detail: "Review suspicious-message filters and the reporting process. Confirm secure sending options for sensitive information where needed.", icon: "software" },
      { title: "Account permissions", detail: "Give each person access to what their job requires. Review shared mailboxes, administrator permissions, and access when someone leaves.", icon: "guidance" },
    ],
  });
  if (focus.network && focus.environment !== "remote") slides.push({
    key: "network", tab: "Network", title: "Control how devices connect at your office",
    intro: "The network equipment and its management are scoped around your locations and quoted needs.",
    points: [
      { title: "Managed firewall", detail: "Control traffic entering and leaving your network. Review rules and remote access settings.", icon: "security" },
      { title: "Secure Wi-Fi", detail: "Configure encrypted wireless access and keep guest traffic separate from business systems where needed.", icon: "network" },
      { title: "Smart switches", detail: "Connect wired devices and separate groups of systems where the office needs it. This can help limit how widely an issue spreads.", icon: "server" },
    ],
  });
  slides.push({
    key: "support", tab: "Support", title: "A team to call when work gets interrupted",
    intro: focus.environment === "remote" && focus.remoteOnlySupport
      ? "Your team works remotely, and this plan is for remote support. Residential onsite support is outside the scope of this plan."
      : "Advantage 360 brings support, diagnostics, and proactive maintenance together for the systems covered by your agreement.",
    points: [
      { title: "Live troubleshooting", detail: "Our technical support hours are Monday through Friday, 8 AM to 6 PM. The team can help diagnose software, hardware, and common access issues on covered systems.", icon: "support" },
      { title: "Monitoring and maintenance", detail: "Automated security monitoring can continue outside live support hours for covered devices. We confirm the alert response process, security updates, and maintenance scope together.", icon: "workstations" },
      { title: "Dedicated IT team", detail: "Your team has a point of contact for questions, technical follow-up, and ongoing planning as the business changes.", icon: "guidance" },
    ],
  }, {
    key: "quote", tab: "Proposal", title: "Your Advantage 360 proposal",
    intro: focus.quote.reviewed && hasCommercialTerms(focus.quote)
      ? "Here are the services and pricing confirmed from your proposal. Labor billed hourly is shown at the quoted rate."
      : "We’ll confirm the services, quantities, and investment once your quote is reviewed.",
    points: [],
  }, {
    key: "onboarding", tab: "Next steps", title: "Getting your team set up",
    intro: "We’ll confirm the scope, schedule onboarding around your team, and show everyone how to reach support.",
    points: [
      { title: "Confirm the people and devices", detail: focus.personalDevices
        ? "Confirm the Mac and Windows devices in scope. Before installing security or monitoring tools on personally owned equipment, explain what the tools manage and monitor, and obtain authorization from the employee or device owner."
        : "Confirm device counts, ownership, operating systems, accounts, and who can approve the setup.",
        icon: "workstations" },
      { title: "Schedule and configure", detail: "Agree on hours and timing. Configure the approved tools and access, check that they are working, and document the environment.", icon: "onsite" },
      { title: "Hand off to support", detail: "Show staff how to ask for help and report a suspected security issue. Agree on how to verify payment changes and where security alerts should go.", icon: "support" },
    ],
  });
  return slides;
}
