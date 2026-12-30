import { visuals } from "../visual-library";
import { Step, StepResult, reviewStep } from "./step-review";
import { z } from "zod";
import { alias, separateReviewer } from "./reviewer";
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
  sources: z.array(z.strictObject({ name: label, role, inspect: z.boolean().optional().describe("Require a comparison observation on a reference, without copying it.") })).max(6).default([]),
  step: Step.optional().describe("Before a large change, pin scope, exclusions, rough size, read limits and the original acceptance check. Use non-sensitive labels."),
  motion: z.enum(["ui-motion", "explainer", "spatial"]).optional(),
  site_goal: z.enum(["static_contact", "service_intake"]).optional(),
  capabilities: z.array(label).max(8).optional().describe("Public service labels requiring project proof for service_intake."),
  asset: media,
  surface: label.optional(),
  placeholder_approved_for: label.optional().describe("Only the exact surface explicitly approved by the user for temporary content."),
  integration: z.enum(["required", "owner_setup", "none"]),
  design_review: z.literal(true).optional(),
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
  renders: z.strictObject({ phone: observation.optional(), tablet: observation.optional(), desktop: observation.optional() }).optional(),
  implementation: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("native"), result: observation }),
    z.strictObject({ kind: z.literal("repository"), repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/), revision: label, license: label, result: observation }),
  ]).optional(),
  functional_result: observation.optional(),
  backend_result: observation.optional(),
  step_result: StepResult.optional().describe("Repeat the original check. Report whether it was unchanged, its result and cumulative reads."),
  motion_result: z.strictObject({
    playback: observation.optional(), reduced_motion: observation.optional(), fallback: observation.optional(), mobile_budget: observation.optional(),
    phone: observation.optional(), tablet: observation.optional(),
  }).optional().describe("Review the render at specific times, static/reduced motion and measured mobile cost. For UI check phone and iPad layouts. No recordings or uploads."),
  service_result: z.strictObject({
    submitted: observation.optional(),
    fresh_session: observation.optional(),
    owner_read: observation.optional(),
    outsider_denied: observation.optional(),
    claims_checked: observation.optional().describe("Check all public claims for invented or unsupported proof."),
    projects: z.array(z.strictObject({
      capability: label, basis: z.enum(["public_work", "owner_confirmed", "unverified", "fictional"]),
      source: label, result: observation,
    })).max(8).optional(),
    review: z.strictObject({
      author: alias, reviewer: alias, revision: z.string().max(16),
      ui: observation.optional(), content: observation.optional(),
    }).optional(),
  }).optional(),
  integration_result: observation.optional(),
  environment_result: observation.optional(),
  owner_blocker: z.enum(["asset_access", "asset_approval"]).optional().describe("Only when no independently authorized solution remains."),
});
type Proof = z.output<typeof Acceptance>;

export const intakeChoice = /\b(?:e-?mail|mailto|mail link)\b[^.?!]{0,50}\bor\b[^.?!]{0,40}\b(?:sav\w*|stor\w*|persist\w*|back[ -]?end)\b/i;

function reviewIntent(request: string, base?: Delivery): Delivery | undefined {
  if (base && !["website", "storefront", "application"].includes(base.artifact)) return base;
  if (/^(?:why|how|what|explain|translate|summarize|quote|critique|review)\b|\b(?:audit|feedback|plan|prompt|review) only\b/i.test(request.trim())) return base;
  // A complaint about one surface must not turn an unrelated checkout bug into a redesign.
  const complaint = /\b(?:looks?|visually|design|layout|appearance|visuals?)\s+(?:(?:is|are|still|really|so|just|very)\s+){0,3}(?:bad|ugly|terrible|awful|generic|unprofessional|unacceptable|broken|dated|poor|wrong|not good)\b|\b(?:hate|dislike|reject|rejected) (?:this |the |its )?(?:design|layout|look)\b/i;
  const storePage = /\b(storefront|online store|shop page|e-?commerce (?:site|store))\b/i;
  const subject = request.split(/[.?!\n]/).find(part => complaint.test(part) &&
    (storePage.test(part) || /\b(website|site|homepage|landing page|dashboard|app|checkout page)\b/i.test(part)));
  if (!subject) return base;
  const store = storePage.test(subject);
  return {
    ...(base ?? { artifact: store ? "storefront" : "website", audience: store ? "shoppers" : "visitors",
      entry: store ? "storefront" : "page", environment: "preview", asset: "none", integration: "none", sources: [] }),
    visual: true, design_review: true,
  };
}

