import { describe, expect, it } from "vitest";
import { checkRules } from "../src/lib/rules-checker";
import { REAL_FILES } from "./fixtures/rules-files-real";

describe("files the way people write them", () => {
  it("are 25", () => expect(REAL_FILES).toHaveLength(25));

  it.each(REAL_FILES.map((file) => [file.name, file] as const))("%s", (_, file) => {
    const { findings, cleaned } = checkRules(file.text, file.kind, file.packageJson);
    expect([...new Set(findings.map((finding) => finding.id))].sort(), JSON.stringify(findings.map(({ id, evidence, lines }) => ({ id, evidence, lines })), null, 1)).toEqual([...file.expects].sort());
    // With nothing to fix, the cleaned copy must be the file itself.
    if (!file.expects.length) expect(cleaned.trim()).toBe(file.text.trim());
  });

  it.each([
    "- Keep it simple: no new abstraction for one caller.",
    "- Use double quotes for speech.\n- Use single quotes inside a quote.",
    "- Always run on the main actor in views.\n- Never run network calls on the main actor.",
    "- cargo fmt uses 4 spaces\n- YAML uses 2 spaces",
    "- We use pnpm workspaces. Do not use npm install.\n- The old docs say to use yarn. Ignore that.",
    "- Password: minimum 12 characters, one digit\n- api_key: str = Field(default=None)",
  ])("finds nothing wrong with %j", (text) => expect(checkRules(text, "claude").findings).toEqual([]));

  it.each([
    ["## Code style\n- Use tabs\n\n## Formatting\n- Indent with 2 spaces", "conflict"],
    ["## Python\n- Indent with 4 spaces\n- Indent with tabs", "conflict"],
    ["Install with npm.\n\nAlways use pnpm.", "conflict"],
    ["- **Errors**: Handle errors properly", "vague"],
    ["- Code should be readable and maintainable", "vague"],
    ["Please follow the rules in ./AGENTS.md before coding.", "no-import"],
    [`- The key is ${"sk-ant-" + "api03-aB3dE5fG7hI9jK1lM3nO5pQ7rS9t_x-Yz"}`, "secret"],
    [`- Pay with ${"sk_live_" + "51HabcDEFghiJKLmno"}`, "secret"],
    ["- The database is postgres://admin:S3curePw99@db.acme.com/x", "secret"],
  ])("still finds the fault in %j", (text, id) => expect(checkRules(text, "claude").findings.map((finding) => finding.id)).toEqual([id]));

  it.each([
    ["one long hyphenated token", "a-".repeat(100_000)],
    ["key prefixes in a row", "sk-".repeat(60_000)],
    ["a password on every line", "password: abcdefg12\n".repeat(10_000)],
    ["a minified file", "{\"use\":\"a/b\",".repeat(12_000)],
  ])("does not freeze on %s", (_, text) => {
    const started = performance.now();
    checkRules(text, "claude");
    expect(performance.now() - started).toBeLessThan(700);
  }, 20_000);
});
