import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/server";
import { isAdmin } from "@/lib/leads";
import { driver } from "@/lib/env";
import { SiteNav } from "@/components/site-nav";
import Workspace from "./workspace";

export const metadata = { title: "Contact pipeline", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default async function Page() {
  const user = await requireUser("/admin/crm");
  if (!isAdmin(user.email)) notFound();
  return (
    <>
      <SiteNav variant="minimal" />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <a className="text-sm text-muted underline" href="/admin">
          ← Admin accounts
        </a>
        <h1 className="mt-5 font-heading text-4xl tracking-tight">Contact pipeline</h1>
        <p className="mt-2 text-sm text-muted">
          One contact per email across signups, leads and manual entries. Sales stages never change access or
          billing.
        </p>
        {driver() === "postgres" ? (
          <Workspace />
        ) : (
          <p role="status">CRM storage requires the PostgreSQL driver.</p>
        )}
      </main>
    </>
  );
}
