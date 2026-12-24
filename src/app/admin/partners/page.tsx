import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/server";
import { program, reviewer } from "@/lib/partners/config";
import { partnerTx, summaries } from "@/lib/partners/store";
import { PartnerBoard } from "@/components/partner-board";

export const metadata = { title: "Partner review", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const config = program();
  if (!config) notFound();
  const user = await requireUser("/admin/partners");
  if (!reviewer(user, config)) notFound();
  const page = Number((await searchParams).page || 0);
  if (!Number.isSafeInteger(page) || page < 0 || page > 100000) notFound();
  const rows = await partnerTx((sql) => summaries(sql, user, config, true, page)).catch(() => null);
  return <PartnerBoard policy={config} rows={rows} page={page} />;
}
