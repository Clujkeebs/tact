import type { PageDoc } from "../templates/types";
import type { ProjectActivity } from "../types";

/**
 * Browser-side merge rules for Studio. Kept pure so they can be tested without
 * a DOM: the editor folds every server copy through these.
 */

export function setPath(doc: PageDoc, path: string, value: unknown): PageDoc {
  const next = structuredClone(doc) as unknown as Record<string, unknown>;
  const keys = path.split(".");
  let node = next;
  for (const key of keys.slice(0, -1)) node = node[key] as Record<string, unknown>;
  node[keys[keys.length - 1]] = value;
  return next as unknown as PageDoc;
}

/**
 * The server's document with the edits still waiting to save laid on top, so
 * the agent's changes show up even while the person is mid-sentence.
 */
export function withPending(serverDoc: PageDoc, pending: Record<string, unknown>): PageDoc {
  return Object.entries(pending).reduce((doc, [path, value]) => setPath(doc, path, value), serverDoc);
}

/**
 * Agent entries newer than the last one the page has shown, newest first. The
 * agent's change can arrive in the response to the person's own save, so
 * this looks at timestamps rather than at who saved last.
 */
export function newAgentActivity(activity: ProjectActivity[], seenAt: string | undefined): ProjectActivity[] {
  return activity.filter((entry) => entry.by === "agent" && (!seenAt || entry.at > seenAt));
}
