import { describe, expect, it } from "vitest";
import { SKILLS, getSkill, searchSkills } from "../src/lib/agent/skills";
import { TOOL_NAMES as DESIGN_TOOL_NAMES } from "../src/lib/tools";
import { WORKSPACE_TOOL_NAMES } from "../src/lib/mcp/workspace-catalogue";

/**
 * The library an agent gets from start and find_skills: at least 800 skills,
 * each a real playbook, and the search still picks the right one for the
 * requests people actually type.
 */

const TOOL_NAMES = new Set<string>([...DESIGN_TOOL_NAMES, ...WORKSPACE_TOOL_NAMES]);

describe("skill library", () => {
  it("holds at least 800 skills with unique ids", () => {
    expect(SKILLS.length).toBeGreaterThanOrEqual(800);
    expect(new Set(SKILLS.map((skill) => skill.id)).size).toBe(SKILLS.length);
  });

  it("gives every playbook a title, a trigger, at least three steps and a check", () => {
    for (const skill of SKILLS.filter((entry) => entry.source === "playbook")) {
      expect(skill.title.length, skill.id).toBeGreaterThan(10);
      expect(skill.when.length, skill.id).toBeGreaterThan(10);
      expect(skill.steps.length, skill.id).toBeGreaterThanOrEqual(3);
      expect(skill.check.length, skill.id).toBeGreaterThan(10);
    }
  });

  it("only names tools Tact really has", () => {
    for (const skill of SKILLS) for (const tool of skill.tools) expect(TOOL_NAMES.has(tool), `${skill.id}: ${tool}`).toBe(true);
  });

  it("uses no dashes the house style bans and no hype words", () => {
    for (const skill of SKILLS.filter((entry) => entry.source === "playbook")) {
      const text = [skill.title, skill.when, ...skill.steps, skill.check].join(" ");
      expect(text, skill.id).not.toMatch(/[—–]/);
      // A word in quotes is being named as one to avoid, not used.
      expect(text.replace(/"[^"]*"/g, ""), skill.id).not.toMatch(/seamless|revolutionary|next-gen|cutting-edge|game-chang/i);
    }
  });

  it("finds the same skill whether the request says font or fonts, colour or color", () => {
    expect(searchSkills("pick fonts", { limit: 3 }).map((r) => r.skill.id)).toEqual(searchSkills("pick font", { limit: 3 }).map((r) => r.skill.id));
    expect(searchSkills("colour palette", { limit: 3 }).map((r) => r.skill.id)).toEqual(searchSkills("color palette", { limit: 3 }).map((r) => r.skill.id));
  });

  // Each request should put one of the expected skills in the top three.
  const PICKS: [string, string[]][] = [
    ["add stripe checkout", ["pay.stripe-checkout-nextjs"]],
    ["stripe webhook not firing", ["pay.stripe-webhook-signature", "pay.stripe-webhook-idempotency", "api.webhook-receive"]],
    ["deploy this to railway", ["deploy.railway"]],
    ["set up github actions ci", ["ci.github-actions-pipeline"]],
    ["the landing page looks like ai made it", ["visual.ai-tell-audit", "landing.anti-generic"]],
    ["our dashboard looks generic", ["visual.ai-tell-audit", "landing.anti-generic"]],
    ["pick fonts for a coffee brand", ["type.pairing-by-subject", "design.font-pairing"]],
    ["dark mode looks muddy", ["design.dark-mode", "color.theme-tokens"]],
    ["add passkeys", ["auth.passkeys-webauthn"]],
    ["write playwright tests", ["test.playwright-e2e"]],
    ["postgres query is slow", ["sql.explain", "debug.slow-query", "db.index-design"]],
    ["fix hydration error in next.js", ["debug.hydration-mismatch", "fe.hydration-mismatch"]],
    ["add rate limiting to the api", ["api.rate-limit"]],
    ["write a CLAUDE.md", ["rules.write-claude-md"]],
    ["build an mcp server", ["mcp.build-server"]],
    ["form validation errors", ["ui.inline-validation", "a11y.forms"]],
    ["make a data table with sorting", ["ui.table-sorting"]],
    ["docker image too big", ["docker.small-image"]],
    ["add two factor authentication", ["auth.totp-mfa"]],
    ["forgot password flow", ["auth.password-reset"]],
  ];

  it.each(PICKS)("picks a fitting skill for %s", (request, expected) => {
    for (const id of expected) expect(getSkill(id), id).not.toBeNull();
    const top = searchSkills(request, { limit: 3 }).map((entry) => entry.skill.id);
    expect(top.some((id) => expected.includes(id)), `${request} -> ${top.join(", ")}`).toBe(true);
  });

  it("ignores filler and the product's own name when ranking", () => {
    const top = searchSkills("Ok now try running tact improving tact with tact", { limit: 3 }).map((entry) => entry.skill.id);
    for (const noise of ["api.async-operations", "queue.cron", "skill.save-tact"]) expect(top).not.toContain(noise);
  });
});
