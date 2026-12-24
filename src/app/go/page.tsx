import type { Metadata } from "next";
import { goClient } from "@/lib/install-client";
import { GoConnect } from "@/components/go-connect";
import { getSessionUser } from "@/lib/auth/server";
import { GoComposer } from "@/components/go-composer";
import { MissionDemo } from "@/components/mission-demo";
import mission from "@/data/demo-mission.generated.json";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { claudeConnectorLink } from "@/lib/activation";
import { appUrl } from "@/lib/env";
import { breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";

export const metadata: Metadata = metadataFor(PAGE_SEO.go);

const trail = [{ name: "Say a goal", path: "/go" }];

export default async function GoPage({ searchParams }: { searchParams: Promise<{ client?: string | string[]; tools?: string | string[] }> }) {
  const signedIn = !!(await getSessionUser());
  const { client, tools } = await searchParams;
  const baseUrl = new URL(appUrl()).origin;
  const connect = claudeConnectorLink(`${baseUrl}/mcp`);
  // The demo's mission has one step per ask of its sample message.
  const asks = mission.steps.filter((step) => "job" in step).length;
  return (
    <>
      <SiteNav signedIn={signedIn} />
      <main id="main-content" tabIndex={-1}>
        <section className="container-page py-12 lg:py-16">
          <div className="mb-8"><Breadcrumbs items={breadcrumbs(trail)} /></div>
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-start">
            <div className="min-w-0">
              <h1 className="font-heading text-4xl tracking-tight sm:text-5xl">Connect your app and try one task.</h1>
              <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">
                Choose your client, run the task in a new chat, then check whether Tact received the call. A preview here runs no agent.
              </p>
              <GoConnect baseUrl={baseUrl} signedIn={signedIn} initial={goClient(client)} leanClaudeCode={client === "claude-code" && tools === "lean"} />
              <div className="mt-6">
                <GoComposer />
              </div>
              <div className="mt-8 rounded-md border border-line/60 p-4 text-sm leading-relaxed text-muted">
                <p className="font-medium text-ink">Lines it does not cross</p>
                <p className="mt-2">
                  It never asks for a seed phrase or private key, trades only inside the limits you set and paper-trades first,
                  posts only from your own accounts after you approve the batch, and uses websites the way their terms allow.
                </p>
              </div>
            </div>
            <div className="min-w-0">
              <h2 className="font-heading text-2xl tracking-tight">It will not let your agent say done</h2>
              <p className="mt-2 max-w-xl leading-relaxed text-muted">
                One message with {asks} asks became a mission. Play the agent and try to finish without proof.
              </p>
              <MissionDemo className="mt-5" />
            </div>
          </div>
        </section>
        <section id="duet" className="container-page border-t border-line/60 py-12 lg:py-16">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <h2 className="font-heading text-3xl tracking-tight">Keep it running all day in Claude Duet</h2>
              <p className="mt-4 max-w-md leading-relaxed text-muted">
                Claude Duet works from its own computer in the cloud and keeps going after you close the app. It uses the connectors and
                skills on your Claude account, so Tact comes with it. Tact tells it what matters most each time it checks in.
              </p>
            </div>
            <ol className="space-y-5">
              <li className="flex gap-4">
                <span className="font-heading text-lg text-accent" aria-hidden="true">1</span>
                <div>
                  <p className="font-medium">Add Tact to your Claude account</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted">
                    <a href={connect} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-ink">
                      Add the Tact connector
                    </a>{" "}
                    and sign in. Duet, chats and Claude Code all use it.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="font-heading text-lg text-accent" aria-hidden="true">2</span>
                <div>
                  <p className="font-medium">Add the Tact skill</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted">
                    <a href="/tact-skill.zip" download className="underline underline-offset-4 hover:text-ink">
                      Download tact-skill.zip
                    </a>{" "}
                    and upload it in Claude&rsquo;s skills settings. Every chat then knows that &ldquo;Tact&rdquo; means this connector.
                  </p>
                </div>
              </li>
              <li className="flex gap-4">
                <span className="font-heading text-lg text-accent" aria-hidden="true">3</span>
                <div>
                  <p className="font-medium">Give Duet one standing task</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted">
                    Tell Duet: &ldquo;Every few hours, run: Tact, check in.&rdquo; Each check-in gets your open goals, failed or stuck work and
                    saved jobs, most important first, and works them in order. Duet still asks you before it pays, sends money or messages people.
                  </p>
                </div>
              </li>
            </ol>
          </div>
        </section>
      </main>
      <SiteFooter />
      <JsonLd data={breadcrumbSchema(trail)} />
    </>
  );
}
