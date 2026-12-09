import { describe, expect, it } from "vitest";
import { createSessionValue } from "../src/lib/auth/session";
import { verifySessionValueEdge } from "../src/lib/auth/session-edge";

const SECRET = "test-secret-at-least-16-chars";

describe("verifySessionValueEdge", () => {
  it("accepts a session signed by the Node signer", async () => {
    expect(await verifySessionValueEdge(createSessionValue("user-1", SECRET), SECRET)).toBe(true);
  });

  it("rejects a wrong secret, a tampered body, expiry and junk", async () => {
    const value = createSessionValue("user-1", SECRET);
    const [body, signature] = value.split(".");
    expect(await verifySessionValueEdge(value, "another-secret-of-16+")).toBe(false);
    expect(await verifySessionValueEdge(`${body}x.${signature}`, SECRET)).toBe(false);
    expect(await verifySessionValueEdge(createSessionValue("user-1", SECRET, 0, 1), SECRET)).toBe(false);
    expect(await verifySessionValueEdge("", SECRET)).toBe(false);
    expect(await verifySessionValueEdge("no-dot", SECRET)).toBe(false);
  });
});
