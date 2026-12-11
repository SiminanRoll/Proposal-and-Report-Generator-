import { isGhlId, type GhlContactRecord } from "./ghl-browser-api.mjs";

export type GhlTaskLink = { contactId: string; locationId: string; businessId?: string };
type StoredLink = { companyName?: string; contactId: string; locationId?: string; businessId?: string };
const LINK_KEY = "client-compass.ghl-local-mappings.v1";

export function loadLinks(): Record<string, StoredLink> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(LINK_KEY) || "{}");
    return value && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, StoredLink> : {};
  } catch { return {}; }
}
export function linkKey(clientId: string, locationId: string): string {
  return JSON.stringify([locationId, clientId]);
}
export function rememberLink(clientId: string, contact: GhlContactRecord): GhlTaskLink {
  const links = loadLinks();
  const link: GhlTaskLink = { contactId: contact.id, locationId: contact.locationId };
  if (isGhlId(contact.businessId)) link.businessId = contact.businessId;
  links[linkKey(clientId, link.locationId)] = link;
  delete links[clientId];
  localStorage.setItem(LINK_KEY, JSON.stringify(links));
  return link;
}
export function readSavedGhlLink(clientId: string, locationId: string, links = loadLinks()): GhlTaskLink | null {
  const saved = links[linkKey(clientId, locationId)];
  if (saved?.locationId !== locationId || !isGhlId(saved.contactId)) return null;
  return { contactId: saved.contactId, locationId, businessId: saved.businessId };
}
