import { describe, expect, it } from "vitest";
import { designCli } from "@/lib/tools/design-cli";
import { TOOLS } from "@/lib/tools";
import { DesignCliOutput } from "@/lib/tools/schemas-cli";

const shipit = { name: "shipit", purpose: "Deploy apps to your own servers", commands: ["init a project", "deploy the app", "list deploys", "show logs", "roll back a deploy"] };

describe("design_cli", () => {
  it("is registered, deterministic and matches its output schema", () => {
    expect(TOOLS.design_cli.engine).toBe("deterministic");
    const a = designCli(shipit);
    expect(DesignCliOutput.parse(a)).toEqual(a);
    expect(designCli(shipit)).toEqual(a);
  });

  it("keeps a flat git-style list when nouns do not repeat, joins phrasal verbs and turns list/show into the noun", () => {
    const usages = designCli(shipit).grammar.commands.map((c) => c.usage);
    expect(usages).toEqual(["shipit init", "shipit deploy", "shipit deploys", "shipit logs", "shipit rollback"]);
  });

  it("groups by noun, gh-style, when several nouns each take several verbs", () => {
    const out = designCli({
      name: "acme",
      purpose: "Manage issues and releases",
      commands: ["create an issue", "close an issue", "list issues", "create a release", "delete a release"],
    });
    expect(out.grammar.pattern).toBe("acme <noun> <verb> [args] [flags]");
    expect(out.grammar.commands.map((c) => c.usage)).toContain("acme issue close");
    expect(out.grammar.commands.map((c) => c.usage)).toContain("acme release delete");
  });

  it("dogfoods: every preview it renders passes its own review", () => {
    for (const kind of ["cli", "tui", "prompt"] as const) {
      const out = designCli({ ...shipit, kind, audience: "new" });
      for (const preview of out.previews) {
        const review = designCli({ ...shipit, output_sample: preview.text }).review!;
        expect(review.results.filter((r) => !r.pass), `${kind} ${preview.title}`).toEqual([]);
      }
    }
  });

  it("the error preview never tells you to fix a failed init by running init", () => {
    const error = designCli(shipit).previews.find((p) => p.title === "Error")!;
    expect(error.when).toMatch(/^shipit deploy/);
  });

  it("review catches wide lines, errors without a fix, stack traces, tabs, trailing spaces and capitals", () => {
    const sample = ["ERROR: CONNECTION REFUSED TO THE HOST", "    at connect (net.js:12:3)", "name\tstatus   ", "x".repeat(81)].join("\n");
    const failing = designCli({ ...shipit, output_sample: sample }).review!.results.filter((r) => !r.pass).map((r) => r.id);
    expect(failing.sort()).toEqual(["error_fix", "no_shouting", "no_stack_trace", "no_tabs", "no_trailing_space", "width"]);
  });

  it("strips colour codes before measuring width, and asks help for Usage and Examples", () => {
    const coloured = `\x1b[32m✓\x1b[0m ${"a".repeat(78)}`;
    expect(designCli({ ...shipit, output_sample: coloured }).review!.passes).toBe(true);
    const help = designCli({ ...shipit, output_sample: "Commands:\n  deploy  Deploy it" }).review!;
    expect(help.results.filter((r) => !r.pass).map((r) => r.id)).toEqual(["help_usage", "help_examples"]);
  });

  it("picks libraries for the language and kind, each with a source link", () => {
    const go = designCli({ ...shipit, language: "go", kind: "tui" }).libraries.map((l) => l.pick);
    expect(go).toEqual(["cobra", "lipgloss", "bubbletea"]);
    for (const lang of ["node", "python", "go", "rust"] as const) {
      for (const lib of designCli({ ...shipit, language: lang, kind: "prompt" }).libraries) expect(lib.url).toMatch(/^https:\/\/github\.com\//);
    }
  });

  it("names the CLI in every gate check and keeps colour off for NO_COLOR and pipes", () => {
    const out = designCli(shipit);
    expect(out.gates.every((g) => !g.check.includes("<name>"))).toBe(true);
    expect(out.color.rules.join(" ")).toMatch(/NO_COLOR/);
    expect(out.glyphs.every((g) => g.ascii.length > 0)).toBe(true);
  });
});
