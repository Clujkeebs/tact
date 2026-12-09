import { describe, expect, it } from "vitest";
import { contrastWarnings } from "../src/lib/projects/contrast";
import { newAgentActivity, setPath, withPending } from "../src/lib/projects/sync";
import { buildTemplate, parseTemplateSlug } from "../src/lib/templates/catalog";
import type { PageDoc } from "../src/lib/templates/types";
import type { ProjectActivity } from "../src/lib/types";

const doc = buildTemplate(parseTemplateSlug("saas-landing--devtools--signature")!) as PageDoc;

describe("Studio browser sync", () => {
  it("shows the agent's change while the person still has unsaved typing", () => {
    // The person's save is in flight; the agent changes the button; the person keeps typing the headline.
    const server = setPath(setPath(doc, "content.headline", "Ship faster"), "content.cta", "Open a preview");
    const merged = withPending(server, { "content.headline": "Ship faster now" });
    expect(merged.content.cta).toBe("Open a preview");
    expect(merged.content.headline).toBe("Ship faster now");
    expect(doc.content.headline).not.toBe("Ship faster now");
  });

  it("returns the server copy untouched when nothing is waiting", () => {
    expect(withPending(doc, {})).toBe(doc);
  });

  it("announces agent edits that arrive in the response to the person's own save", () => {
    const activity: ProjectActivity[] = [
      { at: "2026-12-09T18:07:02.874Z", by: "user", summary: "Edited name" },
      { at: "2026-12-09T18:07:02.328Z", by: "agent", summary: "New tagline" },
      { at: "2026-12-09T18:06:11.294Z", by: "agent", summary: "Rewrote the headline" },
    ];
    expect(newAgentActivity(activity, "2026-12-09T18:06:11.294Z").map((a) => a.summary)).toEqual(["New tagline"]);
    expect(newAgentActivity(activity, "2026-12-09T18:07:02.874Z")).toEqual([]);
    expect(newAgentActivity(activity, undefined)).toHaveLength(2);
  });
});

describe("Studio contrast warnings", () => {
  it("flags a button the agent made unreadable, for both sides", () => {
    const orange = setPath(setPath(doc, "style.roles.accent", "#F97316"), "style.roles.accentText", "#FFFFFF");
    expect(contrastWarnings(orange)).toEqual(["Button text contrast is 2.80:1; WCAG AA needs 4.5:1."]);
    expect(contrastWarnings(doc)).toEqual([]);
  });
});
