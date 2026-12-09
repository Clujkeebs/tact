import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_SUPPORT_EMAIL, supportEmail, supportMailto } from "../src/lib/support";

describe("support address", () => {
  afterEach(() => {
    delete process.env.SUPPORT_EMAIL;
  });

  it("publishes a real mailbox by default rather than a placeholder", () => {
    delete process.env.SUPPORT_EMAIL;

    expect(supportEmail()).toBe(DEFAULT_SUPPORT_EMAIL);
    expect(DEFAULT_SUPPORT_EMAIL).toMatch(/^[^@\s]+@[^@\s.]+\.[^@\s]+$/);
    expect(DEFAULT_SUPPORT_EMAIL).not.toContain(".example");
  });

  it("lets the operator route support mail elsewhere", () => {
    process.env.SUPPORT_EMAIL = " help@tact.dev ";

    expect(supportEmail()).toBe("help@tact.dev");
    expect(supportMailto("Refund request")).toBe("mailto:help@tact.dev?subject=Refund%20request");
    expect(supportMailto()).toBe("mailto:help@tact.dev");
  });
});
