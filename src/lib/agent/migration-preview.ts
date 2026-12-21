import { z } from "zod";

// Project-local numbered cards. No free text, source files, command strings or credentials.
const excluded = ["hook", "executable-script", "mcp-credential", "permission-grant", "global-setting"] as const;
export const MigrationPreview = z.strictObject({
  items: z.array(z.strictObject({
    kind: z.enum(["project-rule", "skill-description", ...excluded, "unsupported"]),
    topic: z.enum(["style", "tests", "review", "documentation", "layout", "other"]).optional(),
    destination: z.enum(["absent", "same", "different", "unchecked"]).optional(),
  })).min(1).max(12),
});

export function previewMigration({ items }: z.input<typeof MigrationPreview>) {
  const plan = items.map(({ kind, topic, destination }, index) => {
    const decision = kind === "unsupported" ? "unsupported"
      : kind !== "project-rule" && kind !== "skill-description" ? "excluded"
      : destination === "same" ? "keep_existing"
      : destination === "different" ? "conflict_keep_existing"
      : destination === "absent" ? "candidate_for_review"
      : "check_destination_first";
    return { item: index + 1, kind, topic, decision };
  });
  return {
    from: "Claude Code", to: "Codex", scope: "project", preview_only: true, authorized: false, applied: false,
    plan, excluded,
    next: "Compare each numbered item with the project rules in Codex. Existing rules win. Review only missing project guidance and skill descriptions for compatibility and rights. This preview uses your labels only and grants no approval.",
    proposed_rollback: "For any future separately approved change, first keep a project snapshot and an exact diff. Revert only that diff after checking for later edits. No apply or undo is available here.",
  };
}
