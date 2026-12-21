import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { safeNextPath } from "@/lib/auth/next-path";
import { getSessionUser } from "@/lib/auth/server";
import { authMode } from "@/lib/env";
import { PLANS } from "@/lib/plans";
import { metadataFor, PAGE_SEO } from "@/lib/seo";
import { supportEmail } from "@/lib/support";

export const dynamic = "force-dynamic";

export const metadata: Metadata = metadataFor(PAGE_SEO.login);

/** What happens between signing in and the first managed task. A sequence, so it is numbered. */
const NEXT_STEPS = [
  {
    title: "Connect your client",
    body: "Claude Code, Grok Build (the app that was Cursor until 30 November 2026), Codex or any MCP client. Claude Code and Claude sign in without a key.",
  },
  {
    title: "Paste the first prompt",
    body: "Your agent tells Tact what it has installed, then starts and finishes every task through it.",
  },
  {
    title: "Watch the first run arrive",
    body: "Your dashboard lists every run and the lessons Tact kept from it.",
  },
];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const next = safeNextPath((await searchParams).next);

  const user = await getSessionUser();
  if (user) redirect(next);

  const mode = authMode();

  return (
    <>
      <SiteNav variant="minimal" />
      {/* Three blocks: the pitch, the form, what happens next. On a phone the
          form comes second, so signing in never sits below a screen of text; on
          a wide screen it takes the right column beside the other two. */}
      <main
        id="main-content"
        tabIndex={-1}
        className="container-page grid min-h-[calc(100vh-5rem)] gap-x-12 gap-y-10 py-10 sm:py-14 lg:grid-cols-2 lg:content-center"
      >
        <div className="max-w-lg lg:col-start-1 lg:row-start-1">
          <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">
            {mode === "access" || mode === "unconfigured" ? "Sign in to Tact" : "Sign in or create a free account"}
          </h1>
          <p className="mt-5 text-muted">
            Tact is one MCP server that manages your coding agent: your rules, skills, plugins and connectors on every
            task, a plan with checks, and the lessons from last time.
          </p>
          <p className="mt-3 text-sm text-muted">
            Free: {PLANS.free.callsPerMonth.toLocaleString("en-US")} calls a month. No card.
          </p>
        </div>

        <div className="w-full max-w-md justify-self-start lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center lg:justify-self-end">
          <div className="card p-6 sm:p-8">
            <h2 className="font-heading text-xl tracking-tight">Enter your email</h2>
            <p className="mt-1 text-sm text-muted">
              {mode === "supabase"
                ? "We email a one-time code. No password."
                : mode === "access"
                  ? "Private preview: enter your email and the access code."
                  : mode === "password"
                    ? "Next, enter your password or choose one if you’re new."
                  : mode === "dev"
                    ? "Local development: email only, no verification."
                    : "Configure Supabase to enable sign-in."}
            </p>
            <div className="mt-6">
              <LoginForm mode={mode} next={next} supportEmail={supportEmail()} />
            </div>
            <p className="mt-6 border-t border-line/30 pt-4 text-xs leading-relaxed text-muted">
              By continuing you agree to use Tact within the plan limits. Limits are enforced per account and
              returned inside tool responses so your agent can explain them. See{" "}
              <Link href="/docs#limits" className="text-ink link-underline">
                limits
              </Link>
              .
            </p>
          </div>
        </div>

        <div className="max-w-lg lg:col-start-1 lg:row-start-2">
          <h2 className="border-t border-line/30 pt-6 font-body text-sm font-medium text-ink">
            After you sign in
          </h2>
          <ol role="list" className="mt-4 space-y-4 text-sm leading-relaxed">
            {NEXT_STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span className="w-4 shrink-0 font-mono text-xs leading-6 tabular-nums text-accent" aria-hidden="true">
                  {index + 1}
                </span>
                <p className="text-muted">
                  <span className="font-medium text-ink">{step.title}.</span> {step.body}
                </p>
              </li>
            ))}
          </ol>

          <p className="mt-8 text-xs leading-relaxed text-muted">
            Lost an API key? Sign in with the same email and rotate it from the dashboard. The old key is revoked at
            once.
          </p>
        </div>

      </main>
      <SiteFooter />
    </>
  );
}
