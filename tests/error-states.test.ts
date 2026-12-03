import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The error pages are client components; render them without the Next router.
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

import ErrorPage from "../src/app/error";
import GlobalError from "../src/app/global-error";

function failure() {
  return Object.assign(new Error("internal detail that must not reach the page"), {
    digest: "digest-123",
  });
}

describe("500 states", () => {
  it("renders the segment 500 without leaking the error message", () => {
    const html = renderToStaticMarkup(
      React.createElement(ErrorPage, { error: failure(), reset: () => {} }),
    );

    expect(html).toContain(">500<");
    expect(html).toContain("That one is on us.");
    expect(html).toContain("Digest digest-123");
    expect(html).toContain("Try again");
    expect(html).not.toContain("internal detail");
    expect(html).toContain('href="/docs"');
  });

  it("renders the root fallback as a complete noindex document", () => {
    const html = renderToStaticMarkup(
      React.createElement(GlobalError, { error: failure(), reset: () => {} }),
    );

    expect(html).toContain("<html");
    expect(html).toContain('content="noindex"');
    expect(html).toContain(">500<");
    expect(html).toContain("That one is on us.");
    expect(html).toContain("Try again");
    expect(html).not.toContain("internal detail");
  });
});
