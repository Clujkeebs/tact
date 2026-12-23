import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { CodeBlock } from "@/components/code-block";
import { DataTable } from "@/components/data-table";
import { Part } from "@/components/finding-page";
import { JsonLd } from "@/components/json-ld";
import { RulesChecker } from "@/components/rules-checker";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { COST } from "@/lib/rules-checker";
import { absoluteUrl, breadcrumbSchema, breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";

const SEO = PAGE_SEO.claudeMdChecker;
const TRAIL = [{ name: "CLAUDE.md checker", path: SEO.path }];

export const metadata: Metadata = metadataFor(SEO);

const CHECKS: [string, string, keyof typeof COST][] = [
  ["Secrets", "Keys, tokens and passwords in the text. Blanked in the cleaned file and never shown back to you.", "secret"],
  ["Length", "Over 200 lines for CLAUDE.md or AGENTS.md, over 500 for a Cursor rule, or past the 32 KiB that Codex reads.", "too-long"],
  ["Conflicts", "Two package managers, tabs and spaces, or one line that says always and another that says never.", "conflict"],
  ["Cursor frontmatter", "A rule with nothing that says when it applies, or a file pattern that is ignored.", "frontmatter"],
  ["AGENTS.md not loaded", "A CLAUDE.md that talks about AGENTS.md but does not import it.", "no-import"],
  ["Stale commands", "Scripts that are not in your package.json. Only checked if you paste one.", "stale-command"],
  ["Vague rules", "Lines such as \"write clean code\" that nobody could check.", "vague"],
  ["Repeats", "The same rule written twice.", "duplicate"],
];

const LINK = "link-underline";

export default function ClaudeMdCheckerPage() {
  const page = absoluteUrl(SEO.path);
  const badge = `[![Checked with Tact](${absoluteUrl("/badges/checked-with-tact.svg")})](${page})`;
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1} className="container-page pb-16 pt-4 lg:pt-10">
        <Breadcrumbs items={breadcrumbs(TRAIL)} />
        <h1 className="mt-6 max-w-[22ch] font-heading text-4xl tracking-tight sm:text-5xl">Check your CLAUDE.md, AGENTS.md or Cursor rules</h1>
        <p className="mt-5 max-w-[62ch] text-lg leading-relaxed">Paste the file and get a grade, the lines to fix and a cleaned copy. It runs in your browser with no account, and the file never leaves this tab.</p>
        <div className="mt-8 max-w-3xl"><RulesChecker page={page} /></div>

        <div className="mt-16 max-w-3xl space-y-12">
          <Part title="What it checks">
            <DataTable
              caption="Each check and the points it takes off"
              columns={["Check", "First one", "Most it can cost"]}
              rows={CHECKS.map(([name, , id]) => [name, `-${COST[id][0]}`, `-${COST[id][2]}`])}
            />
            <dl className="space-y-3 text-sm">
              {CHECKS.map(([name, about]) => (
                <div key={name}>
                  <dt className="font-medium">{name}</dt>
                  <dd className="text-muted">{about}</dd>
                </div>
              ))}
            </dl>
          </Part>

          <Part title="Where the limits come from">
            <ul className="list-disc space-y-2 pl-5">
              <li>200 lines is the target in the <a className={LINK} href="https://code.claude.com/docs/en/memory">Claude Code memory docs</a>. Longer files use more context and are followed less well, according to the same page.</li>
              <li>32 KiB is the default limit for all project instructions together in the <a className={LINK} href="https://learn.chatgpt.com/docs/agent-configuration/agents-md">Codex AGENTS.md docs</a>.</li>
              <li>500 lines for one rule is the advice in the <a className={LINK} href="https://docs.grok.com/build/agents-window/rules">Cursor rules docs</a>.</li>
            </ul>
            <p>The points are ours. They rank problems in the text. We have not measured how a higher score changes what an agent does.</p>
          </Part>

          <Part title="What it cannot tell you">
            <ul className="list-disc space-y-2 pl-5">
              <li>Whether a rule is right. A wrong rule that is short and specific scores well.</li>
              <li>Whether your agent loaded the file. Use the <Link className={LINK} href="/blog/claude-code-ignores-claude-md">two minute check for a CLAUDE.md that seems ignored</Link>.</li>
              <li>Every conflict or secret. It finds the common shapes, so read the file yourself too.</li>
            </ul>
            <p>To keep one set of rules for several tools, see <Link className={LINK} href="/blog/share-claude-md-agents-md-cursor-rules">which agent loads which file</Link>.</p>
          </Part>

          <Part title="A badge, if you want one">
            <p>Put it in a README to tell people the rules file was checked. It is optional and nothing here depends on it. The image is a plain SVG with no script, and you can keep a copy in your own repository.</p>
            <p><Image src="/badges/checked-with-tact.svg" alt="Checked with Tact badge" width={136} height={20} unoptimized /></p>
            <CodeBlock title="Markdown for a README" code={badge} />
          </Part>
        </div>
      </main>
      <SiteFooter />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: SEO.title,
          description: SEO.description,
          url: page,
          applicationCategory: "DeveloperApplication",
          operatingSystem: "Any, in a web browser",
          isAccessibleForFree: true,
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        }}
      />
      <JsonLd data={breadcrumbSchema(TRAIL)} />
    </>
  );
}
