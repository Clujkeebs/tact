import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/server";
import { isAdmin } from "@/lib/leads";
import { giftAdmin } from "@/lib/gift-admin";
import { driver } from "@/lib/env";
import { GiftForm } from "./gift-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pro gifts", robots: { index: false, follow: false } };

export default async function Gifts() {
  const user = await requireUser("/admin/gifts");
  if (!isAdmin(user.email)) notFound();
  return <main className="container-page max-w-xl py-10">
    <a className="link-underline" href="/admin">Back to accounts</a>
    <h1 className="text-h1 my-5">Pro gifts</h1>
    {driver() !== "postgres" ? <p>Gifts require the PostgreSQL account store.</p> :
      giftAdmin(user) ? <GiftForm /> :
        <p>Gift access is disabled for this account. The service owner must verify your admin ID and set GIFT_ADMIN_USER_ID on the server. Your ID is <code className="break-all">{user.id}</code>.</p>}
  </main>;
}
