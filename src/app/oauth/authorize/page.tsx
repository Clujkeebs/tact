import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteNav } from "@/components/site-nav";
import { getSessionUser } from "@/lib/auth/server";
import { sessionSecret } from "@/lib/env";
import { OAuthError, consentToken, parseAuthorize } from "@/lib/oauth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Connect an app to Tact",
  robots: { index: false, follow: false },
};

function describeTarget(redirectUri: string): string {
  const url = new URL(redirectUri);
  return url.protocol === "https:" || url.protocol === "http:" ? url.host : `the ${url.protocol.replace(":", "")} app on this device`;
}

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
    return (
      <>
        <SiteNav variant="minimal" />
        <main id="main-content" tabIndex={-1} className="container-page flex min-h-[calc(100vh-4rem)] items-center justify-center py-14">
          <div className="card w-full max-w-md p-6 sm:p-8">
            <p className="eyebrow">Connection not started</p>
            <h1 className="mt-3 font-heading text-2xl tracking-tight">This request can&apos;t be approved.</h1>
            <p className="mt-3 text-sm leading-relaxed text-muted">{problem}</p>
            <p className="mt-5 text-sm text-muted">
              Nothing was shared. You can also connect with an API key from your{" "}
              <Link href="/dashboard" className="text-ink link-underline">
                dashboard
              </Link>
              .
            </p>
          </div>
        </main>
      </>
    );
  }

  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/oauth/authorize?${query.toString()}`)}`);

  const { params, client } = parsed;
  const consent = consentToken(user.id, params, sessionSecret());

  return (
    <>
      <SiteNav variant="minimal" />
      <main id="main-content" tabIndex={-1} className="container-page flex min-h-[calc(100vh-4rem)] items-center justify-center py-14">
        <div className="card w-full max-w-md p-6 sm:p-8">
          <p className="eyebrow">Connect an app</p>
          <h1 className="mt-3 font-heading text-2xl tracking-tight">
            Let <span className="italic">{client.name}</span> use Tact as you?
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Signed in as <span className="text-ink">{user.email}</span>. After you approve, you return to{" "}
            <span className="break-all text-ink">{describeTarget(params.redirect_uri)}</span>.
          </p>

          <ul className="mt-6 space-y-3 border-y border-line/40 py-5 text-sm leading-relaxed text-muted">
            <li>
              <span className="text-ink">It can</span> call Tact&apos;s tools on your plan: missions, memory, checkpoints,
              design specs and audits. Calls count against your monthly limit.
            </li>
            <li>
              <span className="text-ink">It can</span> read and add to what Tact remembers about you, and your saved
              checkpoints and Studio projects.
            </li>
            <li>
              <span className="text-ink">It can&apos;t</span> see your password, your API keys or your billing details, or
              change your plan.
            </li>
          </ul>

          <form method="post" action="/api/oauth/authorize" className="mt-6 flex flex-col gap-3 sm:flex-row-reverse">
            <input type="hidden" name="client_id" value={params.client_id} />
            <input type="hidden" name="redirect_uri" value={params.redirect_uri} />
            <input type="hidden" name="code_challenge" value={params.code_challenge} />
            {params.state !== null ? <input type="hidden" name="state" value={params.state} /> : null}
            {params.resource !== null ? <input type="hidden" name="resource" value={params.resource} /> : null}
            <input type="hidden" name="consent" value={consent} />
            <button type="submit" name="decision" value="allow" className="btn-primary flex-1 justify-center">
              Allow access
            </button>
            <button type="submit" name="decision" value="deny" className="btn-ghost flex-1 justify-center">
              Cancel
            </button>
          </form>

          <p className="mt-5 text-[11px] leading-relaxed text-muted">
            You can disconnect this app at any time from your{" "}
            <Link href="/dashboard" className="text-ink link-underline">
              dashboard
            </Link>
            . Only approve apps you started connecting yourself.
          </p>
        </div>
      </main>
    </>
  );
}
