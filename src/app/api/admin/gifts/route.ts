import { z } from "zod";
import { getSessionUser } from "@/lib/auth/server";
import { readJsonObject, isSameOrigin } from "@/lib/api/http";
import { getStore } from "@/lib/store";
import { PostgresStore } from "@/lib/store/postgres";
import { giftAdmin } from "@/lib/gift-admin";
import { loadAccount } from "@/lib/account";

const email = z.string().trim().max(254).email().toLowerCase();
const id = z.string().uuid();
const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("check"), email }),
  z.strictObject({ action: z.literal("grant"), email, id }),
  z.strictObject({ action: z.literal("revoke"), email, id, ticket: id }),
]);
const reply = (status: number, data: object = {}) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: Request) {
  if (!request.headers.get("origin") || !isSameOrigin(request) ||
      !request.headers.get("content-type")?.startsWith("application/json")) return reply(403);
  const actor = await getSessionUser();
  if (!actor) return reply(401);
  if (!giftAdmin(actor)) return reply(404);
  const parsed = command.safeParse(await readJsonObject(request, 1024).catch(() => null));
  if (!parsed.success) return reply(400);
  try {
    const store = getStore();
    if (!(store instanceof PostgresStore)) return reply(503);
    if (parsed.data.action === "grant") {
      const candidate = await store.getUserById(parsed.data.id);
      if (!candidate || candidate.deleted_at || candidate.email !== parsed.data.email ||
          (await loadAccount(store, candidate)).plan !== "free") return reply(409);
    }
    const result = await store.proGift(actor, parsed.data.email, parsed.data);
    if (!result) return reply(parsed.data.action === "check" ? 404 : 409);
    const user = await store.getUserById(result.id);
    if (!user || user.deleted_at || user.email !== parsed.data.email) return reply(409);
    const account = await loadAccount(store, user);
    if (parsed.data.action === "grant" && (!account.giftUntil || account.giftUntil !== result.expires)) return reply(409);
    if (parsed.data.action === "revoke" && (!result.revoked || account.giftUntil)) return reply(409);
    return reply(200, { ...result, plan: account.plan, active: !!account.giftUntil,
      revocable: !!result.ticket && !result.revoked && !!result.expires && Date.parse(result.expires) > Date.now(),
      trial: !!account.trial?.active, eligible: result.eligible && account.plan === "free" });
  } catch {
    return reply(503);
  }
}
