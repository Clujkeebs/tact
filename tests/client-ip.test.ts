import { describe, expect, it } from "vitest";
import { clientIp } from "../src/lib/api/http";

function request(headers: Record<string, string>): Request {
  return new Request("https://tact.test/api/demo/pick_fonts", { headers });
}

describe("clientIp", () => {
  it("prefers headers the platform sets from the connection", () => {
    expect(
      clientIp(
        request({
          "x-real-ip": "203.0.113.9",
          "x-forwarded-for": "1.1.1.1, 203.0.113.9",
        }),
      ),
    ).toBe("203.0.113.9");
    expect(clientIp(request({ "x-vercel-forwarded-for": "198.51.100.7, 203.0.113.9" }))).toBe(
      "203.0.113.9",
    );
  });

  it("takes the proxy-appended hop, never the spoofable first entry", () => {
    // A client that sends its own x-forwarded-for gets its value on the left;
    // the proxy appends the real address on the right.
    expect(clientIp(request({ "x-forwarded-for": "1.2.3.4, 203.0.113.9" }))).toBe("203.0.113.9");
    expect(clientIp(request({ "x-forwarded-for": "1.2.3.4" }))).toBe("1.2.3.4");
  });

  it("normalises IPv6 brackets and IPv4 ports, and survives junk", () => {
    expect(clientIp(request({ "x-real-ip": "[2001:db8::1]:443" }))).toBe("2001:db8::1");
    expect(clientIp(request({ "x-real-ip": "203.0.113.9:51234" }))).toBe("203.0.113.9");
    expect(clientIp(request({}))).toBe("unknown");
    expect(clientIp(request({ "x-real-ip": "   " }))).toBe("unknown");
    expect(clientIp(request({ "x-real-ip": "x".repeat(200) }))).toHaveLength(64);
  });
});
