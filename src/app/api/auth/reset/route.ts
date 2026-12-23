import { clientIp, isSameOrigin, readJsonObject } from "@/lib/api/http";
import { hashPassword, passwordProblem } from "@/lib/auth/password";
import { readResetToken, resetStillFits } from "@/lib/auth/reset";
import { sessionSecret } from "@/lib/env";
import { checkRateLimit } from "@/lib/ratelimit";
import { getStore } from "@/lib/store";

const reply = (status: number, message?: string) => Response.json({ ok: status === 200, message }, { status, headers: { "Cache-Control": "private, no-store" } });
const DEAD = "This link has expired or was already used. Ask support for a new one.";

/** Save a new password from a reset link. It signs nobody in: the next step is the ordinary sign-in with the new password. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return reply(403, "Open the link from your email again.");
  if (!checkRateLimit(`reset:ip:${clientIp(request)}`, 10, 60_000).allowed) return reply(429, "Too many tries. Wait a minute and try again.");
  try {
    const body = await readJsonObject(request, 4096).catch(() => null);
    const payload = typeof body?.token === "string" ? readResetToken(body.token, sessionSecret()) : null;
    if (!payload) return reply(400, DEAD);
    const password = typeof body?.password === "string" ? body.password : "";
    const problem = passwordProblem(password);
    if (problem) return reply(400, problem);
    const store = getStore();
    const before = await store.getPasswordHash(payload.uid);
    if (!resetStillFits(payload, before)) return reply(400, DEAD);
    return (await store.replacePasswordHash(payload.uid, before, await hashPassword(password))) ? reply(200) : reply(400, DEAD);
  } catch {
    return reply(503, "Tact could not save that. Try again in a minute.");
  }
}
