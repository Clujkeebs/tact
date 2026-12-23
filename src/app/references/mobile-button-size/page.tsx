import type { Metadata } from "next";
import Link from "next/link";
import { CodeBlock } from "@/components/code-block";
import { DataTable } from "@/components/data-table";
import { FindingPage, Part } from "@/components/finding-page";
import { formatLongDate } from "@/lib/format";
import { ACTIONS, BUTTONS as B } from "@/lib/reference-findings";
import { metadataFor, PAGE_SEO } from "@/lib/seo";

const SEO = PAGE_SEO.referenceButtons;
export const metadata: Metadata = metadataFor(SEO, { type: "article", publishedTime: SEO.updated });

const EXAMPLES = ["protolabs", "gymshark", "sendcutsend", "danielnyc", "mcalistersdeli", "stanley1913", "hotelbethlehem"];

export default function MobileButtonSize() {
  const examples = EXAMPLES.flatMap((slug) => ACTIONS.filter((action) => action.slug === slug).slice(0, 1));
  return (
    <FindingPage
      seo={SEO}
      crumb="Mobile button size"
      title="How big are mobile buttons on real websites?"
      answer={<>We measured {B.actions} main buttons and links on {B.sites} real websites. On a phone the median is {B.medianHeight.phone}px tall and {B.medianWidth.phone}px wide. {B.under44.phone} of the {B.actions} are under 44px tall, so copying what other sites do is not a safe rule. Use 44px or more for the main action.</>}
    >
      <Part title="What we measured">
        <DataTable
          caption={`${B.actions} actions on ${B.sites} sites, in CSS pixels`}
          columns={["", "Desktop, 1300px", "Phone, 390px"]}
          rows={[
            ["Median height", `${B.medianHeight.desktop}px`, `${B.medianHeight.phone}px`],
            ["Median width", `${B.medianWidth.desktop}px`, `${B.medianWidth.phone}px`],
            ["Under 44px tall", `${B.under44.desktop} of ${B.actions}`, `${B.under44.phone} of ${B.actions}`],
            ["Under 24px tall", `${B.under24.desktop} of ${B.actions}`, `${B.under24.phone} of ${B.actions}`],
            ["Starts on the first screen", `${B.firstScreen.desktop} of ${B.actions}`, `${B.firstScreen.phone} of ${B.actions}`],
          ]}
        />
        <p>{B.same} of the {B.actions} have the same height at both widths. {B.taller} get taller on a phone and {B.shorter} get shorter. Only {B.wide} are 300px wide or more on the phone, so the full-width mobile button is less common here than its reputation.</p>
      </Part>

      <Part title="What the rules ask for">
        <p>
          WCAG 2.2 has two target size rules. The <a className="link-underline" href="https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html" rel="noreferrer">minimum, at level AA</a>, is 24 by 24 CSS pixels, with exceptions such as links inside a sentence and small targets with enough space around them. The <a className="link-underline" href="https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html" rel="noreferrer">enhanced rule, at level AAA</a>, is 44 by 44.
        </p>
        <p>A box under 24px in this table is not a proven failure. Several are text links, and we did not check the space around them. It is a reason to look.</p>
      </Part>

      <Part title="Seven of the sites">
        <DataTable
          caption="Width by height, in CSS pixels"
          columns={["Site and action", "Desktop", "Phone"]}
          rows={examples.map((action) => [`${action.name}: ${action.label.toLowerCase()}`, `${action.desktop[2]} × ${action.desktop[3]}`, `${action.phone[2]} × ${action.phone[3]}`])}
        />
        <p>Look at the notes and measurements for {examples.map((action, index) => (
          <span key={action.slug}>{index ? (index === examples.length - 1 ? " or " : ", ") : ""}<Link className="link-underline" href={`/references/${action.slug}`}>{action.name}</Link></span>
        ))}.</p>
      </Part>

      <Part title="A rule you can paste">
        <p>This sets a floor and lets the label grow the button. It uses min-height, so text that wraps or is zoomed is not cut off.</p>
        <CodeBlock title="CSS" code={`.button {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  min-height: 44px;\n  min-width: 44px;\n  padding: 0.625rem 1.25rem;\n}`} />
        <p>To check your own page, open it at phone width, paste this in the browser console and read the list. It prints every visible link and button under 44px in either direction.</p>
        <CodeBlock title="Browser console" code={`[...document.querySelectorAll("a, button, [role=button], input[type=submit]")]\n  .map((el) => ({ el, box: el.getBoundingClientRect() }))\n  .filter(({ box }) => box.width && box.height && (box.width < 44 || box.height < 44))\n  .forEach(({ el, box }) => console.log(Math.round(box.width) + " x " + Math.round(box.height), el));`} />
      </Part>

      <Part title="How far to trust this">
        <ul className="list-disc space-y-2 pl-5">
          <li>We picked the sites and the actions by hand: shops, restaurants, ticket sellers and quote forms. It is not a random sample of the web.</li>
          <li>Pages were measured in Chromium at 1300 and 390 CSS pixels with scripts off and limited styles, last checked {formatLongDate(B.checked)}. A script or a blocked style can change the size you see.</li>
          <li>The numbers are the boxes, not whether the buttons work or sell.</li>
        </ul>
        <p>
          For type, see <Link className="link-underline" href={PAGE_SEO.referenceHeadings.path}>heading sizes on desktop and mobile</Link>. To have a whole page graded, use the <Link className="link-underline" href="/landing-page-audit">landing page audit</Link>, or browse <Link className="link-underline" href="/references">every design reference</Link>.
        </p>
      </Part>
    </FindingPage>
  );
}
