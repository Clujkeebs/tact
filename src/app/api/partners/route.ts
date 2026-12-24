import { cookies } from "next/headers";
import { getSessionUser } from "@/lib/auth/server";
import { clientIp, isSameOrigin, readJsonObject } from "@/lib/api/http";
import { checkRateLimit } from "@/lib/ratelimit";
import { program, reviewer, ticket } from "@/lib/partners/config";
import { consented, visit } from "@/lib/partners/attribution";
import { mutate, partnerTx, request } from "@/lib/partners/store";

export async function POST(req: Request) {
  const reply = (status: number) =>
    Response.json({ ok: status === 200 }, { status, headers: { "Cache-Control": "private, no-store" } });
  const policy = program();
  if (!policy) return reply(404);
  if (!isSameOrigin(req) || !req.headers.get("content-type")?.startsWith("application/json")) return reply(403);
  if (!checkRateLimit("partners:" + clientIp(req), 30, 60000).allowed) return reply(429);
  const parsed = request.safeParse(await readJsonObject(req, 2000).catch(() => null));
  if (!parsed.success) return reply(400);
  const body = parsed.data;
  try {
    if (body.action === "decline") {
      (await cookies()).delete(ticket);
      return reply(200);
    }
    if (policy.mode === "drain") return reply(409);
    const user = await getSessionUser();
    if (body.action === "visit") {
      if (user || !consented(req.headers.get("cookie"))) return reply(403);
      const jar = await cookies();
      if (jar.has(ticket)) return reply(409);
      const token = await partnerTx((sql) => visit(sql, body.code));
      if (!token) return reply(404);
      jar.set(ticket, token, {
        httpOnly: true,
        secure: new URL(req.url).protocol === "https:",
        sameSite: "lax",
        path: "/",
        maxAge: 86400,
      });
      return reply(200);
    }
    if (!user) return reply(401);
    if (body.action !== "apply" && !reviewer(user, policy)) return reply(403);
    return reply((await partnerTx((sql) => mutate(sql, user, policy, body))) ? 200 : 409);
  } catch {
    return reply(503);
  }
}
