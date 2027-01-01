import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ConsentForm, SwitchAccount } from "@/components/consent-form";
import { SiteNav } from "@/components/site-nav";
import { loadCurrentAccount } from "@/lib/account";
import { isGuest } from "@/lib/auth/guest";
import { getSessionUser } from "@/lib/auth/server";
import { sessionSecret } from "@/lib/env";
import { OAuthError, REFRESH_TTL_SECONDS, consentToken, parseAuthorize } from "@/lib/oauth";
import { PLANS } from "@/lib/plans";
import { supportEmail } from "@/lib/support";
import type { Plan } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Connect an app to Tact",
  robots: { index: false, follow: false },
};

function describeTarget(redirectUri: string): string {
  const url = new URL(redirectUri);
  return url.protocol === "https:" || url.protocol === "http:" ? url.host : `the ${url.protocol.replace(":", "")} app on this device`;
}

/** How long the approval on this page stays valid: the token carries its own deadline. */
function validFor(token: string): number {
  return Number(token.split(".")[0]) - Date.now();
}

const count = (value: number) => value.toLocaleString("en-US");

const MAIN =
  "container-page flex min-h-[calc(100dvh-var(--nav-h,4rem))] items-start justify-center py-8 sm:items-center sm:py-14";

export default async function AuthorizePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(raw)) {
    if (typeof value === "string") query.set(name, value);
  }

  let parsed: ReturnType<typeof parseAuthorize> | null = null;
  let problem: string | null = null;
  try {
    parsed = parseAuthorize(query, sessionSecret());
  } catch (error) {
    problem = error instanceof OAuthError ? error.message : "This connection request could not be read.";
  }

  if (!parsed) {
    const email = supportEmail();
    return (
      <>
        <SiteNav variant="minimal" />
        <main id="main-content" tabIndex={-1} className={MAIN}>
          <div className="card w-full max-w-lg p-6 sm:p-8">
            <h1 className="font-heading text-2xl tracking-tight">This connection request cannot be approved</h1>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              The app sent Tact a request it cannot accept. Nothing was shared and your account is unchanged.
            </p>
            <p className="mt-4 border-l-2 border-warning pl-3 text-sm leading-relaxed text-ink">{problem}</p>

            <h2 className="mt-6 font-body text-sm font-medium text-ink">What you can do</h2>
            <ul role="list" className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted marker:text-line">
              <li>Go back to the app, remove Tact from it and add it again. That sends a fresh request.</li>
              <li>Or connect with an API key instead. You create one on your dashboard.</li>
              <li>
                If it keeps failing, send the line above to{" "}
                <a href={`mailto:${email}`} className="text-ink link-underline">
                  {email}
                </a>
                .
              </li>
            </ul>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <Link href="/dashboard" className="btn-primary w-full">
                Open your dashboard
              </Link>
              <Link href="/docs#oauth" className="btn-ghost w-full">
                Read how sign-in works
              </Link>
            </div>
          </div>
        </main>
      </>
    );
  }

  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/oauth/authorize?${query.toString()}`)}`);

  const guest = isGuest(user.email);
  const { params, client } = parsed;
  const consent = consentToken(user.id, params, sessionSecret());
  const target = describeTarget(params.redirect_uri);
  const accessDays = Math.round(REFRESH_TTL_SECONDS / 86_400);

  // The plan only sharpens one sentence, so a store that cannot answer must not take this page down.
  let plan: Plan | null = null;
  try {
    plan = (await loadCurrentAccount(user)).plan;
  } catch {
    plan = null;
  }

  // The same fields, in the same order, that the approve endpoint reads.
  const fields = [
    { name: "client_id", value: params.client_id },
    { name: "redirect_uri", value: params.redirect_uri },
    { name: "code_challenge", value: params.code_challenge },
    ...(params.state !== null ? [{ name: "state", value: params.state }] : []),
    ...(params.resource !== null ? [{ name: "resource", value: params.resource }] : []),
    { name: "consent", value: consent },
  ];

  return (
    <>
      <SiteNav variant="minimal" />
      <main id="main-content" tabIndex={-1} className={MAIN}>
        <div className="card w-full max-w-lg p-6 sm:p-8">
          <h1 className="font-heading text-2xl leading-tight tracking-tight sm:text-[1.75rem]">
            Let <bdi className="break-words">{client.name}</bdi> use Tact as you?
          </h1>

          <dl className="mt-5 grid gap-x-5 gap-y-4 border-y border-line/40 py-4 text-sm leading-relaxed sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:gap-y-3">
            <div className="sm:contents">
              <dt className="text-muted">The app</dt>
              <dd className="min-w-0">
                <bdi className="break-words text-ink">{client.name}</bdi>
                <span className="block text-muted">The app gave this name itself. Tact has not checked it.</span>
              </dd>
            </div>
            <div className="sm:contents">
              <dt className="text-muted">Your account</dt>
              <dd className="min-w-0">
                <span className="break-all text-ink">{guest ? "A guest account with no email" : user.email}</span>
                {plan ? <span className="text-muted">, on the {PLANS[plan].name} plan</span> : null}
                <span className="block">
                  {guest ? (
                    <Link href={`/login?next=${encodeURIComponent(`/oauth/authorize?${query.toString()}`)}`} className="inline-flex min-h-10 items-center text-ink link-underline">
                      Use my email instead
                    </Link>
                  ) : (
                    <SwitchAccount />
                  )}
                </span>
              </dd>
            </div>
            <div className="sm:contents">
              <dt className="text-muted">Where you go next</dt>
              <dd className="min-w-0">
                <span className="break-all text-ink">{target}</span>
                <span className="block text-muted">Tact sends you there whether you allow or deny.</span>
              </dd>
            </div>
          </dl>

          <h2 className="mt-5 font-body text-sm font-medium text-ink">If you allow it, the app can</h2>
          <ul role="list" className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted marker:text-accent">
            <li>
              Call every Tact tool on your plan.{" "}
              {plan
                ? `Tasks and design tools it runs use your ${count(PLANS[plan].callsPerMonth)} calls a month.`
                : "Tasks and design tools it runs use your monthly calls."}
            </li>
            <li>
              Read, add to and delete what Tact keeps for you: your rules and other memories, saved skills, your agent
              setup and checkpoints.
            </li>
            <li>Open and change your Studio projects.</li>
          </ul>

          <h2 className="mt-5 font-body text-sm font-medium text-ink">It cannot</h2>
          <ul role="list" className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted marker:text-line">
            <li>See your password or your API keys.</li>
            <li>See your payment details or change your plan.</li>
          </ul>

          <p className="mt-5 text-sm leading-relaxed text-muted">
            Access lasts until you disconnect the app under Connected apps on your{" "}
            <Link href="/dashboard" className="text-ink link-underline">
              dashboard
            </Link>
            . It also ends by itself after {accessDays} days without use.
          </p>

          <ConsentForm fields={fields} target={target} validForMs={validFor(consent)} />

          <p className="mt-4 border-t border-line/30 pt-4 text-[13px] leading-relaxed text-muted">
            Only allow an app you started connecting yourself. If this page surprised you, choose Deny access.
          </p>
        </div>
      </main>
    </>
  );
}
