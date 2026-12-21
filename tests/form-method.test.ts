import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : path.endsWith(".tsx") ? [path] : [];
  });
}

describe("forms that submit through JavaScript", () => {
  it("declare method=post so typed values never fall into the URL before hydration", () => {
    const bad: string[] = [];
    for (const file of walk("src")) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/<form\b[^>]*>|<form\b[\s\S]*?\n\s*>/g)) {
        const tag = match[0];
        if (/onSubmit/.test(tag) && !/method=["'{]+post/.test(tag)) bad.push(file);
      }
    }
    expect(bad).toEqual([]);
  });
});
