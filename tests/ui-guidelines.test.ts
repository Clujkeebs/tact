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

import { formatDate, formatDateTime, formatShortDate, formatTime, formatUsd } from "../src/lib/format";
import { InstallTabs } from "../src/components/install-tabs";
import { LoginForm } from "../src/components/login-form";
import { SiteNav } from "../src/components/site-nav";

const SNIPPETS = {
  claudeCode: "claude mcp add tact http://localhost:3001/api/mcp",
  claudeDesktop: '{"url": "http://localhost:3001/api/mcp"}',
  mcpJson: '{"mcpServers": {"tact": {}}}',
  curl: "curl http://localhost:3001/api/v1/pick_fonts",
};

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

    expect(tabs).toHaveLength(4);
    expect(tabs.filter((tab) => tab.includes('aria-selected="true"'))).toHaveLength(1);
    expect(tabs.filter((tab) => tab.includes('tabindex="-1"'))).toHaveLength(3);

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
});

describe("site navigation", () => {
  it("marks the current page and keeps a collapsed mobile menu in the default header", () => {
    const html = renderToStaticMarkup(React.createElement(SiteNav));

    expect(html).toContain('aria-current="page"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-controls="');
    expect(html).toContain('hidden=""');
    for (const label of ["Docs", "Blog", "Tools", "Pricing", "MCP", "Sign in"]) {
      expect(html).toContain(`>${label}<`);
    }
  });
});
