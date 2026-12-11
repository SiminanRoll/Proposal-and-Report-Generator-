"use client";

import { useEffect, useRef, useState } from "react";
import {
  createGhlBrowserApi, GHL_LOCAL_SETTINGS_KEY, isGhlId,
  type GhlContactMatch, type GhlContactRecord,
  parseLocalSettings,
} from "@/lib/compass/ghl-browser-api.mjs";
import {
  GHL_LOCAL_RECOVERY_EVENT,
  restoreMissingGhlSettingsFromProtectedWorkspace,
  saveDurableDatabaseMirrorNow,
} from "@/lib/compass/durable-storage";

export type LocalGhlConfig = { token: string; locationId: string; assigneeId: string };
export type GhlTaskClient = { clientId: string; companyName: string };
export type GhlTaskLink = { contactId: string; locationId: string; businessId?: string };
type StoredLink = { companyName?: string; contactId: string; locationId?: string; businessId?: string };
type SearchResult = { contacts: GhlContactMatch[]; hasMore: boolean; message?: string };


const LINK_KEY = "client-compass.ghl-local-mappings.v1";
const LOCATION_ID = "EHEhS0N72GQuZrYYzyAJ";

function loadLinks(): Record<string, StoredLink> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(LINK_KEY) || "{}");
    return value && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, StoredLink> : {};
  } catch { return {}; }
}
function linkKey(clientId: string, locationId: string): string {
  return JSON.stringify([locationId, clientId]);
}
function rememberLink(clientId: string, contact: GhlContactRecord): GhlTaskLink {
  const links = loadLinks();
  const link: GhlTaskLink = { contactId: contact.id, locationId: contact.locationId };
  if (isGhlId(contact.businessId)) link.businessId = contact.businessId;
  links[linkKey(clientId, link.locationId)] = link;
  delete links[clientId];
  localStorage.setItem(LINK_KEY, JSON.stringify(links));
  return link;
}
async function saveToDocuments(): Promise<"saved" | "browser-only"> {
  const result = await saveDurableDatabaseMirrorNow();
  return result.connected && result.permission === "granted" ? "saved" : "browser-only";
}

