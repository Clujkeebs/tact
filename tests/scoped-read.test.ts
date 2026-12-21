import { expect, it, vi } from "vitest";
import { run } from "../bin/tact.mjs";

const ref = "a".repeat(40);
const source = { provider: "github", repo: "sample/project", directory: "src", query: "card", ref, select: ["card.ts"] };
const file = { name: "card.ts", path: "src/card.ts", size: 4, type: "file" };

async function inspect(selection: object, replies: Response[]) {
  const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    expect(String(url)).not.toContain("untrusted.example");
    expect(init?.redirect).toBe("error");
    expect(JSON.stringify(init?.headers)).not.toContain("synthetic-key");
    return replies.shift()!;
  });
  const io = { log: vi.fn(), error: vi.fn() };
  const code = await run(["inspect", "--input", JSON.stringify(selection)], { TACT_API_KEY: "synthetic-key" }, io, fetcher);
  return { result: JSON.parse(io.log.mock.calls[0][0]), calls: fetcher.mock.calls, code };
}

it("lists only one GitHub directory and fetches only pinned, matched selections", async () => {
  const { calls, result, code } = await inspect(source, [Response.json([file]), new Response("test")]);
  expect(code).toBe(0);
  expect(calls.map(c => c[0])).toEqual(["src","src/card.ts"].map(path => "https://api.github.com/repos/sample/project/contents/" + path + "?ref=" + ref));
  expect(result.files).toEqual([{ name: "card.ts", text: "test" }]);
  expect(result.receipt).toMatchObject({ calls: 2, rows: 1, files: 1, actual_tokens: null });
  const listing = await inspect({ ...source, select: [] }, [Response.json([file])]);
  expect(listing.calls).toHaveLength(1);
  expect(listing.result.files).toEqual([]);
});

it("rebuilds GitLab pages and checks size via HEAD before raw reads", async () => {
  const gitlab = { ...source, provider: "gitlab", repo: "group/sub/repo" };
  const page = () => Response.json([{ ...file, type: "blob", mode: "100644" }]);
  const { calls, result } = await inspect(gitlab, [
    Response.json([], { headers: { "x-next-page": "2" } }), page(),
    new Response(null, { headers: { "x-gitlab-size": "4" } }), new Response("test"),
  ]);
  expect(calls[1][0]).toContain("group%2Fsub%2Frepo/repository/tree?path=src&ref=" + ref + "&per_page=20&page=2");
  expect(calls[2][1]?.method).toBe("HEAD");
  expect(calls[3][0]).toContain("files/src%2Fcard.ts/raw?ref=" + ref);
  expect(result.files[0].text).toBe("test");
  const denied = await inspect(gitlab, [page(), new Response(null)]);
  expect(denied.calls).toHaveLength(2);
  expect(denied.result.status).toBe("paused");
});

it("reports only the first Bitbucket page without guessing or echoing opaque continuations", async () => {
  const bb = { ...source, provider: "bitbucket" };
  const base = "https://api.bitbucket.org/2.0/repositories/sample/project/src/" + ref + "/src/";
  const values = [{ ...file, type: "commit_file" }];
  for (const next of [base + "?cursor=opaque-marker", "https://untrusted.example/opaque-marker"]) {
    const paused = await inspect(bb, [Response.json({ next, values })]);
    expect(paused.calls).toHaveLength(1);
    expect(paused.calls[0][0]).toBe(base + "?pagelen=20");
    expect(paused.code).toBe(1);
    expect(paused.result).toMatchObject({ status: "paused", reason: "partial_first_page", nextPage: null,
      matches: [{ name: "card.ts", bytes: 4 }], files: [], receipt: { calls: 1, rows: 1, files: 0 } });
    expect(JSON.stringify(paused.result)).not.toContain("opaque-marker");
  }
  expect((await inspect({ ...bb, page: 2 }, [])).calls).toHaveLength(0);
  const { calls, result } = await inspect(bb, [Response.json({ values }), new Response("test")]);
  expect(calls[1][0]).toBe(base + "card.ts");
  expect(result.files[0].text).toBe("test");
});

