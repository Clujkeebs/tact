# Search Console: what the owner does, in order

Nobody can promise impressions, rankings or a date. Google says a request to index a page "does not guarantee that the page will appear in the Google Index", and that crawling takes from a few days to a few weeks. What follows makes the site easy to find and tells you early if something is wrong.

These steps need the owner's Google account and the domain's DNS settings. An agent cannot do them for you. Do them after this change is live on www.tactmcp.com.

## 1. Check the deploy first (2 minutes)

- https://www.tactmcp.com/sitemap.xml lists four files: `sitemap-pages.xml`, `sitemap-guides.xml`, `sitemap-blog.xml` and `sitemap-references.xml`.
- https://www.tactmcp.com/claude-md-checker opens.
- https://tactmcp.com/ sends you to https://www.tactmcp.com/. It did on 2026-12-23.

If the sitemap still shows one long list of about 1,078 addresses, the change is not live yet. Stop here.

## 2. Verify the domain

1. Open https://search.google.com/search-console and choose Add property.
2. Choose **Domain**, not URL prefix, and enter `tactmcp.com`. A Domain property covers www, the bare domain, http and https together.
3. Choose **TXT** as the record type and copy the text Google shows. It starts with `google-site-verification=`.
4. Sign in where the domain's DNS is managed. Add a TXT record. Leave the name empty or enter `@`, whichever that provider asks for. Paste the text as the value. Leave other TXT records alone, because email often depends on them.
5. Go back to Search Console and press **Verify**. If it fails, wait a day and press it again. Google says a record can take two or three days to show.
6. Keep the record for good. If it is removed, access to the property runs out.

## 3. Submit the sitemap

1. In Search Console open **Sitemaps**.
2. Enter `https://www.tactmcp.com/sitemap.xml` and press Submit. Submit only this one. It points to the other four.
3. The status should turn to Success. "Couldn't fetch" in the first hours often clears by itself. If it is still there after two days, open the sitemap address in a private browser window and check that it loads.

The sitemap now lists 68 pages. It used to list 1,078. About 1,020 single design reference pages were taken out and marked noindex, because most repeat a template with little of our own in it. They still open for people. A thousand near-identical pages is a poor first impression to give a search engine.

## 4. Ask for the first ten pages, in this order

Paste each address into the box at the top of Search Console, wait for the result, then press **Request indexing**. There is a daily limit that Google does not publish. If you reach it, carry on the next day. Asking twice for the same page does not make it faster.

1. https://www.tactmcp.com/
2. https://www.tactmcp.com/claude-md-checker
3. https://www.tactmcp.com/benchmark
4. https://www.tactmcp.com/blog/claude-code-auto-memory-benchmark
5. https://www.tactmcp.com/blog/claude-code-ignores-claude-md
6. https://www.tactmcp.com/blog/claude-code-prompt-is-too-long
7. https://www.tactmcp.com/blog/share-claude-md-agents-md-cursor-rules
8. https://www.tactmcp.com/blog/mcp-server-token-cost
9. https://www.tactmcp.com/blog/codex-memory
10. https://www.tactmcp.com/blog/share-memory-between-claude-code-codex-cursor

The home page is first because it links to the rest. The checker is second because it is the page other people have a reason to link to. The others answer one question each. Leave the remaining pages to the sitemap.

Bing Webmaster Tools can import a verified site from Search Console. Do that once, after step 3.

## 5. What to look at, and when

Write the numbers down each time. A trend tells you more than any one day. Performance figures run a day or two behind.

| When | Look at | Fine | Act if |
| --- | --- | --- | --- |
| Week 1 | Sitemaps, and URL Inspection for the ten pages | Sitemap says Success. Some pages say "Discovered" or "Crawled, currently not indexed". Impressions near zero | The sitemap cannot be fetched, or a page says it is blocked by robots.txt or noindex and is on the list above |
| Week 2 | Indexing, Pages, filtered by each sitemap file | The home page is indexed and a few guides are. The count under noindex grows, because the reference pages are leaving. That is the plan | The home page is not indexed, or Google chose a different canonical address than ours |
| Week 4 | Performance, Queries and Pages, last 28 days | The first queries that do not contain "tact". Average position may be poor | A page is indexed and has no impressions at all. Compare its title with how people phrase the question |
| Week 8 | Performance, last 28 days against the 28 before | A few pages bring most impressions | See below |

At week 8, sort pages into three groups:

- **Impressions, few clicks, average position 1 to 10.** Rewrite the title and description to say what the reader gets. Change one page at a time and wait two weeks.
- **Impressions, average position 11 to 30.** The page is close. Add the missing answer, new evidence, or a link from a stronger page.
- **Nothing.** Do not write ten more like it. Check that it is indexed, then merge it into a better page or leave it.

Pages about error messages and settings go out of date when the tools change. Read them again at week 8 against the sources they link to.

Links from other sites matter and cannot be faked. The checker, its badge and the benchmark are the pages worth showing people. Do not buy links or post the same text in many places.

## 6. Give an agent read-only data

Pick one. Neither needs a password in a chat.

**Without any access (start here).** In Performance choose the last 28 days, press Export, and save the CSV. Do the same in Indexing, Pages. Give both files to your agent and ask: "Which pages have impressions and a low click rate, which sit at position 11 to 30, and which important pages are not indexed? Name the page and the query for each."

**With a connector.**

1. Use a second Google account made for this.
2. In Search Console open Settings, Users and permissions, Add user. Enter that account and choose **Restricted**. A restricted user can see most reports and cannot add users, submit sitemaps or remove pages.
3. Sign in to the connector with the second account, never with the owner's.
4. On Google's consent screen it should ask only to view Search Console data. That permission is `https://www.googleapis.com/auth/webmasters.readonly`. If it asks to manage the data (`https://www.googleapis.com/auth/webmasters`), use the CSV route instead.
5. To stop it, remove the user in the same place.

Queries can hold things people typed about themselves, so share the export only with tools you would trust with a customer list.

## Undo

- To let one reference page back in, it has to pass the whole rule in `src/lib/reference-index.ts`: Tact looked at the site itself, there is a screenshot or measured actions, it carries 250 words of our own, and it is in `EDITED` with the date. The page and the sitemap both read that rule.
- To take a page out of the sitemap: remove its key from `SITEMAP_PAGE_KEYS` in `src/lib/seo.ts`.

## Sources

- [Verify your site](https://support.google.com/webmasters/answer/9008080)
- [Sitemaps report](https://support.google.com/webmasters/answer/7451001)
- [URL Inspection and indexing requests](https://support.google.com/webmasters/answer/9012289)
- [Ask Google to recrawl](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl)
- [Page indexing report](https://support.google.com/webmasters/answer/7440203)
- [Users and permissions](https://support.google.com/webmasters/answer/7687615)
- [API scopes](https://developers.google.com/webmaster-tools/v1/how-tos/authorizing)
