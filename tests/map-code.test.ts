import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { mapCode } from "../src/lib/tools/map-code";
import { TOOLS } from "../src/lib/tools";

const project = mkdtempSync(join(tmpdir(), "tact-map-"));
const put = (path: string, text: string) => {
  mkdirSync(dirname(join(project, path)), { recursive: true });
  writeFileSync(join(project, path), text);
};
put("tsconfig.json", '{ // comment\n "compilerOptions": { "baseUrl": ".", /* x */ "outDir": "https://x.dev/a", "paths": { "@/*": ["src/*"] } } }');
put("src/lib/auth.ts", 'import { db } from "./db";\nimport bcrypt from "bcryptjs";\nexport async function login(email: string) { return db(email); }\nexport type Session = { id: string };\n');
put("src/lib/db.ts", "export function db(q: string) { return q; }\n");
put("src/app/page.tsx", 'import { login } from "@/lib/auth";\nimport React from "react";\nexport default function Page() { return login("a"); }\n');
put("tests/auth.test.ts", 'import { login } from "../src/lib/auth";\nlogin("x");\n');
put("api/main.py", "from .models import User\nimport os\ndef handler():\n    return User()\n");
put("api/models.py", "class User:\n    pass\n");
put("node_modules/big/index.js", "export const ignored = 1;\n");
put("README.md", "# Demo\n## Setup\n");

const { code, file } = mapCode({});
mkdirSync(join(project, ".tact"), { recursive: true });
writeFileSync(join(project, file), code);
const run = (...args: string[]) => {
  const r = spawnSync(process.execPath, [file, ...args], { cwd: project, encoding: "utf8" });
  return { code: r.status, out: r.stdout, err: r.stderr };
};

describe("map_code script on a real project folder", () => {
  const built = run();
  const map = JSON.parse(readFileSync(join(project, ".tact/codemap.json"), "utf8"));

  it("builds the map, skips node_modules and says what it saves", () => {
    expect(built.code).toBe(0);
    expect(built.out).toMatch(/Mapped 7 files/);
    expect(built.out).toMatch(/tokens/);
    expect(Object.keys(map.files).some((p) => p.includes("node_modules"))).toBe(false);
    expect(readFileSync(join(project, ".tact/.gitignore"), "utf8")).toContain("codemap.json");
  });

  it("resolves relative imports, tsconfig aliases and python relative imports", () => {
    expect(map.files["src/lib/auth.ts"].imports).toEqual(["src/lib/db.ts"]);
    expect(map.files["src/lib/auth.ts"].external).toEqual(["bcryptjs"]);
    expect(map.files["src/app/page.tsx"].imports).toEqual(["src/lib/auth.ts"]);
    expect(map.files["api/main.py"].imports).toEqual(["api/models.py"]);
    expect(map.files["src/lib/auth.ts"].defines).toEqual(["login", "Session"]);
  });

  it("CODEMAP.md lists the most depended-on file first", () => {
    const md = readFileSync(join(project, ".tact/CODEMAP.md"), "utf8");
    expect(md).toMatch(/## Most depended on[\s\S]*- src\/lib\/auth\.ts <- 2 files/);
    expect(md).toContain("- src/lib/auth.ts: login, Session");
  });

  it("answers find, uses, deps and impact", () => {
    expect(run("find", "login").out).toContain("login in src/lib/auth.ts");
    const uses = JSON.parse(run("uses", "auth.ts", "--json").out);
    expect(uses.used_by.sort()).toEqual(["src/app/page.tsx", "tests/auth.test.ts"]);
    expect(run("uses", "login").out).toMatch(/defined in: src\/lib\/auth\.ts[\s\S]*src\/app\/page\.tsx:1/);
    expect(JSON.parse(run("deps", "src/lib/auth.ts", "--json").out).external).toEqual(["bcryptjs"]);
    const impact = JSON.parse(run("impact", "db.ts", "--json").out);
    expect(impact.affected).toEqual(["src/app/page.tsx", "src/lib/auth.ts", "tests/auth.test.ts"]);
    expect(impact.tests).toEqual(["tests/auth.test.ts"]);
  });

  it("rebuilds only what changed and fails clearly on a bad file", () => {
    expect(run().out).toMatch(/\(7 unchanged since last build\)/);
    put("src/lib/db.ts", "export function db(q: string) { return q; }\nexport const pool = 1;\n");
    expect(run().out).toMatch(/\(6 unchanged/);
    const missing = run("deps", "nope.ts");
    expect(missing.code).toBe(1);
    expect(missing.err).toMatch(/find nope\.ts/);
    expect(run("frobnicate", "x").code).toBe(2);
  });
});

describe("map_code tool", () => {
  it("turns a question into the commands that answer it", () => {
    expect(mapCode({ question: "where is login handled" }).run).toContain("node .tact/codemap.mjs find login");
    expect(mapCode({ question: "change src/lib/auth.ts" }).run).toContain("node .tact/codemap.mjs impact src/lib/auth.ts");
  });

  it("is registered, read-only and says the code stays local", () => {
    expect(TOOLS.map_code.annotations.readOnlyHint).toBe(true);
    expect(TOOLS.map_code.description).toMatch(/never sees the code/);
    expect(TOOLS.map_code.outputSchema.parse(mapCode({}))).toBeTruthy();
  });
});
