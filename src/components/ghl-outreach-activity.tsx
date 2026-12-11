"use client";

import { useEffect, useRef, useState } from "react";
import { createGhlBrowserApi, GhlApiHttpError, GHL_LOCAL_SETTINGS_KEY, parseLocalSettings, type GhlBrowserClient } from "@/lib/compass/ghl-browser-api.mjs";
import { loadLinks, readSavedGhlLink, type GhlTaskLink } from "@/lib/compass/ghl-local-contact-links";
import { summarizeCompletedGhlTasks, type GhlCompletedTaskSummary, type GhlOutreachSummary } from "@/lib/compass/ghl-outreach.mjs";

export type GhlActivity = {
  outreach?: GhlOutreachSummary & { partial: boolean };
  task?: GhlCompletedTaskSummary | null;
  note?: string;
  status?: "no-match" | "needs-selection" | "access-denied";
};

function activityDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago",
  }).format(new Date(value));
}

const OUTREACH_ACCESS = "The GoHighLevel Private Integration needs read access to Conversations and Conversation Messages. Check the token and sub-account if both are enabled.";

function isAccessError(error: unknown) {
  return error instanceof GhlApiHttpError && (error.status === 401 || error.status === 403);
}

async function readActivity(api: GhlBrowserClient, contactId: string, tasks: Awaited<ReturnType<GhlBrowserClient["verifyContactLink"]>>["tasks"]): Promise<GhlActivity> {
  const task = summarizeCompletedGhlTasks(tasks);
  try {
    return { task, outreach: await api.readOutreach(contactId) };
  } catch (error) {
    if (isAccessError(error)) return { task, status: "access-denied", note: OUTREACH_ACCESS };
    return { task, note: "GoHighLevel outreach could not be read. Try refreshing again." };
  }
}

async function readGhlActivity(api: GhlBrowserClient, link: GhlTaskLink): Promise<GhlActivity> {
  const { tasks } = await api.verifyContactLink(link.contactId, link.businessId);
  return readActivity(api, link.contactId, tasks);
}

type OutreachClient = { clientId: string; companyName: string };

export function useGhlOutreachList() {
  const [activity, setActivity] = useState<Record<string, GhlActivity>>({});
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState("");
  const busy = useRef(false);
  const generation = useRef(0);
  useEffect(() => () => { generation.current++; }, []);

  async function refresh(clients: OutreachClient[]) {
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
    const queue = [...new Map(clients.map((client) => [client.clientId, client])).values()];
    const nameCounts = new Map<string, number>();
    for (const { companyName } of queue) {
      const name = companyName.trim().toLowerCase();
      nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
    }
    let accessError = "";
    const results: Record<string, GhlActivity> = {};
    let cursor = 0;
    async function worker() {
      for (let index = cursor++; index < queue.length && request === generation.current; index = cursor++) {
        const { clientId, companyName } = queue[index];
        const link = readSavedGhlLink(clientId, locationId, links);
        if (accessError) {
          results[clientId] = { status: "access-denied" };
          continue;
        }
        try {
          if (link) {
            results[clientId] = await readGhlActivity(api, link);
          } else if (nameCounts.get(companyName.trim().toLowerCase()) !== 1) {
            results[clientId] = { status: "needs-selection" };
          } else {
            const matches = await api.findCompanyContacts(companyName);
            if (matches.length !== 1) {
              results[clientId] = { status: matches.length ? "needs-selection" : "no-match" };
              continue;
            }
            // An exact, unique match is enough for this read. Only Add Task
            // creates or updates the saved contact link.
            const { contact, tasks } = await api.verifyCompanyContact(matches[0].id, companyName);
            results[clientId] = await readActivity(api, contact.id, tasks);
          }
          if (results[clientId].status === "access-denied") {
            accessError = OUTREACH_ACCESS;
            results[clientId].note = undefined;
          }
        } catch (error) {
          if (isAccessError(error)) {
            accessError = "GoHighLevel refused contact access. Check the saved token, the sub-account and contacts.readonly access.";
            results[clientId] = { status: "access-denied" };
          } else {
            results[clientId] = { note: "Check the contact in Add Task or try again." };
          }
        }
      }
    }
    try {
      await Promise.all(Array.from({ length: Math.min(2, queue.length) }, worker));
      if (request === generation.current) {
        setActivity(results);
        setNote(accessError || "GoHighLevel outreach refresh complete.");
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
  const { outreach, note, task, status } = activity;
  const statusLabel = status === "access-denied" ? "GoHighLevel access denied" :
    status === "needs-selection" ? "Select contact in Add Task" :
    status === "no-match" ? "No exact match · Link in Add Task" : "Outreach unavailable";
  const recent = outreach?.lastOutreach;
  const email = outreach?.lastEmail;

  return <span style={{ display: "grid", gap: 3 }}>
    {recent ? <strong>{recent.kind} · {activityDate(recent.date)}</strong> :
      <span>{outreach ? outreach.partial ? "No outreach found in checked records" : "No outbound activity found" : statusLabel}</span>}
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
