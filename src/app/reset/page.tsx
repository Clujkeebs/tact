import type { Metadata } from "next";
import { SiteNav } from "@/components/site-nav";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/password";
import { supportEmail } from "@/lib/support";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function ResetPage() {
  return (
    <>
      <SiteNav variant="minimal" />
      <main id="main-content" tabIndex={-1} className="container-page max-w-md py-10 sm:py-14">
        <h1 className="type-h2">Choose a new password</h1>
        <p className="mt-3 mb-6 leading-relaxed text-muted">Then sign in with it as usual. Your rules, lessons and connected apps are unchanged.</p>
        <ResetForm minLength={PASSWORD_MIN_LENGTH} supportEmail={supportEmail()} />
      </main>
    </>
  );
}
