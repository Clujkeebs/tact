import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", async () => {
  const react = await import("react");
  return {
    default: ({
      href,
      children,
      ...rest
    }: {
      href: string;
      children?: React.ReactNode;
    }) => react.createElement("a", { href, ...rest }, children),
  };
});

vi.mock("next/navigation", () => ({
  usePathname: () => "/docs",
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

import { FIRST_PROMPT, FIRST_TASK_PLACEHOLDER, LEAN_TOOLS, buildActivationSnippets } from "../src/lib/activation";
import { formatDate, formatDateTime, formatShortDate, formatTime, formatUsd } from "../src/lib/format";
import { AgentFirstPrompt } from "../src/components/agent-first-prompt";
import { InstallTabs } from "../src/components/install-tabs";
import { LoginForm } from "../src/components/login-form";
import { NAV_GROUPS, NAV_LINKS, SiteNav } from "../src/components/site-nav";

const SNIPPETS = buildActivationSnippets({ baseUrl: "http://localhost:3001", apiKey: null });

describe("locale-safe formatters", () => {
  it("formats dates and times deterministically in UTC", () => {
    expect(formatDate("2026-12-03T10:00:00Z")).toBe("Dec 3, 2026");
    expect(formatShortDate("2026-12-03")).toBe("Dec 3");
    expect(formatDateTime("2026-12-03T10:00:00Z")).toBe("Dec 3, 10:00 AM");
    expect(formatTime("2026-12-03T10:00:00Z")).toBe("10:00:00 AM");
  });

  it("returns unparseable input unchanged instead of Invalid Date", () => {
    expect(formatDate("not-a-date")).toBe("not-a-date");
    expect(formatDateTime("")).toBe("");
    // A Date instance has no original text to return, so it renders empty.
    expect(formatDate(new Date("not-a-date"))).toBe("");
  });

  it("formats USD without depending on the visitor locale", () => {
    expect(formatUsd(0)).toBe("$0");
    expect(formatUsd(9)).toBe("$9");
    expect(formatUsd(29)).toBe("$29");
  });
});

describe("sign-in form", () => {
  it("asks someone sent by an app only for an email, since the email tells new from returning", () => {
    const html = renderToStaticMarkup(
      React.createElement(LoginForm, { mode: "password", fromApp: true, next: "/oauth/authorize?client_id=x", supportEmail: "support@example.com" }),
    );
    expect(html).not.toContain('type="radio"');
    expect(html).toContain('type="email"');
    expect(html).toMatch(/<button type="submit"[^>]*>Continue<\/button>/);
  });

  it("distinguishes password registration and returning visitors before requesting a password", () => {
    for (const signup of [true, false]) {
      const html = renderToStaticMarkup(React.createElement(LoginForm, { mode: "password", signup, next: "/dashboard", supportEmail: "support@example.com" }));
      expect(html).toContain("Create account");
      expect(html).toContain("Sign in");
      expect(html).toContain(signup ? 'checked=""/>Create account' : 'checked=""/>Sign in');
      expect(html).not.toContain('type="password"');
    }
  });

  it("gives both fields a name, autofill hint and no autocorrect on the email", () => {
    const html = renderToStaticMarkup(
      React.createElement(LoginForm, { mode: "dev", next: "/dashboard", supportEmail: "support@example.com" }),
    );

    // HTML attribute names are case-insensitive; React emits the camelCase spelling.
    const normalized = html.toLowerCase();
    expect(normalized).toContain('name="email"');
    expect(normalized).toContain('type="email"');
    expect(normalized).toContain('autocomplete="email"');
    expect(normalized).toContain('autocapitalize="none"');
    expect(normalized).toContain('spellcheck="false"');
    expect(html).toContain(">Sign in<");
  });
});

describe("install tabs", () => {
  it("wires every tab to the one panel and keeps a single tab stop", () => {
    const html = renderToStaticMarkup(React.createElement(InstallTabs, { snippets: SNIPPETS }));
    const tabs = Array.from(html.matchAll(/<button[^>]*role="tab"[^>]*>/g)).map((match) => match[0]);
    const panel = html.match(/<div role="tabpanel"[^>]*>/)?.[0] ?? "";

    expect(tabs).toHaveLength(8);
    expect(tabs.filter((tab) => tab.includes('aria-selected="true"'))).toHaveLength(1);
    expect(tabs.filter((tab) => tab.includes('tabindex="-1"'))).toHaveLength(7);

    const panelId = panel.match(/id="([^"]+)"/)?.[1];
    expect(panelId).toBeTruthy();
    for (const tab of tabs) {
      expect(tab).toContain(`aria-controls="${panelId}"`);
    }

    const selectedId = tabs
      .find((tab) => tab.includes('aria-selected="true"'))
      ?.match(/id="([^"]+)"/)?.[1];
    expect(selectedId).toBeTruthy();
    expect(panel).toContain(`aria-labelledby="${selectedId}"`);
  });

  it("opens on the Claude app with a one-click Add to Claude link and no key", () => {
    const html = renderToStaticMarkup(React.createElement(InstallTabs, { snippets: SNIPPETS }));
    const names = Array.from(html.matchAll(/<button[^>]*role="tab"[^>]*>([^<]+)</g)).map((match) => match[1]);
    expect(names).toEqual(["Claude app", "Claude Code", "Codex", "Cursor (Grok Build)", "VS Code", "Freebuff", "Other clients", "curl"]);

    const panel = html.slice(html.indexOf('role="tabpanel"'), html.indexOf("Watching your context?"));
    expect(panel).toContain(">Add to Claude<");
    expect(panel).toContain("https://claude.ai/customize/connectors?modal=add-custom-connector");
    expect(panel).toContain("http://localhost:3001/mcp");
    expect(panel).not.toContain("tct_live");
  });

  it("describes the short tool list from the list itself", () => {
    const html = renderToStaticMarkup(React.createElement(InstallTabs, { snippets: SNIPPETS }));
    expect(html).toContain("http://localhost:3001/mcp?tools=lean");
    expect(html).toContain(`exposes ${LEAN_TOOLS.length} tools instead of the full list`);
    expect(html).toContain(LEAN_TOOLS.filter((name) => name !== "use").join(", "));
  });
});

describe("first prompt", () => {
  it("shows the whole prompt as text and marks the part to replace", () => {
    const html = renderToStaticMarkup(React.createElement(AgentFirstPrompt));
    const text = html
      .replace(/<[^>]+>/g, "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">");
    expect(text).toContain(FIRST_PROMPT);
    const escaped = FIRST_TASK_PLACEHOLDER.replace("<", "&lt;").replace(">", "&gt;");
    expect(html).toContain(`>${escaped}</span>`);
    expect(html).toContain(">Copy prompt<");
  });
});

describe("site navigation", () => {
  it("marks the current page and keeps a collapsed mobile menu in the default header", () => {
    const html = renderToStaticMarkup(React.createElement(SiteNav));

    expect(html).toContain('aria-current="page"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-controls="');
    expect(html).toContain('hidden=""');
    // The bar is grouped: Product, Library and Docs open a list, Pricing is a link.
    // "MCP" is now "For agents", the name of the page it opens.
    for (const label of ["Product", "Library", "Docs", "Pricing", "Blog", "Tools", "For agents", "References", "Sign in"]) {
      expect(html).toContain(`>${label}<`);
    }
  });

  it("still links every page the flat bar had", () => {
    const html = renderToStaticMarkup(React.createElement(SiteNav));

    const flatBar = ["/go", "/redesign", "/docs", "/skills", "/#tools", "/agents", "/prompts", "/references", "/pricing", "/blog"];
    for (const href of flatBar) {
      expect(html, href).toContain(`href="${href}"`);
    }
  });

  it("lists no page that does not exist", () => {
    // The header is on every page, so one dead entry is a click away from everywhere.
    for (const item of [...NAV_GROUPS.flatMap((group) => group.items), ...NAV_LINKS]) {
      const [path, id] = item.href.split("#");
      const file = join(process.cwd(), "src/app", path, "page.tsx");
      expect(existsSync(file), `${item.label}: ${item.href}`).toBe(true);
      if (id) expect(readFileSync(file, "utf8"), item.href).toContain(`id="${id}"`);
    }
  });

  it("gives every page in a list one line on what it is", () => {
    for (const item of [...NAV_GROUPS.flatMap((group) => group.items), ...NAV_LINKS]) {
      expect(item.blurb.trim().length, item.label).toBeGreaterThan(0);
      // No dashes, no trailing full stop: one plain line.
      expect(item.blurb, item.label).not.toMatch(/[\u2013\u2014]|\.$/);
    }
    // Five entries at most in the bar: the groups, the plain links and Sign in.
    expect(NAV_GROUPS.length + NAV_LINKS.length + 1).toBeLessThanOrEqual(5);
  });
});
