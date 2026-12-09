import { describe, expect, it } from "vitest";
import {
  defaultOrigin,
  envProblems,
  ignoreProblems,
  isDeadArtifact,
  originProblems,
  parseDeployArgs,
  type DeploymentLike,
} from "../scripts/deploy-vercel.mjs";

const COMPLETE_KEYS = [
  "NEXT_PUBLIC_APP_URL",
  "APP_URL",
  "AUTH_SECRET",
  "API_KEY_PEPPER",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
];

const deployment = (overrides: Partial<DeploymentLike> = {}): DeploymentLike => ({
  uid: "dpl_probe",
  readyState: "ERROR",
  errorCode: "NEXT_NO_VERSION",
  ...overrides,
});

describe("deploy — arguments and origin", () => {
  it("defaults to the project's automatic production domain", () => {
    expect(defaultOrigin()).toBe("https://tact-clujkeebs-projects.vercel.app");
    expect(defaultOrigin("shop", "acme")).toBe("https://shop-acme.vercel.app");
  });

  it("parses flags in both forms and rejects unknown options", () => {
    expect(parseDeployArgs(["--dry-run"])).toMatchObject({ dryRun: true, url: undefined });
    expect(parseDeployArgs(["--url", "https://tact.app"])).toMatchObject({ url: "https://tact.app" });
    expect(parseDeployArgs(["--url=https://tact.app", "--timeout=600"])).toMatchObject({
      url: "https://tact.app",
      timeoutSeconds: 600,
    });
    expect(parseDeployArgs(["--scope", "acme"])).toMatchObject({ teamSlug: "acme" });
    expect(() => parseDeployArgs(["--url"])).toThrow("Missing value");
    expect(() => parseDeployArgs(["--nope"])).toThrow("Unknown option");
    expect(() => parseDeployArgs(["--timeout", "5"])).toThrow("between 60 and 3600");
  });

  it("lets the environment supply the target without adding flags", () => {
    expect(parseDeployArgs([], { VERCEL_ORIGIN: "https://tact.app", VERCEL_PROJECT: "tact-2" })).toMatchObject({
      url: "https://tact.app",
      project: "tact-2",
    });
  });

  it("rejects an origin a build must not bake in", () => {
    expect(originProblems("https://tact.app")).toEqual([]);
    expect(originProblems(undefined)[0]).toContain("no origin");
    expect(originProblems("not a url")[0]).toContain("not a valid URL");
    expect(originProblems("http://tact.app")[0]).toContain("must be https");
    expect(originProblems("https://localhost:3001")[0]).toContain("localhost");
    expect(originProblems("https://tact.app/app")[0]).toContain("origin only");
  });
});

describe("deploy — environment audit", () => {
  it("passes a complete Supabase configuration", () => {
    expect(envProblems(COMPLETE_KEYS)).toEqual({ problems: [], notes: [] });
  });

  it("names a missing secret before a build is paid for", () => {
    const { problems } = envProblems(COMPLETE_KEYS.filter((key) => key !== "AUTH_SECRET"));

    expect(problems.join(" ")).toContain("AUTH_SECRET is not set");
    expect(problems.join(" ")).not.toContain("database");
  });

  it("refuses a partial Supabase configuration", () => {
    const { problems } = envProblems(COMPLETE_KEYS.filter((key) => key !== "SUPABASE_SERVICE_ROLE_KEY"));

    expect(problems.join(" ")).toContain("partially configured");
    expect(problems.join(" ")).toContain("SUPABASE_SERVICE_ROLE_KEY");
  });

  it("accepts plain Postgres credentials as the database", () => {
    const { problems, notes } = envProblems([
      "NEXT_PUBLIC_APP_URL",
      "APP_URL",
      "AUTH_SECRET",
      "API_KEY_PEPPER",
      "DATABASE_URL",
      "POSTGRES_URL",
    ]);

    expect(problems).toEqual([]);
    expect(notes.join(" ")).toContain("password sign-in");
  });

  it("refuses to deploy with no database at all", () => {
    const { problems } = envProblems(["NEXT_PUBLIC_APP_URL", "APP_URL", "AUTH_SECRET", "API_KEY_PEPPER"]);

    expect(problems.join(" ")).toContain("no database is configured");
  });

  it("notes Postgres credentials that the Supabase store will ignore", () => {
    const { notes } = envProblems([...COMPLETE_KEYS, "DATABASE_URL"]);

    expect(notes.join(" ")).toContain("DATABASE_URL");
    expect(notes.join(" ")).toContain("Supabase store wins");
  });
});

describe("deploy — cleanup selection", () => {
  it("removes the failed probe deployment and nothing that is serving", () => {
    expect(isDeadArtifact(deployment())).toBe(true);
    expect(isDeadArtifact(deployment({ readyState: "ERROR", errorCode: undefined, meta: { probe: "deploy-path" } }))).toBe(
      true,
    );
    expect(isDeadArtifact(deployment({ readyState: "CANCELED", errorCode: undefined, meta: { probe: "deploy-path" } }))).toBe(
      true,
    );

    // Live deployments are never candidates, whatever their metadata says.
    expect(isDeadArtifact(deployment({ readyState: "READY" }))).toBe(false);
    expect(isDeadArtifact(deployment({ readyState: "READY", meta: { probe: "deploy-path" } }))).toBe(false);
    expect(isDeadArtifact(deployment({ readyState: "BUILDING" }))).toBe(false);

    // A real failed build is left for a human to read unless it was a probe.
    expect(isDeadArtifact(deployment({ readyState: "ERROR", errorCode: "BUILD_FAILED" }))).toBe(false);
  });

  it("validates the timeout in both argument forms", () => {
    expect(() => parseDeployArgs(["--timeout=5"])).toThrow("between 60 and 3600");
    expect(() => parseDeployArgs(["--timeout", "4000"])).toThrow("between 60 and 3600");
    expect(parseDeployArgs(["--timeout", "120"]).timeoutSeconds).toBe(120);
  });
});

describe("deploy — upload safety", () => {
  it("requires .vercelignore to exclude env files", () => {
    expect(ignoreProblems("# local\n.data/\n.env\n.env.*\n")).toEqual([]);
    expect(ignoreProblems(".next/\n")[0]).toContain("would be uploaded");
  });
});
