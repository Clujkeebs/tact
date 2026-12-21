import { z } from "zod";
import { cleanText } from "./memory";

const label = z.string().max(100).overwrite(cleanText).min(2);
const observation = z.strictObject({ passed: z.boolean(), observed: z.string().max(240).overwrite(cleanText).min(8) });
const artifact = z.enum(["storefront", "website", "application", "report", "lesson", "workflow", "other"]);
const environment = z.enum(["preview", "staging", "production", "delivered"]);
const media = z.enum(["product_photos", "illustration", "footage", "none"]);
const identity = { artifact, audience: label, entry: label, environment };
const role = z.enum(["requirement", "reference", "separate"]);
export const Intent = z.strictObject({
  ...identity,
  sources: z.array(z.strictObject({ name: label, role })).max(6).default([]),
  asset: media,
  surface: label.optional(),
  placeholder_approved_for: label.optional().describe("Only the exact surface explicitly approved by the user for temporary content."),
  integration: z.enum(["required", "owner_setup", "none"]),
  visual: z.boolean().default(false),
  corrects: z.string().regex(/^[a-z0-9]{6,16}$/).optional().describe("Prior run ID in this project. Supply the full corrected intent."),
});
export type Delivery = z.output<typeof Intent>;
export const Acceptance = z.strictObject({
  ...identity,
  revision: z.string().regex(/^[a-z0-9]{6,16}$/).describe("Current start.run_id. Recheck after any correction."),
  sources: z.array(z.strictObject({ name: label, role, result: observation.optional() })).max(6).default([]),
  asset: z.enum([...media.options, "placeholder", "missing", "unapproved"]),
  surface: label.optional(),
  entry_result: observation.optional(),
  visual_result: observation.optional(),
  functional_result: observation.optional(),
  backend_result: observation.optional(),
  integration_result: observation.optional(),
  environment_result: observation.optional(),
  owner_blocker: z.enum(["asset_access", "asset_approval"]).optional().describe("Only when no independently authorized solution remains."),
});
type Proof = z.output<typeof Acceptance>;

export function deliveryFor(request: string, intent?: Delivery): Delivery | undefined {
  if (intent) return intent;
  if (!/\b(build|make|create|ship|launch|deliver|fix|redesign)\b/i.test(request) ||
      !/\b(storefront|online store|e-?commerce (?:site|website|store))\b/i.test(request) ||
      /^(?:how|why|what|explain|rewrite|translate)\b/i.test(request)) return;
  return {
    artifact: "storefront", audience: "shoppers", entry: "storefront", surface: "product display",
    environment: /\b(production|go live|launch)\b/i.test(request) ? "production" : /\bstaging\b/i.test(request) ? "staging" : "preview",
    asset: "product_photos", visual: true, integration: "required",
    sources: /\bshot list\b/i.test(request) ? [{ name: "shot list", role: "separate" }] : [],
  };
}

export function assess(intent: Delivery, revision: string, proof: Proof | undefined, genericPass: boolean) {
  const gaps = new Set<string>();
  if (!genericPass) gaps.add("qualifying finish evidence");
  if (!proof?.entry_result?.passed) gaps.add("entry proof");
  if (!proof?.functional_result?.passed) gaps.add("functional check");
  if (!proof?.environment_result?.passed) gaps.add("environment check");
  if (proof?.revision !== revision) gaps.add("current revision");
  for (const field of ["artifact", "audience", "entry", "environment"] as const) {
    if (intent[field] !== proof?.[field]) gaps.add(field);
  }
  for (const source of intent.sources) {
    const matches = proof?.sources.filter(s => s.name === source.name) ?? [];
    if (matches.length !== 1 || matches[0].role !== source.role || (source.role === "requirement" && !matches[0].result?.passed)) {
      gaps.add("source roles and requirements");
    }
  }
  const temporary = proof?.asset === "placeholder";
  const approved = temporary && !!intent.surface && intent.placeholder_approved_for === intent.surface &&
    proof.surface === intent.surface && intent.asset === "none";
  if ((!approved && proof?.asset !== intent.asset) || (intent.surface && proof?.surface !== intent.surface)) gaps.add("approved asset");
  if ((intent.visual || intent.asset !== "none" || temporary || ["storefront", "website"].includes(intent.artifact)) &&
      !proof?.visual_result?.passed) gaps.add("visual check");
  if (intent.artifact === "storefront" && !proof?.backend_result?.passed) gaps.add("storefront backend");
  if (intent.integration === "required" && !proof?.integration_result?.passed) gaps.add("integration");
  const owner = gaps.has("approved asset") ? proof?.owner_blocker : undefined;
  return {
    gaps: [...gaps], environment: proof?.environment ?? "unknown", asset: proof?.asset ?? "unknown",
    integration: intent.integration === "owner_setup" ? "separate owner setup" :
      intent.integration === "none" ? "outside scope" : proof?.integration_result?.passed ? "reported" : "unverified",
    ...(owner ? { ask: owner === "asset_access" ? "Can you provide the required approved asset?" : "Can you approve the proposed asset for this surface?" } : {}),
    publish_authorized: false,
    next: gaps.size ? "Partial. Recheck the gaps at the intended entry point in a new run. Do not claim release readiness."
      : "Report only the checked deliverable in its stated environment. Keep any separate owner setup open. No publication authority.",
  };
}
