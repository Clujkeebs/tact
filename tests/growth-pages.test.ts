import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jar = vi.hoisted(() => ({ values: new Map<string, string>() }));
const session = vi.hoisted(() => ({ user: null as unknown }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => (jar.values.has(name) ? { name, value: jar.values.get(name) } : undefined), set: () => {} }) }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("404"); },
  redirect: (to: string) => { throw new Error(`to ${to}`); },
  usePathname: () => "/",
  useRouter: () => ({ push() {}, refresh() {} }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth/server", () => ({ getSessionUser: async () => session.user, requireUser: async () => session.user }));

import PricingPage from "../src/app/pricing/page";
import PrivacyPage from "../src/app/privacy/page";
import TermsPage from "../src/app/terms/page";
import LoginPage from "../src/app/login/page";
import InvitePage, { generateMetadata as inviteMetadata } from "../src/app/invite/[code]/page";
import * as privacyPage from "../src/app/privacy/page";
import * as termsPage from "../src/app/terms/page";
import { POST as setInvites } from "../src/app/api/account/invites/route";
import AdminPage from "../src/app/admin/page";
import DashboardPage from "../src/app/dashboard/page";
import sitemap from "../src/lib/sitemap";
import { FoundingPanel } from "../src/components/founding-panel";
import { loadAccount } from "../src/lib/account";
import { noteSignup } from "../src/lib/growth/account";
import { FOUNDING, INVITE } from "../src/lib/growth/offer";
import { ensureReferralCode } from "../src/lib/referrals";
import { getStore } from "../src/lib/store";

const NOW = Date.parse("2027-02-01T12:00:00.000Z");
const open = (value = "2027-01-01") => vi.stubEnv("GROWTH_OFFER_STARTS_AT", value);
const render = async (page: ReactElement | Promise<ReactElement>) => renderToStaticMarkup(await page);
const search = (params: Record<string, string> = {}) => Promise.resolve(params) as never;
const words = (html: string) => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const signIn = async (name: string) => (session.user = await getStore().upsertUser({ email: `${name}@mail.dev` })) as Awaited<ReturnType<ReturnType<typeof getStore>["upsertUser"]>>;
/** Anything only the offer says. */
const OFFER = /days of Pro|One of the first|founding|first 20 paying|invite offer|who really uses|friend(?:&#x27;|')s gift|Invite a friend/i;

beforeEach(() => {
  vi.stubEnv("LOCAL_DATA_DIR", mkdtempSync(join(tmpdir(), "growth-pages-")));
  vi.stubEnv("GROWTH_OFFER_STARTS_AT", "");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://tact.test");
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  jar.values.clear();
  session.user = null;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

function sellPlans() {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_not_real");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_not_real");
  for (const plan of ["PRO", "BUILDER"]) vi.stubEnv(`STRIPE_PRICE_${plan}`, `price_${plan.toLowerCase()}`);
}

describe("while the offer is off", () => {
  it("says nothing about it on a public page", async () => {
    jar.values.set("tact_ref", "abcdefghij");
    sellPlans();
    for (const page of [TermsPage(), PrivacyPage(), PricingPage({ searchParams: search() }), LoginPage({ searchParams: search() })]) {
      expect(await render(page)).not.toMatch(OFFER);
    }
    expect(words(await render(TermsPage()))).toContain("Effective 5 December 2026");
    expect(words(await render(PrivacyPage()))).toContain("Effective 23 December 2026");
  });

  it("has no invite page, not even for a real link", async () => {
    const user = await getStore().upsertUser({ email: "maker@mail.dev" });
    const code = await ensureReferralCode(getStore(), user.id);
    await expect(InvitePage({ params: Promise.resolve({ code }) })).rejects.toThrow("404");
    // The title of the missing page must not give the offer away either.
    await expect(inviteMetadata({ params: Promise.resolve({ code }) })).rejects.toThrow("404");
    const answer = await setInvites(new Request("https://tact.test/api/account/invites", { method: "POST", headers: { origin: "https://tact.test" }, body: "{}" }));
    expect(answer.status).toBe(404);
  });

  it("keeps the dashboard as it was: the referral card, no panel, plan Free", async () => {
    await signIn("anna");
    const text = words(await render(DashboardPage({ searchParams: search() })));
    expect(text).not.toMatch(OFFER);
    expect(text).toContain("Give 50 calls, get 50");
    expect(text).toContain("Free: ");
  });

  it("is never in the sitemap", () => {
    open();
    expect(JSON.stringify(sitemap())).not.toContain("/invite");
  });
});

describe("while the offer is on", () => {
  beforeEach(() => open());

  it("puts the terms and what is stored on the legal pages, dated the day it starts", async () => {
    const terms = words(await render(TermsPage()));
    expect(terms).toContain("Effective 1 January 2027");
    expect(terms).toContain(`gets ${INVITE.friendDays} days of Pro`);
    expect(terms).toContain(`The first ${FOUNDING.seats} paying customers`);
    const privacy = words(await render(PrivacyPage()));
    expect(privacy).toContain("one-way code of each new account's email address for 400 days");
    expect(privacy).toContain("open a referral link or sign in");
  });

  it("has the legal pages read the date at every request, so no visitor gets the page from before", () => {
    for (const page of [termsPage, privacyPage]) expect((page as { dynamic?: string }).dynamic).toBe("force-dynamic");
  });

  it("says in the terms that the offer has ended, once it has", async () => {
    expect(words(await render(TermsPage()))).not.toContain("has ended");
    open("2027-01-01/2027-01-20");
    const terms = words(await render(TermsPage()));
    expect(terms).toContain("The offer has ended");
    expect(terms).toContain("Nobody new gets the gift or a founding place");
  });

  it("shows a friend the page for a real link only, and a different button to someone with an account", async () => {
    const inviter = await getStore().upsertUser({ email: "maker@mail.dev" });
    const code = await ensureReferralCode(getStore(), inviter.id);
    const html = await render(InvitePage({ params: Promise.resolve({ code }) }));
    expect(html).toContain(`href="/r/${code}?start=1"`);
    expect(html).not.toContain("maker");
    await expect(InvitePage({ params: Promise.resolve({ code: "zzzzzzzzzz" }) })).rejects.toThrow("404");
    jar.values.set("tact_ref", "used");
    expect(await render(InvitePage({ params: Promise.resolve({ code }) }))).not.toContain("start=1");
    open("2027-01-01/2027-01-20");
    await expect(InvitePage({ params: Promise.resolve({ code }) })).rejects.toThrow(`to /r/${code}`);
  });

  it("keeps checkout and sign-in neutral even with a real referral cookie", async () => {
    const inviter = await getStore().upsertUser({ email: "original@example.test" });
    const code = await ensureReferralCode(getStore(), inviter.id);
    const checkout = "/pricing?buy=pro";
    for (const value of ["used", "abcdefghij", code]) {
      jar.values.set("tact_ref", value);
      const signup = words(await render(LoginPage({ searchParams: search({mode:"signup",next:"/dashboard"}) })));
      expect(signup.includes("Eligible new accounts")).toBe(value === code);
      for (const query of [{next:checkout}, {next:checkout,mode:"signup"}, {next:"/dashboard"}] as Record<string,string>[]) {
        expect(words(await render(LoginPage({ searchParams: search(query) })))).not.toMatch(/gift is ready|Eligible new accounts|invited you/);
      }
    }
    for (const account of [inviter, { id: "unrelated", email: "unrelated@example.test" }]) {
      session.user = account;
      await expect(LoginPage({ searchParams: search({next:checkout}) })).rejects.toThrow("to /pricing?buy=pro");
    }
  });

  it("never treats the viewer of an invite as the recipient", async () => {
    const inviter = await signIn("original");
    const code = await ensureReferralCode(getStore(), inviter.id);
    jar.values.set("tact_ref", "abcdefghij");
    const page = words(await render(InvitePage({ params: Promise.resolve({ code }) })));
    expect(page).toContain("This offer is for new accounts");
    expect(page).not.toContain("A friend gave you");
  });

  it("shows the free days, the link and still a way to pay on the dashboard", async () => {
    sellPlans();
    const inviter = await getStore().upsertUser({ email: "maker@mail.dev" });
    const friend = await signIn("friend");
    await noteSignup(getStore(), { user: friend, referrer: inviter.id, ip: "10.1.1.1" });
    expect(await loadAccount(getStore(), friend)).toMatchObject({ plan: "pro", paid_plan: "free" });
    const text = words(await render(DashboardPage({ searchParams: search() })));
    expect(text).toContain("Pro, free: 30 days left, until");
    expect(text).toContain("Invite a friend");
    expect(text).toContain("Nothing is charged");
    expect(text).not.toContain("Manage billing");
    expect(text).not.toContain("maker@mail.dev");
  });

  it("sells the founding places only while checkout is open and places are left", async () => {
    const places = `of ${FOUNDING.seats} places left`;
    expect(words(await render(PricingPage({ searchParams: search() })))).not.toContain(places);
    sellPlans();
    expect(words(await render(PricingPage({ searchParams: search() })))).toContain(`${FOUNDING.seats} ${places}`);
    expect(renderToStaticMarkup(createElement(FoundingPanel, { left: 0, email: "x@mail.dev" }))).toBe("");
  });
});

describe("the owner's preview", () => {
  it("is a missing page for anyone but an operator", async () => {
    vi.stubEnv("ADMIN_EMAILS", "owner@mail.dev");
    await signIn("anna");
    await expect(AdminPage({ searchParams: search({ view: "offer" }) })).rejects.toThrow("404");
  });
});

it("uses no em or en dash and never calls Tact open source", async () => {
  open();
  sellPlans();
  const inviter = await getStore().upsertUser({ email: "maker@mail.dev" });
  const code = await ensureReferralCode(getStore(), inviter.id);
  const text = words(await render(InvitePage({ params: Promise.resolve({ code }) }))) + words(await render(TermsPage()));
  expect(text).not.toMatch(/[\u2013\u2014]/);
  expect(text).not.toMatch(/open source/i);
});
