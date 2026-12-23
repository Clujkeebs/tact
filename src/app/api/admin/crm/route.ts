import { getSessionUser } from "@/lib/auth/server";
import { isSameOrigin, readJsonObject } from "@/lib/api/http";
import { isAdmin } from "@/lib/leads";
import { driver, databaseUrl } from "@/lib/env";
import { pgExecutor } from "@/lib/db/pg";
import { crm, requestSchema } from "@/lib/crm";

export async function POST(request: Request) {
  const reply = (data: unknown, status: number) =>
    Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
  if (!isSameOrigin(request) || !request.headers.get("content-type")?.startsWith("application/json"))
    return reply({}, 403);
  const user = await getSessionUser();
  if (!user || !isAdmin(user.email)) return reply({}, user ? 404 : 401);
  const url = databaseUrl();
  if (driver() !== "postgres" || !url) return reply({}, 503);
  const parsed = requestSchema.safeParse(await readJsonObject(request, 10000).catch(() => null));
  if (!parsed.success) return reply({}, 400);
  const d = parsed.data;
  if (d.action === "save" && (!!d.task !== !!d.due || (d.create && d.revision !== 0))) return reply({}, 400);
  try {
    const result = await crm(pgExecutor(url), user, d);
    return reply(result, "saved" in result && !result.saved ? 409 : 200);
  } catch {
    return reply({}, 503);
  }
}
