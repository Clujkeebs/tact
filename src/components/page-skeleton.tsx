import Link from "next/link";
import { SiteNav } from "./site-nav";

function Bar({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

const LOADING = {
  page: "Loading the page",
  dashboard: "Loading your dashboard",
  article: "Loading the article",
} as const;

function Card() {
  return (
    <div className="card p-5" aria-hidden="true">
      <Bar className="h-2.5 w-24" />
      <Bar className="mt-4 h-8 w-20" />
      <Bar className="mt-3 h-2 w-full" />
    </div>
  );
}

/**
 * Route-level loading UI. It says what is loading, the shape follows the page
 * (a landing skeleton for general pages, a stat grid for the dashboard and a
 * reading column for posts), and a wait that runs long gets a way out.
 */
export function PageSkeleton({
  variant = "page",
  minimalNav = false,
  label = LOADING[variant],
}: {
  variant?: "page" | "dashboard" | "article";
  minimalNav?: boolean;
  /** What is loading, as the visitor would name it. No trailing dots. */
  label?: string;
}) {
  return (
    <>
      <SiteNav variant={minimalNav ? "minimal" : "default"} />
      <main id="main-content" tabIndex={-1} aria-busy="true" className="container-page py-10 lg:py-14">
        <div className={`mb-8 flex min-h-10 flex-wrap items-center gap-x-4 text-sm text-muted ${variant === "article" ? "mx-auto max-w-3xl" : ""}`}>
          <p role="status">{label}…</p>
          {/* Out of sight until the wait has run long, then it offers a way out. */}
          <p className="show-late">
            Taking a while.{" "}
            <a href="" className="link-underline tap-target text-ink">
              Reload the page
            </a>{" "}
            or check{" "}
            <Link href="/status" className="link-underline tap-target text-ink">
              Status
            </Link>
            .
          </p>
        </div>
        {variant === "dashboard" ? (
          <>
            <Bar className="h-2.5 w-20" />
            <Bar className="mt-4 h-9 w-56" />
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card />
              <Card />
              <Card />
              <Card />
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
              <div className="card p-5">
                <Bar className="h-5 w-40" />
                <Bar className="mt-6 h-32 w-full" />
                <div className="mt-6 flex gap-2">
                  <Bar className="h-6 w-24 rounded-full" />
                  <Bar className="h-6 w-28 rounded-full" />
                  <Bar className="h-6 w-20 rounded-full" />
                </div>
              </div>
              <div className="card p-5">
                <Bar className="h-5 w-32" />
                <Bar className="mt-3 h-3 w-48" />
                <div className="mt-8 space-y-3">
                  <Bar className="h-3 w-full" />
                  <Bar className="h-3 w-5/6" />
                  <Bar className="h-3 w-4/6" />
                </div>
                <Bar className="mt-8 h-10 w-full rounded-full" />
              </div>
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.3fr]">
              <div className="card p-5">
                <Bar className="h-5 w-24" />
                <Bar className="mt-4 h-16 w-full" />
              </div>
              <div className="card p-5">
                <Bar className="h-5 w-32" />
                <div className="mt-4 space-y-3">
                  <Bar className="h-8 w-full" />
                  <Bar className="h-8 w-full" />
                  <Bar className="h-8 w-3/4" />
                </div>
              </div>
            </div>
          </>
        ) : variant === "article" ? (
          <div className="mx-auto max-w-3xl">
            <Bar className="h-2.5 w-32" />
            <Bar className="mt-5 h-4 w-24 rounded-full" />
            <Bar className="mt-6 h-10 w-full" />
            <Bar className="mt-3 h-10 w-2/3" />
            <Bar className="mt-6 h-4 w-full" />
            <Bar className="mt-2 h-4 w-5/6" />
            <div className="mt-10 space-y-3">
              <Bar className="h-4 w-full" />
              <Bar className="h-4 w-full" />
              <Bar className="h-4 w-11/12" />
              <Bar className="h-4 w-4/5" />
            </div>
            <Bar className="mt-8 h-7 w-1/2" />
            <div className="mt-4 space-y-3">
              <Bar className="h-4 w-full" />
              <Bar className="h-4 w-5/6" />
              <Bar className="h-4 w-3/4" />
            </div>
          </div>
        ) : (
          <>
            <Bar className="h-2.5 w-24" />
            <Bar className="mt-4 h-12 w-full max-w-2xl" />
            <Bar className="mt-2 h-12 w-full max-w-xl" />
            <Bar className="mt-6 h-4 w-full max-w-lg" />
            <div className="mt-8 flex gap-3">
              <Bar className="h-10 w-40 rounded-full" />
              <Bar className="h-10 w-32 rounded-full" />
            </div>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Card />
              <Card />
              <Card />
            </div>
            <div className="mt-4 card h-48 w-full" aria-hidden="true" />
          </>
        )}
      </main>
    </>
  );
}
