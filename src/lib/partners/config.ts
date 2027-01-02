import { z } from "zod";
import { appUrl, databaseUrl, driver, authMode, stripeConfig } from "../env";
import { isAdmin } from "../leads";
import type { UserRecord } from "../types";

export const terms = { rate: 4000, months: 12, hold: 30, minimum: 1000 } as const;
const price = z.string().regex(/^price_[A-Za-z0-9]+$/);
export const settings = z
  .object({
    reviewer: z.string().uuid(),
    pro: price,
    builder: price,
    mode: z.enum(["fixture", "live", "drain"]),
  })
  .strict()
  .refine((s) => s.pro !== s.builder);
export type Program = z.infer<typeof settings>;

// Neither a Stripe key nor an admin email enables the program by itself.
// Drain keeps signed adjustments and private history available during rollback.
export function program(): Program | null {
  const mode = process.env.TACT_PARTNERS;
  if (!mode || driver() !== "postgres" || authMode() !== "password") return null;
  try {
    const billing = stripeConfig();
    if (!billing?.webhookSecret) return null;
    if (mode === "fixture") {
      const db = new URL(databaseUrl()!);
      if (
        process.env.NODE_ENV === "production" ||
        new URL(appUrl()).hostname !== "127.0.0.1" ||
        db.hostname !== "127.0.0.1" ||
        db.pathname !== "/fixture" ||
        !/^\/tmp\/[a-z0-9-]+$/.test(db.searchParams.get("host") ?? "")
      )
        return null;
    } else if (process.env.NODE_ENV !== "production" || appUrl() !== "https://www.tactmcp.com") return null;
    return settings.parse({
      mode,
      reviewer: process.env.TACT_PARTNER_REVIEWER_ID,
      pro: billing.pricePro,
      builder: billing.priceBuilder,
    });
  } catch {
    return null;
  }
}
export function reviewer(user: UserRecord, policy: Program) {
  return !user.deleted_at && user.id === policy.reviewer && isAdmin(user.email);
}
export const ticket = "tact_creator";
