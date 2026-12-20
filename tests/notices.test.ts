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
