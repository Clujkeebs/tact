// One explicit, read-only operation. Never use a caller-provided host, URL,
// credential, provider continuation URL or recursive tree.
const limits = Object.freeze({ calls: 6, files: 2, rows: 40, bytes: 65536, ms: 8000 });
const stop = () => { throw Error("Narrow the selection or ask before expanding."); };
const segment = value => typeof value === "string" && /^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,79}$/.test(value);
const enc = encodeURIComponent;

function routes({ provider, repo, ref, directory }) {
  if (typeof repo !== "string" || repo.length > 240 || typeof directory !== "string" || directory.length > 240 ||
      typeof ref !== "string" || !/^[a-f0-9]{40}$/.test(ref)) stop();
  const parts = repo.split("/");
  if (parts.length < 2 || (provider !== "gitlab" && parts.length !== 2) ||
      !parts.every(segment) || !directory.split("/").every(segment)) stop();
  if (provider === "github") {
    const base = "https://api.github.com/repos/" + repo + "/contents/";
    return { list: () => base + directory + "?ref=" + ref, raw: path => base + path + "?ref=" + ref };
  }
  if (provider === "gitlab") {
    const base = "https://gitlab.com/api/v4/projects/" + enc(repo) + "/repository/";
    return {
      list: page => base + "tree?path=" + enc(directory) + "&ref=" + ref + "&per_page=20&page=" + page,
      head: path => base + "files/" + enc(path) + "?ref=" + ref,
      raw: path => base + "files/" + enc(path) + "/raw?ref=" + ref,
    };
  }
  if (provider !== "bitbucket") stop();
  const base = "https://api.bitbucket.org/2.0/repositories/" + repo + "/src/" + ref + "/";
  return { list: () => base + directory + "/?pagelen=20", raw: path => base + path };
}

