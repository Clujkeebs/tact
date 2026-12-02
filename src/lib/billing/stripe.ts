import Stripe from "stripe";
import { stripeConfig } from "../env";
import type { Plan } from "../types";

/**
 * Stripe client, lazily constructed. Returns null when billing is not configured
 * so the rest of the app keeps working (pricing shows a setup notice instead of
 * a broken checkout button).
 */

const globalForStripe = globalThis as unknown as { __tasteStripe?: Stripe | null };

export function getStripe(): Stripe | null {
  if (globalForStripe.__tasteStripe !== undefined) return globalForStripe.__tasteStripe;
  const config = stripeConfig();
  globalForStripe.__tasteStripe = config
    ? new Stripe(config.secretKey, { maxNetworkRetries: 2, timeout: 20_000 })
    : null;
  return globalForStripe.__tasteStripe;
}

export function priceIdForPlan(plan: Plan): string | null {
  const config = stripeConfig();
  if (!config) return null;
  if (plan === "pro") return config.pricePro;
  if (plan === "builder") return config.priceBuilder;
  return null;
}

export function planForPriceId(priceId: string | null | undefined): Plan | null {
  if (!priceId) return null;
  const config = stripeConfig();
  if (!config) return null;
  if (config.pricePro && priceId === config.pricePro) return "pro";
  if (config.priceBuilder && priceId === config.priceBuilder) return "builder";
  return null;
}
