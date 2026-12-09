import type { ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import {
  isPreviewHealth,
  parseLiveArgs,
  previewEnvProblems,
  setEnvOrigin,
} from "../scripts/live-preview.mjs";
import { parseTunnelUrl, stop } from "../scripts/preview-processes.mjs";
import { parseSmokeArgs } from "../scripts/preview-smoke.mjs";

const ORIGIN = "https://abcde-15-204-103-70.free.pinggy.net";

const PREVIEW_HEALTH = {
  ok: true,
  name: "tact",
  storage: "local",
  local_store_allowed: true,
  auth: "access",
  app_url: ORIGIN,
  features: { demo: true, mcp: true },
};

/** The smallest thing `stop` needs: a kill switch and an exit event. */
class FakeChild extends EventEmitter {
  exitCode: number | null = null;
  signalCode: NodeJS.Signals | null = null;
  killed: string[] = [];
  private readonly exitOnTerm: boolean;

  constructor(exitOnTerm = true) {
    super();
    this.exitOnTerm = exitOnTerm;
  }

  kill(signal: NodeJS.Signals): boolean {
    this.killed.push(signal);
    if (signal === "SIGTERM" && this.exitOnTerm) queueMicrotask(() => this.exit("SIGTERM"));
    return true;
  }

  exit(signal: NodeJS.Signals = "SIGTERM"): void {
    this.signalCode = signal;
    this.emit("exit", 0, signal);
  }
}

const asChild = (child: FakeChild) => child as unknown as ChildProcess;

describe("live preview — process ownership", () => {
  it("does not signal a child that has already exited", async () => {
    const child = new FakeChild();
    child.exit("SIGTERM");

    await stop(asChild(child));

    expect(child.killed).toEqual([]);
  });

  it("signals once and shares one stop between concurrent callers", async () => {
    const child = new FakeChild();

    const first = stop(asChild(child));
    const second = stop(asChild(child));

    expect(second).toBe(first);
    expect(child.killed).toEqual(["SIGTERM"]);
    await first;
    expect(child.signalCode).toBe("SIGTERM");
  });

  it("escalates to SIGKILL and still gives up waiting after the timeout", async () => {
    vi.useFakeTimers();
    try {
      const child = new FakeChild(false);
      const settled = stop(asChild(child));

      await vi.advanceTimersByTimeAsync(5000);
      expect(child.killed).toEqual(["SIGTERM", "SIGKILL"]);

      await vi.advanceTimersByTimeAsync(3000);
      await expect(settled).resolves.toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("live preview — tunnel output", () => {
  it("takes the canonical Pinggy origin and ignores the alias and dashboard links", () => {
    const output = `Warning: Permanently added '[a.pinggy.io]:443' to the list of known hosts.
Allocated port 4 for remote forward to localhost:3001
Your tunnel will expire in 60 minutes. https://dashboard.pinggy.io
https://abcde-15-204-103-70.free.pinggy.net
https://wxyz-15-204-103-70.run.pinggy-free.link
`;

    expect(parseTunnelUrl(output)).toBe(ORIGIN);
  });

  it("returns null until a URL has actually been announced", () => {
    expect(parseTunnelUrl("Pseudo-terminal will not be allocated")).toBeNull();
    expect(parseTunnelUrl("")).toBeNull();
    expect(parseTunnelUrl(undefined as unknown as string)).toBeNull();
  });

  it("accepts another domain for a different tunnel provider", () => {
    expect(parseTunnelUrl("https://tact.serveo.net is up", "serveo.net")).toBe("https://tact.serveo.net");
  });
});

describe("live preview — origin rewrite", () => {
  const ENV = `# private preview
AUTH_SECRET=keep-me-secret
NEXT_PUBLIC_APP_URL=https://old.example
ALLOW_LOCAL_STORE=true
APP_URL="https://old.example" # rewritten each time
TACT_ACCESS_CODE=keep-me-code
`;

  it("rewrites both URL keys and leaves every secret and comment untouched", () => {
    const updated = setEnvOrigin(ENV, ORIGIN);

    expect(updated).toContain(`NEXT_PUBLIC_APP_URL=${ORIGIN}\n`);
    expect(updated).toContain(`APP_URL=${ORIGIN}\n`);
    expect(updated).toContain("AUTH_SECRET=keep-me-secret");
    expect(updated).toContain("TACT_ACCESS_CODE=keep-me-code");
    expect(updated).toContain("ALLOW_LOCAL_STORE=true");
    expect(updated).toContain("# private preview");
    expect(updated).not.toContain("old.example");
    expect(updated.endsWith("\n")).toBe(true);
  });

  it("is idempotent", () => {
    const once = setEnvOrigin(ENV, ORIGIN);
    expect(setEnvOrigin(once, ORIGIN)).toBe(once);
  });

  it("appends keys the file does not have yet without leaving a blank line", () => {
    expect(setEnvOrigin("AUTH_SECRET=x\n", ORIGIN)).toBe(
      `AUTH_SECRET=x\nNEXT_PUBLIC_APP_URL=${ORIGIN}\nAPP_URL=${ORIGIN}\n`,
    );
    expect(setEnvOrigin("", ORIGIN)).toBe(`NEXT_PUBLIC_APP_URL=${ORIGIN}\nAPP_URL=${ORIGIN}\n`);
  });
});

describe("live preview — configuration", () => {
  const VALID = {
    AUTH_SECRET: "a".repeat(44),
    TACT_ACCESS_CODE: "b".repeat(24),
    ALLOW_LOCAL_STORE: "true",
  };

  it("accepts the documented private-preview configuration", () => {
    expect(previewEnvProblems(VALID)).toEqual([]);
  });

  it("names each missing requirement instead of starting a broken preview", () => {
    const problems = previewEnvProblems({});

    expect(problems).toHaveLength(3);
    expect(problems.join(" ")).toContain("AUTH_SECRET");
    expect(problems.join(" ")).toContain("TACT_ACCESS_CODE");
    expect(problems.join(" ")).toContain("ALLOW_LOCAL_STORE");
  });

  it("rejects a short access code and a missing local-store opt-in", () => {
    const problems = previewEnvProblems({ ...VALID, TACT_ACCESS_CODE: "short", ALLOW_LOCAL_STORE: "false" });

    expect(problems).toHaveLength(2);
    expect(problems.join(" ")).toContain("16 characters");
    expect(problems.join(" ")).toContain("ALLOW_LOCAL_STORE");
  });

  it("refuses to run the preview when a real database is configured", () => {
    const problems = previewEnvProblems({ ...VALID, NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co" });

    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("Supabase");
  });
});

describe("live preview — health contract", () => {
  it("accepts only the exact preview contract on the tunnel origin", () => {
    expect(isPreviewHealth(PREVIEW_HEALTH, ORIGIN)).toBe(true);
  });

  it("rejects a production store, a mismatched origin and a degraded payload", () => {
    expect(isPreviewHealth({ ...PREVIEW_HEALTH, storage: "supabase" }, ORIGIN)).toBe(false);
    expect(isPreviewHealth({ ...PREVIEW_HEALTH, auth: "supabase" }, ORIGIN)).toBe(false);
    expect(isPreviewHealth({ ...PREVIEW_HEALTH, auth: "dev" }, ORIGIN)).toBe(false);
    expect(isPreviewHealth({ ...PREVIEW_HEALTH, app_url: "https://old.example" }, ORIGIN)).toBe(false);
    expect(isPreviewHealth({ ...PREVIEW_HEALTH, ok: false }, ORIGIN)).toBe(false);
    expect(isPreviewHealth({ ...PREVIEW_HEALTH, local_store_allowed: false }, ORIGIN)).toBe(false);
    expect(isPreviewHealth(null, ORIGIN)).toBe(false);
  });

  it("rejects a preview whose demo or MCP surface is disabled", () => {
    expect(isPreviewHealth({ ...PREVIEW_HEALTH, features: { demo: false, mcp: true } }, ORIGIN)).toBe(false);
    expect(isPreviewHealth({ ...PREVIEW_HEALTH, features: { demo: true, mcp: false } }, ORIGIN)).toBe(false);
    expect(isPreviewHealth({ ...PREVIEW_HEALTH, features: {} }, ORIGIN)).toBe(false);
    expect(isPreviewHealth({ ...PREVIEW_HEALTH, features: undefined }, ORIGIN)).toBe(false);
  });
});

describe("live preview — arguments", () => {
  it("defaults to the production port and env file", () => {
    expect(parseLiveArgs([])).toEqual({ help: false, port: 3001, envFile: ".env.live.local" });
  });

  it("parses the port in both forms and the remaining flags", () => {
    expect(parseLiveArgs(["--port", "3101", "--help"])).toMatchObject({ port: 3101, help: true });
    expect(parseLiveArgs(["--port=3101", "--env-file=.env.preview"])).toMatchObject({
      port: 3101,
      envFile: ".env.preview",
    });
  });

  it("rejects a missing value, an unknown option and a bad port", () => {
    expect(() => parseLiveArgs(["--port"])).toThrow("Missing value");
    expect(() => parseLiveArgs(["--nope"])).toThrow("Unknown option");
    expect(() => parseLiveArgs(["--port", "abc"])).toThrow("port number");
    expect(() => parseLiveArgs(["--port", "70000"])).toThrow("port number");
  });
});

describe("live preview — smoke arguments", () => {
  it("defaults to the env file and no URL, and normalises an origin", () => {
    expect(parseSmokeArgs([])).toEqual({ help: false, url: undefined, envFile: ".env.live.local" });
    expect(parseSmokeArgs(["--url", `${ORIGIN}/dashboard?x=1`]).url).toBe(ORIGIN);
    expect(parseSmokeArgs([`--url=${ORIGIN}`, "--help"])).toMatchObject({ url: ORIGIN, help: true });
  });

  it("refuses an insecure or malformed origin instead of smoking the wrong host", () => {
    expect(() => parseSmokeArgs(["--url", "http://abcde.free.pinggy.net"])).toThrow("https");
    expect(() => parseSmokeArgs(["--url", "not a url"])).toThrow("valid URL");
    expect(() => parseSmokeArgs(["--nope"])).toThrow("Unknown option");
    expect(() => parseSmokeArgs(["--url"])).toThrow("Missing value");
  });
});
