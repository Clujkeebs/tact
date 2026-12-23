import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const lookup = vi.fn();
vi.mock("node:dns/promises", () => ({ lookup, default: { lookup } }));

import { FetchStatusError, safeFetchHtml, safeFetchText, UnsafeUrlError } from "../src/lib/fetch-safe";

const fetchMock = vi.fn();
const text = (body: BodyInit | null, type = "text/plain; charset=utf-8", status = 200) => new Response(body, { status, headers: { "content-type": type } });
const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });

beforeEach(() => {
  lookup.mockReset().mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("safeFetchText", () => {
  it.each(["text/plain", "text/markdown", "application/xml", "text/xml; charset=utf-8"])("reads %s", async (type) => {
    fetchMock.mockResolvedValue(text("User-agent: *", type));
    expect(await safeFetchText("https://acme.example/robots.txt")).toMatchObject({ status: 200, text: "User-agent: *", bytes: 13, truncated: false, finalUrl: "https://acme.example/robots.txt" });
  });

  it.each(["text/html", "application/json", "application/pdf", ""])("refuses %s", async (type) => {
    fetchMock.mockResolvedValue(text("x", type));
    await expect(safeFetchText("https://acme.example/robots.txt")).rejects.toThrow(/Expected a text or XML file/);
  });

  it("cuts the body at 200,000 bytes and never reads past it, whatever the caller asks", async () => {
    let sent = 0;
    const body = new ReadableStream({ pull(controller) { sent += 50_000; controller.enqueue(new Uint8Array(50_000).fill(97)); } });
    fetchMock.mockResolvedValue(text(body));
    const out = await safeFetchText("https://acme.example/sitemap.xml", { maxBytes: 5_000_000 });
    expect(out).toMatchObject({ bytes: 200_000, truncated: true });
    expect(out.text).toHaveLength(200_000);
    expect(sent).toBeLessThanOrEqual(350_000);
  });

  it.each(["http://127.0.0.1/robots.txt", "http://169.254.169.254/latest", "http://localhost/robots.txt", "http://[::1]/", "http://[fe90::1]/", "http://[febf::1]/", "http://[fec0::1]/", "http://[ff02::1]/", "http://198.18.0.1/", "https://user:pass@acme.example/", "ftp://acme.example/robots.txt", "file:///etc/passwd"])("refuses %s before any request", async (url) => {
    await expect(safeFetchText(url)).rejects.toBeInstanceOf(UnsafeUrlError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a name that resolves to a private address", async () => {
    lookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }, { address: "10.0.0.5", family: 4 }]);
    await expect(safeFetchText("https://acme.example/robots.txt")).rejects.toThrow(/private address/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("checks every redirect hop again", async () => {
    fetchMock.mockResolvedValueOnce(redirect("https://169.254.169.254/x"));
    await expect(safeFetchText("https://acme.example/robots.txt")).rejects.toThrow(/Private IP/);
    fetchMock.mockResolvedValueOnce(redirect("http://acme.example/robots.txt"));
    await expect(safeFetchText("https://acme.example/robots.txt")).rejects.toThrow(/downgrade/);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    fetchMock.mockResolvedValueOnce(redirect("/r.txt")).mockResolvedValueOnce(text("ok"));
    expect((await safeFetchText("https://acme.example/robots.txt")).finalUrl).toBe("https://acme.example/r.txt");
  });

  it("stops after three redirects", async () => {
    fetchMock.mockImplementation(async () => redirect("/again"));
    await expect(safeFetchText("https://acme.example/robots.txt")).rejects.toThrow(/Too many redirects/);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("keeps the status of a refused file", async () => {
    fetchMock.mockResolvedValue(text("no", "text/plain", 503));
    const error = await safeFetchText("https://acme.example/robots.txt").catch((e) => e);
    expect(error).toBeInstanceOf(FetchStatusError);
    expect(error.status).toBe(503);
  });

  it("gives up after 5 seconds, on a slow lookup as well as a slow server", async () => {
    vi.useFakeTimers();
    lookup.mockReturnValue(new Promise(() => undefined));
    const slow = safeFetchText("https://acme.example/robots.txt", { timeoutMs: 60_000 }).catch((e) => e);
    await vi.advanceTimersByTimeAsync(5000);
    expect((await slow).message).toBe("Timed out after 5000ms fetching acme.example.");
  });

  it("leaves safeFetchHtml refusing plain text", async () => {
    fetchMock.mockResolvedValue(text("User-agent: *"));
    await expect(safeFetchHtml("https://acme.example/robots.txt")).rejects.toThrow(/Expected an HTML page/);
    fetchMock.mockResolvedValue(text("<p>hi</p>", "text/html"));
    expect((await safeFetchHtml("https://acme.example/")).html).toBe("<p>hi</p>");
  });
});
