const confirmedMessages = new Set(["sent", "delivered", "read", "opened", "clicked"]);
const attemptedCalls = new Set(["completed", "answered", "busy", "no-answer", "voicemail", "connected"]);
const emailTypes = new Set(["TYPE_EMAIL", "TYPE_CAMPAIGN_EMAIL", "EMAIL"]);
const callTypes = new Set(["TYPE_CALL", "TYPE_CAMPAIGN_CALL", "CALL"]);
const textTypes = new Set(["TYPE_SMS", "TYPE_CAMPAIGN_SMS", "SMS"]);

export function summarizeGhlOutreach(messages, now = Date.now()) {
  const result = { lastOutreach: null, lastEmail: null };
  for (const message of messages) {
    if (message.direction !== "outbound") continue;
    const time = Date.parse(message.dateAdded);
    if (!Number.isFinite(time) || time > now) continue;
    const type = typeof message.messageType === "string" ? message.messageType.toUpperCase() : "";
    const kind = emailTypes.has(type) ? "Email" : callTypes.has(type) ? "Call" : textTypes.has(type) ? "Text" : null;
    if (!kind) continue;
    const status = String(message.status ?? "").toLowerCase();
    if (kind === "Call" ? !attemptedCalls.has(String(message.meta?.callStatus ?? status).toLowerCase()) :
        !confirmedMessages.has(status)) continue;
    const item = { date: new Date(time).toISOString(), kind };
    if (!result.lastOutreach || item.date > result.lastOutreach.date) result.lastOutreach = item;
    if (kind === "Email" && (!result.lastEmail || item.date > result.lastEmail.date)) result.lastEmail = item;
  }
  return result;
}

export function summarizeCompletedGhlTasks(tasks, now = Date.now()) {
  const completed = tasks.filter((task) => task.completed === true);
  const confirmed = completed.filter((task) => Number.isFinite(Date.parse(task.completedAt)) && Date.parse(task.completedAt) <= now)
    .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))[0];
  if (confirmed) return { title: confirmed.title, date: confirmed.completedAt, dateKind: "completed" };
  const dated = completed.filter((task) => Number.isFinite(Date.parse(task.dueDate)))
    .sort((a, b) => Date.parse(b.dueDate) - Date.parse(a.dueDate))[0];
  if (dated) return { title: dated.title, date: dated.dueDate, dateKind: "due" };
  return completed.length ? { title: completed[0].title, date: "", dateKind: "unknown" } : null;
}
