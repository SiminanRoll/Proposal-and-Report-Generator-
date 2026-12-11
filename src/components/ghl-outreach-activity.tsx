"use client";

import { useEffect, useRef, useState } from "react";
import { createGhlBrowserApi, GHL_LOCAL_SETTINGS_KEY, parseLocalSettings, type GhlBrowserClient } from "@/lib/compass/ghl-browser-api.mjs";
import { loadLinks, readSavedGhlLink, type GhlTaskLink } from "@/lib/compass/ghl-local-contact-links";
import { summarizeCompletedGhlTasks, type GhlCompletedTaskSummary, type GhlOutreachSummary } from "@/lib/compass/ghl-outreach.mjs";

export type GhlActivity = {
  outreach?: GhlOutreachSummary & { partial: boolean };
  task?: GhlCompletedTaskSummary | null;
  note?: string;
};

function activityDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago",
  }).format(new Date(value));
}

export async function readGhlActivity(api: GhlBrowserClient, link: GhlTaskLink): Promise<GhlActivity> {
  const verified = await api.verifyContactLink(link.contactId, link.businessId);
  const task = summarizeCompletedGhlTasks(verified.tasks);
  try {
    return { task, outreach: await api.readOutreach(link.contactId) };
  } catch (error) {
    return { task, note: error instanceof Error ? error.message : "Outreach unavailable." };
  }
}

export function useGhlOutreachList() {
  const [activity, setActivity] = useState<Record<string, GhlActivity>>({});
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState("");
  const busy = useRef(false);
  const generation = useRef(0);
  useEffect(() => () => { generation.current++; }, []);

  async function refresh(clientIds: string[]) {
    if (busy.current) return;
    let config;
    try {
      config = parseLocalSettings(JSON.parse(localStorage.getItem(GHL_LOCAL_SETTINGS_KEY) || "null"));
    } catch { config = null; }
    if (!config) {
      setNote("Connect GoHighLevel in Settings → Backup & Recovery.");
      return;
    }
    const locationId = config.locationId;
    const request = ++generation.current;
    busy.current = true;
    setChecking(true);
    setNote("");
    setActivity({});
    const api = createGhlBrowserApi(config);
    const links = loadLinks();
    const queue = [...new Set(clientIds)];
    const results: Record<string, GhlActivity> = {};
    let cursor = 0;
    async function worker() {
      for (let index = cursor++; index < queue.length && request === generation.current; index = cursor++) {
        const clientId = queue[index];
        const link = readSavedGhlLink(clientId, locationId, links);
        try {
          results[clientId] = link ? await readGhlActivity(api, link) : { note: "Link contact in Add Task." };
        } catch {
          results[clientId] = { note: "Check the saved contact in Add Task." };
        }
      }
    }
    try {
      await Promise.all(Array.from({ length: Math.min(2, queue.length) }, worker));
      if (request === generation.current) {
        setActivity(results);
        setNote("Checked " + queue.length + " clients for GoHighLevel activity.");
      }
    } finally {
      busy.current = false;
      if (request === generation.current) setChecking(false);
    }
  }

  return { activity, checking, note, refresh };
}

export function GhlTaskActivity({ config, link }: {
  config: NonNullable<ReturnType<typeof parseLocalSettings>>;
  link: GhlTaskLink;
}) {
  const [activity, setActivity] = useState<GhlActivity>();
  const { contactId, locationId, businessId } = link;
  useEffect(() => {
    let active = true;
    void readGhlActivity(createGhlBrowserApi(config), { contactId, locationId, businessId }).then(
      (value) => { if (active) setActivity(value); },
      () => { if (active) setActivity({ note: "GoHighLevel activity could not be checked." }); },
    );
    return () => { active = false; };
  }, [config, contactId, locationId, businessId]);
  return activity ? <GhlOutreachActivity activity={activity} showTask /> :
    <span role="status">Checking recent GoHighLevel activity…</span>;
}

export function compareGhlOutreach(left: GhlActivity | undefined, right: GhlActivity | undefined, direction: "asc" | "desc") {
  const a = left?.outreach?.lastOutreach?.date;
  const b = right?.outreach?.lastOutreach?.date;
  if (!a || !b) return Number(!a) - Number(!b);
  return (direction === "asc" ? 1 : -1) * a.localeCompare(b);
}

export function GhlOutreachActivity({ activity, showTask = false }: { activity?: GhlActivity; showTask?: boolean }) {
  if (!activity) return <span>Not checked</span>;
  const { outreach, note, task } = activity;
  const recent = outreach?.lastOutreach;
  const email = outreach?.lastEmail;

  return <span style={{ display: "grid", gap: 3 }}>
    {recent ? <strong>{recent.kind} · {activityDate(recent.date)}</strong> :
      <span>{outreach ? outreach.partial ? "No outreach found in checked records" : "No outbound activity found" : "Outreach unavailable"}</span>}
    {email && recent?.kind !== "Email" && <small>Last email · {activityDate(email.date)}</small>}
    {outreach?.partial && <small>Some GoHighLevel messages could not be checked.</small>}
    {note && <small>{note}</small>}
    {(showTask || task) && <small>
      {task ? <>Completed task · {task.title}{task.date && <> · {task.dateKind === "due" ? "Due " : "Completed "}{activityDate(task.date)}</>}
        {task.dateKind !== "completed" && <> · Completion date unavailable</>}</> :
        task === null ? "No completed tasks found" : "Completed tasks unavailable"}
    </small>}
  </span>;
}
