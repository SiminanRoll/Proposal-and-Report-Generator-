"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Project, ProjectStatus, ProjectType } from "@/lib/projects/types";
import { A360ServiceIcon } from "./a360-service-icon";
import { ArrowIcon, ClipboardIcon, CloudIcon, DocumentPulseIcon, DotsIcon, MultiPracticeIcon, OwnershipTransferIcon, ProposalIcon, RefreshDocumentIcon, SearchIcon } from "./icons";
import { deleteProject, exportProjectsBackup, useProjects } from "@/lib/projects/store";
import { getProjectTemplate } from "@/lib/projects/templates";
import { lifecycleSummary } from "@/lib/outcomes/client-report-data";
import { isA360AppointmentScheduled } from "@/lib/prospects/a360-conversation";

type HomeSortKey = "client" | "type" | "status" | "health" | "sources" | "updated";
type SortDirection = "asc" | "desc";

const projectCards: Array<{ type: ProjectType; icon: React.ReactNode; title: string; detail: string }> = [
  { type: "ownership-handoff", icon: <OwnershipTransferIcon />, title: "Change of Ownership", detail: "Existing Advantage 360 agreement" },
  { type: "client-report", icon: <DocumentPulseIcon />, title: "Technology Review", detail: "Review technology health" },
  { type: "cybersecurity-focus", icon: <A360ServiceIcon service="security" />, title: "Advantage 360 – Cybersecurity Focus", detail: "Personalize a presentation and PDF" },
  { type: "prospect-proposal", icon: <ProposalIcon />, title: "Advantage 360 Proposal", detail: "Build a new managed IT proposal" },
  { type: "legacy-modernization", icon: <RefreshDocumentIcon />, title: "Update Existing Proposal", detail: "Refresh an existing quote" },
  { type: "inventory-report", icon: <A360ServiceIcon service="workstations" />, title: "Inventory Report", detail: "Review and mark equipment" },
  { type: "server-retirement", icon: <CloudIcon />, title: "Server Retirement", detail: "Walk through cloud migration" },
];

const cards = Object.fromEntries(projectCards.map(({ type, ...card }) => [type, {
  ...card,
  href: `/create/?type=${encodeURIComponent(type)}`,
}]));

const generatorGroups = [
  { id: "clients", title: "Clients", cards: [
    cards["client-report"],
    { title: "Current Client Advantage 360", detail: "Explain coverage and monthly charges", href: "/generator/current-a360/", icon: <A360ServiceIcon service="support" /> },
    cards["ownership-handoff"],
    { title: "Multi-Practice Technology Review", detail: "Review 1–5 locations with individual inventories", href: "/generator/combined/", icon: <MultiPracticeIcon /> },
    cards["server-retirement"],
  ] },
  { id: "prospects", title: "Prospects", cards: [
    cards["prospect-proposal"], cards["cybersecurity-focus"],
    { title: "Advantage 360 Cybersecurity", detail: "Present managed security coverage", href: "/generator/cybersecurity/", icon: <A360ServiceIcon service="security" /> },
    cards["legacy-modernization"],
  ] },
  { id: "internal", title: "Internal", cards: [
    cards["inventory-report"],
    { title: "Internal TC Report", detail: "Prepare a consultant handoff", href: "/generator/internal/", icon: <ClipboardIcon /> },
  ] },
];

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

function projectTypeLabel(type: ProjectType, a360Conversation = false): string {
  if (a360Conversation) return "A360 conversation";
  if (type === "cybersecurity-focus") return "A360 Cybersecurity Focus";
  if (type === "ownership-handoff") return "Change of Ownership";
  if (type === "inventory-report") return "Inventory Report";
  if (type === "server-retirement") return "Server Retirement";
  if (type === "client-report") return "Technology Review";
  if (type === "prospect-proposal") return "Advantage 360";
  return "Proposal Update";
}

function projectStatusLabel(status: ProjectStatus, ready: boolean): { label: string; tone: string } {
  if (ready || status === "published") return { label: "Ready", tone: "ready" };
  if (status === "sources-needed") return { label: "Needs sources", tone: "attention" };
  if (status === "review-needed") return { label: "Needs review", tone: "attention" };
  if (status === "analyzing") return { label: "Processing", tone: "working" };
  if (status === "ready-for-intelligence" || status === "intelligence-ready") return { label: "Ready to tailor", tone: "working" };
  return { label: "Started", tone: "neutral" };
}

