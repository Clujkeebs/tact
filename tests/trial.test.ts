import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LeadForm } from "../src/components/lead-form";
import { PricingCards } from "../src/components/pricing-cards";
import { loadAccount } from "../src/lib/account";
import { trialFor } from "../src/lib/billing/trial";
import { PLANS, forSale, plansShown, trialSentence, upgradeMessage, upgradeOptions } from "../src/lib/plans";
import { LocalStore } from "../src/lib/store/local";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/pricing",
}));

const at = (day: string) => new Date(`2027-${day}T12:00:00.000Z`);
const joined = (day: string) => ({ created_at: at(day).toISOString(), email: "a@example.test" });
const live = () => {
  vi.useFakeTimers({ now: at("03-01"), toFake: ["Date"] });
  vi.stubEnv("TRIAL_STARTS_AT", at("01-10").toISOString());
};
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("the trial while it is switched off", () => {
  it.each([undefined, "", "yes", "2099-01-01T00:00:00Z"])("changes nothing: %s", async (value) => {
    if (value !== undefined) vi.stubEnv("TRIAL_STARTS_AT", value);
    const store = new LocalStore(await mkdtemp(join(tmpdir(), "tact-trial-")));
    const account = await loadAccount(store, await store.upsertUser({ email: "new@mail.dev" }));
    expect(account.plan).toBe("free");
    expect(account).not.toHaveProperty("trial");
    expect(upgradeOptions("free").map((entry) => entry.plan)).toEqual(["pro", "builder"]);
  });
});

describe("the trial once it is on", () => {
  it("gives fourteen days from signup, and from the first day to whoever was here before", () => {
    live();
    expect(trialFor(joined("01-20"), null, at("01-20"))).toEqual({ active: true, ends_at: at("02-03").toISOString(), days_left: 14 });
    expect(trialFor(joined("01-02"), null, at("01-11"))).toMatchObject({ active: true, days_left: 13 });
    expect(trialFor(joined("01-20"), null, at("02-02"))).toMatchObject({ active: true, days_left: 1 });
    expect(trialFor(joined("01-20"), null, at("02-03"))).toMatchObject({ active: false, days_left: 0 });
  });

  it("does not touch a subscriber, and a cancelled one gets no second trial", () => {
    live();
    for (const status of ["active", "trialing", "past_due"] as const) expect(trialFor(joined("01-20"), { status }, at("01-21"))).toBeNull();
    expect(trialFor(joined("01-20"), { status: "canceled" }, at("03-01"))).toMatchObject({ active: false });
  });

  it("sells one plan at 19 dollars, and an agent at the limit names it", () => {
    live();
    expect(upgradeOptions("free").map((entry) => [entry.plan, entry.price_monthly_usd])).toEqual([["builder", 19]]);
    expect(forSale("pro")).toBe(false);
    expect(upgradeMessage({ current: "free", appUrl: "https://www.tactmcp.com", used: 50, limit: 50, resetsAt: "2027-02-01" })).toContain("buy=builder");
  });

  it("puts a new account on the trial and says when it ends", async () => {
    live();
    const store = new LocalStore(await mkdtemp(join(tmpdir(), "tact-trial-")));
    const account = await loadAccount(store, await store.upsertUser({ email: "new@mail.dev" }));
    expect(account).toMatchObject({ plan: "pro", trial: { active: true, days_left: 14 } });
  });

  it("changes the pricing page only while it is on", () => {
    const text = () => renderToStaticMarkup(createElement(PricingCards, { billingEnabled: true })).replace(/<[^>]+>/g, " ");
    expect(text()).toContain("$7");
    expect(trialSentence()).toBeNull();
    live();
    expect(text()).not.toContain("$7");
    for (const said of ["$19", "14 days of everything", "2,000 calls a month and 300 memories", "never a bill"]) expect(text()).toContain(said);
    expect(plansShown("pro")).toEqual(["free", "pro", "builder"]);
  });

  it("offers only the plans on sale on the waitlist", () => {
    const form = (plans?: ("pro" | "builder")[]) => renderToStaticMarkup(createElement(LeadForm, { mode: "waitlist", source: "pricing", defaultPlan: "pro", plans }));
    expect(form()).toContain("Pro, $7 a month");
    expect(form(["builder"])).not.toContain("$7");
    expect(form(["builder"])).toContain("Builder, $19 a month");
  });

  it("runs at a cap no one person reaches by hand", () => expect(PLANS.pro.callsPerMonth).toBe(2000));
});
