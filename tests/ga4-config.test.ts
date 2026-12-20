import { afterEach, describe, expect, it, vi } from "vitest";

describe("Tact GA4 config", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

  it("does not enable without a separate switch or with an invalid ID", async () => {
    vi.stubEnv("NEXT_PUBLIC_TACT_GA4_MEASUREMENT_ID", "G-TEST123456");
    vi.stubEnv("NEXT_PUBLIC_TACT_GA4_ENABLED", "false");
    expect((await import("../src/lib/ga4-config")).GA4_ID).toBe("");
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_TACT_GA4_ENABLED", "true");
    vi.stubEnv("NEXT_PUBLIC_TACT_GA4_MEASUREMENT_ID", "unexpected");
    expect((await import("../src/lib/ga4-config")).GA4_ID).toBe("");
  });

  it("allows only canonical static public locations", async () => {
    const { publicPageLocation } = await import("../src/lib/ga4-config");
    expect(publicPageLocation("/pricing")).toBe("https://www.tactmcp.com/pricing");
    for (const path of ["/login?secret=example", "/login#secret", "/dashboard", "/r/example", "https://different.test/"]) {
      expect(publicPageLocation(path)).toBeNull();
    }
  });
});
