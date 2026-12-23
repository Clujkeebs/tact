import { z } from "zod";
import catalog from "../../data/optional-recommendations.json";

function reference(item: typeof catalog[number]) {
  const source = `${item.upstream}/blob/${item.revision}`;
  return {
    ...item,
    tasks: [...item.tasks],
    licenseUrl: item.terms ?? `${source}/${item.licensePath}`,
    ...(item.componentPath ? { component: item.upstream + "/tree/" + item.revision + "/" + item.componentPath } : {}),
    ...(item.alternativeLicensePath ? { alternativeLicenseUrl: source + "/" + item.alternativeLicensePath } : {}),
    readme: `${source}/README.md`,
  };
}

/** Original link recommendations. Creative lanes always require the scoped lookup below. */
export function optionalRecommendations(task: string | readonly string[]) {
  const tasks = typeof task === "string" ? [task] : task;
  const matches = new Set<typeof catalog[number]>();
  for (const key of tasks) {
    for (const item of catalog) {
      if (!item.lane && item.usage === "recommend-link" && item.tasks.includes(key)) matches.add(item);
      if (matches.size === 3) break;
    }
    if (matches.size === 3) break;
  }
  return [...matches].map(reference);
}

export const CreativeLookup = z.strictObject({
  lane: z.enum(["web", "games", "3d", "video", "design", "audio", "development", "authoring", "ui-motion", "explainer", "spatial"]),
  task: z.enum(catalog.filter(item => item.lane).flatMap(item => item.tasks)).optional()
    .describe("Optional exact task key. No prompts, URLs, files or credentials."),
  audio_consent: z.boolean().optional().describe("True only for a specific edit with explicit consent from all speakers."),
  max_bytes: z.number().int().min(0).max(6000).default(3600).describe("Byte budget for the JSON references array contents."),
}).describe("Optional offline catalog only. No execution or access grants.");

export function creativeReferences(input: z.input<typeof CreativeLookup>, limit = 3) {
  const { lane, task, audio_consent, max_bytes } = CreativeLookup.parse(input);
  const references: ReturnType<typeof reference>[] = [];
  const base = { references, installed: "unknown", live_tested: false, execution_authorized: false };
  if (lane === "audio" && audio_consent !== true) return { ...base, status: "consent_required", bytes: 0 };
  let bytes = 0;
  for (const item of catalog) {
    const shared = (lane === "explainer" && item.name === "HyperFrames") ||
      (lane === "spatial" && item.name === "three.js");
    if ((!shared && item.lane !== lane) || (task && !item.tasks.includes(task))) continue;
    if (references.length >= Math.min(3, limit)) break;
    const entry = reference(item);
    if (shared) entry.lane = lane;
    const size = new TextEncoder().encode(JSON.stringify(entry)).length + (references.length ? 1 : 0);
    if (bytes + size > max_bytes) return { ...base, status: "budget_stop", bytes };
    references.push(entry);
    bytes += size;
  }
  return { ...base, status: references.length ? "references_only" : "no_match", bytes };
}
