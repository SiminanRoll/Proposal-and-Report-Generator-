import type { CompassClient } from "./types";

export function matchesClient(client: CompassClient, query: string): boolean {
  const searchable = [
    client.name, ...(client.aliases ?? []), client.primaryContact, client.primaryContactEmail,
    client.primaryContactPhone, client.assignedOwner, client.city, client.state, client.market,
  ].join(" ").toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every((word) => searchable.includes(word));
}
