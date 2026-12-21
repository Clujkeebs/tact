import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { Client } from "pg";
import { z } from "zod";
import { isAdmin } from "../src/lib/leads";
import { loadAccount } from "../src/lib/account";
import { PostgresStore, type SqlExecutor } from "../src/lib/store/postgres";

const request = z.object({
  id: z.string().uuid(),
  email: z.string().trim().email().transform(value => value.toLowerCase()),
  ticket: z.string().regex(/^[A-Za-z0-9_-]{3,64}$/),
}).strict();

// Operator-only, using the authenticated database session. No HTTP handler.
export async function grantGift(sql: SqlExecutor, input: unknown) {
  const parsed = request.safeParse(input);
  if (!parsed.success || isAdmin(parsed.data.email)) throw Error("Invalid gift request");
  const { id, email, ticket } = parsed.data;
  const { rows } = await sql.query<{ started: Date; expires: Date }>(
    `update public.users u
     set pro_gift_at = date_trunc('milliseconds', statement_timestamp()),
         pro_gift_by = session_user, pro_gift_ticket = $3
     where id = $1 and email = $2 and deleted_at is null and password_hash is not null
       and pg_has_role(session_user, (select relowner from pg_class where oid = 'public.users'::regclass), 'USAGE')
       and stripe_customer_id is null and pro_gift_at is null
       and not exists (select 1 from public.subscriptions where user_id = u.id)
       and not exists (select 1 from public.checkout_locks where user_id = u.id and locked_until >= now())
     returning pro_gift_at as started,
       ((pro_gift_at at time zone 'UTC') + interval '3 months') at time zone 'UTC' as expires`,
    [id, email, ticket],
  );
  if (rows.length !== 1) throw Error("Gift refused");
  return rows[0];
}

async function main() {
  if (process.argv[2] !== "--apply" || !process.env.GIFT_OPERATOR_DATABASE_URL) throw Error("Operator connection required");
  const input = JSON.parse(readFileSync(0, "utf8"));
  const client = new Client({ connectionString: process.env.GIFT_OPERATOR_DATABASE_URL, connectionTimeoutMillis: 5000 });
  await client.connect();
  try {
    const gift = await grantGift(client, input);
    const store = new PostgresStore(client);
    const user = await store.getUserById(input.id);
    if (!user || (await loadAccount(store, user)).giftUntil !== gift.expires.toISOString()) {
      throw Error("Gift readback failed");
    }
    console.log(JSON.stringify(gift));
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    console.error("Gift not confirmed. Check the account and audit record before retrying.");
    process.exitCode = 1;
  });
}
