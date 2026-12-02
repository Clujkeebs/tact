import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UserRecord } from "../src/lib/types";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  getStripe: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/billing/stripe", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/billing/stripe")>();
  return { ...actual, getStripe: mocks.getStripe };
});

import { POST } from "../src/app/api/stripe/portal/route";

const user: UserRecord = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "portal@taste.test",
  created_at: "2026-12-01T00:00:00.000Z",
  stripe_customer_id: "cus_portal",
};

function portalRequest(): Request {
  return new Request("http://localhost:3001/api/stripe/portal", { method: "POST" });
}

function fakeStripe(options: {
  openSessions?: string[];
  listError?: Error;
  createError?: Error;
}) {
  const expired: string[] = [];
  const created: Array<Record<string, unknown>> = [];
  const events: string[] = [];
  const stripe = {
    checkout: {
      sessions: {
        list: async () => {
          if (options.listError) throw options.listError;
          const data = (options.openSessions ?? []).map((id) => ({ id }));
          return { data, has_more: false };
        },
        expire: async (id: string) => {
          expired.push(id);
          events.push(`expire:${id}`);
          return { id };
        },
      },
    },
    billingPortal: {
      sessions: {
        create: async (params: Record<string, unknown>) => {
          if (options.createError) throw options.createError;
          created.push(params);
          events.push("create");
          return { url: "https://portal.test/session" };
        },
      },
    },
  };
  return { stripe, expired, created, events };
}

beforeEach(() => {
  mocks.getSessionUser.mockReset();
  mocks.getStripe.mockReset();
  mocks.getSessionUser.mockResolvedValue(user);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("dashboard billing portal route", () => {
  it("closes open checkout sessions before creating the portal", async () => {
    const fake = fakeStripe({ openSessions: ["cs_open"] });
    mocks.getStripe.mockReturnValue(fake.stripe);

    const response = await POST(portalRequest());
    const body = (await response.json()) as { ok?: boolean; url?: string };

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, url: "https://portal.test/session" });
    expect(fake.expired).toEqual(["cs_open"]);
    expect(fake.events).toEqual(["expire:cs_open", "create"]);
    expect(fake.created).toHaveLength(1);
    expect(fake.created[0]).toMatchObject({ customer: "cus_portal" });
  });

  it("returns a typed 503 when the portal cannot be created", async () => {
    const fake = fakeStripe({ createError: new Error("stripe down") });
    mocks.getStripe.mockReturnValue(fake.stripe);

    const response = await POST(portalRequest());
    const body = (await response.json()) as { error?: { code?: string } };

    expect(response.status).toBe(503);
    expect(body.error?.code).toBe("billing_portal_unavailable");
  });

  it("returns a typed 503 when open sessions cannot be checked", async () => {
    const fake = fakeStripe({ listError: new Error("stripe down") });
    mocks.getStripe.mockReturnValue(fake.stripe);

    const response = await POST(portalRequest());
    const body = (await response.json()) as { error?: { code?: string } };

    expect(response.status).toBe(503);
    expect(body.error?.code).toBe("billing_unavailable");
    expect(fake.created).toHaveLength(0);
  });

  it("refuses the portal when billing is not configured", async () => {
    mocks.getStripe.mockReturnValue(null);

    const response = await POST(portalRequest());
    const body = (await response.json()) as { error?: { code?: string } };

    expect(response.status).toBe(503);
    expect(body.error?.code).toBe("billing_unconfigured");
  });
});
