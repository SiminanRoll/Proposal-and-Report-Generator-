/**
 * FAR / Account Evidence briefs are INTERNAL planning sources. This extracts
 * review candidates, not publishable assertions. Human selection and editing
 * are mandatory before anything reaches a client presentation or PDF.
 */
export const FAR_PARSER_VERSION = 3;

export type FarCategory = "service-value" | "open-decision" | "potential-adjustment";
export interface FarCandidate {
  id: string;
  category: FarCategory;
  section: string;
  evidence: string;
  suggestion: string;
  reviewStatus: "documented" | "unconfirmed" | "conditional";
  sourceStatus?: "GREEN" | "AMBER" | "RED";
  suggestedPriorityStatus?: "resolved" | "verify" | "plan";
  suggestedResolutionNote?: string;
  suggestedNextAction?: string;
}

function sectionFor(line: string): { category: FarCategory; title: string } | null {
  const text = line.toLowerCase().trim();
  if (/^(five strongest facts|strongest documented support examples|a\. ticket evidence|support outcomes|service value highlights|recent service wins)/.test(text))
    return { category: "service-value", title: line };
  if (/^(most important unanswered questions|open questions|items needing validation|pending validation)/.test(text))
    return { category: "open-decision", title: line };
  if (/^(top potential savings opportunities|current cost vs\.? potential savings|potential adjustments|cost optimization opportunities|potential savings)/.test(text))
    return { category: "potential-adjustment", title: line };
  if (/^(team action list|verified active monthly agreement charges|agreement additions|support volume|recommended approach|what .* does not necessarily replace|appendix|projects, activities|financial opportunities|source:)/.test(text))
    return { category: "open-decision", title: "" }; // explicit end of prior evidence section
  return null;
}

function topic(line: string): string {
  const s = line.toLowerCase();
  if (/backup|disaster recovery|restore test|data recovery|backup verification/.test(s)) return "backup";
  if (/imaging|cbct|3d|scan shares?/.test(s)) return "imaging";
  if (/server|ups|outage|network|switch|wi-?fi|wireless|firewall/.test(s)) return "infrastructure";
  if (/security|malware|virus|threat|patch|monitor|disk|corrupt/.test(s)) return "security";
  if (/licenses?|microsoft 365|business basic|subscriptions?/.test(s)) return "licensing";
  if (/workstations?|computers?|devices?|inventory/.test(s)) return "workstations";
  if (/access|application|vendor|login|conversion|migration/.test(s)) return "applications";
  return "general";
}

function suggestedLine(category: FarCategory, line: string): string {
  const key = topic(line);
  if (category === "service-value") {
    const options: Record<string, string> = {
      infrastructure: "Restored essential systems and network connectivity",
      applications: "Restored access to essential business applications",
      security: "Investigated threats and resolved security concerns",
      backup: "Supported recovery and data protection",
      imaging: "Coordinated imaging and clinical system support",
      workstations: "Resolved employee workstation issues",
      licensing: "Helped coordinate software and account access",
      general: "Resolved a documented technology issue",
    };
    return options[key];
  }
  if (category === "open-decision") {
    const options: Record<string, string> = {
      infrastructure: "Confirm infrastructure dependencies before changes",
      applications: "Verify application access and migration needs",
      security: "Review current monitoring and security evidence",
      backup: "Confirm backup coverage and recovery testing",
      imaging: "Verify imaging data, storage and retention",
      workstations: "Reconcile managed computers with the current inventory",
      licensing: "Verify active software licenses and assignments",
      general: "Confirm outstanding technology requirements",
    };
    return options[key];
  }
  const options: Record<string, string> = {
    infrastructure: "Validate server and network scope before changes",
    applications: "Review unused applications and access",
    security: "Review protection scope before adjusting services",
    backup: "Confirm protected data before changing backup services",
    imaging: "Verify imaging dependencies before consolidation",
    workstations: "Review managed-device quantities",
    licensing: "Review unused software licenses",
    general: "Review potential service adjustments",
  };
  return options[key];
}

