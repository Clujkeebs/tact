import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { StatusScreen } from "@/components/status-screen";

export const metadata = {
  title: "Page not found",
  description: "That URL does not exist. The docs, blog and pricing pages are one click away.",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <>
      <StatusScreen
        code="404"
        eyebrow="Not found"
        title="This page never made it to production."
        description="The URL is wrong, the page moved, or it was never built. Your API key and quota are untouched — start from the docs or the blog."
        actions={
          <>
            <Link href="/" className="btn-primary">
              Back home
            </Link>
            <Link href="/docs" className="btn-ghost">
              Read the docs
            </Link>
          </>
        }
      />
      <SiteFooter />
    </>
  );
}
