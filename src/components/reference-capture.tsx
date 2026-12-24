import Image from "next/image";
import type { Reference } from "@/lib/design-references";
import { frameFor } from "@/lib/reference-captures";

export function ReferenceCapture({ site, detail = false }: { site: Reference; detail?: boolean }) {
  const shot = frameFor(site);
  if (!shot) return null;
  if (shot.terms !== undefined) return <figure className="card mb-6 overflow-hidden">
    <div className={shot.compact?"grid grid-cols-[3fr_1fr] items-start gap-2":""}>
    <a href={shot.desktop} target="_blank" rel="noopener noreferrer">
      <Image unoptimized src={shot.desktop} width={shot.width} height={shot.height}
        className="h-auto w-full" alt={site.name+" desktop screenshot, open original file"}/>
    </a>
    {shot.compact && <a href={shot.compact.path} target="_blank" rel="noopener noreferrer">
      <Image unoptimized src={shot.compact.path} width={shot.compact.width} height={shot.compact.height}
        className="h-auto w-full" alt={site.name+" compact window, open original file"}/>
    </a>}
    </div>
    <figcaption className="p-4 text-sm leading-relaxed">
      {shot.author} · {shot.catalog?"Reviewed ":""}{shot.date} · {shot.width} × {shot.height} image pixels · {shot.compact?"Desktop and compact app windows":"Desktop only"}<br/>
      <a className="underline" href={shot.proof}>{shot.catalog?"Official screenshot":"Original file and credit on Wikimedia Commons"}</a>
      {shot.compact && <> · <a className="underline" href={shot.compact.proof}>Compact original ({shot.compact.width} × {shot.compact.height})</a></>} ·{" "}
      <a className="underline" href={shot.terms}>{shot.license}</a> ·{" "}
      <a className="underline" href="/app-screens/NOTICE.txt">Notices</a>
      <p>{shot.catalog?"Original app images. Capture date and device unknown. No phone capture.":"Unmodified image. The viewport and current interface are unverified."}</p>
    </figcaption>
  </figure>;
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
