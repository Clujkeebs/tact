import { readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { applyMigrations, MIGRATIONS_DIR } from "../scripts/db-migrate.mjs";
import { PostgresStore, type SqlExecutor } from "../src/lib/store/postgres";
import { authenticateApiRequest } from "../src/lib/api/http";
import { keyPepper } from "../src/lib/env";
import { generateApiKey } from "../src/lib/keys";
import { loadAccount } from "../src/lib/account";
import type { UserRecord } from "../src/lib/types";
import { POST } from "../src/app/api/admin/gifts/route";

const session = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/server", () => ({ getSessionUser: session }));
vi.mock("@/lib/store", () => ({ getStore: () => store }));

const db = new PGlite();
const store = new PostgresStore({ query: (text, params) => db.query(text, params) } as SqlExecutor);
let admin: UserRecord;
async function create(name: string) {
  const user = await store.upsertUser({email:name+"@example.invalid"});
  await store.setPasswordHashIfUnset(user.id, "synthetic");
  return { id:user.id, email:user.email };
}
const post = (data: object, origin = "https://example.invalid") => POST(new Request("https://example.invalid/api/admin/gifts", {
  method:"POST", headers:{origin,"content-type":"application/json"}, body:JSON.stringify(data),
}));
const grant = (u: {id:string; email:string}) => post({action:"grant", ...u});
const account = async (id:string) => loadAccount(store, (await store.getUserById(id))!);

beforeAll(async () => {
  const old = readdirSync(MIGRATIONS_DIR).filter(f => /^\d+.*\.sql$/.test(f) && f < "0015").sort();
  await applyMigrations(db,{files:old});
  await db.exec("insert into users (email) values ('legacy@example.invalid')");
  expect((await applyMigrations(db)).applied).toContain("0015_pro_gift.sql");
  expect((await applyMigrations(db)).applied).toEqual([]);
  expect((await db.query("select email,pro_gift_at from users")).rows).toEqual([{email:"legacy@example.invalid",pro_gift_at:null}]);
  admin = await store.upsertUser({email:"operator@example.invalid"});
  vi.stubEnv("ADMIN_EMAILS",admin.email);
  vi.stubEnv("GIFT_ADMIN_USER_ID",admin.id);
  vi.stubEnv("TRIAL_STARTS_AT","");
  session.mockResolvedValue(admin);
},60000);
afterAll(async () => { vi.unstubAllEnvs(); await db.close(); });

it("rejects missing sessions, unpinned and ordinary users, foreign origins and unsafe input", async () => {
  const u = await create("private");
  session.mockResolvedValueOnce(null);
  expect((await grant(u)).status).toBe(401);
  session.mockResolvedValueOnce(u);
  expect((await grant(u)).status).toBe(404);
  vi.stubEnv("GIFT_ADMIN_USER_ID","");
  expect((await grant(u)).status).toBe(404);
  vi.stubEnv("GIFT_ADMIN_USER_ID",admin.id);
  expect((await post({action:"grant",...u},"https://other.invalid")).status).toBe(403);
  expect((await post({action:"grant",...u, months:4})).status).toBe(400);
  expect((await post({action:"check",email:"missing@example.invalid"})).status).toBe(404);
  expect(await store.getUserByEmail("missing@example.invalid")).toBeNull();
  expect((await grant({...u,email:"wrong@example.invalid"})).status).toBe(409);
  expect((await account(u.id)).plan).toBe("free");
});

it("grants once through the route, honors exact expiry through bearer auth and clamps UTC month ends", async () => {
  const u = await create("gift");
  const key = generateApiKey(keyPepper());
  await store.createApiKey({userId:u.id,name:"fixture",hash:key.hash,prefix:key.prefix,lastFour:key.lastFour});
  const auth = () => authenticateApiRequest(new Request("https://example.invalid/api/mcp",{
    headers:{authorization:"Bearer "+key.plain},
  }),store);
  const check = () => post({action:"check",email:u.email});
  const preview = await check();
  expect(preview.headers.get("cache-control")).toContain("no-store");
  expect(await preview.json()).toMatchObject({id:u.id,eligible:true,plan:"free"});
  const results = await Promise.all([grant(u),grant(u)]);
  expect(results.map(r=>r.status).sort()).toEqual([200,409]);
  const receipt = await results.find(r=>r.ok)!.json();
  expect(receipt).toMatchObject({active:true,revocable:true,plan:"pro",eligible:false});
  expect(await (await check()).json()).toEqual(receipt);
  expect(await auth()).toMatchObject({ok:true,account:{plan:"pro",subscription:null,giftUntil:receipt.expires}});
  const clock = vi.spyOn(Date,"now");
  try {
    clock.mockReturnValue(Date.parse(receipt.expires)-1);
    expect((await account(u.id)).plan).toBe("pro");
    clock.mockReturnValue(Date.parse(receipt.expires));
    expect(await auth()).toMatchObject({ok:true,account:{plan:"free",subscription:null}});
  } finally { clock.mockRestore(); }
  await db.query("update users set pro_gift_at='2023-11-30T15:30:00Z' where id=$1",[u.id]);
  expect((await store.getUserById(u.id))?.proGiftUntil).toBe("2024-02-29T15:30:00.000Z");
  expect((await grant(u)).status).toBe(409);
  expect((await db.query("select stripe_customer_id,pro_gift_by from users where id=$1",[u.id])).rows)
    .toEqual([{stripe_customer_id:null,pro_gift_by:admin.id}]);
});

it("binds revocation to one grant and preserves both audit events until deletion", async () => {
  const u = await create("revoke");
  const {ticket} = await (await grant(u)).json();
  const revoke = () => post({...u,action:"revoke",ticket});
  expect((await post({...u,action:"revoke",ticket:admin.id})).status).toBe(409);
  expect((await account(u.id)).plan).toBe("pro");
  expect(await (await revoke()).json()).toMatchObject({active:false,revocable:false,plan:"free",eligible:false,ticket});
  expect((await revoke()).status).toBe(409);
  expect((await grant(u)).status).toBe(409);
  const audit = async () => (await db.query("select pro_gift_by,pro_gift_revoked_by,pro_gift_ticket from users where id=$1",[u.id])).rows[0];
  expect(await audit()).toEqual({pro_gift_by:admin.id,pro_gift_revoked_by:admin.id,pro_gift_ticket:ticket});
  await store.deleteAccount(u.id);
  expect(await audit()).toEqual({pro_gift_by:null,pro_gift_revoked_by:null,pro_gift_ticket:null});
  expect((await grant(u)).status).toBe(409);
});

it("refuses trial, checkout, customer and billing history and leaves paid plans intact", async () => {
  const u = await create("checkout");
  vi.stubEnv("TRIAL_STARTS_AT","2020-01-01");
  expect((await grant(u)).status).toBe(409);
  vi.stubEnv("TRIAL_STARTS_AT","");
  await store.acquireCheckoutLock(u.id,60);
  expect((await grant(u)).status).toBe(409);
  await store.releaseCheckoutLock(u.id);
  await store.setStripeCustomer(u.id,"cus_fixture");
  expect((await grant(u)).status).toBe(409);
  for (const status of ["active","trialing","past_due","canceled"]) {
    const paid = await create(status);
    const prior = status === "past_due" ? await (await grant(paid)).json() : null;
    await db.query("insert into subscriptions (user_id,plan,status) values ($1,'builder',$2)",[paid.id,status]);
    const before = await store.getSubscription(paid.id);
    expect((await grant(paid)).status).toBe(409);
    if (prior) expect((await post({...paid,action:"revoke",ticket:prior.ticket})).status).toBe(200);
    expect((await account(paid.id)).plan).toBe(status==="canceled" ? "free" : "builder");
    expect(await store.getSubscription(paid.id)).toEqual(before);
  }
});
