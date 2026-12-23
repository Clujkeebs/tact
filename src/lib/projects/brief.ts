import { z } from "zod";
import { Pipeline, statement } from "./pipeline";
import { alias } from "../agent/reviewer";
import type { Store } from "../store/types";
import type { ProjectRecord } from "../types";
import type { PageDoc } from "../templates/types";

const version = z.number().int().positive();
export const Proposal = z.strictObject({
  version, source: alias.describe("Reported agent alias, not identity or permission"),
  idea: statement, audience: statement, goal: statement, constraint: statement, proof: statement,
});
export const Review = z.strictObject({ version, action: z.enum(["approve", "dismiss", "revoke"]) });
const entry = Proposal.extend({ proposed_at: z.string() });
const stored = z.strictObject({
  pipeline: z.strictObject({ version, steps: Pipeline }).optional(),
  pending: entry.optional(),
  approved: entry.extend({ approved_at: z.string(), revision: version }).optional(),
  revoked_at: z.string().optional(),
});

// One private project field. Never pass it to the page renderer, page patches or document exports.
export function splitProject(project: ProjectRecord) {
  const { _brief, ...doc } = project.doc as PageDoc & { _brief?: unknown };
  return { doc, brief: stored.parse(_brief ?? {}) };
}

export function readBrief(project: ProjectRecord) {
  const { approved, pending, revoked_at } = splitProject(project).brief;
  return {
    project_id: project.id, version: project.version,
    status: approved ? "approved" : pending ? "pending_owner" : revoked_at ? "revoked" : "not_shared",
    awaiting_review: !!pending,
    ...(approved ? { brief: approved, authority: "Owner-approved project context only. No permissions or proof of completion." }
      : revoked_at ? { revoked_at } : {}),
  };
}

// Compare and swap once. Do not use the page editor's automatic retry for an approval.
export async function changeBrief(store: Store, project: ProjectRecord, input: z.infer<typeof Review> | z.infer<typeof Proposal>) {
  const { doc, brief } = splitProject(project);
  if (project.version !== input.version) return { status: "conflict" };
  const at = new Date().toISOString();
  const action = "action" in input ? input.action : "propose";
  if (!("action" in input)) {
    if (brief.pending) return { status: "pending_exists" };
    brief.pending = { ...Proposal.parse(input), proposed_at: at };
  } else if (input.action === "revoke") {
    if (!brief.approved && !brief.pending) return { status: "not_shared" };
    delete brief.pending;
    delete brief.pipeline;
    delete brief.approved;
    brief.revoked_at = at;
  } else {
    if (!brief.pending) return { status: "no_proposal" };
    if (input.action === "approve") {
      delete brief.pipeline;
      brief.approved = { ...brief.pending, approved_at: at, revision: project.version + 1 };
      delete brief.revoked_at;
    }
    delete brief.pending;
  }
  const saved = await store.saveProject(project.user_id, project.id, {
    expectedVersion: input.version, doc: { ...doc, _brief: brief },
    by: action === "propose" ? "agent" : "user", summary: "Project brief · " + action,
  });
  if (!saved || "conflict" in saved) return { status: "conflict" };
  return { status: action === "propose" ? "pending_owner" : "saved", version: saved.project.version };
}

// Bind the revision on the server. A page edit or a new approval also invalidates a stale form.
export async function savePipeline(store: Store, user: string, id: string, expectedVersion: number, steps: unknown) {
  const project = await store.getProject(user, id);
  if (!project || project.version !== expectedVersion) return "conflict";
  const { doc, brief } = splitProject(project);
  if (!brief.approved) return "conflict";
  const parsed = Pipeline.safeParse(steps);
  if (!parsed.success) return "invalid";
  brief.pipeline = { version: expectedVersion + 1, steps: parsed.data };
  const saved = await store.saveProject(user, id, {
    expectedVersion, doc: { ...doc, _brief: brief }, by: "user", summary: "Saved private pipeline draft",
  });
  return saved && "project" in saved ? "saved" : "conflict";
}
