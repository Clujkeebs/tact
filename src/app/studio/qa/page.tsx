import Link from "next/link";
import { requireUser } from "@/lib/auth/server";
import { Rehearsal } from "./rehearsal";

export const metadata = { title: "QA sandbox preview", robots: { index: false } };

export default async function Sandbox() {
  await requireUser("/studio/qa");
  return <main className="mx-auto max-w-2xl px-5 py-10" id="main-content">
    <Link href="/studio" className="link-underline">Back to Studio</Link>
    <p className="eyebrow mt-7">Synthetic fixture · Browser only</p>
    <h1 className="mt-1 font-heading text-3xl">QA sandbox preview</h1>
    <p className="mt-3">Test a sample button, try a fix, then discard it. This page uses a temporary copy in this tab. No project files, credentials or external requests are needed for the checks.</p>
    <Rehearsal />
    <p className="mt-6 text-sm text-muted">VM runner unavailable. No remote jobs, repository branches or deployments are created. These checks cover the sample only. Test keyboard navigation and actual behavior separately.</p>
  </main>;
}
