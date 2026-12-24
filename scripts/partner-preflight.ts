// Run only in an authorized server environment. No account, invoice or customer reads.
import { stripeConfig } from "../src/lib/env";
import { getStripe } from "../src/lib/billing/stripe";
import { assessDelivery } from "../src/lib/partners/readiness";

async function check() {
  const billing = stripeConfig(),
    stripe = getStripe();
  if (!stripe || !billing?.pricePro || !billing.priceBuilder || !billing.webhookSecret) {
    console.error("Incomplete Stripe configuration. Keep affiliates disabled.");
    process.exitCode = 1;
    return;
  }
  const [pro, builder, destinations] = await Promise.all([
    stripe.prices.retrieve(billing.pricePro),
    stripe.prices.retrieve(billing.priceBuilder),
    stripe.webhookEndpoints.list({ limit: 100 }),
  ]);
  const report = assessDelivery([pro, builder], destinations.data, destinations.has_more);
  console.log(JSON.stringify(report));
  if (!report.ready) process.exitCode = 1;
}
check().catch(() => {
  console.error("Read-only provider check unavailable. Keep affiliates disabled.");
  process.exitCode = 1;
});
