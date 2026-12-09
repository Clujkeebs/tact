import { authenticateApiRequest, errorResponse, json, preflight } from "@/lib/api/http";
import { appUrl, stripeConfig } from "@/lib/env";
import { displayKey } from "@/lib/keys";
import { planLabel, planLimits } from "@/lib/plans";
import { unlimitedToolsFor } from "@/lib/tool-plans";
import { getStore } from "@/lib/store";
import { currentPeriod, getQuota, usageMeta } from "@/lib/usage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Account snapshot for agents and the dashboard: plan, quota, keys, recent usage. */
export async function GET(request: Request) {
  try {
    const store = getStore();
    const auth = await authenticateApiRequest(request, store);
    if (!auth.ok) return auth.response;

    const period = currentPeriod();
    const [quota, summary, days, keys] = await Promise.all([
      getQuota(store, auth.user.id, auth.account.plan, "pick_fonts", undefined, { unmetered: auth.account.admin }),
      store.usageSummary(auth.user.id, period),
      store.usageByDay(auth.user.id, 14),
      store.listApiKeys(auth.user.id),
    ]);

    const limits = planLimits(auth.account.plan);
    return json({
      ok: true,
      account: {
        email: auth.user.email,
        plan: auth.account.plan,
        plan_name: planLabel(auth.account.plan),
        admin: auth.account.admin,
        limits: {
          calls_per_month: limits.callsPerMonth,
          rate_limit_per_minute: limits.rateLimitPerMinute,
          unlimited_tools: unlimitedToolsFor(limits.id),
        },
        subscription_status: auth.account.subscription?.status ?? null,
        current_period_end: auth.account.subscription?.current_period_end ?? null,
        billing_portal: stripeConfig() ? `${appUrl()}/api/stripe/portal` : null,
      },
      usage: {
        // One object, one meaning: `quota` is the monthly cap (in-flight calls
        // included); `calls` is completed calls only.
        quota: { ...usageMeta(quota) },
        calls: {
          basis: "completed" as const,
          period,
          summary_window: "month" as const,
          days_window: 14 as const,
          summary,
          days,
        },
      },
      keys: keys.map((key) => ({
        id: key.id,
        name: key.name,
        masked: displayKey(key),
        created_at: key.created_at,
        last_used_at: key.last_used_at,
        revoked: Boolean(key.revoked_at),
      })),
      docs: `${appUrl()}/docs`,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function OPTIONS() {
  return preflight();
}