export function deliveryFor(request: string, intent?: Delivery): Delivery | undefined {
  const base = reviewIntent(request, baseDelivery(request, intent));
  // A prompt can be the subject of an explainer. A prompt for an explainer is still text.
  const target = request.replace(/\bexplainer\s+(?:about|on)\s+prompt\b/i, "explainer");
  if (base?.motion || !/^(?:(?:can|could|would) you )?(?:please )?(?:build|create|make|animate|design|produce|render|add|improve)\b/i.test(request.trim()) ||
      /\b(?:(?:plan|prompt|storyboard|static)[ -]only|(?:no|without)[ -]animations?|do not animate)\b/i.test(request) ||
      /\bprompts?\b/i.test(target)) return base;
  const animated = /\b(?:animate|animated|animations?|motion graphics?|motion design)\b/i.test(request);
  const motion = /\b(?:3d|three\.js|webgl)\b/i.test(request) && (animated || /\b(?:scene|viewer)\b/i.test(request)) ? "spatial"
    : /\bexplainer\b/i.test(request) && (animated || /\bvideo\b/i.test(request)) ? "explainer"
    : /\b(?:ui|interface|buttons?|homepage|website|landing page|navigation|menu)\b/i.test(request) &&
      (animated || /\b(?:microinteraction|transitions?)\b/i.test(request)) ? "ui-motion" : undefined;
  if (!motion) return base;
  if (base) return { ...base, motion };
  return {
    motion, artifact: motion === "ui-motion" ? "website" : "other", audience: "viewers",
    entry: motion === "ui-motion" ? "interface" : "rendered preview",
    environment: /\b(staging|production[ -]like)\b/i.test(request) ? "staging" :
      /\bproduction\b/i.test(request) ? "production" : "preview",
    visual: true, asset: "none", integration: "none", sources: [],
  };
}

function baseDelivery(request: string, intent?: Delivery): Delivery | undefined {
  if (!/\b(build|make|create|ship|launch|deliver|fix|redesign)\b/i.test(request) ||
      /^(?:how|why|what|explain|rewrite|translate)\b/i.test(request.trim())) return intent;
  if (!/\b(storefront|online store|e-?commerce (?:site|website|store))\b/i.test(request)) {
    if (intent && intent.artifact !== "website") return intent;
    if (/^(?:plan|outline|describe|compare|brainstorm)\b|\bplan only\b/i.test(request.trim())) return intent;
    const website = /\b(website|site|portfolio|contact page|landing page)\b/i.test(request);
    const backed = /\b(?:full[ -]?stack|server[ -]backed|back[ -]?end)\b/i.test(request);
    const sales = /\b(?:services?|portfolio|client[ -]acquisition|lead[ -](?:generation|capture)|intake|inquiries|enquiries)\b/i.test(request);
    const saves = /\b(?:save[ds]?|stor(?:e[ds]?|ing)|persist(?:ent|ed|s)?)\s+(?:(?:client|contact|form|customer|new)\s+)?(?:inquiries|enquiries|leads|submissions|requests|intake)\b/i.test(request);
    if ((!website && !intent && !/\bintake\b/i.test(request)) || !(saves || (backed && sales)) ||
        intakeChoice.test(request) || /\b(?:no|without|not|avoid|skip|never|do not) (?:a |any )?(?:back[ -]?end|full[ -]?stack|sav\w*|stor\w*|persist\w*)\b|\bbackend (?:is )?not required\b/i.test(request)) return intent;
    if (intent) return { ...intent, site_goal: "service_intake" };
    return {
      artifact: "website", site_goal: "service_intake", audience: "prospective clients", entry: "inquiry form",
      environment: /\b(?:private )?preview\b/i.test(request) ? "preview" :
        /\b(staging|production[ -]like)\b/i.test(request) ? "staging" :
        /\b(production|go live|launch)\b/i.test(request) ? "production" : "preview",
      asset: "none", visual: true, integration: "none", sources: [],
    };
  }
  if (intent) return intent;
  return {
    artifact: "storefront", audience: "shoppers", entry: "storefront", surface: "product display",
    environment: /\b(production|go live|launch)\b/i.test(request) ? "production" : /\bstaging\b/i.test(request) ? "staging" : "preview",
    asset: "product_photos", visual: true, integration: "required",
    sources: /\bshot list\b/i.test(request) ? [{ name: "shot list", role: "separate" }] : [],
  };
}

