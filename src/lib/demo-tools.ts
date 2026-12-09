/** Tools the keyless demo can run, shared by the homepage demo and the free-tool pages. */
export const DEMO_TOOL_NAMES = ["pick_fonts", "pick_colors", "design_logo", "make_creatives", "audit_page"] as const;
export type DemoTool = (typeof DEMO_TOOL_NAMES)[number];

export function isDemoTool(name: string): name is DemoTool {
  return (DEMO_TOOL_NAMES as readonly string[]).includes(name);
}
