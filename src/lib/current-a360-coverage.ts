import { a360ServiceCoverage } from "./prospects/a360-service-coverage";
import { emptyA360Prospect } from "./prospects/a360";
import { service, type ServiceLine } from "./current-a360";

export function agreementCoverage(lines: ServiceLine[]) {
  const scope = a360ServiceCoverage(emptyA360Prospect(), { includeLifecyclePlanning: true });
  // Saved agreements store editable display names, not the original product ID.
  const isBdr = (line: ServiceLine) => Number(line.quantity) > 0 && Number(line.extended) >= 0 &&
    /^(?:a360[-_ ]?)?(?:bdr(?: device| appliance)?|backup (?:and|&) disaster recovery(?: \(bdr\))?)$/i.test(line.name.trim().replace(/\s+/g," "));
  const hasBdr = lines.some(isBdr);
  const recoveryTitle = "A standby server keeps your office working";
  const recovery = "Your backup and disaster recovery (BDR) device saves copies of your covered server. If that server fails, our team can start a temporary copy on the BDR device so your staff can use key applications and files while we repair or replace the server.";
  const timing = "Our goal is to restore access in less than an hour, sometimes in as little as 30 minutes. Timing depends on the backup and the outage. Without a standby server, your office could be down for days.";
  const cards = [
    ...scope.services.filter(s => ["support","security","guidance"].includes(s.key)),
    { title: "Devices and network", detail: "We monitor covered computers, servers and network equipment, apply updates and troubleshoot wired and wireless connections." },
    hasBdr ? { title: "Standby server protection", detail: "If your covered server fails, we can run a temporary copy on your BDR device while the main server is repaired or replaced." } :
    { title: "Backup and recovery", detail: "We monitor scheduled backups for covered systems. Your backup option determines how files or servers can be restored after an outage." },
    { title: "Software, cloud and vendors", detail: "We work with software and internet providers to resolve issues and help manage covered email, Microsoft 365 and remote access services." },
  ];
  function description(line: ServiceLine) {
    const legacyBdr = isBdr(line) && line.description === "We monitor backups and help restore access to your systems after a server failure.";
    return legacyBdr ? service("bdr").description : line.description;
  }
  return { cards, hasBdr, recoveryTitle, recovery, timing, description };
}
