/** The parts an article is made of. Kept apart from the posts so more than one file can hold posts. */
export type Inline = string | { text: string; href: string };

export type Block =
  | { type: "p"; children: Inline[] }
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "ul"; items: Inline[][] }
  | { type: "ol"; items: Inline[][] }
  | { type: "code"; code: string; title?: string }
  | { type: "table"; caption: string; columns: string[]; rows: string[][] }
  | { type: "quote"; text: string }
  | { type: "callout"; title: string; body: string };

export interface BlogPost {
  slug: string;
  title: string;
  description: string;
  /** ISO date, also used for Article schema and the sitemap. */
  date: string;
  updated?: string;
  tag: string;
  readingMinutes: number;
  excerpt: string;
  blocks: Block[];
  /** Slugs of other posts, rendered as related reading. */
  relatedPosts: string[];
  /** SEO landing-page slugs, rendered as tool links. */
  relatedPages: string[];
}

export const p = (...children: Inline[]): Block => ({ type: "p", children });
export const h2 = (text: string): Block => ({ type: "h2", text });
export const h3 = (text: string): Block => ({ type: "h3", text });
export const ul = (...items: Inline[][]): Block => ({ type: "ul", items });
export const ol = (...items: Inline[][]): Block => ({ type: "ol", items });
export const code = (title: string, text: string): Block => ({ type: "code", title, code: text });
/** The first cell of each row names the row. */
export const table = (caption: string, columns: string[], ...rows: string[][]): Block => ({ type: "table", caption, columns, rows });
export const link = (text: string, href: string): Inline => ({ text, href });
