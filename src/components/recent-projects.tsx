"use client";

import { useState } from "react";
import { useProjects } from "@/lib/projects/store";
import type { ProjectType } from "@/lib/projects/types";

const categories: Record<ProjectType, string> = {
  "client-report": "Technology Health Reviews",
  "prospect-proposal": "Advantage 360 proposals",
  "legacy-modernization": "proposal conversions",
  "inventory-report": "inventory reports",
  "ownership-handoff": "ownership handoffs",
  "server-retirement": "server retirement reviews",
  "cybersecurity-focus": "cybersecurity reviews",
};

export function RecentProjects({ type, canLeave }: { type: ProjectType; canLeave: () => boolean }) {
  const { projects } = useProjects();
  const [limit, setLimit] = useState(5);
  const matches = projects.filter((project) => project.type === type);
  return (
    <section className="recent-projects" id="recent-projects" aria-labelledby="recent-heading">
      <h2 id="recent-heading">Recent {categories[type]}</h2>
      {!matches.length ? <p>No saved {categories[type]} on this device yet.</p> :
        <ul>{matches.slice(0, limit).map((project) => (
          <li key={project.id}>
            <a href={`/project/?id=${encodeURIComponent(project.id)}`} onClick={(event) => {
              if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !canLeave()) event.preventDefault();
            }}>
              <div><strong>{project.client.name}</strong>{project.name !== project.client.name && <small>{project.name}</small>}</div>
              <span>{project.status.replace(/-/g, " ")}</span>
              <time dateTime={project.updatedAt}>{new Date(project.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</time>
              <b>Open →</b>
            </a>
          </li>
        ))}</ul>}
      {matches.length > limit && <button type="button" className="button secondary compact" onClick={() => setLimit(limit + 5)}>Show more</button>}
    </section>
  );
}
