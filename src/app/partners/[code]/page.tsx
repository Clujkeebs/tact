import { notFound } from "next/navigation";
import { z } from "zod";
import { program } from "@/lib/partners/config";
import { PartnerAction } from "@/components/partner-actions";
import { partnerTx } from "@/lib/partners/store";

export const metadata = {
  title: "Creator link",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
export const dynamic = "force-dynamic";
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const config = program();
  const { code } = await params;
  if (!config || config.mode === "drain" || !z.string().uuid().safeParse(code).success) notFound();
  const found = await partnerTx((sql) =>
    sql.query("select 1 from creator_partners where code=$1 and state='approved' and owner_id is not null", [
      code,
    ]),
  );
  if (!found.rows.length) notFound();
  return (
    <main id="main-content" className="container-page max-w-xl space-y-6 py-16">
      <p className="text-accent">
        {config.mode === "fixture" ? "Creator link · Private simulation" : "Affiliate link"}
      </p>
      <h1 className="font-heading text-4xl">Try Tact through a creator</h1>
      <p>
        {config.mode === "fixture"
          ? "No real commission or discount applies."
          : "The creator may earn a commission if you subscribe through this link. Your price stays the same."}
      </p>
      <p>
        Optional attribution requires analytics consent and your separate agreement below. We save a first-party
        visit code for up to 24 hours to match a new signup. Existing invites take priority.
      </p>
      <p>
        Creators see totals for signups, qualifying payments and adjustments. They never see your email or payment
        details here. You can decline without losing access.
      </p>
      <PartnerAction body={{ action: "visit", code }} label="Continue with creator attribution" />
      <PartnerAction body={{ action: "decline" }} label="Continue without creator attribution" />
      <p>
        <a className="underline" href="/privacy">
          Privacy and cookie controls
        </a>
      </p>
    </main>
  );
}