function isCandidate(category: FarCategory, line: string): boolean {
  if (line.length < 35 || line.length > 1000) return false;
  if (/^(source:|page \d|confidential|ticket \d|agreement \d|company \d|why it matters:|evidence basis:|responsibility\b)/i.test(line)) return false;
  if (category === "service-value") return /(restor|resolv|repaired|fixed|confirmed result:|action\/outcome:|responded|coordinated|detected|recovered|remediated|resolved)/i.test(line);
  if (category === "open-decision") return /\?|^(verify|confirm|validate|reconcile|which|does|is|are|what|where|who)\b/i.test(line);
  return /^(validate|confirm|reconcile|review|retire|reduce|check)\b/i.test(line);
}

/** Mammoth's raw-text reader drops Word line breaks (w:br). Read its document
 * tree through the supported conversion hook instead, preserving paragraph,
 * table-cell and inline-break boundaries without rendering or loading HTML.
 */
interface FarWordNode {
  type: string;
  value?: string;
  children?: FarWordNode[];
  numbering?: { isOrdered?: boolean; level?: string | number } | null;
}

export function farWordText(node: FarWordNode): string {
  if (node.type === "text") return node.value ?? "";
  if (node.type === "break") return "\n";
  if (node.type === "tab") return "\t";
  let ordered = 0;
  const text = (node.children ?? []).map((child) => {
    const body = farWordText(child);
    if (child.type === "paragraph" && child.numbering?.isOrdered &&
        String(child.numbering.level ?? "0") === "0") {
      ordered += 1;
      return /^\s*(?:#?\d{1,2}\s*[.):–—-])/.test(body) ? body : ordered + ". " + body;
    }
    if (child.type === "paragraph") ordered = 0;
    return body;
  }).join("");
  return text + (node.type === "paragraph" ? "\n\n" : node.type === "tableCell" || node.type === "tableRow" ? "\n" : "");
}

export async function extractFarWordText(convert: (options: {
  includeEmbeddedStyleMap: boolean;
  transformDocument: (document: FarWordNode) => FarWordNode;
}) => Promise<unknown>): Promise<string> {
  let text = "";
  await convert({
    includeEmbeddedStyleMap: false,
    transformDocument(document) {
      text = farWordText(document);
      // The document stays local. No HTML, image data or links need rendering.
      return { ...document, children: [] };
    },
  });
  return text;
}

type TopItem = { number: number; title: string; details: string[] };
const topHeading = /^(?:top\s+(?:(?:three|3)\s+)?(?:things|concerns|priorities|findings|issues)|(?:three|3)\s+(?:key\s+)?(?:concerns|priorities|findings|issues))\s*(?:to discuss|for review)?\s*:?\s*$/i;
const statusPrefix = /^(?:\[\s*)?(GREEN|AMBER|YELLOW|RED)(?:\s*\])?(?=\s|[:–—-]|$)\s*(?:[:–—-]\s*)?/i;
const topStop = /^(?:executive snapshot|executive summary|status legend|service value(?: and .*)?|technology and lifecycle priorities|prior proposal|verified (?:12\/24-month|active)|role-based action(?: plan|s)?|verification gaps|verification ledger|evidence register|cost and scope review|suggested doctor meeting talk track|current ticket status dashboard|agreement and coverage|client conversation|ticket discovery|prevent recurrence|appendix)\b/i;

function titleAndStatus(raw: string): { title: string; status?: FarCandidate["sourceStatus"] } {
  const found = statusPrefix.exec(raw.trim());
  const sourceStatus = found?.[1].toUpperCase();
  const status = sourceStatus === "YELLOW" ? "AMBER" : sourceStatus as FarCandidate["sourceStatus"];
  return { title: found ? raw.trim().slice(found[0].length).trim() : raw.trim(), status };
}

function concisePriorityTitle(title: string): string {
  // Neutralize common internal account-management framing. Keep the concrete
  // issue, never copy internal retention strategy into the client-facing draft.
  let text = title.replace(/^(?:the\s+)?retention\s+(?:concern|risk|priority)\s+is\s+(?:now\s+)?(?:the\s+)?/i, "Review ")
    .replace(/^(?:the\s+)?retention\s+(?:concern|risk|priority)\s*[:–—-]\s*/i, "Review ")
    .replace(/\bretention risk\b/gi, "follow-up concern")
    .replace(/\bretention concern\b/gi, "follow-up concern")
    .replace(/\s+/g, " ").trim();
  if (text.length > 165) {
    const firstSentence = /^(.{12,165}?[.!?])(?:\s|$)/.exec(text)?.[1];
    if (firstSentence) text = firstSentence;
    else {
      const cut = text.slice(0, 165);
      const lastSpace = cut.lastIndexOf(" ");
      text = (lastSpace >= 12 ? cut.slice(0, lastSpace) : cut).trim();
    }
  }
  return text;
}

/** Extract affirmative corrective actions and observed results, not internal
 * provenance, hypotheses, or instructions. This is a presenter-reviewed draft:
 * if the text does not establish a specific fix, leave the field empty.
 */
function resolutionDraft(details: string[]): { suggestedResolutionNote?: string; suggestedNextAction?: string } {
  const body = details.join(" ").replace(/\s+/g, " ").trim();
  const sentences = body.split(/(?<=[.!?])\s+(?=[A-Z0-9])/).map((s) => s.trim()).filter(Boolean);
  const action = /\b(?:corrected|repaired|fixed|restored|added|reset|reconfigured|configured|replaced|reinstalled|removed|updated|enabled|disabled|resolved|remediated|reconnected|recovered|adjusted|renewed|restarted|recreated|reassigned|re-established|applied|installed|completed)\b/i;
  const outcome = /\b(?:confirmed|verified|validated|tested|reported|observed)\b.{0,180}\b(?:working|restored|available|accessible|successful|normal|could|resolved|operational|functioning|passed|correctly)\b/i;
  const uncertain = /\b(?:not|never|unable|unresolved|unsuccessful|failed to|could not|did not|no fix|not yet|may|might|would|should|will|needs? to|planned to|suspected|proposed|attempted|recommended|pending)\b/i;
  function clientSentence(raw: string): string {
    let s = raw.replace(/^(?:He|She|They|[A-Z][a-z'’-]+\s+[A-Z][a-z'’-]+)\s+(?=(?:corrected|repaired|fixed|restored|added|reset|reconfigured|configured|replaced|reinstalled|removed|updated|enabled|disabled|resolved|remediated|reconnected|recovered|adjusted|renewed|restarted|recreated|reassigned|applied|installed|completed)\b)/, "Our team ")
      .replace(/^(?:The office|The practice|The client|The customer)\s+(?=confirmed|verified|reported)/i, "Your team ")
      .replace(/\bownership\/permissions\b/gi, "ownership and permissions")
      .replace(/\bpreviously inaccessible patients were working\b/gi, "previously inaccessible patient records could be accessed");
    // Preserve context for a path-format correction without exposing a device ID.
    const pathContext = /\bmissing (?:trailing )?slash in (?:the )?([^.!?;]{3,90}?)(?: on [A-Z0-9_-]+)?[.!?]/.exec(body);
    if (pathContext && /added the missing slash\b/i.test(s)) {
      s = s.replace(/added the missing slash\b/i, "added the missing slash in the " + pathContext[1].trim());
    }
    s = s.replace(/\s+/g, " ").trim();
    if (s.length < 12 || s.length > 420 || /\b(?:FAR|THR)\b/.test(s) ||
      /@|\$\s*\d|\b(?:ticket|case|agreement|company|contact)\s*#?\s*\d+|\b(?:confidential|internal only|retention risk|retention concern|password|credential|product key|private IP)\b|\b(?:dr|mr|ms|mrs)\.\s+\w+|\b(?:\d{1,3}\.){3}\d{1,3}\b/i.test(s)) return "";
    return /[.!?]$/.test(s) ? s : s + ".";
  }
  const positive = sentences.filter((s) => !uncertain.test(s) && !/\b(?:hypothesis|theory|suspect|unsuccessful|no improvement|without resolving|without resolution)\b/i.test(s));
  const fixes = positive.filter((s) => action.test(s)).map(clientSentence).filter(Boolean);
  const confirmations = positive.filter((s) => outcome.test(s)).map(clientSentence).filter(Boolean);
  const combined: string[] = [];
  // A confirmation without an actual described action can still document
  // a verified outcome, but never turn a proposed fix into a completed one.
  for (const s of [...fixes, ...confirmations]) {
    if (!combined.includes(s) && [...combined, s].join(" ").length <= 420) combined.push(s);
  }
  const monitor = sentences.find((s) => /\b(?:monitoring remains|continue monitoring|continued monitoring|monitor for recurrence|confirm (?:continued |long-term )?stability)\b/i.test(s) && !/\b(?:not|no longer)\b/i.test(s));
  return {
    ...(combined.length ? { suggestedResolutionNote: combined.join(" ") } : {}),
    ...(monitor ? { suggestedNextAction: "Continue monitoring to confirm stability." } : {}),
  };
}

/** Explicit executive priorities outrank generic keyword suggestions. The
 * source's color/status is a proposed decision only; approval remains manual.
 */
function topThreeCandidates(lines: string[]): FarCandidate[] {
  const heading = lines.findIndex((line) => topHeading.test(line));
  if (heading < 0) return [];
  const items: TopItem[] = [];
  let current: TopItem | null = null;
  for (const line of lines.slice(heading + 1, heading + 100)) {
    if (topStop.test(line) || sectionFor(line)) break;
    if (/^(?:\[\[PAGE \d+\]\]|page \d+(?: of \d+)?|confidential\b)/i.test(line)) continue;
    const numbered = /^(?:#\s*)?0?([1-3])\s*(?:[.):–—-]|\t)\s*(.*)$/.exec(line);
    const statusOnly = !numbered && statusPrefix.test(line);
    if (numbered || statusOnly && (!current || current.title && current.details.length)) {
      const number = numbered ? Number(numbered[1]) : items.length + 1;
      if (number > 3 || items.some((item) => item.number === number)) continue;
      current = { number, title: numbered ? numbered[2].trim() : line, details: [] };
      items.push(current);
      continue;
    }
    if (!current) continue;
    if (!current.title) current.title = line;
    else if (!titleAndStatus(current.title).title) current.title += " " + line;
    else if (current.details.join(" ").length < 1400) current.details.push(line);
  }
  return items.sort((a, b) => a.number - b.number).flatMap((item): FarCandidate[] => {
    const { title, status } = titleAndStatus(item.title);
    const suggestion = concisePriorityTitle(title);
    if (suggestion.length < 12) return [];
    const evidence = [item.title, ...item.details].join(" ").slice(0, 600);
    const suggestedPriorityStatus = status === "GREEN" ? "resolved" : status === "RED" ? "plan" : status === "AMBER" ? "verify" : undefined;
    return [{
      id: "far_top_" + item.number,
      category: "open-decision",
      section: lines[heading],
      evidence,
      suggestion,
      reviewStatus: status === "GREEN" ? "documented" : "unconfirmed",
      ...(status ? { sourceStatus: status, suggestedPriorityStatus } : {}),
      ...(status === "GREEN" ? resolutionDraft(item.details) : {}),
    }];
  }).slice(0, 3);
}

export function extractFarCandidates(text: string): FarCandidate[] {
  const lines = text.replaceAll("\r", "\n").split("\n").map((line) =>
    line.replace(/^\s*(?:[•●◦]\s*)?/, "").replace(/\s+/g, " ").trim()).filter(Boolean);
  let section: { category: FarCategory; title: string } | null = null;
  const found: FarCandidate[] = topThreeCandidates(lines);
  const seen = new Set<string>();
  const limits: Record<FarCategory, number> = { "service-value": 8, "open-decision": 8, "potential-adjustment": 8 };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const detected = sectionFor(line);
    if (detected) { section = detected.title ? detected : null; continue; }
    if (!section || !isCandidate(section.category, line)) continue;
    const category = section.category;
    const suggestion = suggestedLine(category, line);
    // Preserve distinct evidence while collapsing near-duplicate document excerpts.
    const key = section.category + ":" + line.slice(0, 110).toLowerCase();
    if (seen.has(key) || found.filter((item) => item.category === category).length >= limits[category]) continue;
    seen.add(key);
    found.push({
      id: "far_" + index,
      category: section.category,
      section: section.title,
      evidence: line.slice(0, 600),
      suggestion,
      reviewStatus: section.category === "service-value" ? "documented" : section.category === "open-decision" ? "unconfirmed" : "conditional",
    });
  }
  return found;
}
