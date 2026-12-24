import { events, version } from "./invoices";

type Price = {
  id: string;
  active: boolean;
  livemode: boolean;
  currency: string;
  recurring: { interval: string; interval_count: number; usage_type: string } | null;
};
type Destination = {
  url: string;
  status: string;
  livemode: boolean;
  api_version: string | null;
  enabled_events: readonly string[];
};
export function assessDelivery(prices: [Price, Price], destinations: Destination[], truncated: boolean) {
  const active = destinations.filter(
    (d) => d.url === "https://www.tactmcp.com/api/stripe/webhook" && d.status === "enabled" && d.livemode,
  );
  const enabled: readonly string[] = active[0]?.enabled_events ?? [];
  const required = [
    "checkout.session.completed",
    "customer.subscription.created",
    "customer.subscription.updated",
    "customer.subscription.deleted",
    "invoice.payment_failed",
    ...events,
  ];
  const missing = required.filter((event) => !enabled.includes("*") && !enabled.includes(event));
  const monthlyUsd =
    prices[0].id !== prices[1].id &&
    prices.every(
      (p) =>
        p.active &&
        p.livemode &&
        p.currency === "usd" &&
        p.recurring?.interval === "month" &&
        p.recurring.interval_count === 1 &&
        p.recurring.usage_type === "licensed",
    );
  const destination = !truncated && active.length === 1;
  const supportedVersion = destination && active[0].api_version === version;
  return {
    monthlyUsd,
    destination,
    supportedVersion,
    missing,
    ready: monthlyUsd && supportedVersion && missing.length === 0,
  };
}
