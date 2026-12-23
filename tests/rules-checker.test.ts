import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkRules, gradeFor, readSharedScore, scoreLink } from "../src/lib/rules-checker";
import { FAKE_SECRETS, RULES_FILES } from "./fixtures/rules-files";

const run = (name: string) => {
  const file = RULES_FILES.find((entry) => entry.name === name)!;
  return checkRules(file.text, file.kind, file.packageJson);
};

describe("rules file checker", () => {
  it("covers at least 20 varied files of every kind", () => {
    expect(RULES_FILES.length).toBeGreaterThanOrEqual(20);
    expect(new Set(RULES_FILES.map((file) => file.kind)).size).toBe(3);
    expect(new Set(RULES_FILES.flatMap((file) => file.expects)).size).toBeGreaterThanOrEqual(8);
  });

  it.each(RULES_FILES.map((file) => [file.name, file] as const))("%s", (_, file) => {
    const result = checkRules(file.text, file.kind, file.packageJson);
    expect([...new Set(result.findings.map((finding) => finding.id))].sort()).toEqual([...file.expects].sort());
    expect(result.score === 100).toBe(file.expects.length === 0);
    expect(result.grade).toBe(gradeFor(result.score!));
    for (const finding of result.findings) {
      expect(finding.fix.length).toBeGreaterThan(20);
      for (const line of finding.lines) expect(line).toBeLessThanOrEqual(file.text.split(/\r?\n/).length);
    }
  });

  it("never repeats a secret in a finding or in the cleaned file, and cannot pass with one", () => {
    for (const file of RULES_FILES.filter((entry) => entry.expects.includes("secret"))) {
      const result = checkRules(file.text, file.kind);
      const shown = JSON.stringify(result);
      for (const secret of FAKE_SECRETS) expect(shown).not.toContain(secret);
      expect(shown).not.toContain("hunter2horse");
      expect(result.score).toBeLessThan(60);
      expect(checkRules(result.cleaned, file.kind).findings.map((finding) => finding.id)).not.toContain("secret");
    }
  });

  it("cleans without touching anything it was not sure about", () => {
    const good = RULES_FILES.filter((file) => file.expects.length === 0 && !file.text.startsWith("\uFEFF"));
    for (const file of good) expect(checkRules(file.text, file.kind).cleaned.trim(), file.name).toBe(file.text.trim());
    const twice = run("the same rule said twice");
    expect(twice.cleaned.match(/Run `npm test` before committing/g)).toHaveLength(1);
    expect(twice.cleaned).toContain("under 400 lines");
    expect(run("Windows line endings and a byte order mark").cleaned).not.toMatch(/\r|\uFEFF/);
    // Two rules that disagree are the person's to settle, so both stay.
    expect(run("npm and pnpm in one file").cleaned).toMatch(/Use npm[\s\S]*Use pnpm/);
  });

  it("points at the lines", () => {
    expect(run("npm and pnpm in one file").findings[0].lines).toEqual([2, 5]);
    expect(run("the same rule said twice").findings[0].lines).toEqual([1, 5]);
    expect(run("commands that are no longer in package.json").findings[0].evidence).toContain("start:old");
  });

  it("says a file is empty instead of grading it", () => {
    for (const text of ["", "   \n\n", "<!-- later -->"]) expect(checkRules(text, "claude")).toMatchObject({ score: null, grade: null, findings: [] });
  });

  it("ignores a package.json it cannot read", () => {
    const result = checkRules("- Run `npm run lint`.\n", "claude", "{ not json");
    expect(result.packageJson).toBe("unreadable");
    expect(result.findings).toEqual([]);
  });

  it("stays quick on a very large paste", () => {
    const started = performance.now();
    checkRules(Array.from({ length: 20_000 }, (_, i) => `- Always keep module ${i} in \`src/m${i}.ts\` and never move it.`).join("\n"), "claude");
    expect(performance.now() - started).toBeLessThan(3000);
  });

  it("shares a score and nothing else, in the part of the address a browser does not send", () => {
    const link = scoreLink("https://tact.test/claude-md-checker", 87);
    expect(link).toBe("https://tact.test/claude-md-checker#score=87");
    expect(readSharedScore("#score=87")).toBe(87);
    for (const bad of ["", "#score=", "#score=101", "#score=-1", "#score=8<b>", "#other=3", "#score=1e2"]) expect(readSharedScore(bad), bad).toBeNull();
  });

  it("runs with no way to reach a network", () => {
    const code = ["src/lib/rules-checker.ts", "src/components/rules-checker.tsx"].map((file) => readFileSync(file, "utf8")).join("\n");
    expect(code).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|use server|localStorage|sessionStorage|gtag|track\(/);
  });
});