export function GhlLocalConnectionPanel({
  clients, onConfig, onLinked, showSettingsControl = false,
}: {
  clients: GhlTaskClient[];
  onConfig: (value: LocalGhlConfig | null) => void;
  onLinked: (clientId: string, link: GhlTaskLink | null) => void;
  showSettingsControl?: boolean;
}) {
  const [connection, setConnection] = useState<LocalGhlConfig | null>(null);
  const [editing, setEditing] = useState(false);
  const [token, setToken] = useState("");
  const [locationId, setLocationId] = useState(LOCATION_ID);
  const [assigneeId, setAssigneeId] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Record<string, SearchResult>>({});
  const [queries, setQueries] = useState<Record<string, string>>({});
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [working, setWorking] = useState<string | null>(null);
  const generation = useRef(0);
  const [retry, setRetry] = useState(0);
  const [hydrating, setHydrating] = useState(true);
  const callbacks = useRef({ onConfig, onLinked });
  callbacks.current = { onConfig, onLinked };
  const currentClients = useRef(clients);
  currentClients.current = clients;
  const clientKeys = clients.map((client) => client.clientId + ":" + client.companyName).join("|");

  useEffect(() => {
    let active = true;
    const readSavedConnection = () => {
      if (!active) return;
      try {
        const raw: unknown = JSON.parse(localStorage.getItem(GHL_LOCAL_SETTINGS_KEY) || "null");
        const saved = parseLocalSettings(raw);
        if (saved) {
          setToken(saved.token);
          setLocationId(saved.locationId);
          setAssigneeId(saved.assigneeId);
        }
        if (saved?.assigneeId) {
          setConnection(saved);
          setEditing(false);
          callbacks.current.onConfig(saved);
        } else {
          setEditing(true);
        }
      } catch { setEditing(true); }
    };
    const onRestored = () => readSavedConnection();
    window.addEventListener(GHL_LOCAL_RECOVERY_EVENT, onRestored);
    void (async () => {
      // Prefer the already-hydrated local connection. Only read the Work Folder
      // if credentials are absent, avoiding a large recovery file read each
      // time the user opens Add Task.
      let hasLocalConnection = false;
      try {
        const saved: unknown = JSON.parse(localStorage.getItem(GHL_LOCAL_SETTINGS_KEY) || "null");
        hasLocalConnection = Boolean(parseLocalSettings(saved)?.assigneeId);
      } catch {}
      if (!hasLocalConnection) {
        try { await restoreMissingGhlSettingsFromProtectedWorkspace(); } catch {}
      }
      if (!active) return;
      readSavedConnection();
      setHydrating(false);
    })();
    return () => {
      active = false;
      window.removeEventListener(GHL_LOCAL_RECOVERY_EVENT, onRestored);
    };
  }, []);

  useEffect(() => {
    if (!connection) return;
    let active = true;
    let changedLinks = false;
    const selected = currentClients.current;
    setLoading(true);
    setMessage("");
    setIssues({});
    generation.current++;
    setResults({});
    setQueries({});
    setSelections({});
    setWorking(null);
    for (const client of selected) callbacks.current.onLinked(client.clientId, null);

    const resolveOne = async (client: GhlTaskClient) => {
      const api = createGhlBrowserApi(connection);
      try {
        const links = loadLinks();
        const saved = links[linkKey(client.clientId, connection.locationId)];
        if (saved?.locationId === connection.locationId && isGhlId(saved.contactId)) {
          const { contact } = await api.verifyContactLink(saved.contactId, saved.businessId);
          if (!active) return;
          const link = saved.businessId || !isGhlId(contact.businessId) ?
            { contactId: contact.id, locationId: contact.locationId, businessId: saved.businessId } :
            rememberLink(client.clientId, contact);
          changedLinks ||= !saved.businessId && !!link.businessId;
          callbacks.current.onLinked(client.clientId, link);
          return;
        }
        const legacy = links[client.clientId];
        if (isGhlId(legacy?.contactId) && legacy.companyName) {
          try {
            const { contact } = await api.verifyCompanyContact(legacy.contactId, legacy.companyName);
            if (!active) return;
            callbacks.current.onLinked(client.clientId, rememberLink(client.clientId, contact));
            changedLinks = true;
            return;
          } catch {
            if (!active) return;
            setIssues((current) => ({ ...current, [client.clientId]: "Confirm the correct GoHighLevel contact to update the saved link." }));
          }
        } else {
          const matches = await api.findCompanyContacts(client.companyName);
          if (!active) return;
          if (matches.length === 1) {
            const { contact } = await api.verifyCompanyContact(matches[0].id, client.companyName);
            if (!active) return;
            callbacks.current.onLinked(client.clientId, rememberLink(client.clientId, contact));
            changedLinks = true;
            return;
          }
          if (matches.length > 1) {
            setIssues((current) => ({ ...current, [client.clientId]: "More than one contact matches this company." }));
            setResults((current) => ({ ...current, [client.clientId]: { contacts: matches, hasMore: false } }));
            return;
          }
          setIssues((current) => ({ ...current, [client.clientId]: "No exact company match. Choose a suggested contact or search GoHighLevel." }));
        }
        const alternate = client.companyName.replace(/[,.;]+/g, " ").replace(/\s+/g, " ").trim();
        if (alternate && alternate !== client.companyName.trim()) {
          const contacts = await api.findCompanyContacts(alternate);
          if (!active) return;
          setResults((current) => ({ ...current, [client.clientId]: { contacts, hasMore: false } }));
        }
      } catch (cause) {
        if (!active) return;
        setIssues((current) => ({ ...current, [client.clientId]:
          cause instanceof Error ? cause.message : "Unable to check this company in GHL." }));
      }
    };

    void (async () => {
      let cursor = 0;
      const worker = async () => {
        while (cursor < selected.length && active) {
          const client = selected[cursor++];
          await resolveOne(client);
        }
      };
      await Promise.all(Array.from({ length: Math.min(3, selected.length) }, () => worker()));
      if (!active) return;
      setLoading(false);
      if (changedLinks) {
        try { await saveToDocuments(); } catch { /* Browser storage remains available. */ }
      }
    })();
    return () => { active = false; generation.current++; };
    // Reconnect only when saved GHL settings or selected clients change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection?.token, connection?.locationId, connection?.assigneeId, clientKeys, retry]);

  async function saveSettings() {
    const next = parseLocalSettings({
      token: token.trim(), locationId: locationId.trim(), assigneeId: assigneeId.trim(),
    });
    if (!next?.assigneeId) {
      setMessage("Enter your GHL token and assigned user ID once.");
      return;
    }
    try { localStorage.setItem(GHL_LOCAL_SETTINGS_KEY, JSON.stringify(next)); }
    catch {
      setMessage("This browser did not allow the connection to be saved.");
      return;
    }
    setConnection(next);
    setEditing(false);
    callbacks.current.onConfig(next);
    try {
      const status = await saveToDocuments();
      setMessage(status === "saved" ?
        "Connection saved with your Client Compass Documents backup." :
        "Connection saved in this browser. Documents backup can be enabled in Settings.");
    } catch {
      setMessage("Connection saved in this browser. The Documents backup could not be updated.");
    }
  }

  async function search(client: GhlTaskClient) {
    if (!connection || working) return;
    const requestGeneration = generation.current;
    const id = client.clientId;
    setWorking(id);
    setSelections((current) => ({ ...current, [id]: "" }));
    setResults((current) => ({ ...current, [id]: { contacts: [], hasMore: false } }));
    try {
      const result = await createGhlBrowserApi(connection).searchContacts(queries[id] ?? "");
      if (requestGeneration !== generation.current) return;
      setResults((current) => ({ ...current, [id]: {
        ...result, message: result.contacts.length ? undefined : "No contacts found. Try another name or email.",
      } }));
    } catch (cause) {
      if (requestGeneration !== generation.current) return;
      setResults((current) => ({ ...current, [id]: {
        contacts: [], hasMore: false,
        message: cause instanceof Error ? cause.message : "Unable to search GoHighLevel.",
      } }));
    } finally {
      if (requestGeneration === generation.current) setWorking(null);
    }
  }

  async function chooseContact(client: GhlTaskClient) {
    const id = client.clientId;
    const contactId = selections[id];
    if (!connection || working || !results[id]?.contacts.some((contact) => contact.id === contactId)) return;
    const requestGeneration = generation.current;
    setWorking(id);
    try {
      const { contact } = await createGhlBrowserApi(connection).verifyContactLink(contactId);
      if (requestGeneration !== generation.current) return;
      const link = rememberLink(id, contact);
      setIssues((current) => { const next = { ...current }; delete next[id]; return next; });
      callbacks.current.onLinked(id, link);
      await saveToDocuments().catch(() => undefined);
    } catch (cause) {
      if (requestGeneration !== generation.current) return;
      setIssues((current) => ({ ...current, [id]:
        cause instanceof Error ? cause.message : "Unable to link this contact." }));
    } finally {
      if (requestGeneration === generation.current) setWorking(null);
    }
  }

  function forget() {
    localStorage.removeItem(GHL_LOCAL_SETTINGS_KEY);
    setConnection(null);
    setEditing(true);
    setToken("");
    callbacks.current.onConfig(null);
    for (const client of clients) callbacks.current.onLinked(client.clientId, null);
    generation.current++;
    setWorking(null);
    setMessage("This browser's GHL connection was cleared.");
    void saveToDocuments().catch(() => undefined);
  }

  // The normal Add Task dialog shows no connection/setup UI after recovery.
  // Connection management remains available in Protected Workspace settings.
  if (hydrating) return null;
  // Never put the credential setup form inside an ordinary Add Task dialog.
  // If recovery cannot find settings, guide the user to the one-time settings
  // page rather than turning task creation into a configuration wizard.
  if (!showSettingsControl && !connection) return <div role="alert" style={{
    marginTop: 12, padding: 10, background: "#fff9ed",
    border: "1px solid #e7d3aa", borderRadius: 8, fontSize: 13,
  }}>GoHighLevel needs its one-time connection. <a href="/settings/recovery/" style={{ color: "#1766a6" }}>Open Protected Workspace settings</a>.</div>;
  if (connection && !editing && !showSettingsControl &&
      (loading || Object.keys(issues).length === 0)) return null;

  return <section style={{ marginTop: 10, fontSize: 13 }}>
    {connection && !editing ? (
      showSettingsControl ? (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, color: "#42617b" }}>
          <strong style={{ color: "#196a44" }}>GHL connection saved locally</strong>
          {loading && clients.length > 0 ? <span role="status">Matching clients…</span> : null}
          <button type="button" onClick={() => setEditing(true)} style={{ marginLeft: "auto", background: "none", border: 0, color: "#1766a6", cursor: "pointer" }}>Change GHL connection</button>
        </div>
      ) : null
    ) : (
      <div style={{ padding: 14, background: "#f5f9fc", border: "1px solid #cfdeeb", borderRadius: 10 }}>
        <strong>Connect GoHighLevel once</strong>
        <p style={{ margin: "5px 0 12px", color: "#526b83", fontSize: 12 }}>
          Stored locally in this browser and your connected Documents Work Folder backup.
          The backup includes the token in readable form. Keep that private folder protected.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 9 }}>
          <label>GHL API token<input type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)}
            style={{ display: "block", width: "100%", padding: 8, border: "1px solid #bbcedf", borderRadius: 7 }} /></label>
          <label>Location ID<input value={locationId} onChange={(event) => setLocationId(event.target.value)}
            style={{ display: "block", width: "100%", padding: 8, border: "1px solid #bbcedf", borderRadius: 7 }} /></label>
          <label>Assigned GHL user ID<input value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}
            style={{ display: "block", width: "100%", padding: 8, border: "1px solid #bbcedf", borderRadius: 7 }} /></label>
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button type="button" onClick={() => void saveSettings()} style={{ background: "#1766a6", color: "white", border: 0, borderRadius: 7, padding: "9px 15px", cursor: "pointer" }}>Save connection</button>
          {connection && <button type="button" onClick={() => setEditing(false)} style={{ border: "1px solid #b4c8d9", background: "white", borderRadius: 7, padding: "9px 12px" }}>Cancel</button>}
          {connection && <button type="button" onClick={forget} style={{ marginLeft: "auto", background: "none", border: 0, color: "#a13d35" }}>Forget</button>}
        </div>
      </div>
    )}
    {message && <p role="status" style={{ color: "#526b83", margin: "8px 0" }}>{message}</p>}
    {connection && !loading && Object.keys(issues).length > 0 &&
      <div style={{ marginTop: 10, background: "#fffaf1", border: "1px solid #e7d9b0", padding: 12, borderRadius: 8 }}>
        <strong>Link a GoHighLevel contact</strong>
        {clients.filter((client) => !!issues[client.clientId]).map((client) => (
          <div key={client.clientId} style={{ marginTop: 10 }}>
            <strong>{client.companyName}</strong>
            <span style={{ display: "block", color: "#715d45", fontSize: 12 }}>{issues[client.clientId]}</span>
            {results[client.clientId]?.contacts.length ? (
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 8 }}>
                <label>Did you mean?{" "}
                  <select aria-label={"GHL contact for " + client.companyName}
                    value={selections[client.clientId] ?? ""} disabled={!!working}
                    onChange={(event) => setSelections((current) => ({ ...current, [client.clientId]: event.target.value }))}
                    style={{ padding: 7, borderRadius: 6, maxWidth: "100%" }}>
                    <option value="">Choose contact…</option>
                    {results[client.clientId].contacts.map((contact) =>
                      <option key={contact.id} value={contact.id}>
                        {[contact.displayName, contact.companyName, contact.email].filter(Boolean).join(" · ")}
                      </option>)}
                  </select>
                </label>
                <button type="button" disabled={!!working || !selections[client.clientId]}
                  onClick={() => void chooseContact(client)}>Link contact</button>
              </div>
            ) : null}
            <form onSubmit={(event) => { event.preventDefault(); void search(client); }}
              style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 8 }}>
              <input aria-label={"Search GoHighLevel for " + client.companyName} placeholder="Name or email"
                maxLength={75} value={queries[client.clientId] ?? ""} disabled={!!working}
                onChange={(event) => setQueries((current) => ({ ...current, [client.clientId]: event.target.value }))}
                style={{ padding: 7, border: "1px solid #b4c8d9", borderRadius: 6 }} />
              <button type="submit" disabled={!!working || (queries[client.clientId] ?? "").trim().length < 2}>Search</button>
            </form>
            <span role="status" style={{ display: "block", color: "#715d45", fontSize: 12 }}>
              {working === client.clientId ? "Checking GoHighLevel…" : results[client.clientId]?.message ||
                (results[client.clientId]?.hasMore ? "Showing the first matches. Narrow your search if needed." : "")}
            </span>
          </div>
        ))}
      </div>}
  </section>;
}
