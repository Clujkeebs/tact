import { cookies } from "next/headers";
import { z } from "zod";
import { parseConsentCookie } from "../analytics";
import { REFERRAL_COOKIE } from "../referrals";
import type { SqlExecutor } from "../store/postgres";
import { program, terms, ticket, type Program } from "./config";
import { partnerTx } from "./store";

export const consented = (header: string | null) =>
  parseConsentCookie(header) === "granted" &&
  !header?.split(";").some((c) => c.trim().startsWith(REFERRAL_COOKIE + "="));

export async function visit(sql: SqlExecutor, code: string) {
  return (
    await sql.query<{ id: string }>(
      `insert into partner_visits(partner_id,expires_at)
    select id, now()+interval '24 hours' from creator_partners where code=$1 and state='approved'
    and owner_id is not null returning id`,
      [code],
    )
  ).rows[0]?.id;
}

export async function claim(sql: SqlExecutor, policy: Program, token: string, user: string) {
  if (policy.mode === "drain") return false;
  const result = await sql.query(
    `update partner_visits v set buyer_id=u.id,joined_at=u.created_at,
    rate_bps=$3,months=$4,hold_days=$5 from creator_partners p, users u
    where v.id=$1 and u.id=$2 and u.deleted_at is null and p.id=v.partner_id
    and p.state='approved' and p.owner_id<>u.id and v.joined_at is null
    and now()<v.expires_at and u.created_at>=v.clicked_at
    and not exists(select 1 from partner_visits prior where prior.buyer_id=u.id)
    returning v.id`,
    [token, user, terms.rate, terms.months, terms.hold],
  );
  return !!result.rows.length;
}

// Consume on every login, even when an existing account or friend invite wins.
export async function consumeTicket(req: Request, user: string, created: boolean) {
  const config = program();
  if (!config || !req.headers.get("cookie")?.includes(ticket + "=")) return;
  const jar = await cookies();
  const token = z.string().uuid().safeParse(jar.get(ticket)?.value);
  jar.delete(ticket);
  if (created && token.success && consented(req.headers.get("cookie")))
    await partnerTx((sql) => claim(sql, config, token.data, user));
}
