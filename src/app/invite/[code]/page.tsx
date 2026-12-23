import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { InviteLanding } from "@/components/invite-landing";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { getSessionUser } from "@/lib/auth/server";
import { growthState } from "@/lib/growth/offer";
import { isReferralCode, REFERRAL_COOKIE, referralOwner } from "@/lib/referrals";
import { metadataFor, PAGE_SEO } from "@/lib/seo";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  // The missing page keeps its own title while there is no offer.
  if (growthState() === "off") notFound();
  const { code } = await params;
  return metadataFor(PAGE_SEO.invite, { path: `/invite/${isReferralCode(code) ? code : ""}` });
}

/** Where a friend's link leads while the invite offer is open. Before it opens the page does not exist; after it ends, the link goes home as it did before. */
export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const state = growthState();
  if (state === "off" || !isReferralCode(code)) notFound();
  if (state === "closed") redirect(`/r/${code}`);
  if (!(await referralOwner(getStore(), code).catch(() => null))) notFound();
  const user = await getSessionUser();
  const used = !!user || (await cookies()).get(REFERRAL_COOKIE)?.value === "used";
  return (
    <>
      <SiteNav signedIn={!!user} />
      <main id="main-content" tabIndex={-1}>
        <InviteLanding startHref={`/r/${code}?start=1`} used={used} />
      </main>
      <SiteFooter />
    </>
  );
}
