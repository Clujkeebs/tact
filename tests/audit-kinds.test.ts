import { describe, expect, it } from "vitest";
import { auditPage } from "../src/lib/tools/audit-page";
import { verifyFix } from "../src/lib/tools/verify-fix";

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i % 50}`).join(" ");
const article = `<!doctype html><html lang="en"><head><title>Why agents repeat the same mistake twice</title>
<meta name="description" content="Coding agents forget between sessions. How to turn each fix into a lesson the next run starts with, step by step.">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta property="og:type" content="article"><meta property="og:title" content="x"></head>
<body><header><nav><a href="/">Home</a></nav></header><main><article><h1>Why agents repeat mistakes</h1>
<h2>Why</h2><p>${words(200)}</p><h2>Fix</h2><p>${words(200)}</p><p><a href="/signup">Start free</a></p></article></main>
<footer><a href="/privacy">Privacy</a> <a href="mailto:hi@example.com">Contact</a></footer></body></html>`;
const LANDING_ONLY = ["testimonials-missing", "social-proof-missing", "trust-none", "risk-reducer-missing", "cta-below-fold", "form-missing"];

describe("audit_page grades a page by what it is for", () => {
  it("detects an article and skips landing-only checks, saying why", async () => {
    const out = await auditPage({ html: article, goal: "signup" });
    expect(out.page.kind).toBe("article");
    expect(out.page.detected_from).toBe("article markup");
    const ids = out.findings.map((f) => f.id);
    for (const id of LANDING_ONLY) expect(ids).not.toContain(id);
    expect(out.page.skipped.map((s) => s.id)).toEqual(expect.arrayContaining(LANDING_ONLY));
    for (const s of out.page.skipped) expect(s.why.length).toBeGreaterThan(10);
  });

  it("still applies every check when the same page is declared a landing page", async () => {
    const asLanding = await auditPage({ html: article, goal: "signup", kind: "landing" });
    const asArticle = await auditPage({ html: article, goal: "signup" });
    expect(asLanding.page.skipped).toEqual([]);
    expect(asLanding.findings.map((f) => f.id)).toEqual(expect.arrayContaining(["testimonials-missing", "social-proof-missing"]));
    expect(asArticle.scores.overall).toBeGreaterThan(asLanding.scores.overall);
  });

  it("treats goal read as an article and a short sign-in page as an app", async () => {
    const plain = article.replace('<meta property="og:type" content="article">', "").replace(/<\/?article>/g, "");
    expect((await auditPage({ html: plain, goal: "read" })).page.kind).toBe("article");
    expect((await auditPage({ html: plain, goal: "signup" })).page.kind).toBe("landing");
    const signIn = `<html lang="en"><head><title>Sign in to your account dashboard</title></head><body><h1>Sign in</h1><form><input type="email"><input type="password"><button>Sign in</button></form></body></html>`;
    const app = await auditPage({ html: signIn, goal: "signup" });
    expect(app.page.kind).toBe("app");
    expect(app.findings.map((f) => f.id)).not.toContain("thin-content");
  });

  it("verify_fix grades both sides as the same kind", async () => {
    const before = article;
    const after = article.replace('<meta property="og:type" content="article">', "").replace(/<\/?article>/g, "");
    const out = await verifyFix({ before_html: before, after_html: after, goal: "signup" });
    // Without alignment the after page would be graded as a landing page and pick up landing-only findings.
    expect(out.introduced.map((f) => f.id)).not.toEqual(expect.arrayContaining(["testimonials-missing"]));
  });
});
