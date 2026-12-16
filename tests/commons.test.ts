import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  clearAccountFromCommons,
  contributeLesson,
  MIN_ACCOUNTS,
  scrub,
  setSharing,
  shareable,
  sharedLessonsFor,
  sharingEnabled,
} from "../src/lib/agent/commons";
import { finishRun, startRun } from "../src/lib/agent/run";
import { LocalStore } from "../src/lib/store/local";

const store = () => new LocalStore(mkdtempSync(join(tmpdir(), "tact-commons-")));
const options = { appUrl: "https://tact.test", now: new Date("2026-12-16T00:00:00.000Z") };

const LESSON = "When the Stripe webhook returns 400 on signature check: the body was parsed as JSON first. Fix: read the raw request body before verifying the signature";
const QUERY = "fix the stripe webhook signature bug in checkout";

describe("scrub", () => {
  it("takes out emails, links, home paths, IPs, keys and long ids", () => {
    const text = scrub(
      "When deploy fails for kim@acme.io at https://acme.io/x from /Users/kim/acme/app on 10.0.0.12:5432 with sk_live_abcdefgh12345678 and id 7f3a9c2e8b1d4f6a0c5e7b9d2a4f6c8e: token. Fix: rotate it",
    );
    expect(text).not.toMatch(/kim@acme\.io|https:\/\/acme|\/Users\/kim|10\.0\.0\.12|sk_live|7f3a9c2e/);
    expect(text).toContain("[email]");
    expect(text).toContain("[link]");
    expect(text).toContain("[path]");
    expect(text).toContain("[ip]");
    expect(text).toContain("[secret]");
  });

  it("keeps ordinary technical words", () => {
    expect(scrub(LESSON)).toBe(LESSON);
  });
});

describe("shareable", () => {
  it("shares only solved lessons that still say something once scrubbed", () => {
    expect(shareable(LESSON)).toBe(true);
    expect(shareable("Unsolved: the build fails on CI. Unknown cause")).toBe(false);
    expect(shareable(scrub("When kim@a.io sent https://a.io/x to 1.2.3.4: x. Fix: y"))).toBe(false);
  });
});

describe("shared lessons", () => {
  it("are not shown until MIN_ACCOUNTS different accounts report the same problem", async () => {
    const s = store();
    expect(MIN_ACCOUNTS).toBe(2);
    await contributeLesson(s, "a", { text: LESSON, kind: "bugfix" });
    await contributeLesson(s, "a", { text: LESSON, kind: "bugfix" });
    // One account twice is still one account.
    expect(await sharedLessonsFor(s, "c", QUERY, "bugfix")).toEqual([]);

    await contributeLesson(s, "b", { text: LESSON.replace("returns 400", "returns a 400"), kind: "bugfix" });
    const shown = await sharedLessonsFor(s, "c", QUERY, "bugfix");
    expect(shown).toHaveLength(1);
    expect(shown[0]).toContain("raw request body");
    expect(shown[0]).toContain("seen by 2 Tact users");
  });

  it("are not echoed back to an account that already reported them", async () => {
    const s = store();
    await contributeLesson(s, "a", { text: LESSON, kind: "bugfix" });
    await contributeLesson(s, "b", { text: LESSON, kind: "bugfix" });
    expect(await sharedLessonsFor(s, "a", QUERY, "bugfix")).toEqual([]);
  });

  it("only match requests about the same thing", async () => {
    const s = store();
    await contributeLesson(s, "a", { text: LESSON, kind: "bugfix" });
    await contributeLesson(s, "b", { text: LESSON, kind: "bugfix" });
    expect(await sharedLessonsFor(s, "c", "design a landing page for my bakery", "page")).toEqual([]);
  });

  it("stop in both directions when an account turns sharing off", async () => {
    const s = store();
    expect(await sharingEnabled(s, "a")).toBe(true);
    await setSharing(s, "a", false);
    expect(await sharingEnabled(s, "a")).toBe(false);
    expect(await contributeLesson(s, "a", { text: LESSON, kind: "bugfix" })).toBe(false);

    await contributeLesson(s, "b", { text: LESSON, kind: "bugfix" });
    await contributeLesson(s, "c", { text: LESSON, kind: "bugfix" });
    expect(await sharedLessonsFor(s, "a", QUERY, "bugfix")).toEqual([]);
    await setSharing(s, "a", true);
    expect(await sharedLessonsFor(s, "a", QUERY, "bugfix")).toHaveLength(1);
  });

  it("lose a deleted account's code, and a lesson only it reported goes with it", async () => {
    const s = store();
    await contributeLesson(s, "a", { text: LESSON, kind: "bugfix" });
    await contributeLesson(s, "b", { text: LESSON, kind: "bugfix" });
    await contributeLesson(s, "a", { text: "When the Vite build runs out of memory on CI: too many chunks. Fix: set build.chunkSizeWarningLimit and split vendor", kind: "bugfix" });

    expect(await clearAccountFromCommons(s, "a")).toBe(2);
    // The webhook lesson was in a's words, so it went with a; it comes back once two accounts report it again.
    expect(await sharedLessonsFor(s, "c", QUERY, "bugfix")).toEqual([]);
    await contributeLesson(s, "b", { text: LESSON, kind: "bugfix" });
    expect(await sharedLessonsFor(s, "c", QUERY, "bugfix")).toEqual([]);
    await contributeLesson(s, "d", { text: LESSON, kind: "bugfix" });
    expect(await sharedLessonsFor(s, "c", QUERY, "bugfix")).toHaveLength(1);
    expect(await sharedLessonsFor(s, "c", "vite build memory chunks on CI", "bugfix")).toEqual([]);
  });

  it("keep none of a deleted account's wording, even where another account reported the same problem", async () => {
    const s = store();
    await contributeLesson(s, "a", { text: LESSON.replace("Stripe", "Zebracorn"), kind: "bugfix" });
    await contributeLesson(s, "b", { text: LESSON.replace("Stripe", "Quokkafly"), kind: "bugfix" });
    await clearAccountFromCommons(s, "a");
    const left = JSON.stringify((await s.cacheGet("learn:commons:v1"))?.output ?? []);
    expect(left).not.toContain("Zebracorn");
  });

  it("flow from one account's finish into another account's start", async () => {
    const s = store();
    for (const user of ["a", "b"]) {
      const run = await startRun(s, user, "pro", { request: QUERY, project: `shop-${user}` }, options);
      await finishRun(
        s,
        user,
        "pro",
        {
          run: run.run,
          outcome: "done",
          summary: "Fixed the webhook",
          evidence: { tests: "passed", proof: "stripe trigger checkout.session.completed returned 200" },
          problems: [
            {
              what: "The Stripe webhook returns 400 on signature check",
              cause: "the body was parsed as JSON first",
              fix: "read the raw request body before verifying the signature",
            },
          ],
        },
        options,
      );
    }
    const third = await startRun(s, "c", "pro", { request: QUERY, project: "store-c" }, options);
    expect(third.know.from_others?.[0]).toContain("raw request body");

    // Not for someone working on something else.
    const other = await startRun(s, "d", "pro", { request: "build a landing page for my coffee app", project: "cafe" }, options);
    expect(other.know.from_others).toBeUndefined();
  });
});
