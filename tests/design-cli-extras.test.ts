import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { designCli } from "../src/lib/tools/design-cli";

const dir = mkdtempSync(join(tmpdir(), "tact-cli-"));
const has = (bin: string) => spawnSync(bin, ["--version"], { encoding: "utf8" }).status === 0;

const verbFirst = designCli({ name: "shipit", purpose: 'Ship apps; "quotes", `ticks` and ${not code}', kind: "cli", commands: ["deploy the app", "roll back a release", "list releases"] });
const nounFirst = designCli({ name: "crew", purpose: "Manage projects and users", kind: "cli", language: "python", commands: ["create a project", "delete a project", "list projects", "add a user", "remove a user", "list users"] });

function run(cmd: string, file: string, args: string[], env: Record<string, string> = {}) {
  const r = spawnSync(cmd, [file, ...args], { encoding: "utf8", env: { ...process.env, NO_COLOR: "", FORCE_COLOR: "", ...env } });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

describe("design_cli starter (node)", () => {
  const starter = verbFirst.starter!;
  const file = join(dir, starter.file);
  writeFileSync(file, starter.code);

  it("ships a node starter by default", () => {
    expect(starter.language).toBe("node");
    expect(starter.file).toBe("shipit.mjs");
    expect(starter.run).toBe("node shipit.mjs --help");
  });

  it("prints the designed help and version, exit 0", () => {
    const help = run("node", file, ["--help"]);
    expect(help.code).toBe(0);
    expect(help.out.trim()).toBe(designCli({ name: "shipit", purpose: 'Ship apps; "quotes", `ticks` and ${not code}', kind: "cli", commands: ["deploy the app", "roll back a release", "list releases"] }).previews[0]!.text.trim());
    expect(run("node", file, []).out).toContain("Usage:");
    expect(run("node", file, ["--version"]).out.trim()).toBe("0.1.0");
  });

  it("a typo exits 2 with a did-you-mean, an unknown flag exits 2", () => {
    const typo = run("node", file, ["deploi"]);
    expect(typo.code).toBe(2);
    expect(typo.err).toContain("✗ Unknown command 'deploi'.");
    expect(typo.err).toContain("Did you mean 'shipit deploy'?");
    expect(run("node", file, ["deploy", "--nope"]).code).toBe(2);
  });

  it("an unbuilt command fails honestly with a fix line, and --json is machine readable", () => {
    const stub = run("node", file, ["deploy"]);
    expect(stub.code).toBe(1);
    expect(stub.err).toMatch(/✗ 'shipit deploy' is not built yet\.\n {2}Write it in the handlers object/);
    const json = run("node", file, ["rollback", "--json"]);
    expect(json.code).toBe(1);
    expect(JSON.parse(json.out)).toMatchObject({ ok: false, error: "'shipit rollback' is not built yet." });
  });

  it("colour only with FORCE_COLOR, and NO_COLOR or --no-color wins", () => {
    expect(run("node", file, ["deploy"]).err).not.toContain("\x1b[");
    expect(run("node", file, ["deploy"], { FORCE_COLOR: "1" }).err).toContain("\x1b[31m");
    expect(run("node", file, ["deploy", "--no-color"], { FORCE_COLOR: "1" }).err).not.toContain("\x1b[");
    expect(run("node", file, ["deploy"], { FORCE_COLOR: "1", NO_COLOR: "1" }).err).not.toContain("\x1b[");
  });

  it("a filled-in handler prints a ✓ line", () => {
    const built = starter.code.replace("throw new Failure(`'${NAME} ${command}' is not built yet.`", "return `${command} done`; throw new Failure(``");
    const path = join(dir, "built.mjs");
    writeFileSync(path, built);
    const r = run("node", path, ["deploy"]);
    expect(r.code).toBe(0);
    expect(r.out.trim()).toBe("✓ deploy done");
  });
});

describe.skipIf(!has("python3"))("design_cli starter (python)", () => {
  const starter = nounFirst.starter!;
  const file = join(dir, starter.file);
  writeFileSync(file, starter.code);

  it("runs noun-first commands with the same contract as node", () => {
    expect(starter.file).toBe("crew.py");
    expect(run("python3", file, ["--help"]).code).toBe(0);
    expect(run("python3", file, ["--version"]).out.trim()).toBe("0.1.0");
    const stub = run("python3", file, ["project", "create", "web"]);
    expect(stub.code).toBe(1);
    expect(stub.err).toContain("✗ 'crew project create' is not built yet.");
    const typo = run("python3", file, ["projct", "list"]);
    expect(typo.code).toBe(2);
    expect(typo.err).toContain("Did you mean 'crew project list'?");
    expect(JSON.parse(run("python3", file, ["user", "add", "--json"]).out)).toMatchObject({ ok: false });
    expect(run("python3", file, ["-x"]).code).toBe(2);
  });
});

describe("design_cli completions", () => {
  it("bash completes top words, nouns' verbs and flags", () => {
    const c = nounFirst.completions!;
    const file = join(dir, "c.bash");
    writeFileSync(file, c.bash);
    expect(spawnSync("bash", ["-n", file]).status).toBe(0);
    const ask = (words: string, cword: number) =>
      spawnSync("bash", ["-c", `source ${file}; COMP_WORDS=(${words}); COMP_CWORD=${cword}; _crew; echo "\${COMPREPLY[*]}"`], { encoding: "utf8" }).stdout.trim();
    expect(ask("crew p", 1)).toBe("project");
    expect(ask("crew user r", 2)).toBe("remove");
    expect(ask("crew --js", 1)).toBe("--json");
  });

  it.skipIf(!has("zsh"))("zsh script parses", () => {
    const file = join(dir, "_crew");
    writeFileSync(file, nounFirst.completions!.zsh);
    expect(spawnSync("zsh", ["-n", file]).status).toBe(0);
    expect(nounFirst.completions!.zsh).toContain("'create:Create a project'");
  });

  it("fish lists each command once under the right condition", () => {
    const fish = nounFirst.completions!.fish;
    expect(fish).toContain("complete -c crew -n '__fish_seen_subcommand_from user; and not __fish_seen_subcommand_from add remove list' -a remove");
    expect(fish).toContain("complete -c crew -l json -d");
    expect(verbFirst.completions!.fish).toContain("-a rollback -d 'Roll back a release'");
  });

  it.skipIf(!has("fish"))("fish script parses and completes the right words", () => {
    const file = join(dir, "crew.fish");
    writeFileSync(file, nounFirst.completions!.fish);
    expect(spawnSync("fish", ["--no-execute", file]).status).toBe(0);
    const ask = (line: string) =>
      spawnSync("fish", ["-c", `source ${file}; complete -C '${line}'`], { encoding: "utf8" })
        .stdout.split("\n").map((l) => l.split("\t")[0]!).filter(Boolean);
    expect(ask("crew ")).toEqual(expect.arrayContaining(["project", "user"]));
    expect(ask("crew user ")).toEqual(expect.arrayContaining(["add", "remove", "list"]));
    expect(ask("crew user ")).not.toContain("project");
    expect(ask("crew user remove ")).not.toContain("add");
    expect(ask("crew --js")).toContain("--json");
  });
});

describe.skipIf(spawnSync("go", ["version"]).status !== 0)("design_cli starter (go)", () => {
  const spec = designCli({ name: "shipit", purpose: 'Ship apps; "quotes", `ticks` and ${not code}', kind: "cli", language: "go", commands: ["deploy the app", "roll back a release", "list releases"] });
  const starter = spec.starter!;
  const gdir = mkdtempSync(join(tmpdir(), "tact-go-"));
  const file = join(gdir, starter.file);
  writeFileSync(file, starter.code);
  const bin = join(gdir, "shipit");
  const build = spawnSync("go", ["build", "-o", bin, file], { encoding: "utf8", cwd: gdir, env: { ...process.env, GO111MODULE: "off", GOFLAGS: "" } });
  const go = (args: string[], env: Record<string, string> = {}) => {
    const r = spawnSync(bin, args, { encoding: "utf8", env: { ...process.env, NO_COLOR: "", FORCE_COLOR: "", ...env } });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };

  it("compiles with the standard library alone", () => {
    expect(build.stderr).toBe("");
    expect(build.status).toBe(0);
    expect(starter.run).toBe("go run shipit.go --help");
  });

  it("prints the designed help and version, a typo exits 2 with a did-you-mean", () => {
    expect(go(["--help"]).out.trim()).toBe(spec.previews[0]!.text.trim());
    expect(go(["--version"]).out.trim()).toBe("0.1.0");
    const typo = go(["deploi"]);
    expect(typo.code).toBe(2);
    expect(typo.err).toContain("Did you mean 'shipit deploy'?");
    expect(go(["deploy", "--nope"]).code).toBe(2);
  });

  it("an unbuilt command fails with a fix line; --json and colour rules hold", () => {
    const stub = go(["deploy"]);
    expect(stub.code).toBe(1);
    expect(stub.err).toContain("✗ 'shipit deploy' is not built yet.\n  Write it in handlers");
    expect(JSON.parse(go(["rollback", "--json"]).out)).toMatchObject({ ok: false, error: "'shipit rollback' is not built yet." });
    expect(stub.err).not.toContain("\x1b[");
    expect(go(["deploy"], { FORCE_COLOR: "1" }).err).toContain("\x1b[31m");
    expect(go(["deploy", "--no-color"], { FORCE_COLOR: "1" }).err).not.toContain("\x1b[");
  });
});

describe.skipIf(spawnSync("rustc", ["--version"]).status !== 0)("design_cli starter (rust)", () => {
  const spec = designCli({ name: "shipit", purpose: 'Ship apps; "quotes", `ticks` and ${not code} \\ back', kind: "cli", language: "rust", commands: ["deploy the app", "roll back a release", "list releases"] });
  const starter = spec.starter!;
  const rdir = mkdtempSync(join(tmpdir(), "tact-rs-"));
  const file = join(rdir, starter.file);
  writeFileSync(file, starter.code);
  const bin = join(rdir, "shipit");
  const build = spawnSync("rustc", ["--edition", "2021", "-o", bin, file], { encoding: "utf8", cwd: rdir });
  const rs = (args: string[], env: Record<string, string> = {}) => {
    const r = spawnSync(bin, args, { encoding: "utf8", env: { ...process.env, NO_COLOR: "", FORCE_COLOR: "", ...env } });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };

  it("compiles with the standard library alone, without warnings", () => {
    expect(build.stderr).toBe("");
    expect(build.status).toBe(0);
    expect(starter.run).toBe("rustc -O shipit.rs && ./shipit --help");
  });

  it("prints the designed help and version, a typo exits 2 with a did-you-mean", () => {
    expect(rs(["--help"]).out.trim()).toBe(spec.previews[0]!.text.trim());
    expect(rs(["--version"]).out.trim()).toBe("0.1.0");
    const typo = rs(["deploi"]);
    expect(typo.code).toBe(2);
    expect(typo.err).toContain("Did you mean 'shipit deploy'?");
    expect(rs(["deploy", "--nope"]).code).toBe(2);
  });

  it("an unbuilt command fails with a fix line; --json and colour rules hold", () => {
    const stub = rs(["deploy"]);
    expect(stub.code).toBe(1);
    expect(stub.err).toContain("✗ 'shipit deploy' is not built yet.\n  Write it in handle()");
    expect(JSON.parse(rs(["rollback", "--json"]).out)).toMatchObject({ ok: false, error: "'shipit rollback' is not built yet." });
    expect(stub.err).not.toContain("\x1b[");
    expect(rs(["deploy"], { FORCE_COLOR: "1" }).err).toContain("\x1b[31m");
    expect(rs(["deploy", "--no-color"], { FORCE_COLOR: "1" }).err).not.toContain("\x1b[");
  });
});

describe("design_cli extras switches", () => {
  it("readme lists every command and exit code", () => {
    expect(verbFirst.readme).toContain("| `shipit rollback` | Roll back a release |");
    expect(verbFirst.readme).toContain("| 2 | Bad usage: unknown command, flag or argument |");
  });

  it("extras [] gives the spec alone; every language gets a starter, and completions come with it", () => {
    const bare = designCli({ name: "shipit", purpose: "Ship apps", kind: "cli", commands: ["deploy the app"], extras: [] });
    expect(bare.starter).toBeUndefined();
    expect(bare.completions).toBeUndefined();
    expect(bare.readme).toBeUndefined();
    const go = designCli({ name: "shipit", purpose: "Ship apps", kind: "cli", language: "rust", commands: ["deploy the app"] });
    expect(go.starter?.file).toBe("shipit.rs");
    expect(go.completions?.bash).toContain("complete -F _shipit shipit");
  });
});
