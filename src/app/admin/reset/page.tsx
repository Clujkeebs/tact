import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/server";
import { isAdmin } from "@/lib/leads";
import { ResetLinkForm } from "./reset-link-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Password reset", robots: { index: false, follow: false } };

export default async function AdminReset() {
  const user = await requireUser("/admin/reset");
  if (!isAdmin(user.email)) notFound();
  return (
    <main id="main-content" className="container-page max-w-xl py-10">
      <a className="link-underline" href="/admin">Back to accounts</a>
      <h1 className="type-h2 my-5">Password reset</h1>
      <p className="mb-5 leading-relaxed text-muted">
        Make a link only when someone wrote from their sign-up address, and send it only to that address. Whoever opens it can choose the account&apos;s new password.
      </p>
      <ResetLinkForm />
    </main>
  );
}
