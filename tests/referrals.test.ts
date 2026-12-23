import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { LocalStore } from "../src/lib/store";
import {
  activateIfDue,
  clearReferrals,
  ensureReferralCode,
  isReferralCode,
  MAX_REWARDED,
  readReferralCookie,
  recordReferral,
  REFERRAL_BONUS,
  referralCodeFor,
  referralStanding,
} from "../src/lib/referrals";
import { getQuota } from "../src/lib/usage";
import { GET as referralLink } from "../src/app/r/[code]/route";

let store: LocalStore;
beforeEach(() => {
  store = new LocalStore(mkdtempSync(join(tmpdir(), "referrals-")));
});

describe("referral codes", () => {
  it("are stable per account, distinct between accounts and well formed", () => {
    expect(referralCodeFor("user-a")).toBe(referralCodeFor("user-a"));
    expect(referralCodeFor("user-a")).not.toBe(referralCodeFor("user-b"));
    expect(isReferralCode(referralCodeFor("user-a"))).toBe(true);
    expect(isReferralCode("../etc")).toBe(false);
    expect(readReferralCookie(`a=1; tact_ref=${referralCodeFor("u")}`)).toBe(referralCodeFor("u"));
    expect(readReferralCookie("tact_ref=<script>")).toBeNull();
  });

  it("the link sets the cookie only for a valid code", async () => {
    const good = await referralLink(new Request("http://x/r/abc"), { params: Promise.resolve({ code: referralCodeFor("u") }) });
    expect(good.status).toBe(307);
    expect(good.headers.get("set-cookie")).toContain(`tact_ref=${referralCodeFor("u")}`);
    const bad = await referralLink(new Request("http://x/r/abc"), { params: Promise.resolve({ code: "nope" }) });
    expect(bad.headers.get("set-cookie")).toBeNull();
  });
});

describe("referral rewards", () => {
  it("pays nothing at sign-up, and both sides after the new account's first call", async () => {
    const code = await ensureReferralCode(store, "alice");
    expect(await recordReferral(store, "bob", code)).toBe("alice");
    expect((await referralStanding(store, "alice")).bonus_calls).toBe(0);
    expect((await referralStanding(store, "bob")).bonus_calls).toBe(0);

    await activateIfDue(store, "bob", 0);
    expect((await referralStanding(store, "alice")).bonus_calls).toBe(0);

    await activateIfDue(store, "bob", 1);
    await activateIfDue(store, "bob", 5);
    expect(await referralStanding(store, "alice")).toMatchObject({ active_referrals: 1, bonus_calls: REFERRAL_BONUS });
    expect(await referralStanding(store, "bob")).toMatchObject({ referred: true, bonus_calls: REFERRAL_BONUS });
  });

  it("ignores self-referral, unknown codes and a second referrer", async () => {
    const code = await ensureReferralCode(store, "alice");
    expect(await recordReferral(store, "alice", code)).toBeNull();
    expect(await recordReferral(store, "bob", referralCodeFor("nobody"))).toBeNull();
    const other = await ensureReferralCode(store, "carol");
    await recordReferral(store, "bob", code);
    expect(await recordReferral(store, "bob", other)).toBeNull();
  });

  it("caps the referrer's bonus", async () => {
    const code = await ensureReferralCode(store, "alice");
    for (let i = 0; i < MAX_REWARDED + 5; i++) {
      await recordReferral(store, `u${i}`, code);
      await activateIfDue(store, `u${i}`, 1);
    }
    const standing = await referralStanding(store, "alice");
    expect(standing.active_referrals).toBe(MAX_REWARDED + 5);
    expect(standing.bonus_calls).toBe(MAX_REWARDED * REFERRAL_BONUS);
  });

  it("raises the monthly quota the calls are checked against", async () => {
    const code = await ensureReferralCode(store, "alice");
    const before = await getQuota(store, "alice", "free", "audit_page");
    await recordReferral(store, "bob", code);
    await activateIfDue(store, "bob", 1);
    const after = await getQuota(store, "alice", "free", "audit_page");
    expect(after.limit - before.limit).toBe(REFERRAL_BONUS);
  });

  it("account deletion removes the record and the referrer's credit", async () => {
    const code = await ensureReferralCode(store, "alice");
    await recordReferral(store, "bob", code);
    await activateIfDue(store, "bob", 1);
    await clearReferrals(store, "bob");
    expect((await referralStanding(store, "alice")).bonus_calls).toBe(0);
    expect((await referralStanding(store, "bob")).referred).toBe(false);
  });

  it("deleting the referrer leaves its id nowhere, and the people it referred keep their bonus", async () => {
    const code = await ensureReferralCode(store, "alice");
    await recordReferral(store, "bob", code);
    await recordReferral(store, "carol", code);
    await activateIfDue(store, "bob", 1);
    await clearReferrals(store, "alice");
    for (const id of ["bob", "carol"]) expect(JSON.stringify((await store.cacheGet(`ref:by:${id}`))?.output)).not.toContain("alice");
    await activateIfDue(store, "carol", 1);
    for (const id of ["bob", "carol"]) expect((await referralStanding(store, id)).bonus_calls).toBe(REFERRAL_BONUS);
    expect((await store.cacheGet("ref:active:alice"))?.output ?? null).toBeNull();
    expect((await store.cacheGet("ref:joined:alice"))?.output ?? null).toBeNull();
  });

  it("a record from before the list of joined accounts forgets a deleted referrer at the first call", async () => {
    await store.cacheSet({ key: "ref:by:dave", tool: "referral", output: { referrer: "gone", active: false }, ttlSeconds: 1000 });
    await activateIfDue(store, "dave", 1);
    expect(JSON.stringify((await store.cacheGet("ref:by:dave"))?.output)).not.toContain("gone");
    expect(await store.cacheGet("ref:active:gone")).toBeNull();
    expect((await referralStanding(store, "dave")).bonus_calls).toBe(REFERRAL_BONUS);
  });
});
