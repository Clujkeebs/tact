import { formatUsd } from "@/lib/format";
import { FOUNDING } from "@/lib/growth/offer";
import { PLANS, forSale, PLAN_ORDER } from "@/lib/plans";

/** What the first paying customers get, as a list the terms and this panel both read. */
export function foundingTerms(): { title: string; text: string }[] {
  const prices = PLAN_ORDER.filter((plan) => forSale(plan)).map((plan) => `${PLANS[plan].name} ${formatUsd(PLANS[plan].priceMonthly)}`).join(" or ");
  return [
    { title: "Your price is locked", text: `${prices} a month, for as long as you keep the plan. A later price rise does not reach you.` },
    { title: "Set up together", text: "If you want it, the maker sets Tact up with you on your own project. Write to us after you pay." },
    { title: `${FOUNDING.refundDays} days to change your mind`, text: "If it does not help you, write to us and the first payment goes back in full, however much you used it." },
  ];
}

/** The founding places on the pricing page. `left` is counted from accounts that paid; at 0 the panel is gone. */
export function FoundingPanel({ left, email }: { left: number; email: string }) {
  if (left <= 0) return null;
  return (
    <section aria-labelledby="founding-title" className="rounded-panel border border-accent/50 bg-surface/60 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="founding-title" className="font-heading text-2xl tracking-tight">The first {FOUNDING.seats} paying customers</h2>
        <p className="text-sm tabular-nums text-ink">{left} of {FOUNDING.seats} places left</p>
      </div>
      <dl className="mt-4 grid gap-x-10 gap-y-4 text-sm leading-relaxed md:grid-cols-3">
        {foundingTerms().map((term) => (
          <div key={term.title}>
            <dt className="font-medium text-ink">{term.title}</dt>
            <dd className="mt-1 text-muted">{term.text}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm leading-relaxed text-muted">
        Choose any paid plan above and a place is yours while there is one. Questions go to{" "}
        <a href={`mailto:${email}`} className="text-ink link-underline">{email}</a>.
      </p>
    </section>
  );
}
