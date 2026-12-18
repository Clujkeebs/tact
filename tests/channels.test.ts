import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { channelOf, channelReport, recordChannelSignup } from "../src/lib/channels";
import { LocalStore } from "../src/lib/store";

describe("signups by channel", () => {
  it("names the channel from the campaign, a referral, or direct", () => {
    expect(channelOf({ source: "X", medium: "paid", campaign: "Launch Week" }, false)).toBe("x / paid / launch-week");
    expect(channelOf({ source: "x" }, true)).toBe("referral");
    expect(channelOf(null, false)).toBe("direct");
  });

  it("counts signups per channel per month, most first", async () => {
    const store = new LocalStore(mkdtempSync(join(tmpdir(), "chan-")));
    const now = new Date("2026-12-16T00:00:00Z");
    for (const channel of ["direct", "x / paid", "direct", "referral", "direct"]) await recordChannelSignup(store, channel, now);
    await recordChannelSignup(store, "reddit", new Date("2026-11-20T00:00:00Z"));
    const [december, november] = await channelReport(store, now);
    expect(december).toEqual({ month: "2026-12", rows: [{ channel: "direct", signups: 3 }, { channel: "x / paid", signups: 1 }, { channel: "referral", signups: 1 }] });
    expect(november.rows).toEqual([{ channel: "reddit", signups: 1 }]);
  });
});
