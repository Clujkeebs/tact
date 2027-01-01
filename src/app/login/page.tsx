import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { LoginForm } from "@/components/login-form";
import { SignOutButton } from "@/components/sign-out-button";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { safeNextPath } from "@/lib/auth/next-path";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password";
import { isGuest } from "@/lib/auth/guest";
import { getSessionUser } from "@/lib/auth/server";
import { SESSION_MAX_AGE_SECONDS } from "@/lib/auth/session";
import { authMode, sessionSecret, stripeReadiness } from "@/lib/env";
import { formatUsd } from "@/lib/format";
import { growthOpen, INVITE } from "@/lib/growth/offer";
import { getStore } from "@/lib/store";
import { isReferralCode, referralOwner, REFERRAL_COOKIE } from "@/lib/referrals";
import { parseAuthorize } from "@/lib/oauth";
import { isPlan, PLANS } from "@/lib/plans";
import { metadataFor, PAGE_SEO } from "@/lib/seo";
import { supportEmail } from "@/lib/support";
import type { Plan } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = metadataFor(PAGE_SEO.login);

/** Keeps a line of small text under 80 characters. */
const MEASURE = "max-w-[54ch]";

const count = (value: number) => value.toLocaleString("en-US");

/** Why the visitor is here, read from where sign-in sends them afterwards. */
type Flow =
  | { kind: "dashboard" }
  | { kind: "app"; name: string | null }
  | { kind: "plan"; plan: Exclude<Plan, "free"> }
  | { kind: "page" };

function flowFor(next: string): Flow {
  let url: URL;
  try {
    url = new URL(next, "http://tact.invalid");
  } catch {
    return { kind: "page" };
  }
  if (url.pathname === "/dashboard") return { kind: "dashboard" };
  if (url.pathname === "/oauth/authorize") {
    try {
      return { kind: "app", name: parseAuthorize(url.searchParams, sessionSecret()).client.name };
    } catch {
      // The approval page explains what is wrong with the request; here it is only "an app".
      return { kind: "app", name: null };
    }
  }
  if (url.pathname === "/pricing") {
    const asked = url.searchParams.get("buy") ?? url.searchParams.get("plan");
    if (isPlan(asked) && asked !== "free") return { kind: "plan", plan: asked };
  }
  return { kind: "page" };
}

type Mode = ReturnType<typeof authMode>;

const SIGN_IN_STEP: Record<Mode, string> = {
  supabase: "Your email, then the one-time code we send to it.",
  access: "Your email, then the access code you were given.",
  password: "Your email first, then a password.",
  dev: "Your email is enough on this local copy.",
  unconfigured: "Sign-in is switched off on this copy.",
};

interface Step {
  title: string;
  body: ReactNode;
}

