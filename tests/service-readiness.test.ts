import { describe, expect, it } from "vitest";
import { Acceptance, assess, deliveryFor, Intent } from "../src/lib/agent/readiness";

const revision = "art123456";
const identity = { artifact: "website", audience: "teams", entry: "quote form", environment: "staging", asset: "none" };
const intent = Intent.parse({ ...identity, site_goal: "service_intake", integration: "none", capabilities: ["Design", "Fabrication"] });
const pass = (observed: string) => ({ passed: true, observed });
const result = {
  submitted: pass("Visitor submitted a sample quote"), fresh_session: pass("New login found the same quote"),
  owner_read: pass("Owner saw quote details"), outsider_denied: pass("Guest received forbidden"),
  claims_checked: pass("All work attributed to approved sources"),
  projects: [
    { capability: "Design", source: "Lamp drawings", basis: "public_work", result: pass("Compared published sketches to the lamp") },
    { capability: "Fabrication", source: "Assembly guide", basis: "owner_confirmed", result: pass("Matched assembly photos to the build") },
  ],
  review: { author: "maker", reviewer: "tester", revision, ui: pass("Button visible at 320px"), content: pass("Both services link to matching examples") },
};
function gaps(service = {}, overrides = {}) {
  return assess(intent, revision, Acceptance.parse({
    ...identity, revision, entry_result: pass("Form loaded"), visual_result: pass("Mobile layout checked"),
    environment_result: pass("Staging build confirmed"), functional_result: pass("Form validates inputs"),
    backend_result: pass("Server created a quote"), service_result: { ...result, ...service }, ...overrides,
  }), true).gaps;
}

describe("service intake", () => {
  it("accepts traceable project coverage for every requested capability", () => expect(gaps()).toEqual([]));
  it.each(["submitted", "fresh_session", "owner_read", "outsider_denied", "claims_checked", "review"])("requires %s", key => {
    expect(gaps({ [key]: undefined }).length).toBeGreaterThan(0);
  });
  it("rejects more pages for a single capability or invented examples", () => {
    const [design, fabrication] = result.projects;
    expect(gaps({ projects: [design, { ...design, source: "Extra gallery page" }] })).toContain("project coverage");
    expect(gaps({ projects: [design, { ...fabrication, basis: "fictional" }] })).toContain("project coverage");
    expect(gaps({ claims_checked: { passed: false, observed: "Unsupported testimonial" } })).toContain("supported claims");
  });
  it("rejects self review, stale review, recycled observations and a negative verdict", () => {
    for (const change of [{ reviewer: "maker" }, { revision: "art000000" }, { ui: result.review.content },
      { content: { passed: false, observed: "No evidence for design work" } }]) {
      expect(gaps({ review: { ...result.review, ...change } }).length).toBeGreaterThan(0);
    }
  });
  it("separates deployment and server proof", () => {
    expect(gaps({}, { environment: "preview", backend_result: undefined })).toEqual(["environment", "server handling"]);
  });
  it("defaults to preview, respects staging and resists a static downgrade", () => {
    const request = "Create a full-stack client acquisition site";
    expect(deliveryFor(request)?.environment).toBe("preview");
    expect(deliveryFor(request + " for production-like testing")?.environment).toBe("staging");
    expect(deliveryFor(request + " in production")?.environment).toBe("production");
    expect(deliveryFor(request, { ...intent, site_goal: "static_contact" })?.site_goal).toBe("service_intake");
    expect(deliveryFor("Build a storefront")?.artifact).toBe("storefront");
  });
  it.each(["Create a website", "Build a service site without a backend", "How to build a full-stack service website?",
    "Plan how to build a portfolio with saved inquiries"])("does not assume backed intake for %s", request => {
    expect(deliveryFor(request)).toBeUndefined();
  });
});