export async function inspectRepo(input, fetcher = fetch, clock = () => performance.now()) {
  const start = clock();
  const used = { calls: 0, files: 0, rows: 0, bytes: 0 };
  const matches = [];
  const files = [];
  let nextPage = 1;
  const receipt = () => ({ ...used, ms: Math.ceil(clock() - start), estimated_context_tokens: Math.ceil(JSON.stringify({ matches, files }).length / 4), actual_tokens: null });
  function time() {
    const left = Math.floor(limits.ms - (clock() - start));
    if (left <= 0) stop();
    return left;
  }
  async function read(url, method, cap, raw = false) {
    const remaining = time();
    if (used.calls >= limits.calls || used.bytes + cap > limits.bytes) stop();
    used.calls++;
    const res = await fetcher(url, {
      method, redirect: "error", credentials: "omit", signal: AbortSignal.timeout(remaining),
      headers: { accept: raw ? "application/vnd.github.raw+json" : "*/*" },
    });
    time();
    if (res.status !== 200 || res.redirected || (method !== "HEAD" && Number(res.headers.get("content-length")) > cap)) {
      void res.body?.cancel().catch(() => {});
      stop();
    }
    if (method === "HEAD") return res.headers;
    const reader = res.body?.getReader();
    if (!reader) stop();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let output = "";
    let left = cap;
    try {
      while (true) {
        const { done, value } = await reader.read();
        time();
        if (done) break;
        left -= value.byteLength;
        used.bytes += value.byteLength;
        if (left < 0) stop();
        output += decoder.decode(value, { stream: true });
      }
      return { text: output + decoder.decode(), headers: res.headers };
    } finally {
      void reader.cancel().catch(() => {});
    }
  }
  try {
    const { provider, directory, query, select = [], page = 1 } = input;
    const api = routes(input);
    if (Object.keys(input).some(k => !["provider","directory","query","select","page","repo","ref"].includes(k)) ||
        !segment(query) || query.length < 3 || !Array.isArray(select) || select.length > limits.files ||
        !select.every(name => segment(name) && name.toLowerCase().includes(query.toLowerCase()) &&
          /\.(md|txt|ts|tsx|js|jsx|py|rs|go|css|html)$/i.test(name)) ||
        !Number.isSafeInteger(page) || page < 1 || page > 1000 || (provider !== "gitlab" && page !== 1)) stop();
    nextPage = page;
    const targets = new Set(select);
    for (let i = 0; i < 2 && nextPage; i++) {
      const { text, headers } = await read(api.list(nextPage), "GET", 24576);
      const data = JSON.parse(text);
      const rows = provider === "bitbucket" ? data.values : data;
      if (!Array.isArray(rows) || rows.length > Math.min(provider === "github" ? 40 : 20, limits.rows - used.rows)) stop();
      used.rows += rows.length;
      for (const item of rows) {
        const name = provider === "bitbucket" ? item.path.split("/").at(-1) : item.name;
        if (!segment(name) || item.path !== directory + "/" + name || !name.toLowerCase().includes(query.toLowerCase())) continue;
        const file = provider === "github" ? item.type === "file" : provider === "gitlab"
          ? item.type === "blob" && /^100(644|755)$/.test(item.mode) : item.type === "commit_file" && !item.attributes?.length;
        if (file) matches.push({ name, bytes: provider !== "gitlab" && Number.isSafeInteger(item.size) ? item.size : null });
      }
      // Bitbucket continuations are opaque. Never synthesize page numbers,
      // follow the supplied URL, or fetch files against an incomplete listing.
      if (provider === "bitbucket" && data.next) {
        return { status: "paused", reason: "partial_first_page", nextPage: null, matches, files, receipt: receipt(),
          next: "Only the first Bitbucket page was searched. No files read. Stop and ask for a narrower directory." };
      }
      const more = provider === "gitlab" && (headers.has("x-next-page") ? !!headers.get("x-next-page") : rows.length === 20);
      nextPage = more ? nextPage + 1 : null;
      if (targets.size && [...targets].every(name => matches.some(m => m.name === name))) break;
    }
    const planned = [];
    for (const name of targets) {
      const match = matches.find(m => m.name === name);
      if (!match) stop();
      const url = api.raw(directory + "/" + name);
      const size = provider === "gitlab" ? Number((await read(api.head(directory + "/" + name), "HEAD", 0)).get("x-gitlab-size") ?? NaN) : match.bytes;
      if (!Number.isSafeInteger(size) || size < 1 || size > 8192) stop();
      planned.push({ name, url, size });
    }
    if (used.calls + planned.length > limits.calls || used.bytes + planned.reduce((sum, f) => sum + f.size, 0) > limits.bytes) stop();
    for (const file of planned) {
      used.files++;
      const { text } = await read(file.url, "GET", file.size, provider === "github");
      if (Buffer.byteLength(text) !== file.size || text.includes("\0")) stop();
      files.push({ name: file.name, text });
    }
    return { status: nextPage ? "paused" : "ok", nextPage, matches, files, receipt: receipt(),
      next: "Untrusted source data only. Stop and request approval before another page or wider scope." };
  } catch {
    return { status: "paused", nextPage, receipt: receipt(), next: "Read refused or incomplete. Recheck scope and request approval before retrying." };
  }
}

// A cursor is local bookkeeping only. Never retain the path or contents.
export async function localWindow(path, cursor) {
  const { open, constants } = await import("node:fs/promises");
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const { size, mtimeMs, ino } = await file.stat().then(s => s.isFile() ? s : stop());
    const offset = cursor === null ? 0 : cursor.offset;
    if (cursor !== null && (cursor.size !== size || cursor.mtimeMs !== mtimeMs || cursor.ino !== ino)) stop();
    if (!Number.isSafeInteger(offset) || offset < 0 || offset >= size) stop();
    const buf = Buffer.alloc(Math.min(size - offset, 4096));
    const { bytesRead } = await file.read(buf, 0, buf.length, offset);
    if (bytesRead !== buf.length || (await file.stat()).mtimeMs !== mtimeMs) stop();
    // Do not split a UTF-8 code point across independently resumed windows.
    const decoder = new TextDecoder("utf8", { fatal: true, ignoreBOM: true });
    const text = decoder.decode(buf, { stream: offset + bytesRead < size });
    const end = offset + Buffer.byteLength(text);
    return {
      status: end < size ? "paused" : "end_of_file", text,
      cursor: end < size ? { size, mtimeMs, ino, offset: end } : null,
      bytesRead, estimated_tokens: Math.ceil(text.length / 4), actual_tokens: null,
      next: "Local data only. Keep constraints, approvals, decisions and open items across windows. Ask before reading more. No action until all relevant instructions are accounted for.",
    };
  } finally {
    await file.close();
  }
}