/** What follows this page, in order. The first step is the one the visitor is on. */
function stepsFor(flow: Flow, mode: Mode, billingEnabled: boolean, creating: boolean): Step[] {
  const signIn: Step = { title: creating ? "Create your account" : "Sign in", body: SIGN_IN_STEP[mode] };
  if (flow.kind === "app") {
    return [
      signIn,
      {
        title: "Decide what the app may do",
        body: "The next page lists what it can and cannot do with your account. Nothing is shared until you press Allow access.",
      },
      {
        title: "Go back to the app",
        body: "Tact returns you to it whichever you choose. You can disconnect it later under Connected apps on your dashboard.",
      },
    ];
  }
  if (flow.kind === "plan") {
    const plan = PLANS[flow.plan];
    if (!billingEnabled) {
      return [
        signIn,
        {
          title: "Go back to pricing",
          body: `${plan.name} is not open yet, so nothing is charged. You can join the waitlist there.`,
        },
      ];
    }
    return [
      signIn,
      {
        title: "Pay on Stripe's checkout page",
        body: `${plan.name} is ${formatUsd(plan.priceMonthly)} a month for ${count(plan.callsPerMonth)} calls. Nothing is charged before you confirm there. If you already pay for a plan, it switches at once instead and Stripe prorates the difference.`,
      },
      {
        title: "Land on your dashboard",
        body: "Stripe sends you back to it. Your plan and the calls you have left are shown there.",
      },
    ];
  }
  if (flow.kind === "page") {
    return [signIn, { title: "Go back to where you were", body: "Tact returns you to the page that asked you to sign in." }];
  }
  return [
    signIn,
    {
      title: "Connect your client",
      body: "Claude Code, Cursor (Grok Build), Codex or any MCP client. Claude, Claude Code and the Codex CLI connect by signing in, with no key to copy.",
    },
    {
      title: "Paste the first prompt",
      body: "It works as pasted. Your agent reports what it has installed, asks you for one thing it should always or never do, and saves that with Tact.",
    },
    {
      title: "Watch the first run arrive",
      body: "Your dashboard shows the start and the result your agent reported.",
    },
  ];
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; mode?: string; keep?: string | string[] }>;
}) {
  const params = await searchParams;
  const next = safeNextPath(params.next);

  const user = await getSessionUser();
  // A guest comes here to add an email, so it is not sent onward.
  const isKept = user !== null && isGuest(user.email);
  // Or from the link their agent gave them, in a browser that has never seen the account, or is signed in to another.
  const byLink = params.keep === "1";
  if (user && !isKept && !byLink) redirect(next);
  const otherAccount = byLink && user && !isKept ? user.email : null;
  const keeping = isKept || byLink;

  const mode = authMode();
  // Only a password account is made by a separate choice; elsewhere the first sign-in makes it.
  const creating = mode === "password" && params.mode === "signup";
  const flow = flowFor(next);
  // A referral cookie survives navigation and may belong to a different person.
  // Only describe eligibility at signup. An account grant is shown by the dashboard.
  const code = params.mode === "signup" && flow.kind === "dashboard" && growthOpen()
    ? (await cookies()).get(REFERRAL_COOKIE)?.value
    : undefined;
  const invited = isReferralCode(code) && await referralOwner(getStore(), code).catch(() => null);
  const billingEnabled = stripeReadiness().ready;
  // A paid plan needs an address, so checkout is the one place that does not offer it.
  const guests = (mode === "password" || mode === "dev") && flow.kind !== "plan" && !keeping;
  // Someone sent here by an app sees the way with nothing to type first.
  const guestFirst = guests && flow.kind === "app";
  const steps = stepsFor(flow, mode, billingEnabled, creating);
  const freeCalls = count(PLANS.free.callsPerMonth);
  const sessionDays = Math.round(SESSION_MAX_AGE_SECONDS / 86_400);
  const newAccount = `No account yet? This form makes a free one: ${freeCalls} calls a month, no card.`;

  return (
    <>
      <SiteNav variant="minimal" />
      {/* Three blocks: why you are here, the form, what happens next. On a phone
          the form comes second, so signing in never sits below a screen of text;
          on a wide screen it takes the right column beside the other two. */}
      <main
        id="main-content"
        tabIndex={-1}
        className="container-page grid min-h-[calc(100dvh-var(--nav-h,4rem))] content-start gap-x-16 gap-y-8 py-10 sm:py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:gap-y-10 lg:py-20"
      >
        <div className="max-w-xl lg:col-start-1 lg:row-start-1">
          <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">{keeping ? "Keep your Tact account" : "Connect your agent to Tact"}</h1>
          <p className={`mt-4 leading-relaxed text-muted ${MEASURE}`}>
            {keeping ? (
              flow.kind === "plan" ? "A paid plan needs an email for receipts. Add yours, then you go straight to checkout." : "You are using Tact as a guest. Add an email and a password, and you can open this account from any browser."
            ) : flow.kind === "app" ? (
              <>
                {flow.name ? (
                  <>
                    An app named <bdi className="break-words text-ink">{flow.name}</bdi> asked to use your Tact account.
                  </>
                ) : (
                  "An app asked to use your Tact account."
                )}{" "}
                {guests ? "You decide on the next page" : "Sign in, then decide on the next page"}. Nothing is shared before that.
              </>
            ) : flow.kind === "plan" ? (
              billingEnabled ? (
                <>
                  Sign in to start {PLANS[flow.plan].name}, {formatUsd(PLANS[flow.plan].priceMonthly)} a month. You pay
                  on Stripe&apos;s checkout page, after this step.
                </>
              ) : (
                <>Sign in to go back to pricing. {PLANS[flow.plan].name} is not open yet, so nothing is charged.</>
              )
            ) : flow.kind === "page" ? (
              "Sign in to go back to where you were."
            ) : (
              <>
                {creating ? "Create an account" : "Sign in"} to reach your dashboard, where your agent gets connected. A free account has {freeCalls} calls a
                month and needs no card.
              </>
            )}
          </p>
          {otherAccount ? (
            <p className={`mt-4 border-l-2 border-accent pl-4 leading-relaxed text-ink ${MEASURE}`}>
              This browser is signed in as <bdi className="break-all">{otherAccount}</bdi>. The guest account is a separate one, so give it a different email. This browser then opens that account instead.
            </p>
          ) : null}
          {invited ? (
            <p className={`mt-4 border-l-2 border-accent pl-4 leading-relaxed text-ink ${MEASURE}`}>
              Eligible new accounts may receive {INVITE.friendDays} days of Pro. Check your dashboard after signup.
            </p>
          ) : null}
          {flow.kind === "dashboard" || keeping || guestFirst ? null : <p className={`mt-2 text-sm leading-relaxed text-muted ${MEASURE}`}>{newAccount}</p>}
        </div>

        <div className="w-full max-w-md lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:justify-self-end">
          <div className="card p-6 sm:p-8">
            <h2 className="font-heading text-xl tracking-tight">{keeping ? "Add your email" : guestFirst ? "Use a free account" : mode === "password" ? "Create an account or sign in" : "Sign in"}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {keeping
                ? "Your email, then a password you choose."
                : guestFirst
                ? `${freeCalls} calls a month, no card.`
                : mode === "supabase"
                ? "We email you a one-time code. There is no password, and a first sign-in creates your account."
                : mode === "access"
                  ? "Private preview: enter your email, then the access code you were given."
                  : mode === "password"
                    ? flow.kind === "app"
                      ? "Enter your email. New here, you choose a password next. Have an account, you enter yours."
                      : "Choose one and enter your email. The password comes next."
                    : mode === "dev"
                      ? "Local development: email only, no verification."
                      : "Configure Supabase to enable sign-in."}
            </p>
            <div className="mt-6">
              <LoginForm
                signup={params.mode === "signup"}
                fromApp={flow.kind === "app"}
                guests={guests}
                keeping={keeping}
                byLink={byLink}
                mode={mode}
                next={next}
                supportEmail={supportEmail()}
                passwordMinLength={PASSWORD_MIN_LENGTH}
              />
              {isKept && !byLink ? (
                <div className="mt-3 flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
                  Not your guest account? <SignOutButton guest />
                </div>
              ) : null}
            </div>
            <div className="mt-6 border-t border-line/30 pt-4 text-[13px] leading-relaxed text-muted">
              <p>By continuing you agree to use Tact within your plan&apos;s limits.</p>
              {/* Each link is its own 40px row or cell: links stacked inside a sentence overlap under a thumb. */}
              <ul role="list" className="flex flex-wrap gap-x-5">
                {[
                  ["/docs#limits", "Plan limits"],
                  ["/terms", "Terms of service"],
                  ["/privacy", "Privacy policy"],
                ].map(([href, label]) => (
                  <li key={href}>
                    <Link href={href} className="inline-flex min-h-10 items-center text-ink link-underline">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className={`max-w-xl lg:col-start-1 lg:row-start-2 ${keeping ? "hidden" : ""}`}>
          <h2 className="border-t border-line/30 pt-6 font-body text-sm font-medium text-ink">What happens next</h2>
          {/* A sequence, so it is numbered. The first step is this page. */}
          <ol role="list" className="mt-4 text-sm leading-relaxed">
            {steps.map((step, index) => (
              <li
                key={step.title}
                aria-current={index === 0 ? "step" : undefined}
                className="relative flex gap-4 pb-5 last:pb-0"
              >
                {index < steps.length - 1 ? (
                  <span aria-hidden="true" className="absolute bottom-0 left-[11px] top-7 w-px bg-line/40" />
                ) : null}
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs tabular-nums ${
                    index === 0 ? "border-accent bg-accent text-accent-ink" : "border-line/60 text-muted"
                  }`}
                >
                  {index + 1}
                </span>
                <p className={`text-muted ${MEASURE}`}>
                  <span className="font-medium text-ink">{step.title}.</span>{" "}
                  {index === 0 ? <span className="text-ink">You are here. </span> : null}
                  {step.body}
                </p>
              </li>
            ))}
          </ol>

          <dl className="mt-8 grid gap-y-4 border-t border-line/30 pt-6 text-sm leading-relaxed">
            {flow.kind === "dashboard" ? null : (
              <div>
                <dt className="font-medium text-ink">What Tact is</dt>
                <dd className={`text-muted ${MEASURE}`}>
                  It hands your AI agent your rules, your skills and a checked plan before each task, and records how
                  the task went so the next one goes better.
                </dd>
              </div>
            )}
            <div>
              <dt className="font-medium text-ink">What Tact keeps</dt>
              <dd className={`text-muted ${MEASURE}`}>
                What your agent saves for you (rules, lessons, skills and run history), your plan, and your email if you
                give one{mode === "password" ? ". A password is kept as a one-way digest, never as text" : ""}. One cookie
                keeps you signed in on this browser for {sessionDays} days.{" "}
                <Link href="/privacy" className="text-ink link-underline">
                  Read the privacy policy
                </Link>
              </dd>
            </div>
            <div>
              <dt className="font-medium text-ink">Lost an API key?</dt>
              <dd className={`text-muted ${MEASURE}`}>
                Sign in with the same email and rotate it from the dashboard. The old key is revoked at once.
              </dd>
            </div>
          </dl>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
