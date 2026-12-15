import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TACT_SKILL_MD } from "../src/lib/tact-skill";
import { tactSkillZip } from "../src/lib/zip";

describe("the Tact skill", () => {
  it("names itself so any Claude knows what Tact means, and runs start first", () => {
    expect(TACT_SKILL_MD.startsWith("---\nname: tact\ndescription: Tact is the user's agent manager")).toBe(true);
    expect(TACT_SKILL_MD).toContain('"Tact, check in"');
    expect(TACT_SKILL_MD).toContain("Call the Tact `start` tool first");
    expect(TACT_SKILL_MD).toContain("Never ask for, store or type a password, seed phrase or private key");
  });

  it("ships the same text in the Claude Code plugin", async () => {
    expect(await readFile(path.join(__dirname, "../claude-plugin/skills/tact/SKILL.md"), "utf8")).toBe(TACT_SKILL_MD);
  });

  it("downloads as a zip that unzips to tact/SKILL.md", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "tact-skill-"));
    try {
      const file = path.join(dir, "tact-skill.zip");
      await writeFile(file, tactSkillZip());
      execFileSync("unzip", ["-q", file, "-d", dir]);
      expect(await readFile(path.join(dir, "tact", "SKILL.md"), "utf8")).toBe(TACT_SKILL_MD);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
