import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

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

import { ActivationPanel, READY_FIRST_PROMPT } from "../src/components/activation-panel";
import { DocsAgentTools } from "../src/components/docs-agent-tools";
import { DocsLimits, cacheGroups, cacheLifetime } from "../src/components/docs-limits";
import { DocsLoop, loopFields } from "../src/components/docs-loop";
import { LoginForm } from "../src/components/login-form";
import { PricingCards } from "../src/components/pricing-cards";
import demoRuns from "../src/data/demo-runs.generated.json";
import { SetupInput } from "../src/lib/agent/inventory";
import { RememberInput } from "../src/lib/agent/memory";
import { FinishInput, RUN_OUTCOMES, StartInput } from "../src/lib/agent/run";
import { SaveSkillInput } from "../src/lib/agent/user-skills";
import { formatUsd } from "../src/lib/format";
import { LEAN_TOOL_NAMES, WORKSPACE_TOOL_CATALOGUE, workspaceToolMeta } from "../src/lib/mcp/workspace-catalogue";
import { PLANS, PLAN_ORDER } from "../src/lib/plans";
import { TOOL_LIST } from "../src/lib/tools";

/** The text a reader sees: tags out, entities back to characters. */
function textOf(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

const LOOP_SCHEMAS = {
  start: StartInput,
  finish: FinishInput,
  setup: SetupInput,
  save_skill: SaveSkillInput,
  remember: RememberInput,
} as const;

describe("loop tool inputs", () => {
  it("reads names, required flags and descriptions from the schema the server validates against", () => {
    const fields = loopFields(StartInput);
    const request = fields.find((field) => field.name === "request");
    expect(request).toMatchObject({ required: true, type: "string" });
    expect(request?.description.length).toBeGreaterThan(10);
    expect(fields.find((field) => field.name === "project")?.required).toBe(false);
    // Schema order is kept: the one required input comes first.
    expect(fields[0].name).toBe("request");
  });

  it("writes an enum as its values, so the docs list what the tool accepts", () => {
    const outcome = loopFields(FinishInput).find((field) => field.name === "outcome");
    expect(outcome?.type).toBe(RUN_OUTCOMES.join(" | "));
    expect(outcome?.required).toBe(true);
  });

  it("gives every input of every loop tool a description", () => {
    for (const [tool, schema] of Object.entries(LOOP_SCHEMAS)) {
      const fields = loopFields(schema);
      expect(fields.length, tool).toBeGreaterThan(0);
      for (const field of fields) {
        expect(field.description, `${tool}.${field.name}`).not.toBe("");
      }
    }
  });

  it("yields no rows for a schema with no named inputs", () => {
    expect(loopFields(z.string())).toEqual([]);
  });
});

describe("the loop section of the docs", () => {
  const html = renderToStaticMarkup(React.createElement(DocsLoop));
  const text = textOf(html);

  it("names each loop tool with the title from the catalogue and lists its inputs", () => {
    expect(html).toContain('id="loop"');
    for (const [tool, schema] of Object.entries(LOOP_SCHEMAS)) {
      expect(text).toContain(workspaceToolMeta(tool as keyof typeof LOOP_SCHEMAS).title);
      expect(text).toContain(`Inputs of ${tool}`);
      for (const field of loopFields(schema)) {
        expect(text, `${tool}.${field.name}`).toContain(field.name);
      }
    }
    expect(text).toContain(RUN_OUTCOMES.join(", "));
  });

  it("shows the generated start response for the request it names, without the random run values", () => {
    const { request, ...response } = demoRuns.runs[0];
    expect(text).toContain(`“${request}”`);
    expect(text).toContain(`${response.record.runs} finished runs`);
    expect(text).toContain(`"status": "${response.status}"`);
    expect(text).toContain('"done_when"');
    // `run` and `run_id` are described in the caption and absent from the sample.
    expect(text).not.toContain('"run_id":');
    expect(text).not.toContain('"request":');
  });

  it("carries the first prompt with a copy button", () => {
    expect(text).toContain("First prompt");
    expect(html).toContain(">Copy prompt<");
  });
});

describe("the agent tools list of the docs", () => {
  const html = renderToStaticMarkup(React.createElement(DocsAgentTools));
  const text = textOf(html);

  it("lists every tool in the catalogue, in order, with its title and description", () => {
    const ids = Array.from(html.matchAll(/<details id="tool-([a-z_]+)"/g)).map((match) => match[1]);
    expect(ids).toEqual(WORKSPACE_TOOL_CATALOGUE.map((tool) => tool.name));
    for (const tool of WORKSPACE_TOOL_CATALOGUE) {
      expect(text, tool.name).toContain(tool.title);
      expect(text, tool.name).toContain(tool.description.replace(/\s+/g, " "));
    }
  });

  it("takes both counts from the lists", () => {
    expect(text).toContain(`The ${WORKSPACE_TOOL_CATALOGUE.length} tools below`);
    expect(text).toContain(`The lean endpoint lists ${LEAN_TOOL_NAMES.length} tools instead`);
  });
});

describe("cache lifetimes", () => {
  it("writes a lifetime in the largest whole unit", () => {
    expect(cacheLifetime(3600)).toBe("1 hour");
    expect(cacheLifetime(6 * 3600)).toBe("6 hours");
    expect(cacheLifetime(86400)).toBe("1 day");
    expect(cacheLifetime(30 * 86400)).toBe("30 days");
  });

  it("puts every design tool in exactly one group, longest lifetime first", () => {
    const groups = cacheGroups();
    expect(groups.flatMap((group) => group.tools).sort()).toEqual(TOOL_LIST.map((tool) => tool.name).sort());
    expect(new Set(groups.map((group) => group.lifetime)).size).toBe(groups.length);
    const longest = Math.max(...TOOL_LIST.map((tool) => tool.cacheTtlSeconds));
    expect(groups[0].lifetime).toBe(cacheLifetime(longest));
  });
});

describe("the limits section of the docs", () => {
  const html = renderToStaticMarkup(React.createElement(DocsLimits, { base: "https://www.tactmcp.com" }));
  const text = textOf(html);

  it("documents the upgrade link the code sends", () => {
    expect(text).toContain("buy=pro");
    expect(text).toContain("buy=builder");
    expect(text).not.toContain("plan=pro");
    expect(text).not.toContain("plan=builder");
    // The example is the limit response itself, so its URL is the one an agent receives.
    expect(text).toContain("https://www.tactmcp.com/pricing?buy=pro");
  });

  it("reads each plan's numbers from the plan table", () => {
    for (const plan of PLAN_ORDER) {
      expect(text).toContain(PLANS[plan].name);
      expect(text).toContain(PLANS[plan].callsPerMonth.toLocaleString("en-US"));
    }
    expect(text).toContain(`Pro at ${formatUsd(PLANS.pro.priceMonthly)}`);
    expect(text).toContain(`Builder at ${formatUsd(PLANS.builder.priceMonthly)}`);
  });

  it("says what a call is and what start does at the limit", () => {
    expect(text).toContain("A run is one call");
    expect(text).toContain('status: "limited"');
  });
});

describe("the activation panel", () => {
  const NO_KEY = { masked: null, createdAt: null };
  const render = (props: Partial<React.ComponentProps<typeof ActivationPanel>>) =>
    renderToStaticMarkup(
      React.createElement(ActivationPanel, {
        baseUrl: "https://www.tactmcp.com",
        initialKey: NO_KEY,
        activated: false,
        runs: 0,
        rules: 0,
        ...props,
      }),
    );

  it("asks a new account to connect and paste the first prompt, and waits for a start call", () => {
    const html = render({});
    const text = textOf(html);
    expect(text).toContain("Connect your agent");
    expect(text).toContain("Connect your client");
    expect(text).toContain("Paste the first prompt");
    expect(text).toContain("Use Tact: call start before each task and finish after it.");
    expect(text).toContain("Waiting for your agent's first start call");
    expect(text).toContain("https://www.tactmcp.com/mcp");
    expect(text).not.toContain("Tact received a start");
    // The first mention of Grok Build on the page carries the name Cursor users look for.
    expect(text.indexOf("Cursor (Grok Build)")).toBe(text.indexOf("Grok Build") - "Cursor (".length);
    // The prompt in view works as pasted. The one with a placeholder waits behind "Use my own task".
    expect(READY_FIRST_PROMPT).not.toMatch(/[<>]/);
    expect(READY_FIRST_PROMPT).toContain("check that the agenda totals 15 minutes");
    expect(READY_FIRST_PROMPT).not.toMatch(/ask me|save my answer|remember/i);
    expect(text.indexOf(READY_FIRST_PROMPT)).toBeGreaterThan(-1);
    expect(text.indexOf("Use my own task instead")).toBeGreaterThan(text.indexOf(READY_FIRST_PROMPT));
  });

  it("keeps the key behind a closed disclosure until the account has one", () => {
    const summary = "API key for Freebuff, raw requests and other apps without sign-in";
    const closed = render({});
    expect(closed).toContain(summary);
    expect(closed).not.toMatch(/<details[^>]*\sopen/);
    const open = render({ initialKey: { masked: "tct_live_…abcd", createdAt: "2026-12-01T10:00:00Z" } });
    expect(open).toMatch(/<details[^>]*\sopen/);
    expect(textOf(open)).toContain("Rotate key");
  });

  it("says the first run arrived and gives the two next steps", () => {
    const text = textOf(render({ activated: true, runs: 1 }));
    expect(text).toContain("Tact received a start.");
    expect(text).toContain("State a rule");
    expect(text).toContain("Remember this rule with Tact:");
    expect(text).toContain("Run a second task");
    expect(text).not.toContain("Connect your agent");
    expect(text).not.toContain("Waiting for your agent");
  });

  it("marks each next step from the account's own data and drops the list once both are done", () => {
    const one = render({ activated: true, runs: 1, rules: 1 });
    expect(textOf(one)).toContain("Tact received a start.");
    // The rule exists, so its prompt is gone and only the second run is left to do.
    expect(textOf(one)).not.toContain("Remember this rule with Tact:");
    expect(one.match(/>Done</g)).toHaveLength(1);
    expect(one.match(/>Next</g)).toHaveLength(1);

    const settled = render({ activated: true, runs: 2, rules: 1 });
    expect(settled).toContain(">Start calls recorded</h2>");
    expect(settled).not.toContain("What to do next");
    expect(textOf(settled)).toContain("Connect another client or manage your API key");
  });
});

describe("plan cards", () => {
  it("shows every feature of every plan as the plan table states it", () => {
    const text = textOf(renderToStaticMarkup(React.createElement(PricingCards, { billingEnabled: true })));
    for (const plan of PLAN_ORDER) {
      expect(text).toContain(PLANS[plan].name);
      expect(text).toContain(PLANS[plan].tagline);
      expect(text).toContain(formatUsd(PLANS[plan].priceMonthly));
      for (const feature of PLANS[plan].features) {
        expect(text, `${plan}: ${feature}`).toContain(feature);
      }
    }
  });

  it("offers a checkout button for each paid plan and a free start", () => {
    const html = renderToStaticMarkup(React.createElement(PricingCards, { billingEnabled: true }));
    expect(html).toContain(">Start free<");
    expect(html).toContain(">Choose Pro<");
    expect(html).toContain(">Choose Builder<");
    expect(html).not.toContain(">Manage plan<");
  });

  it("opens the create-account form from Start free, where accounts have passwords", () => {
    const html = renderToStaticMarkup(React.createElement(PricingCards, { billingEnabled: true }));
    const href = html.match(/href="([^"]+)"[^>]*>Start free</)?.[1].replaceAll("&amp;", "&");
    const url = new URL(href ?? "", "https://www.tactmcp.com");
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("next")).toBe("/dashboard");
    const form = (signup: boolean) =>
      renderToStaticMarkup(
        React.createElement(LoginForm, { mode: "password", next: "/dashboard", supportEmail: "hello@tactmcp.com", signup }),
      );
    const chosen = (page: string) => page.match(/<input[^>]*type="radio"[^>]*checked[^>]*\/>([^<]+)</)?.[1];
    expect(chosen(form(url.searchParams.get("mode") === "signup"))).toBe("Create account");
    expect(chosen(form(false))).toBe("Sign in");
  });

  it("names the paid buttons for the waitlist while paid plans are closed", () => {
    const html = renderToStaticMarkup(React.createElement(PricingCards, { billingEnabled: false }));
    expect(html).toContain(">Join Pro waitlist<");
    expect(html).toContain(">Join Builder waitlist<");
    expect(html).not.toContain(">Choose ");
  });

  it("marks the plan the account is on and does not sell it again", () => {
    const html = renderToStaticMarkup(
      React.createElement(PricingCards, { billingEnabled: true, currentPlan: "pro" }),
    );
    expect(html).toContain(">Your plan<");
    expect(html).toContain(">Manage plan<");
    expect(html).not.toContain(">Choose Pro<");
    expect(html).toContain(">Choose Builder<");
  });
});
