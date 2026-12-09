import { AuthError, errorResponse, json } from "@/lib/api/http";
import { getSessionUser } from "@/lib/auth/server";
import { NotFoundError } from "@/lib/errors";
import { isAdmin, leadsCsv } from "@/lib/leads";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Operator export: JSON by default, CSV with ?format=csv. Admins only (the owner plus ADMIN_EMAILS). */
export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) throw new AuthError("Sign in first.");
    // Not "forbidden": the endpoint does not exist for anyone else.
    if (!isAdmin(user.email)) throw new NotFoundError("Not found.");
    const url = new URL(request.url);
    const kind = url.searchParams.get("kind");
    const leads = await getStore().listLeads({
      kind: kind === "waitlist" || kind === "contact" ? kind : undefined,
      limit: 5000,
    });
    if (url.searchParams.get("format") === "csv") {
      return new Response(leadsCsv(leads), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="tact-leads-${new Date().toISOString().slice(0, 10)}.csv"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    return json({ ok: true, leads }, 200, { "Cache-Control": "private, no-store" });
  } catch (error) {
    return errorResponse(error);
  }
}
