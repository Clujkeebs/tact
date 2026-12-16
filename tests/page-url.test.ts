import { describe, expect, it } from "vitest";
import { AuditPageInput, toPageUrl, VerifyFixInput } from "../src/lib/tools/schemas";

// The home page demo's audit box takes whatever a visitor types. "tactmcp.com" was refused as an
// invalid URL, so the demo looked broken for anyone who left out https://.
describe("page URLs as people type them", () => {
  it.each([
    ["tactmcp.com", "https://tactmcp.com/"],
    ["  www.example.com/pricing ", "https://www.example.com/pricing"],
    ["example.com:8080/x", "https://example.com:8080/x"],
    ["//cdn.example.com", "https://cdn.example.com/"],
    ["http://example.com", "http://example.com"],
    ["https://before.example.com", "https://before.example.com"],
    ["localhost:3000", "https://localhost:3000/"],
  ])("reads %s as %s", (typed, url) => {
    expect(toPageUrl(typed)).toBe(url);
  });

  it.each(["", "hello", "not a url", "javascript:alert(1)", "ftp://example.com", "mailto:a@b.co"])("refuses %s", (typed) => {
    expect(toPageUrl(typed)).toBeNull();
  });

  it("lets audit_page and verify_fix take a bare host", () => {
    expect(AuditPageInput.safeParse({ url: "tactmcp.com" }).success).toBe(true);
    expect(AuditPageInput.safeParse({ url: "hello" }).success).toBe(false);
    expect(VerifyFixInput.safeParse({ before_url: "example.com", after_url: "www.example.com" }).success).toBe(true);
  });
});
