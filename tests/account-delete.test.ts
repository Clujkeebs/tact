import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Store } from "../src/lib/store/types";
import type { SubscriptionRecord, UserRecord } from "../src/lib/types";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  clearSessionCookie: vi.fn(),
  getStripe: vi.fn(),
  getStore: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({
  getSessionUser: mocks.getSessionUser,
  clearSessionCookie: mocks.clearSessionCookie,
}));
vi.mock("@/lib/billing/stripe", () => ({ getStripe: mocks.getStripe }));
vi.mock("@/lib/store", () => ({ getStore: mocks.getStore }));

import { POST } from "../src/app/api/account/delete/route";

const USER: UserRecord = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "owner@tact.test",
  created_at: "2026-12-01T00:00:00.000Z",
  stripe_customer_id: "cus_owner",
};

const SUBSCRIPTION: SubscriptionRecord = {
  id: "22222222-2222-4222-8222-222222222222",
  user_id: USER.id,
  plan: "pro",
  status: "active",
  stripe_customer_id: "cus_owner",
  stripe_subscription_id: "sub_owner",
  current_period_end: "2027-01-01T00:00:00.000Z",
  updated_at: "2026-12-01T00:00:00.000Z",
};

function fakeStore(subscription: SubscriptionRecord | null = null) {
  const calls = { deleteAccount: [] as string[], getSubscription: [] as string[] };
  const store = {
    getSubscription: async (userId: string) => {
      calls.getSubscription.push(userId);
      return subscription;
    },
    deleteAccount: async (userId: string) => {
      calls.deleteAccount.push(userId);
      return { deleted: true, revokedKeys: 2 };
    },
  } as unknown as Store;
  return { store, calls };
}

function fakeStripe(options: { cancelError?: unknown } = {}) {
  const canceled: string[] = [];
  const customerUpdates: Array<{ id: string; params: Record<string, unknown> }> = [];
  const stripe = {
    subscriptions: {
      cancel: async (id: string) => {
        if (options.cancelError) throw options.cancelError;
        canceled.push(id);
        return { id, status: "canceled" };
      },
    },
    customers: {
      update: async (id: string, params: Record<string, unknown>) => {
        customerUpdates.push({ id, params });
        return { id };
      },
    },
  };
  return { stripe, canceled, customerUpdates };
}

function request(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3001/api/account/delete", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  mocks.getSessionUser.mockReset();
  mocks.clearSessionCookie.mockReset();
  mocks.getStripe.mockReset();
  mocks.getStore.mockReset();
  mocks.getSessionUser.mockResolvedValue(USER);
  mocks.getStripe.mockReturnValue(null);
  vi.spyOn(console, "error").mockImplementation(() => {});
  process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3001";
});

describe("account deletion route — gating", () => {
  it("rejects a cross-origin request before touching the store", async () => {
    const fake = fakeStore();
    mocks.getStore.mockReturnValue(fake.store);

    const response = await POST(
      request({ confirm_email: USER.email }, { origin: "https://evil.test", "sec-fetch-site": "cross-site" }),
    );
    const body = (await response.json()) as { error?: { code?: string } };

    expect(response.status).toBe(403);
    expect(body.error?.code).toBe("invalid_origin");
    expect(fake.calls.deleteAccount).toEqual([]);
  });

  it("rejects a signed-out request", async () => {
    mocks.getSessionUser.mockResolvedValue(null);
    const fake = fakeStore();
    mocks.getStore.mockReturnValue(fake.store);

    const response = await POST(request({ confirm_email: USER.email }));

    expect(response.status).toBe(401);
    expect(fake.calls.deleteAccount).toEqual([]);
  });

  it("requires the email confirmation and deletes nothing without it", async () => {
    const fake = fakeStore();
    mocks.getStore.mockReturnValue(fake.store);

    const missing = await POST(request({}));
    expect(missing.status).toBe(400);

    const wrong = await POST(request({ confirm_email: "someone-else@tact.test" }));
    const body = (await wrong.json()) as { error?: { message?: string } };

    expect(wrong.status).toBe(400);
    expect(body.error?.message).toContain("Nothing was deleted");
    expect(fake.calls.deleteAccount).toEqual([]);
    expect(mocks.clearSessionCookie).not.toHaveBeenCalled();
  });
});

describe("account deletion route — the deletion itself", () => {
  it("completes cleanly when Stripe is not configured", async () => {
    const fake = fakeStore();
    mocks.getStore.mockReturnValue(fake.store);
    mocks.getStripe.mockReturnValue(null);

    const response = await POST(request({ confirm_email: " Owner@Tact.test " }));
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      ok: true,
      deleted: true,
      revoked_keys: 2,
      subscription_canceled: false,
    });
    expect(fake.calls.deleteAccount).toEqual([USER.id]);
    expect(mocks.clearSessionCookie).toHaveBeenCalledTimes(1);
  });

  it("cancels the subscription before deleting when Stripe is configured", async () => {
    const fake = fakeStore(SUBSCRIPTION);
    mocks.getStore.mockReturnValue(fake.store);
    const stripe = fakeStripe();
    mocks.getStripe.mockReturnValue(stripe.stripe);

    const response = await POST(request({ confirm_email: USER.email }));
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ ok: true, subscription_canceled: true });
    expect(stripe.canceled).toEqual(["sub_owner"]);
    expect(stripe.customerUpdates).toHaveLength(1);
    expect(stripe.customerUpdates[0].id).toBe("cus_owner");
    expect(stripe.customerUpdates[0].params.metadata).toMatchObject({ tact_account_id: USER.id });
    expect(fake.calls.deleteAccount).toEqual([USER.id]);
  });

  it("refuses to delete when the subscription could not be cancelled", async () => {
    const fake = fakeStore(SUBSCRIPTION);
    mocks.getStore.mockReturnValue(fake.store);
    mocks.getStripe.mockReturnValue(
      fakeStripe({ cancelError: Object.assign(new Error("stripe down"), { code: "api_error" }) }).stripe,
    );

    const response = await POST(request({ confirm_email: USER.email }));
    const body = (await response.json()) as { error?: { code?: string } };

    expect(response.status).toBe(502);
    expect(body.error?.code).toBe("subscription_cancel_failed");
    expect(fake.calls.deleteAccount).toEqual([]);
    expect(mocks.clearSessionCookie).not.toHaveBeenCalled();
  });

  it("treats an already-cancelled Stripe subscription as nothing left to bill", async () => {
    const fake = fakeStore(SUBSCRIPTION);
    mocks.getStore.mockReturnValue(fake.store);
    mocks.getStripe.mockReturnValue(
      fakeStripe({ cancelError: Object.assign(new Error("No such subscription"), { code: "resource_missing" }) })
        .stripe,
    );

    const response = await POST(request({ confirm_email: USER.email }));

    expect(response.status).toBe(200);
    expect(fake.calls.deleteAccount).toEqual([USER.id]);
  });

  it("does not ask Stripe anything for an account with no subscription", async () => {
    const fake = fakeStore(null);
    mocks.getStore.mockReturnValue(fake.store);
    const stripe = fakeStripe();
    mocks.getStripe.mockReturnValue(stripe.stripe);

    const response = await POST(request({ confirm_email: USER.email }));

    expect(response.status).toBe(200);
    expect(stripe.canceled).toEqual([]);
    expect(stripe.customerUpdates).toHaveLength(1);
    expect(fake.calls.deleteAccount).toEqual([USER.id]);
  });
});
