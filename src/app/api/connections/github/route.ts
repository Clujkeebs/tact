import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/server";
import { appUrl } from "@/lib/env";
import { broker } from "@/lib/portable/broker";
import { getStore } from "@/lib/store";

const cookie = "__Host-tact-link";
const headers = { "cache-control": "private, no-store", "referrer-policy": "no-referrer" };
function back(result: string) {
  const response = NextResponse.redirect(new URL("/dashboard/connections?result=" + result, appUrl()), { status: 303, headers });
  response.cookies.set(cookie, "", { secure: true, httpOnly: true, path: "/", maxAge: 0 });
  return response;
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || request.headers.get("origin") !== new URL(appUrl()).origin) return new Response(null, { status: 403, headers });
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded") ||
      Number(request.headers.get("content-length") ?? Infinity) > 1024) return back("invalid");
  const service = broker(getStore(), user.id, appUrl());
  try {
    const form = await request.formData();
    const data = Object.fromEntries(form);
    if (data.test === "public_head" && Object.keys(data).length === 1) {
      return NextResponse.json(await service.call("read_public_head"), { headers });
    }
    if (data.revoke === "yes") return back(await service.revoke());
    // Every ticked read arrives under the same name. The broker accepts catalogue ids only.
    const { id, url } = await service.begin({ ...data, reads: form.getAll("reads") });
    const response = NextResponse.redirect(url, { status: 303, headers });
    response.cookies.set(cookie, id, { secure: true, httpOnly: true, sameSite: "lax", path: "/", maxAge: 600 });
    return response;
  } catch { return back("failed"); }
}

// Composio project verifier only. A redirect claiming success is never sufficient.
export async function GET(request: import("next/server").NextRequest) {
  const user = await getSessionUser();
  const id = request.cookies.get(cookie)?.value;
  const uri = request.nextUrl.searchParams.getAll("session_uri");
  if (!user || !id || uri.length !== 1) return back("invalid");
  try {
    await broker(getStore(), user.id, appUrl()).complete(uri[0], id);
    return back("returned");
  } catch { return back("failed"); }
}
