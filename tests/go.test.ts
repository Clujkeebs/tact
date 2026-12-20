import { describe, expect, it } from "vitest";
import { chatgptLink, claudeCodeCommand, claudeLink, GO_MAX, goPrompt } from "../src/lib/go";

describe("go", () => {
  it("hands off the original goal and its checks without asking for unrelated accounts", () => {
    const prompt = goPrompt("  get my first   100 paying customers ");
    expect(prompt).toContain("Use Tact for this. Call start with my goal");
    expect(prompt).not.toMatch(/login|account/);
    expect(prompt).toContain("finish with evidence");
    expect(prompt.endsWith("My goal: get my first 100 paying customers")).toBe(true);
    expect(goPrompt("x".repeat(GO_MAX + 500)).length).toBeLessThan(GO_MAX + 300);
  });

  it("opens Claude and ChatGPT with the prompt filled in", () => {
    expect(claudeLink("a b&c")).toBe("https://claude.ai/new?q=a%20b%26c");
    expect(chatgptLink("a b&c")).toBe("https://chatgpt.com/?q=a%20b%26c");
  });

  it("quotes the Claude Code command so the goal cannot break out of the shell string", () => {
    expect(claudeCodeCommand("it's $(rm -rf ~)")).toBe(`claude 'it'\\''s $(rm -rf ~)'`);
  });
});
