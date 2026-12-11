import assert from "node:assert/strict";
import test from "node:test";
import { summarizeCompletedGhlTasks, summarizeGhlOutreach } from "../src/lib/compass/ghl-outreach.mjs";

test("task due dates never become completion or outreach timestamps", () => {
  const task = { completed: true, title: "Follow up", dueDate: "2025-01-08T14:00:00Z" };
  assert.deepEqual(summarizeCompletedGhlTasks([task]), { title: "Follow up", date: task.dueDate, dateKind: "due" });
  const completedAt = "2025-01-06T14:00:00Z";
  assert.deepEqual(summarizeCompletedGhlTasks([{ ...task, completedAt }]), { title: "Follow up", date: completedAt, dateKind: "completed" });
});

test("scheduled, inbound, and failed messages do not advance the outreach date", () => {
  const email = { messageType: "TYPE_EMAIL", direction: "outbound", dateAdded: "2025-01-01T00:00:00Z" };
  assert.deepEqual(summarizeGhlOutreach([
    { ...email, status: "scheduled" },
    { ...email, status: "failed" },
    { ...email, status: "delivered", direction: "inbound" },
  ]), { lastOutreach: null, lastEmail: null });
});
