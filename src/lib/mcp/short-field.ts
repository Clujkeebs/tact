import { z } from "zod";

/**
 * A field most tasks never use, listed as one described object instead of its whole schema. A client sends every
 * tool definition with every message, so a rarely used shape costs each user on each turn. What arrives is still
 * checked against the full schema, and a wrong field is named in the error.
 */
export function shortField<T extends z.ZodType>(schema: T, description: string) {
  return z.unknown().meta({ type: "object", description }).pipe(schema as z.ZodType<z.output<T>, unknown>).optional();
}

const RESULT = "{passed, observed: 8 to 240 characters}";

export const DELIVERY_FIELD =
  "Only for a deliverable made for someone. Required: artifact (storefront, website, application, report, lesson, workflow, other), audience, entry (where they open it), environment (preview, staging, production, delivered), asset (product_photos, illustration, footage, none), integration (required, owner_setup, none). " +
  "Optional: surface, visual, design_review (true), motion (ui-motion, explainer, spatial), site_goal (static_contact, service_intake), capabilities [names], sources [{name, role: requirement, reference or separate, inspect}], placeholder_approved_for, corrects (the earlier run id, with a complete replacement), " +
  "step for one large change {change, excluded, check, size, reads: {max_reads, max_bytes}, metric: {name, before, target, direction: at_most or at_least}}.";

export const SOLANA_FIELD =
  "Read-only Solana review from public fields only. Never send keys, seed phrases, addresses or raw RPC data. network: mainnet-beta, devnet, testnet or unknown. " +
  "{type: transaction, network, finality: processed, confirmed, finalized or unknown, result: missing, error, no_error or unknown, slot, observed_at, fee_lamports, amount_lamports} or " +
  "{type: token, network, mint_authority and freeze_authority: present, revoked or unknown, observed_at, liquidity_at}. Numbers are decimal strings, times ISO.";

export const ACCEPTANCE_FIELD =
  `Only when start returned delivery. Repeat its artifact, audience, entry, environment, asset, surface and sources [{name, role, result}], and set revision to start.run_id. A result is ${RESULT}: ` +
  "entry_result, visual_result, functional_result, backend_result, integration_result, environment_result. step_result {check, unchanged, observed, passed, used: {reads, bytes}}. " +
  "design_review: renders {phone, tablet, desktop} results and implementation {kind: native, result} or {kind: repository, repo, revision, license, result}. " +
  "motion_result: results for playback, reduced_motion, fallback, mobile_budget, phone, tablet. service_result: results for submitted, fresh_session, owner_read, outsider_denied, claims_checked, plus projects [{capability, basis: public_work, owner_confirmed, unverified or fictional, source, result}] and review {author, reviewer, revision, ui, content}. " +
  "owner_blocker: asset_access or asset_approval.";
