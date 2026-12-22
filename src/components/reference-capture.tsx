import Image from "next/image";
import type { Reference } from "@/lib/design-references";
import { captureFor } from "@/lib/reference-captures";

export function ReferenceCapture({ site, detail = false }: { site: Reference; detail?: boolean }) {
  const shot = captureFor(site);
  if (!shot) return null;
  return <figure className={detail ? "mb-6" : "border-b border-line"}>
    <div className={detail ? "grid items-start gap-3 sm:grid-cols-[3fr_1fr]" : ""}>
      <a href={detail ? shot.desktop : site.source} target="_blank" rel="noopener noreferrer" className="block focus-visible:outline-offset-[-3px]">
        <Image unoptimized loading="eager" src={shot.desktop} width={1300} height={900}
          className="h-auto w-full" alt={site.name + (detail ? " desktop screenshot, open full size" : " desktop screenshot, visit original")} />
      </a>
      {detail && <a href={shot.phone} target="_blank" rel="noopener noreferrer">
        <Image unoptimized src={shot.phone} width={390} height={844} className="mx-auto h-auto w-full max-w-64"
          alt={site.name + " phone screenshot, open full size"} />
      </a>}
    </div>
    <figcaption className="px-5 py-3 text-xs leading-relaxed text-muted">
      Screenshot{detail && "s"} · {site.checked} · 1300 × 900{detail && " and 390 × 844"}<br />
      {shot.author} · {shot.license !== "owner" ? <a className="link-underline" href={"https://creativecommons.org/licenses/by/" + shot.license + "/"}>CC BY {shot.license}</a> : "Owner permission"}
      {detail && shot.license !== "owner" && <> · <a className="link-underline" href={shot.proof ?? site.source}>Source terms</a></>}
      {detail && site.slug === "comments" && <p>Examples based on Lewis Carroll’s Alice in Wonderland, illustrated by John Tenniel.</p>}
      {detail && <p>Unedited Chromium views with scripts off and first-party resources only. Open either image at full size. The live page may differ.</p>}
    </figcaption>
  </figure>;
}
