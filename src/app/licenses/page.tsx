import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/page-hero";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { breadcrumbs, metadataFor, PAGE_SEO } from "@/lib/seo";

export const metadata: Metadata = metadataFor(PAGE_SEO.licenses);
const repo = "https://github.com/Clujkeebs/tact/blob/main";
const fonts = [["Inter Tight", "inter-tight"], ["JetBrains Mono", "jetbrains-mono"], ["Newsreader", "newsreader"]];

export default function LicensesPage() {
  return (
    <>
      <SiteNav />
      <main id="main-content" tabIndex={-1}>
        <PageHero crumbs={breadcrumbs([{ name: "Licenses", path: "/licenses" }])}
          title="Open source licenses and third-party notices">
          <p>Tact itself uses the <a className="link-underline" href={`${repo}/LICENSE.md`}>Functional Source License 1.1
            with an Apache 2.0 future license</a>. The components below have their own terms.</p>
        </PageHero>
        <div className="container-page py-12">
          <div className="prose-tact max-w-3xl">
            <h2>Packages and imported skills</h2>
            <p><a className="link-underline" href="/third-party-notices.txt">Read package versions, license texts and skill credits (plain text)</a>.</p>
            <p>The file covers installed non-development packages from a Linux x64 lockfile install, including server code,
              available Next.js bundled notices and the existing credits for skills condensed into Tact’s format.
              Individual imported skills also identify their source.</p>
            <p>The file includes upstream notices for boolbase and tr46 and a separate Unicode data notice.
              The client-only package declares MIT but supplies no copyright line. Its attribution remains unconfirmed.
              Check native library terms and source obligations separately before distributing binaries.
              Read the <a className="link-underline" href={`${repo}/docs/distribution-review.md`}>build and asset review</a>
              {" "}for scope and open questions.</p>
            <h2>Fonts</h2>
            <p>Each of the three site font families includes its copyright and SIL Open Font License 1.1.</p>
            <ul>{fonts.map(([name, id]) => (
              <li key={id}><a className="link-underline" href={`/fonts/licenses/${id}-OFL.txt`}>{name}</a></li>
            ))}</ul>
            <p>The logo and creative tools also use subsets of 63 font families converted to drawing paths.
              Read the <a className="link-underline" href="/glyph-notices.txt">glyph sources, credits and licenses</a>.</p>
            <h2>Optional animation tools</h2>
            <p>The <Link className="link-underline" href="/skills?category=motion">motion guide</Link> uses CSS.
              Its library suggestions are external references. No rights to third-party components or animation assets
              come with a suggestion. See the <a className="link-underline" href={`${repo}/docs/motion-review.md`}>source review</a>
              {" "}for restrictions and unresolved links.</p>
            <p>See the <Link className="link-underline" href="/terms">terms of service</Link> for output use
              and the <Link className="link-underline" href="/privacy">privacy policy</Link> for data controls.</p>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
