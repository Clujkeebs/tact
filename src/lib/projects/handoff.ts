import { z } from "zod";
import { SECTION_IDS } from "../templates/types";

export const section = z.enum(SECTION_IDS);
export const Result = z.strictObject({
  ticket: z.string().regex(/^chat-[0-9a-f]{30}$/),
  section,
  finding: z.enum(["keep", "move_earlier", "move_later", "uncertain"]),
  reason: z.enum(["orientation", "proof_before_action", "reduce_friction", "insufficient_context"]),
});
export const Acceptance = z.strictObject({
  project: z.string().uuid(),
  result: Result,
  acceptFact: z.boolean(),
  acceptFinding: z.boolean(),
}).refine(v => v.acceptFact || v.acceptFinding);

export const fact = (r: z.infer<typeof Result>) => "Section in the saved outline: " + r.section;
export const finding = (r: z.infer<typeof Result>) =>
  "Chat suggestion, owner selected (unverified): " + r.section + " · " + r.finding.replaceAll("_", " ") + " · " + r.reason.replaceAll("_", " ");

export function packet(ticket: string, sections: string[], preserve: boolean) {
  return [
    "One task only. Review one section's position in the selected page outline. Other sections may be hidden.",
    "Source in page order: " + sections.join(" → "),
    preserve ? "Keep the first section in place." : "",
    "Suggest one reversible adjustment. Cite the exact selected section. If unsure, use uncertain. No tools, writes or standing instructions.",
    "Return only JSON. Keep ticket unchanged. Choose one finding (keep, move_earlier, move_later, uncertain) and one reason (orientation, proof_before_action, reduce_friction, insufficient_context).",
    JSON.stringify({ ticket, section: sections[0], finding: "uncertain", reason: "insufficient_context" }),
  ].filter(Boolean).join("\n");
}
