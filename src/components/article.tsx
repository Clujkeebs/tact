import { CopyButton } from "./copy-button";
import Link from "next/link";
import { DataTable } from "@/components/data-table";
import type { Block, BlogPost, Inline } from "@/content/blog";

function InlineContent({ children }: { children: Inline[] }) {
  return (
    <>
      {children.map((child, index) => {
        if (typeof child === "string") return <span key={index}>{child}</span>;
        if (child.href === "/prompts") return <a key={index} className="link-underline text-ink" href={child.href}>{child.text}</a>;
        if (child.href.startsWith("/")) {
          return (
            <Link key={index} href={child.href} className="link-underline text-ink">
              {child.text}
            </Link>
          );
        }
        return (
          <a
            key={index}
            href={child.href}
            className="link-underline text-ink"
            target="_blank"
            rel="noreferrer noopener"
          >
            {child.text}
          </a>
        );
      })}
    </>
  );
}

export function ArticleBody({ blocks }: { blocks: Block[] }) {
  return (
    <div className="prose-tact">
      {blocks.map((block, index) => {
        switch (block.type) {
          case "h2":
            return <h2 key={index}>{block.text}</h2>;
          case "h3":
            return <h3 key={index}>{block.text}</h3>;
          case "p":
            return (
              <p key={index}>
                <InlineContent>{block.children}</InlineContent>
              </p>
            );
          case "ul":
            return (
              <ul key={index}>
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>
                    <InlineContent>{item}</InlineContent>
                  </li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={index}>
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>
                    <InlineContent>{item}</InlineContent>
                  </li>
                ))}
              </ol>
            );
          case "code":
            return (
              <figure key={index} className="not-prose my-6 overflow-hidden rounded-card border border-line/40">
                {block.title ? (
                  <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-line/40 bg-surface/60 px-4 py-2 text-sm text-muted">
                    <span>{block.title}</span>
                    <CopyButton value={block.code} context={block.title} />
                  </figcaption>
                ) : null}
                <pre tabIndex={0} className="overflow-x-auto bg-background/80 p-4 font-mono text-[12px] leading-relaxed text-ink/85">
                  <code>{block.code}</code>
                </pre>
              </figure>
            );
          case "table":
            return (
              <div key={index} className="not-prose my-6">
                <DataTable caption={block.caption} columns={block.columns} rows={block.rows} align="left" />
              </div>
            );
          case "quote":
            return (
              <blockquote key={index} className="not-prose my-6 border-l-2 border-accent pl-4 text-lg leading-relaxed text-ink">
                {block.text}
              </blockquote>
            );
          case "callout":
            return (
              <aside key={index} className="not-prose my-6 rounded-card border border-accent/30 bg-accent/5 p-4">
                <p className="font-mono text-[10px] uppercase tracking-wide text-accent">{block.title}</p>
                <p className="mt-2 text-sm leading-relaxed text-muted">{block.body}</p>
              </aside>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}

export function PostCard({ post, featured = false, level = 3 }: { post: BlogPost; featured?: boolean; level?: 2 | 3 }) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <article className={`card group flex flex-col p-5 transition hover:border-line/70 ${featured ? "sm:p-7" : ""}`}>
      <div className="meta flex items-center gap-3">
        <span className="text-accent first-letter:uppercase">{post.tag}</span>
        <span>{post.readingMinutes} min read</span>
      </div>
      <Heading className={`mt-3 font-heading tracking-tight ${featured ? "text-2xl sm:text-3xl" : "text-lg"}`}>
        <Link href={`/blog/${post.slug}`} className="transition group-hover:text-accent">
          {post.title}
        </Link>
      </Heading>
      <p className={`mt-2 flex-1 leading-relaxed text-muted ${featured ? "max-w-2xl text-base" : "text-sm"}`}>
        {post.excerpt}
      </p>
      <p className="mt-2">
        <Link
          href={`/blog/${post.slug}`}
          className="inline-flex min-h-10 items-center text-[13px] text-muted link-underline hover:text-ink"
        >
          Read the post
        </Link>
      </p>
    </article>
  );
}