it("refuses unsafe or bulk scope before I/O and oversized or unrelated files before content", async () => {
  for (const change of [{ ref: "main" }, { repo: "../secret" }, { directory: "." }, { query: "*" },
    { select: ["card.ts","card2.ts","card3.ts"] }, { token: "forbidden" }, { directory: "src/../test" }]) {
    const refusal = await inspect({ ...source, ...change }, []);
    expect(refusal.calls).toHaveLength(0);
    expect(refusal.code).toBe(1);
  }
  for (const data of [[{ ...file, size: 10 ** 9 }], [{ ...file, path: "else/card.ts" }], Array(41).fill(file)]) {
    const refusal = await inspect(source, [Response.json(data)]);
    expect(refusal.calls).toHaveLength(1);
    expect(refusal.result.files).toBeUndefined();
  }
  const large = await inspect(source, [Response.json([file]), new Response("too large")]);
  expect(large.result.status).toBe("paused");
  expect(large.result.files).toBeUndefined();
});

it("bounds a huge local task, resumes at a UTF-8 boundary and refuses a changed source", async () => {
  const fs = await import("node:fs/promises");
  const dir = await fs.mkdtemp((await import("node:os")).tmpdir() + "/tact-intake-");
  const path = dir + "/task";
  const io = { log: vi.fn(), error: vi.fn() };
  const fetcher = vi.fn();
  const args = ["intake", "--input-file", path];
  try {
    await fs.writeFile(path, "x".repeat(4095) + "🧭TODO keep local" + "y".repeat(2_000_000));
    expect(await run(args, {}, io, fetcher)).toBe(0);
    const first = JSON.parse(io.log.mock.calls[0][0]);
    expect(first).toMatchObject({ status: "paused", bytesRead: 4096, cursor: { offset: 4095 } });
    const cursor = JSON.stringify(first.cursor);
    expect(cursor).not.toContain("task");
    const resume = [...args, "--input", cursor];
    expect(await run(resume, {}, io, fetcher)).toBe(0);
    expect(JSON.parse(io.log.mock.calls[1][0]).text).toMatch(/^🧭TODO keep local/);
    await fs.appendFile(path, "new");
    expect(await run(resume, {}, io, fetcher)).toBe(1);
    expect(fetcher).not.toHaveBeenCalled();
  } finally {
    await fs.rm(dir, { recursive: true });
  }
});

it("stops the whole selection before a second call when the shared deadline is exhausted", async () => {
  const clock = vi.spyOn(performance, "now");
  let elapsed = 0;
  clock.mockImplementation(() => elapsed);
  try {
    const fetcher = vi.fn(async () => {
      elapsed = 8001;
      return Response.json([file]);
    });
    const io = { log: vi.fn(), error: vi.fn() };
    expect(await run(["inspect", "--input", JSON.stringify(source)], {}, io, fetcher)).toBe(1);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(JSON.parse(io.log.mock.calls[0][0]).receipt.files).toBe(0);
  } finally {
    clock.mockRestore();
  }
});

it("charges both listing pages, HEAD checks and two raw files to one receipt", async () => {
  const selection = { ...source, provider: "gitlab", select: ["card.ts", "card2.ts"] };
  const entries = selection.select.map(name => ({ name, path: "src/" + name, type: "blob", mode: "100644" }));
  const head = () => new Response(null, { headers: { "x-gitlab-size": "4" } });
  const { result, calls } = await inspect(selection, [
    Response.json([entries[0]], { headers: { "x-next-page": "2" } }), Response.json([entries[1]]),
    head(), head(), new Response("test"), new Response("more"),
  ]);
  expect(calls.map(call => call[1]?.method)).toEqual(["GET", "GET", "HEAD", "HEAD", "GET", "GET"]);
  expect(result.receipt).toMatchObject({ calls: 6, files: 2, rows: 2 });
  expect(result.receipt.bytes).toBe(JSON.stringify(entries).length + 9);
});