function recentProjectStatus(project: Project): { label: string; tone: string } {
  if (project.type === "inventory-report") return { label: "Inventory", tone: "neutral" };
  if (project.type === "server-retirement") return { label: "Discussion", tone: "neutral" };
  if (project.a360Conversation) return isA360AppointmentScheduled(project.a360Conversation.appointment)
    ? { label: "Onsite details saved", tone: "ready" }
    : { label: "Draft", tone: "neutral" };
  return projectStatusLabel(project.status, Boolean(project.presentation.executiveSummary));
}

function sourceCount(project: Parameters<typeof lifecycleSummary>[0]): number {
  return project.sources.filter((source) => source.files.length > 0).length;
}

function sortIndicator(column: HomeSortKey, active: HomeSortKey | null, direction: SortDirection): string {
  if (column !== active) return "↕";
  return direction === "asc" ? "↑" : "↓";
}

export function HomeDashboard() {
  const { projects } = useProjects();
  const [query, setQuery] = useState("");
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<HomeSortKey | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [backupError, setBackupError] = useState("");

  function exportReportBackup() {
    try {
      exportProjectsBackup();
      setBackupError("");
    } catch (error) {
      setBackupError(error instanceof Error ? error.message : "The report backup could not be downloaded. Your saved reports are unchanged.");
    }
  }

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const matching = normalized
      ? projects.filter((project) =>
        `${project.name} ${project.client.name} ${projectTypeLabel(project.type, Boolean(project.a360Conversation))} ${getProjectTemplate(project.type).shortTitle}`.toLowerCase().includes(normalized),
      )
      : [...projects];
    if (!sortKey) return matching;
    const dir = sortDirection === "asc" ? 1 : -1;
    return matching.sort((left, right) => {
      if (sortKey === "client") return dir * left.client.name.localeCompare(right.client.name);
      if (sortKey === "type") return dir * projectTypeLabel(left.type, Boolean(left.a360Conversation)).localeCompare(projectTypeLabel(right.type, Boolean(right.a360Conversation)));
      if (sortKey === "status") {
        const leftStatus = recentProjectStatus(left).label;
        const rightStatus = recentProjectStatus(right).label;
        return dir * (leftStatus.localeCompare(rightStatus) || left.client.name.localeCompare(right.client.name));
      }
      if (sortKey === "health") {
        const leftHealth = lifecycleSummary(left);
        const rightHealth = lifecycleSummary(right);
        const red = leftHealth.overdue - rightHealth.overdue;
        const yellow = leftHealth.dueSoon - rightHealth.dueSoon;
        const green = leftHealth.current - rightHealth.current;
        return dir * (red || yellow || green || left.client.name.localeCompare(right.client.name));
      }
      if (sortKey === "sources") return dir * (sourceCount(left) - sourceCount(right) || left.client.name.localeCompare(right.client.name));
      return dir * (new Date(left.updatedAt).getTime() - new Date(right.updatedAt).getTime() || left.client.name.localeCompare(right.client.name));
    });
  }, [projects, query, sortDirection, sortKey]);

  const updateSort = (column: HomeSortKey) => {
    if (sortKey === column) {
      setSortDirection((current) => current === "asc" ? "desc" : "asc");
      return;
    }
    setSortKey(column);
    setSortDirection(column === "client" || column === "type" || column === "status" ? "asc" : "desc");
  };

  const sortButton = (column: HomeSortKey, label: string) => <button className={`compass-column-sort${sortKey === column ? " is-active" : ""}`} type="button" onClick={() => updateSort(column)}>{label}<span aria-hidden="true">{sortIndicator(column, sortKey, sortDirection)}</span></button>;

  return (
    <div className="dashboard generator-dashboard-v199">
      <header className="generator-home-header">
        <h1>Report Generator</h1>
      </header>

      <div className="generator-create-section" role="group" aria-label="Start a report or presentation">
        {generatorGroups.map(({ id, title, cards }) => (
          <section className={`generator-create-group generator-group-${id}`} aria-labelledby={`generator-group-${id}`} key={id}>
            <h2 id={`generator-group-${id}`}>{title}</h2>
            <div className="generator-create-grid">
              {cards.map(({ href, icon, title: cardTitle, detail }) => (
                <Link key={href} href={href} className="generator-create-card">
                  <span className="generator-card-top" aria-hidden="true">
                    <span className="generator-card-icon">{icon}</span>
                    <span className="generator-card-arrow"><ArrowIcon /></span>
                  </span>
                  <span className="generator-create-copy"><strong>{cardTitle}</strong><small>{detail}</small></span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>

      <section className="generator-recent-section" aria-labelledby="generator-recent-title">
        <div className="generator-recent-heading">
          <div><h2 id="generator-recent-title">Recent work</h2></div>
          <button className="button secondary compact" type="button" disabled={projects.length === 0} onClick={exportReportBackup}>Export report backup</button>
          <label className="search-field"><SearchIcon /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search recent" aria-label="Search recent reports and proposals" /></label>
        </div>
        {backupError ? <p role="alert">{backupError}</p> : null}

        {filtered.length === 0 ? (
          <div className="empty-projects generator-empty-projects">
            <div className="empty-graphic"><DocumentPulseIcon /></div>
            <h3>{projects.length === 0 ? "Nothing here yet." : "No results found."}</h3>
            <p>{projects.length === 0 ? "Create a technology review or proposal above and it will appear here." : "Try a client name or report type."}</p>
          </div>
        ) : (
          <div className="generator-project-table">
            <div className="generator-project-head">
              <span>{sortButton("client", "Client")}</span>
              <span>{sortButton("type", "Type")}</span>
              <span>{sortButton("status", "Status")}</span>
              <span>{sortButton("health", "Health")}</span>
              <span>{sortButton("sources", "Sources")}</span>
              <span>{sortButton("updated", "Updated")}</span>
              <span />
            </div>
            <div className="generator-project-list">
              {filtered.slice(0, 12).map((project) => {
                const template = getProjectTemplate(project.type);
                const projectSourceCount = sourceCount(project);
                const status = recentProjectStatus(project);
                const health = lifecycleSummary(project);
                const hasHealth = health.inventoryTotal > 0 || health.total > 0;
                return (
                  <div className="generator-project-row" key={project.id}>
                    <Link className="generator-project-main" href={`/project/?id=${encodeURIComponent(project.id)}`}>
                      <span className="generator-project-client"><i className={`project-type-mark accent-${template.accent}`} /><strong>{project.client.name}</strong></span>
                      <span className="generator-project-type">{projectTypeLabel(project.type, Boolean(project.a360Conversation))}</span>
                      <span className={`generator-status-pill tone-${status.tone}`}>{status.label}</span>
                      <span className={`generator-health-counts${hasHealth ? "" : " is-empty"}`} aria-label={hasHealth ? `${health.overdue} replacement now, ${health.dueSoon} plan soon, ${health.current} healthy` : "No lifecycle inventory available"}>
                        {hasHealth ? <>
                          <span className="generator-health-count risk" title="Replacement now"><i />{health.overdue}</span>
                          <span className="generator-health-count attention" title="Plan soon"><i />{health.dueSoon}</span>
                          <span className="generator-health-count healthy" title="Healthy"><i />{health.current}</span>
                        </> : <span className="generator-health-empty">—</span>}
                      </span>
                      <span className="generator-source-count">{projectSourceCount} source{projectSourceCount === 1 ? "" : "s"}</span>
                      <span className="generator-project-date">{formatDate(project.updatedAt)}</span>
                    </Link>
                    <button className="icon-button compact" type="button" aria-label={`Actions for ${project.client.name}`} onClick={() => setOpenMenu(openMenu === project.id ? null : project.id)}><DotsIcon /></button>
                    {openMenu === project.id && <div className="row-menu"><Link href={`/project/?id=${encodeURIComponent(project.id)}`}>Open</Link><button type="button" onClick={() => { void deleteProject(project.id); setOpenMenu(null); }}>Delete</button></div>}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
