import { getSessionUser } from "@/lib/auth/server";
import { appUrl } from "@/lib/env";
import { readJsonObject } from "@/lib/api/http";
import { acceptReview } from "@/lib/projects/review";
import { getStore } from "@/lib/store";

export async function POST(request: Request) {
  const reply = (status: string, code: number) => Response.json({ status }, { status: code, headers: { "Cache-Control": "private, no-store" } });
  const user = await getSessionUser();
  if (!user || request.headers.get("origin") !== new URL(appUrl()).origin) return reply("forbidden", 403);
  const input = await readJsonObject(request, 2048).catch(() => null);
  const status = await acceptReview(getStore(), user.id, input).catch(() => "unavailable");
  return reply(status, status === "saved" ? 200 : status === "unavailable" ? 503 : 409);
}
