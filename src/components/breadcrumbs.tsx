import Link from "next/link";
import type { Crumb } from "@/lib/seo";

/** Visible breadcrumbs. The JSON-LD twin lives beside it on each page. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-[13px] leading-snug text-muted">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={item.path} className="flex items-center gap-2">
              {last ? (
                <span aria-current="page" className="text-ink">
                  {item.name}
                </span>
              ) : (
                <Link href={item.path} className="-mx-1 -my-3 px-1 py-3 underline decoration-line/70 underline-offset-4 transition hover:text-ink hover:decoration-accent">
                  {item.name}
                </Link>
              )}
              {last ? null : (
                <span aria-hidden="true" className="text-line">
                  /
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
