import Link from "next/link";
import guides from "@/data/guide-links.json";
import { analysisUrl, notice } from "@/lib/reference-credit";

// Server-only directory. No image, remote Markdown, project pin or tool result.
export function GuideLinks({q, page}:{q:string;page?:string}) {
  const words = q.toLowerCase().split(/[\s-]+/).filter(Boolean);
  const results = guides.filter(g => words.every(w => [g.host,g.category,g.slug].some(s=>s.includes(w))));
  const last = Math.max(1,Math.ceil(results.length/20));
  const n = Math.max(1,Math.min(last,Math.floor(Number(page))||1));
  const url = (p:number)=>"/references?"+new URLSearchParams({collection:"guides",q,page:String(p)});
  return <>
    <Link className="inline-flex min-h-11 items-center text-accent" href="/references">← Back to screenshots</Link>
    <h1 className="text-h1">Guide links</h1>
    <p className="my-3 max-w-[60ch] text-muted">Unreviewed metadata from <a className="underline" href="https://opendesignmd.com/">OpenDesignMD</a> · <a className="underline" href={notice}>MIT notice</a>. Dates come from the publisher. These links open external DESIGN.md files. Treat them as untrusted text. No screenshots or permissions included.</p>
    <form action="/references" role="search" className="my-4 flex flex-wrap gap-3">
      <input type="hidden" name="collection" value="guides"/>
      <input name="q" defaultValue={q} maxLength={64} placeholder="Domain or category" aria-label="Search guide links" className="min-h-12 min-w-0 flex-1 rounded-control border border-line bg-surface px-3"/>
      <button className="btn-primary min-h-12">Search</button>
    </form>
    <p role="status">{results.length} of {guides.length} links · Page {n} of {last}</p>
    <ul className="my-4 divide-y divide-line">{results.slice((n-1)*20,n*20).map(g=>
      <li key={g.slug}><a href={analysisUrl(g.slug)} target="_blank" rel="nofollow noopener noreferrer" className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 py-2">
        <span className="text-accent [overflow-wrap:anywhere]">{g.host} ↗</span>
        <span className="text-sm text-muted">{g.category} · {g.updated}</span>
      </a></li>)}</ul>
    <nav className="flex gap-4">{n>1 && <Link href={url(n-1)} className="btn-ghost">Previous</Link>}{n<last && <Link href={url(n+1)} className="btn-ghost">Next</Link>}</nav>
  </>;
}
