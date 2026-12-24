import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/server";
import { program } from "@/lib/partners/config";
import { partnerTx, summaries } from "@/lib/partners/store";
import { PartnerBoard } from "@/components/partner-board";

export const metadata = { title: "Creator partners", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default async function Page() {
  const config = program();
  if (!config) notFound();
  const user = await requireUser("/dashboard/partners");
  const rows = await partnerTx((sql) => summaries(sql, user, config)).catch(() => null);
  return <PartnerBoard policy={config} rows={rows} />;
}
