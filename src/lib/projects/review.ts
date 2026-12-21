import { createHmac } from "node:crypto";
import { sessionSecret } from "../env";
import type { Store } from "../store/types";
import { withAccountLock } from "../agent/lock";
import { MAX_CHECKPOINTS, listCheckpoints, saveCheckpoint } from "../agent/context";
import { Acceptance, fact, finding, section } from "./handoff";
import type { ProjectRecord } from "../types";

export function outline(p: ProjectRecord) {
  const ticket = "chat-" + createHmac("sha256", sessionSecret())
    .update(JSON.stringify(["outline-review-v1", p.user_id, p.id, p.version])).digest("hex").slice(0, 30);
  const sections = section.array().max(50).parse((p.doc as { sections: unknown }).sections);
  return { ticket, sections: [...new Set(sections)] };
}

export async function acceptReview(store: Store, user: string, raw: unknown) {
  const parsed = Acceptance.safeParse(raw);
  if (!parsed.success) return "invalid";
  const { result, project, acceptFact, acceptFinding } = parsed.data;
  return withAccountLock(user, async () => {
    const row = await store.getProject(user, project);
    if (!row) return "mismatch";
    const { ticket, sections } = outline(row);
    if (ticket !== result.ticket || !sections.includes(result.section)) return "mismatch";
    const index = await listCheckpoints(store, user);
    if (index.some(c => c.name === ticket)) return "duplicate";
    if (index.length >= MAX_CHECKPOINTS) return "full";
    await saveCheckpoint(store, user, {
      name: ticket, project, goal: "Review Studio outline v" + row.version,
      notes: [acceptFact && fact(result), acceptFinding && finding(result)].filter(Boolean).join("\n"),
      next: ["Check the named section against the current page. Ask before editing."],
    });
    return "saved";
  });
}
