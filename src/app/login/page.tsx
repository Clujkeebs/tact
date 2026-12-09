import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { safeNextPath } from "@/lib/auth/next-path";
import { getSessionUser } from "@/lib/auth/server";
import { authMode } from "@/lib/env";
import { metadataFor, PAGE_SEO } from "@/lib/seo";
import { supportEmail } from "@/lib/support";
import { AUDIT_RULE_COUNT } from "@/lib/tools/audit-page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = metadataFor(PAGE_SEO.login);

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
      <main id="main-content" tabIndex={-1} className="container-page grid min-h-[calc(100vh-4rem)] gap-12 py-14 lg:grid-cols-2 lg:items-center">
        <div className="max-w-lg">
          <p className="eyebrow">Get an API key</p>
          <h1 className="mt-3 font-heading text-4xl tracking-tight sm:text-5xl">
            One key. Every design decision your agent stops guessing at.
          </h1>
          <p className="mt-5 text-muted">
            Free accounts get 50 calls a month, every tool, and both MCP and REST. No card, no sales call.
          </p>

          <ul className="mt-8 space-y-3 text-sm text-muted">
            <li className="flex gap-3">
              <span className="text-accent" aria-hidden="true">
                ✓
              </span>
              Google Fonts pairings with a complete type scale
            </li>
            <li className="flex gap-3">
              <span className="text-accent" aria-hidden="true">
                ✓
              </span>
              WCAG 2.2 contrast checked on every palette
            </li>
            <li className="flex gap-3">
              <span className="text-accent" aria-hidden="true">
                ✓
              </span>
              {AUDIT_RULE_COUNT} CRO checks, prioritized by impact over effort
            </li>
          </ul>

          <p className="mt-8 text-xs leading-relaxed text-muted">
            Already have a key but lost it? Sign in with the same email and rotate it from the dashboard — the old key
            is revoked immediately.
          </p>
        </div>

        <div className="w-full max-w-md justify-self-start lg:justify-self-end">
          <div className="card p-6 sm:p-8">
            <h2 className="font-heading text-xl tracking-tight">Sign in</h2>
            <p className="mt-1 text-sm text-muted">
              {mode === "supabase"
                ? "We email a one-time code. No password."
                : mode === "access"
                  ? "Private preview: enter your email and the access code."
                  : mode === "password"
                    ? "Sign in, or create a free account with your email and a password."
                  : mode === "dev"
                    ? "Local development: email only, no verification."
                    : "Configure Supabase to enable sign-in."}
            </p>
            <div className="mt-6">
              <LoginForm mode={mode} next={next} supportEmail={supportEmail()} />
            </div>
            <p className="mt-6 border-t border-line/30 pt-4 text-[11px] leading-relaxed text-muted">
              By continuing you agree to use the API within the plan limits. Limits are enforced per account and
              returned inside tool responses so agents can explain them. See{" "}
              <Link href="/docs#limits" className="text-ink link-underline">
                limits
              </Link>
              .
            </p>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
