import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (file: string) => readFileSync(file, "utf8").replaceAll("\r", "").replace(/[ \t]+$/gm, "").trim();

it("publishes the locked production packages and existing skill credits", () => {
  const notices = read("public/third-party-notices.txt");
  const { packages } = JSON.parse(read("package-lock.json"));
  for (const path of Object.keys(packages)) {
    const pkg = packages[path];
    if (!path || pkg.dev || pkg.optional) continue;
    const name = path.split("node_modules/").at(-1);
    expect(notices.includes(`${name}@${pkg.version} (`), path).toBe(true);
  }
  expect(notices.includes(read("THIRD_PARTY.md"))).toBe(true);
  expect(notices.includes(read("node_modules/react/LICENSE"))).toBe(true);
});

it("preserves upstream notices and identifies the unresolved marker package", () => {
  const notices = read("public/third-party-notices.txt");
  for (const id of ["boolbase-1.0.0", "tr46-0.0.3", "unicode-v3"]) {
    expect(notices.includes(read(`scripts/notices/${id}.txt`)), id).toBe(true);
  }
  expect(notices.includes("client-only@0.0.1 (MIT)\n\nThe package declares MIT")).toBe(true);
});

it("lists each stored glyph family, role and weight with its source", () => {
  const credits = read("public/glyph-notices.txt");
  const fonts = JSON.parse(read("src/data/logo-fonts.generated.json"));
  for (const role of Object.keys(fonts)) {
    for (const family of Object.keys(fonts[role])) {
      const line = credits.split("\n").find(row => row.startsWith(family + " ("));
      expect(line).toContain(`${role} ${fonts[role][family].weight}`);
      expect(line).toContain("@fontsource/");
    }
  }
  expect(credits).toContain("SIL OPEN FONT LICENSE Version 1.1");
  expect(credits).toContain("Copyright 2018 The Roboto Slab Project Authors");
});
