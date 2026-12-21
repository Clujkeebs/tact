import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  clearUserSkills,
  deleteUserSkill,
  getAnySkill,
  listUserSkills,
  recordUserSkillOutcome,
  saveSkill,
  searchAllSkills,
} from "../src/lib/agent/user-skills";
import { createTactMcpServer } from "../src/lib/mcp/server";
import { resetRateLimits } from "../src/lib/ratelimit";
import { LocalStore } from "../src/lib/store/local";
import type { Plan } from "../src/lib/types";

const dirs: string[] = [];
const NOW = new Date("2026-12-10T00:00:00.000Z");
const options = { appUrl: "https://tact.dev", now: NOW };

beforeAll(() => {
  process.env.AUTH_SECRET = "user-skills-secret-0123456789";
  process.env.API_KEY_PEPPER = "user-skills-pepper-0123456789";
});

beforeEach(() => resetRateLimits());

afterAll(async () => {
  await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

async function freshStore(): Promise<LocalStore> {
  const dir = await mkdtemp(path.join(tmpdir(), "tact-uskill-"));
  dirs.push(dir);
  return new LocalStore(dir);
}

const RELEASE = {
  title: "Release checklist for the API",
  when: "Before tagging a release of the API",
  steps: ["Run the full test suite", "Update the changelog", "Tag the release and push the tag"],
  check: "CI is green on the tag and the changelog has an entry",
  tools: ["GitHub"],
};

describe("saved skills", () => {
  it("saves a skill under an id made from its title", async () => {
    const s = await freshStore();
    const saved = await saveSkill(s, "u1", "pro", RELEASE, options);

    expect(saved).toMatchObject({ saved: true, updated: false, id: "my.release-checklist-for-the-api", count: 1, limit: 100 });
    // The id is made from the agent's own title, so it is returned in its field and not inside the instruction.
    expect(saved.next).toContain("Saved.");
    expect(saved.next).not.toContain("release-checklist");

    const [skill] = await listUserSkills(s, "u1");
    expect(skill).toMatchObject({ ...RELEASE, id: "my.release-checklist-for-the-api", scope: "global", uses: 0, wins: 0, created_at: NOW.toISOString() });
  });

  it("updates a skill in place when its id is passed", async () => {
    const s = await freshStore();
    const { id } = await saveSkill(s, "u1", "pro", RELEASE, options);
    const later = new Date("2026-12-11T00:00:00.000Z");

    const updated = await saveSkill(s, "u1", "pro", { ...RELEASE, id, steps: ["Run the full test suite", "Tag the release"] }, { ...options, now: later });
    expect(updated).toMatchObject({ saved: true, updated: true, id, count: 1 });

    const [skill] = await listUserSkills(s, "u1");
    expect(skill.steps).toEqual(["Run the full test suite", "Tag the release"]);
    expect(skill.created_at).toBe(NOW.toISOString());
    expect(skill.updated_at).toBe(later.toISOString());
  });

  it("does not save the same skill twice, and gives a different one with the same title its own id", async () => {
    const s = await freshStore();
    await saveSkill(s, "u1", "pro", RELEASE, options);

    const twin = await saveSkill(s, "u1", "pro", { ...RELEASE, title: "release checklist for the API." }, options);
    expect(twin).toMatchObject({ saved: true, duplicate: true, id: "my.release-checklist-for-the-api", count: 1 });

    const other = await saveSkill(s, "u1", "pro", { ...RELEASE, steps: ["Ask the user which version to cut", "Tag it"] }, options);
    expect(other).toMatchObject({ saved: true, id: "my.release-checklist-for-the-api-2", count: 2 });
    const third = await saveSkill(s, "u1", "pro", { ...RELEASE, steps: ["Draft the release notes first"] }, options);
    expect(third.id).toBe("my.release-checklist-for-the-api-3");
  });

  it("stops at the plan's limit and names the upgrade, but still updates", async () => {
    const s = await freshStore();
    const titles = ["Release checklist", "Database migration routine", "Changelog entry format"];
    const ids: string[] = [];
    for (const title of titles) ids.push((await saveSkill(s, "u1", "free", { ...RELEASE, title }, options)).id!);

    const fourth = await saveSkill(s, "u1", "free", { ...RELEASE, title: "Incident write up" }, options);
    expect(fourth).toMatchObject({ saved: false, count: 3, limit: 3 });
    expect(fourth.next).toContain("Not saved: this plan keeps 3 saved skills");
    expect(fourth.next).toContain("forget (skill)");
    expect(fourth.next).toContain("https://tact.dev/pricing?buy=pro");
    expect(await listUserSkills(s, "u1")).toHaveLength(3);

    const updated = await saveSkill(s, "u1", "free", { ...RELEASE, id: ids[0], title: "Release checklist, short" }, options);
    expect(updated).toMatchObject({ saved: true, updated: true, count: 3 });

    // Builder has no plan above it: the message still says what to do, with no upgrade link.
    for (let index = 0; index < 500; index += 1) await saveSkill(s, "u3", "builder", { ...RELEASE, title: `Routine number ${index}` }, options);
    const full = await saveSkill(s, "u3", "builder", { ...RELEASE, title: "One routine too many" }, options);
    expect(full.saved).toBe(false);
    expect(full.next).not.toContain("pricing");
  });

  it("cleans what the agent sends and refuses an id that is not a saved skill id", async () => {
    const s = await freshStore();
    const bell = String.fromCharCode(7);
    const zeroWidth = String.fromCharCode(0x200b);
    const saved = await saveSkill(s, "u1", "pro", { ...RELEASE, title: `Release${zeroWidth} checklist${bell}`, steps: [`Run   the\ttests${bell}`] }, options);
    expect(saved.skill?.title).toBe("Release checklist");
    expect(saved.skill?.steps).toEqual(["Run the tests"]);

    await expect(saveSkill(s, "u1", "pro", { ...RELEASE, id: "copy.headline" }, options)).rejects.toThrow();
    await expect(saveSkill(s, "u1", "pro", { ...RELEASE, steps: [] }, options)).rejects.toThrow();
    await expect(saveSkill(s, "u1", "pro", { ...RELEASE, title: "abc" }, options)).rejects.toThrow();
    // A title that is too long is a name: it is cut to length, not refused.
    const long = await saveSkill(s, "u1", "pro", { ...RELEASE, title: "x".repeat(81) }, options);
    expect(long.skill?.title).toBe("x".repeat(80));
  });

  it("counts finished runs for the saved skills they used", async () => {
    const s = await freshStore();
    const { id } = await saveSkill(s, "u1", "pro", RELEASE, options);

    expect(await recordUserSkillOutcome(s, "u1", [id!, "copy.headline", "my.unknown"], true)).toEqual([id]);
    expect(await recordUserSkillOutcome(s, "u1", [id!], false)).toEqual([id]);
    expect((await listUserSkills(s, "u1"))[0]).toMatchObject({ uses: 2, wins: 1 });
    // Another account reporting the same id changes nothing.
    expect(await recordUserSkillOutcome(s, "u2", [id!], true)).toEqual([]);
    expect((await listUserSkills(s, "u1"))[0]).toMatchObject({ uses: 2, wins: 1 });
  });

  it("deletes one skill, or all of an account's", async () => {
    const s = await freshStore();
    const { id } = await saveSkill(s, "u1", "pro", RELEASE, options);
    await saveSkill(s, "u1", "pro", { ...RELEASE, title: "Database migration routine" }, options);
    await saveSkill(s, "u2", "pro", RELEASE, options);

    expect(await deleteUserSkill(s, "u1", "my.nope")).toEqual({ deleted: 0, remaining: 2 });
    expect(await deleteUserSkill(s, "u1", id!)).toEqual({ deleted: 1, remaining: 1 });
    expect(await clearUserSkills(s, "u1")).toBe(1);
    expect(await listUserSkills(s, "u1")).toEqual([]);
    expect(await listUserSkills(s, "u2")).toHaveLength(1);
  });
});

describe("searching both libraries", () => {
  it("puts the user's own skill above a built-in match", async () => {
    const s = await freshStore();
    await saveSkill(s, "u1", "pro", { ...RELEASE, title: "Fix low contrast text our way", when: "When an audit flags contrast" }, options);
    const userSkills = await listUserSkills(s, "u1");

    const without = searchAllSkills("fix low contrast text");
    expect(without[0].skill).toMatchObject({ id: "design.contrast-pass", source: "tact" });

    const mixed = searchAllSkills("fix low contrast text", { userSkills });
    expect(mixed[0].skill).toMatchObject({ id: "my.fix-low-contrast-text-our-way", source: "yours", category: "yours" });
    expect(mixed.some((entry) => entry.skill.id === "design.contrast-pass")).toBe(true);
  });

  it("leaves a saved skill out when nothing in it matches", async () => {
    const s = await freshStore();
    await saveSkill(s, "u1", "pro", RELEASE, options);
    const found = searchAllSkills("fix low contrast text", { userSkills: await listUserSkills(s, "u1") });
    expect(found.every((entry) => entry.skill.source === "tact")).toBe(true);
  });

  it("keeps a project's skill to that project", async () => {
    const s = await freshStore();
    await saveSkill(s, "u1", "pro", { ...RELEASE, scope: "billing-api" }, options);
    const userSkills = await listUserSkills(s, "u1");
    const own = (scope?: string) => searchAllSkills("release checklist", { userSkills, scope }).filter((entry) => entry.skill.source === "yours");

    expect(own("billing-api")).toHaveLength(1);
    expect(own("marketing-site")).toHaveLength(0);
    expect(own()).toHaveLength(1);
  });

  it("lists only the user's skills for the category yours", async () => {
    const s = await freshStore();
    await saveSkill(s, "u1", "pro", RELEASE, options);
    const userSkills = await listUserSkills(s, "u1");
    const yours = searchAllSkills("", { userSkills, category: "yours" });
    expect(yours.map((entry) => entry.skill.id)).toEqual(["my.release-checklist-for-the-api"]);
    expect(searchAllSkills("release", { userSkills, category: "copy" }).every((entry) => entry.skill.source === "tact")).toBe(true);
  });

  it("reads a skill from either library by id", async () => {
    const s = await freshStore();
    await saveSkill(s, "u1", "pro", RELEASE, options);
    const userSkills = await listUserSkills(s, "u1");

    expect(getAnySkill("my.release-checklist-for-the-api", userSkills)).toMatchObject({ source: "yours", steps: RELEASE.steps, check: RELEASE.check });
    expect(getAnySkill("copy.headline", userSkills)).toMatchObject({ id: "copy.headline", source: "tact" });
    expect(getAnySkill("my.release-checklist-for-the-api")).toBeNull();
    expect(getAnySkill("not.a.skill", userSkills)).toBeNull();
  });
});

interface Payload {
  ok: boolean;
  error: { code: string; message: string };
  [key: string]: unknown;
}

async function connect(store: LocalStore, plan: Plan = "pro") {
  const user = await store.upsertUser({ email: `uskill-${Math.random()}@example.com` });
  const server = createTactMcpServer({ store, userId: user.id, apiKeyId: null, plan, appUrl: "https://tact.dev", now: NOW });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "tact-uskill-test", version: "1.0.0" });
  await client.connect(clientTransport);
  return {
    userId: user.id,
    async call(name: string, args: Record<string, unknown>) {
      const result = await client.callTool({ name, arguments: args });
      const text = (result.content as { type: string; text?: string }[]).find((block) => block.type === "text")?.text ?? "";
      return { isError: result.isError === true, text, body: (text.startsWith("{") ? JSON.parse(text) : {}) as Payload };
    },
    async close() {
      await client.close();
      await server.close();
    },
  };
}