function assessIntake(intent: Delivery, revision: string, proof: Proof | undefined, gaps: Set<string>) {
  const service = proof?.service_result;
  const review = service?.review;
  const seen = new Set<string>();
  function check(name: string, receipt?: z.output<typeof observation>) {
    const detail = receipt?.observed.toLowerCase().replace(/\s+/g, " ").trim();
    if (!receipt?.passed || !detail || seen.has(detail)) gaps.add(name);
    else seen.add(detail);
  }
  check("visitor submission", service?.submitted);
  check("server handling", proof?.backend_result);
  check("fresh session readback", service?.fresh_session);
  check("owner read", service?.owner_read);
  check("non-owner denied", service?.outsider_denied);
  check("supported claims", service?.claims_checked);
  const projects = service?.projects ?? [];
  if (!projects.length || projects.some(p => !p.result.passed || !["owner_confirmed", "public_work"].includes(p.basis)) ||
      intent.capabilities?.some(name => !projects.some(p => p.capability === name))) gaps.add("project coverage");
  if (!review || !separateReviewer(review) || review.revision !== revision) gaps.add("second reviewer on current revision");
  check("UI verdict", review?.ui);
  check("content verdict", review?.content);
}

export function assess(intent: Delivery, revision: string, proof: Proof | undefined, genericPass: boolean, metrics: { name: string; before: number; after: number }[] = []) {
  const gaps = new Set<string>();
  if (intent.step) for (const gap of reviewStep(intent.step, proof?.step_result, metrics)) gaps.add(gap);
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
    if (source.role === "reference" && source.inspect && !matches[0]?.result?.passed) gaps.add("reference inspection");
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
  if (intent.design_review) {
    const reference = proof?.sources.find(source => source.role === "reference" && source.result?.passed &&
      visuals.some(({ site }) => site.slug === source.name));
    if (!reference) gaps.add("inspected screen reference");
    const seen = new Set<string>();
    for (const [name, result] of [
      ["reference comparison", reference?.result], ["phone render", proof?.renders?.phone],
      ["tablet render", proof?.renders?.tablet], ["desktop render", proof?.renders?.desktop],
      ["implementation check", proof?.implementation?.result], ["visitor workflow", proof?.functional_result],
    ] as const) {
      const detail = result?.observed.trim().toLowerCase().replace(/\s+/g, " ");
      if (!result?.passed || !detail || seen.has(detail) || /^(?:(?:static|html|audit_page|grade|score|audit)\s*[:=]?\s*)+(?:[a-f]\b|\d)|^\d+\s*\/\s*100\b/i.test(detail)) gaps.add(name);
      else seen.add(detail);
    }
  }
  if (intent.motion) {
    const checks = proof?.motion_result;
    const seen = new Set<string>();
    for (const key of ["playback", "reduced_motion", "fallback", "mobile_budget", "phone", "tablet"] as const) {
      if (intent.motion !== "ui-motion" && (key === "phone" || key === "tablet")) continue;
      const receipt = checks?.[key];
      const detail = receipt?.observed.trim().toLowerCase();
      if (!receipt?.passed || !detail || seen.has(detail)) gaps.add("motion " + key);
      else seen.add(detail);
    }
  }
  if (intent.site_goal === "service_intake") assessIntake(intent, revision, proof, gaps);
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
