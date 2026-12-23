import type { Metadata } from "next";
import Link from "next/link";
import { CodeBlock } from "@/components/code-block";
import { DataTable } from "@/components/data-table";
import { FindingPage, Part } from "@/components/finding-page";
import { formatLongDate } from "@/lib/format";
import { HEADING_SIZES as H, HEADINGS, HEADINGS_BY_INDUSTRY, HEADINGS_BY_SIZE } from "@/lib/reference-findings";
import { metadataFor, PAGE_SEO } from "@/lib/seo";

const SEO = PAGE_SEO.referenceHeadings;
export const metadata: Metadata = metadataFor(SEO, { type: "article", publishedTime: SEO.updated });

const px = (value: number) => `${Math.round(value * 10) / 10}px`;
const example = (slug: string) => HEADINGS.find((heading) => heading.slug === slug)!;
const SHRUNK = ["astate", "chicagohistory", "andritz"].map(example);
const GREW = ["esb", "zoo-hannover"].map(example);

export default function HeadingSize() {
  return (
    <FindingPage
      seo={SEO}
      crumb="Heading size, desktop and mobile"
      title="How much smaller should a heading be on mobile?"
      answer={<>On {H.sites} real websites, the median heading is {px(H.desktop.median)} at desktop width and {px(H.phone.median)} on a phone. That is about four fifths of the desktop size. Large headings shrink more: one of 72px or more usually halves.</>}
    >
      <Part title="The spread">
        <DataTable
          caption={`One sampled heading per site, ${H.sites} sites`}
          columns={["", "Desktop, 1300px", "Phone, 390px"]}
          rows={[
            ["Smallest tenth, up to", px(H.desktop.p10), px(H.phone.p10)],
            ["A quarter, up to", px(H.desktop.p25), px(H.phone.p25)],
            ["Median", px(H.desktop.median), px(H.phone.median)],
            ["Three quarters, up to", px(H.desktop.p75), px(H.phone.p75)],
            ["Nine tenths, up to", px(H.desktop.p90), px(H.phone.p90)],
          ]}
        />
        <p>Desktop sizes are spread wide: the middle half runs from {px(H.desktop.p25)} to {px(H.desktop.p75)}. On a phone the same half sits between {px(H.phone.p25)} and {px(H.phone.p75)}. Whatever a site does on a large screen, the phone pulls it into a narrow band.</p>
        <p>{H.smaller} sites make the heading smaller on a phone, {H.same} keep it the same and {H.larger} make it larger.</p>
      </Part>

      <Part title="Bigger headings shrink more">
        <DataTable
          caption="How much of the desktop size is left on a phone"
          columns={["Desktop size", "Sites", "Median on a phone", "Share kept"]}
          rows={HEADINGS_BY_SIZE.map((row) => [
            row.from === 0 ? `Under ${row.to}px` : row.to === Infinity ? `${row.from}px or more` : `${row.from}px to under ${row.to}px`,
            row.sites, px(row.phone), `${Math.round(row.kept * 100)}%`,
          ])}
        />
        <p>So one fixed ratio is the wrong tool. A 28px heading can stay as it is. A 72px one needs to lose about half.</p>
      </Part>

      <Part title="By type of site">
        <DataTable
          caption="Median heading size, for groups of 15 sites or more"
          columns={["Type of site", "Sites", "Desktop", "Phone"]}
          rows={HEADINGS_BY_INDUSTRY.map((row) => [row.industry, row.sites, px(row.desktop), px(row.phone)])}
        />
        <p>The desktop medians differ by up to {px(Math.max(...HEADINGS_BY_INDUSTRY.map((row) => row.desktop)) - Math.min(...HEADINGS_BY_INDUSTRY.map((row) => row.desktop)))}, the phone medians by only {px(Math.max(...HEADINGS_BY_INDUSTRY.map((row) => row.phone)) - Math.min(...HEADINGS_BY_INDUSTRY.map((row) => row.phone)))}. On a phone the different kinds of site look much more alike.</p>
      </Part>

      <Part title="The ones at the edges">
        <p>The steepest drops start from very large type. {SHRUNK.map((heading, index) => (
          <span key={heading.slug}>{index ? (index === SHRUNK.length - 1 ? " and " : ", ") : ""}<Link className="link-underline" href={`/references/${heading.slug}`}>{heading.name}</Link> goes from {px(heading.desktop)} to {px(heading.phone)}</span>
        ))}.</p>
        <p>A few go the other way. {GREW.map((heading, index) => (
          <span key={heading.slug}>{index ? " and " : ""}<Link className="link-underline" href={`/references/${heading.slug}`}>{heading.name}</Link> goes from {px(heading.desktop)} to {px(heading.phone)}</span>
        ))}. That can be a small label that becomes the main heading on a phone, so treat it as a reason to look, not a pattern to copy.</p>
      </Part>

      <Part title="A rule you can paste">
        <p>This gives the median from our table: 32px on a 390px screen and 40px at 1300px, with a smooth change in between. The rem part keeps browser zoom and text size settings working.</p>
        <CodeBlock title="CSS" code={`h1 {\n  font-size: clamp(2rem, 1.786rem + 0.879vw, 2.5rem);\n  line-height: 1.1;\n  text-wrap: balance;\n}`} />
        <p>For a louder page, change the last value and keep the first. Sites that start at 72px or more end at a median of {px(HEADINGS_BY_SIZE.at(-1)!.phone)} on a phone. Then try your longest real heading at 390px. If one word is wider than the screen, the size is too big whatever the table says.</p>
      </Part>

      <Part title="How far to trust this">
        <ul className="list-disc space-y-2 pl-5">
          <li>We took one prominent heading per site. It is often the main one, not always.</li>
          <li>Pages were read in Chromium with scripts off and limited styles, last checked {formatLongDate(H.checked)}. A size set by a script is missed.</li>
          <li>The library leans to schools, museums and public bodies. Shops and software companies are fewer.</li>
          <li>This says what sites do, not what works best. We did not test reading or sales.</li>
        </ul>
        <p>
          Next, see <Link className="link-underline" href={PAGE_SEO.referenceButtons.path}>how big mobile buttons are on real sites</Link>, get a full scale from the <Link className="link-underline" href="/font-pairing-generator">font pairing generator</Link>, or browse <Link className="link-underline" href="/references">every design reference</Link>.
        </p>
      </Part>
    </FindingPage>
  );
}