describe("saved skills over MCP", () => {
  it("saves a skill, then finds it, reads it, gets it back from start, and deletes it through forget", async () => {
    const store = await freshStore();
    const mine = await connect(store);
    const theirs = await connect(store);
    try {
      const saved = await mine.call("save_skill", RELEASE);
      expect(saved.isError).toBe(false);
      expect(saved.body).toMatchObject({ ok: true, saved: true, id: "my.release-checklist-for-the-api", count: 1, limit: 100 });

      const found = await mine.call("find_skills", { query: "release checklist" });
      const skills = found.body.skills as { id: string; source: string; category: string }[];
      expect(skills[0]).toMatchObject({ id: "my.release-checklist-for-the-api", source: "yours", category: "yours" });
      expect(found.body.saved_skills).toBe(1);
      expect((found.body.categories as { category: string; count: number }[])[0]).toEqual({ category: "yours", count: 1 });

      const listed = await mine.call("find_skills", { category: "yours" });
      expect((listed.body.skills as { id: string }[]).map((skill) => skill.id)).toEqual(["my.release-checklist-for-the-api"]);

      const read = await mine.call("get_skill", { id: "my.release-checklist-for-the-api" });
      expect(read.body.skill).toMatchObject({ source: "yours", steps: RELEASE.steps, check: RELEASE.check });
      expect(read.body.outcomes).toEqual({ wins: 0, losses: 0 });

      const builtIn = await mine.call("get_skill", { id: "copy.headline" });
      expect(builtIn.body.skill).toMatchObject({ id: "copy.headline", source: "tact" });

      const started = await mine.call("start", { request: "cut the next release of the API with the release checklist" });
      const use = started.body.use as { skills: { id: string; source: string; steps: string[] }[] };
      expect(use.skills[0]).toMatchObject({ id: "my.release-checklist-for-the-api", source: "yours", steps: RELEASE.steps });

      // Another account sees none of it.
      expect((await theirs.call("find_skills", { query: "release checklist" })).body.saved_skills).toBe(0);
      expect((await theirs.call("get_skill", { id: "my.release-checklist-for-the-api" })).isError).toBe(true);
      const theirStart = await theirs.call("start", { request: "cut the next release of the API with the release checklist" });
      expect((theirStart.body.use as { skills: { source: string }[] }).skills.every((skill) => skill.source === "tact")).toBe(true);
      expect((await theirs.call("forget", { skill: "my.release-checklist-for-the-api" })).body.skill).toMatchObject({ deleted: 0 });
      expect(await listUserSkills(store, mine.userId)).toHaveLength(1);

      const forgotten = await mine.call("forget", { skill: "my.release-checklist-for-the-api" });
      expect(forgotten.isError).toBe(false);
      expect(forgotten.body.skill).toMatchObject({ deleted: 1, remaining: 0 });
      expect((await mine.call("find_skills", { query: "release checklist" })).body.saved_skills).toBe(0);
      expect((await mine.call("get_skill", { id: "my.release-checklist-for-the-api" })).isError).toBe(true);
    } finally {
      await mine.close();
      await theirs.close();
    }
  });

  it("refuses a skill with no steps or a made-up id without saving anything", async () => {
    const store = await freshStore();
    const mine = await connect(store);
    try {
      expect((await mine.call("save_skill", { ...RELEASE, steps: [] })).isError).toBe(true);
      expect((await mine.call("save_skill", { ...RELEASE, id: "copy.headline" })).isError).toBe(true);
      expect(await listUserSkills(store, mine.userId)).toEqual([]);
    } finally {
      await mine.close();
    }
  });

  it("tells a Free account at its limit what the next plan keeps, with the link", async () => {
    const store = await freshStore();
    const mine = await connect(store, "free");
    try {
      for (const title of ["Release checklist", "Database migration routine", "Changelog entry format"]) {
        expect((await mine.call("save_skill", { ...RELEASE, title })).body.saved).toBe(true);
      }
      const fourth = await mine.call("save_skill", { ...RELEASE, title: "Incident write up" });
      expect(fourth.isError).toBe(false);
      expect(fourth.body.saved).toBe(false);
      expect(fourth.body.next).toContain("https://tact.dev/pricing?buy=pro");
    } finally {
      await mine.close();
    }
  });
});

it("bounds contention, never replays a targeted edit and leaves the last readable copy intact", async () => {
  const store = await freshStore();
  const first = await saveSkill(store, "one", "pro", RELEASE, options);
  let attempts = 0;
  const contended = Object.assign(store, { compareAndSetSkills: async () => { attempts++; return false; } });
  await expect(saveSkill(contended, "one", "pro", { ...RELEASE, title: "Review a document" }, options))
    .rejects.toMatchObject({ status: 409, code: "skills_changed" });
  expect(attempts).toBe(4);
  await expect(saveSkill(contended, "one", "pro", { ...RELEASE, id: first.id, title: "Changed title" }, options))
    .rejects.toMatchObject({ status: 409 });
  expect(attempts).toBe(5);
  expect(await listUserSkills(store, "one")).toMatchObject([{ title: RELEASE.title }]);
});
