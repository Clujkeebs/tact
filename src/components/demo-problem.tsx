import Link from "next/link";

/** A message in place of a new result. `limit` means the day's demo calls are used, so it comes with a way on. */
export interface Problem {
  message: string;
  limit?: boolean;
}

/** What to say when the demo endpoint refuses. The page audit form uses it too. */
export function DemoProblem({ problem, className = "" }: { problem: Problem; className?: string }) {
  return (
    <div role="alert" className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-control border px-3 py-2.5 ${problem.limit ? "border-line/60" : "border-danger/40"} ${className}`}>
      <p className={`max-w-[58ch] text-sm leading-relaxed ${problem.limit ? "text-ink" : "text-danger"}`}>{problem.message}</p>
      {problem.limit ? (
        <Link href="/login?mode=signup&next=/dashboard" className="btn-primary">
          Start free
        </Link>
      ) : null}
    </div>
  );
}
