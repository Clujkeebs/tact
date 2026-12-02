import { describe, expect, it } from "vitest";
import { decidePlanChange, type PlanChangeAction } from "../src/lib/billing/plan-change";
import type { Plan, SubscriptionStatus } from "../src/lib/types";

function sub(plan: Plan, status: SubscriptionStatus, id: string | null = "sub_live") {
  return { plan, status, stripe_subscription_id: id };
}

const matrix: Array<[SubscriptionStatus | "none", Plan, PlanChangeAction]> = [
  ["none", "pro", "checkout"],
  ["active", "builder", "upgrade"],
  ["trialing", "builder", "upgrade"],
  ["past_due", "builder", "portal"],
  ["paused", "builder", "portal"],
  ["unpaid", "builder", "portal"],
  ["incomplete", "builder", "recover"],
  ["incomplete_expired", "builder", "checkout"],
  ["canceled", "builder", "checkout"],
];

describe("plan change decisions", () => {
  it.each(matrix)("status %s → %s changes via %s", (status, target, action) => {
    const existing = status === "none" ? null : sub("pro", status);
    expect(decidePlanChange(existing, target).action).toBe(action);
  });

  it("only ever starts Checkout for a terminal or absent subscription", () => {
    const statuses: SubscriptionStatus[] = [
      "active",
      "trialing",
      "past_due",
      "paused",
      "unpaid",
      "incomplete",
      "incomplete_expired",
      "canceled",
    ];

    for (const status of statuses) {
      const action = decidePlanChange(sub("pro", status), "builder").action;
      if (status === "incomplete_expired" || status === "canceled") {
        expect(action).toBe("checkout");
      } else {
        expect(action).not.toBe("checkout");
      }
    }
    expect(decidePlanChange(null, "builder").action).toBe("checkout");
  });

  it("recovers an incomplete payment instead of opening a second subscription", () => {
    // Both plan directions and the same plan must resolve the open invoice.
    expect(decidePlanChange(sub("pro", "incomplete"), "builder").action).toBe("recover");
    expect(decidePlanChange(sub("builder", "incomplete"), "pro").action).toBe("recover");
    expect(decidePlanChange(sub("pro", "incomplete"), "pro").action).toBe("recover");
  });

  it("upgrades in place on a live subscription", () => {
    expect(decidePlanChange(sub("pro", "active"), "builder").action).toBe("upgrade");
    expect(decidePlanChange(sub("free", "trialing"), "pro").action).toBe("upgrade");
  });

  it("routes same-plan changes and downgrades to the portal", () => {
    expect(decidePlanChange(sub("pro", "active"), "pro").action).toBe("portal");
    expect(decidePlanChange(sub("builder", "active"), "pro").action).toBe("portal");
    expect(decidePlanChange(sub("builder", "trialing"), "pro").action).toBe("portal");
  });

  it("does not checkout when a live status has lost its subscription id", () => {
    for (const status of ["active", "trialing"] as const) {
      expect(decidePlanChange(sub("pro", status, null), "builder").action).toBe("portal");
    }
  });

  it("never opens Checkout for a non-terminal status, at any target", () => {
    const statuses: SubscriptionStatus[] = [
      "active",
      "trialing",
      "past_due",
      "paused",
      "unpaid",
      "incomplete",
    ];
    for (const status of statuses) {
      for (const target of ["pro", "builder"] as const) {
        expect(decidePlanChange(sub("pro", status), target).action).not.toBe("checkout");
      }
    }
  });
});
