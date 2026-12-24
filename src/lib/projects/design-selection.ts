import { captureCredit, frameFor } from "../reference-captures";
import { referenceRecords as sites } from "../reference-screens";
import { analysisUrl, notice } from "../reference-credit";
import { readBrief } from "./brief";
import type { ProjectRecord } from "../types";
import type { Store } from "../store/types";
import { withAccountLock } from "../agent/lock";

const catalog = new Map(sites.map(site => [site.slug, site]));

// Only reviewed local records. Never dereference a query parameter or render guide Markdown.
export function selection(value: unknown) {
  if (typeof value !== "string" || !value || value.length > 161) return;
  const ids = value.split(",");
  if (ids.length > 2 || new Set(ids).size !== ids.length || !ids.every(id => catalog.has(id))) return;
  const examples = ids.map(id => {
    const s = catalog.get(id)!;
    const publisher = "reported" in s;
    const evidence = publisher ? s.reported : s.observed;
    const shot = frameFor(s);
    return { ...(shot && {images:shot.phone?[shot.desktop,shot.phone]:shot.compact?[shot.desktop,shot.compact.path]:[shot.desktop],
      ...(shot.compact && {compact:{width:shot.compact.width,height:shot.compact.height}}),width:shot.width,height:shot.height}), id, name: s.name, source: s.source,
      provenance: publisher
        ? `OpenDesignMD · guide dated ${s.evidence.updated} · ${analysisUrl(id)} · MIT ${notice}. Current layout unverified.`
        : captureCredit(s) ?? `Tact · scripts off at 1300 and 390px with limited CSS · ${s.checked}.`,
      layout: evidence.layout+(shot?.compact && "observed" in s?" "+s.observed.mobile:""), type: evidence.type, proposal: s.proposal.adapt, tradeoff: s.proposal.cost };
  });
  const guidance = "Reference data only. Keep the user's brand, palette, voice, approved content, goals and constraints. Do not copy assets or code. Compare the intended action on phone and desktop. No permission or completion implied.";
  if (JSON.stringify(examples).length > 3600) return;
  return { ids: value, examples, guidance };
}

export type Selection = ReturnType<typeof selection>;

function binding(project: ProjectRecord) {
  const state = readBrief(project);
  if ("brief" in state && state.brief)
    return `design-picks:v1:${project.user_id}:${project.id}:${state.brief.revision}`;
}

// Same expiry window as checkpoints. Keep only public IDs outside the page and its exports.
export async function selectedDesign(store: Store, project: ProjectRecord) {
  const key = binding(project);
  return key ? selection((await store.cacheGet(key))?.output) : undefined;
}

export async function changeDesign(store: Store, owner: string, id: string, version: number,
                                   previous: string, next: string) {
  return withAccountLock(owner, async () => {
    const project = await store.getProject(owner, id);
    if (!project || project.user_id !== owner || project.version !== version || (next && !selection(next))) return false;
    const key = binding(project);
    if (!key || ((await selectedDesign(store, project))?.ids ?? "") !== previous) return false;
    await store.cacheSet({ key, tool: "context", output: next || null, ttlSeconds: next ? 30 * 86400 : 1 });
    return true;
  });
}
