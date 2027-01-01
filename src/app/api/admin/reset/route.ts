import { z } from "zod";
import { isSameOrigin, readJsonObject } from "@/lib/api/http";
import { createResetToken, RESET_HOURS } from "@/lib/auth/reset";
import { getSessionUser } from "@/lib/auth/server";
import { appUrl, sessionSecret } from "@/lib/env";
import { isGuest } from "@/lib/auth/guest";
import { isAdmin } from "@/lib/leads";
import { getStore } from "@/lib/store";

const Body = z.strictObject({ email: z.string().trim().max(254).email().toLowerCase() });
const reply = (status: number, data: object = {}) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

/** One reset link for the operator to send to the sign-up address. Operator accounts are left out: a borrowed session must not reach one. */
export async function POST(request: Request) {
  if (!request.headers.get("origin") || !isSameOrigin(request)) return reply(403);
  const actor = await getSessionUser();
  if (!actor) return reply(401);
  if (!isAdmin(actor.email)) return reply(404);
  const parsed = Body.safeParse(await readJsonObject(request, 1024).catch(() => null));
  if (!parsed.success) return reply(400);
  try {
    const store = getStore();
    const user = await store.getUserByEmail(parsed.data.email);
    if (!user || user.deleted_at || isAdmin(user.email) || isGuest(user.email)) return reply(404);
    const token = createResetToken(user.id, await store.getPasswordHash(user.id), sessionSecret());
    console.info(`[tact] password reset link made for account ${user.id} by ${actor.id}`);
    // After the #, so the link's secret reaches no server log and no analytics.
    return reply(200, { link: `${appUrl()}/reset#${token}`, hours: RESET_HOURS });
  } catch {
    return reply(503);
  }
}
