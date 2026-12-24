import { projectStatusPrompt } from "./project-status-prompt";

// A throwaway project label keeps this exercise out of the default project.
// It identifies a task, never authorizes access or carries a run token.
export function checkoutWalkthrough(project: string, lean: boolean) {
  const start = { project, request: "Review the tablet checkout error example. Suggest one change and a keyboard check." };
  const lookup = { q: "tablet checkout errors" };
  const { review, prompt: check } = projectStatusPrompt(project);
  const route = lean
    ? "use " + JSON.stringify({ tool: "list_templates", input: lookup })
    : "list_templates " + JSON.stringify(lookup);
  const task = [
    "Call Tact start " + JSON.stringify(start) + ".",
    "Call Tact " + route + ".",
    "Use the Bootstrap demo only. Cite the image link and separate observations from the proposed test. Say if you cannot see the image. Never submit a form.",
    "Call finish for that run. Put the actual lookup result (viewport and state count) in evidence.proof, and untested behavior in the summary. If blocked, report partial. Show the recorded status and project " + project + ".",
  ].join(" ");
  return { start, lookup, review, task, check };
}
