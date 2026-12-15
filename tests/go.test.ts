import { describe, expect, it } from "vitest";
import { chatgptLink, claudeCodeCommand, claudeLink, GO_MAX, goPrompt } from "../src/lib/go";

describe("go", () => {
  it("wraps the goal so the agent runs it through Tact without stopping", () => {
    const prompt = goPrompt("  get my first   100 paying customers ");
    expect(prompt).toContain("Use Tact for this. Call start with my goal, then keep going until it is done");
    expect(prompt).toContain("ask me for every login or account you need in one message");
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
