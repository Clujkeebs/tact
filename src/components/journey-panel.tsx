import { JOURNEY_TARGET, type JourneyReport } from "@/lib/agent/journey";

/** The owner's funnel: how far outside accounts got. Counts only, so no account can be picked out here. */
export function JourneyPanel({ report }: { report: JourneyReport | null }) {
  if (!report) return <p className="text-sm">Outside-user numbers are unavailable. Refresh to retry.</p>;
  const steps: { label: string; count: number; of: number; note?: string }[] = [
    { label: "Signed up", count: report.signed_up, of: report.signed_up },
    { label: "MCP contact or run", count: report.connected, of: report.signed_up },
    { label: "No contact recorded", count: report.signed_up - report.connected, of: report.signed_up },
    { label: "First reported finish", count: report.first_finish, of: report.signed_up },
    { label: "Reused a lesson", count: report.lesson_reused, of: report.signed_up },
    { label: "Back in days 7 to 13", ...report.day_7, note: "of accounts at least 8 days old" },
    { label: "Back in days 14 to 20", ...report.day_14, note: "of accounts at least 15 days old" },
  ];
  const minutes = report.minutes_to_first_finish;
  return (
    <section aria-labelledby="journey">
      <h2 id="journey" className="font-heading text-xl tracking-tight">Outside activity</h2>
      <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">
        Target: {JOURNEY_TARGET.users} outside users, {JOURNEY_TARGET.daily} of them using Tact most days after two weeks. Now:{" "}
        <span className="text-ink">{report.connected} with activity, {report.daily_after_two_weeks} on most days after two weeks.</span>
      </p>
      <table className="mt-3 w-full max-w-xl text-sm">
        <thead className="sr-only"><tr><th scope="col">Step</th><th scope="col">Accounts</th><th scope="col">Share</th></tr></thead>
        <tbody>
          {steps.map((step) => (
            <tr key={step.label} className="border-t border-line/40">
              <th scope="row" className="py-2 pr-4 text-left font-normal text-ink">{step.label}{step.note && <span className="block text-muted">{step.note}</span>}</th>
              <td className="py-2 text-right font-heading text-lg tabular-nums text-ink">{step.count}</td>
              <td className="w-20 py-2 text-right tabular-nums text-muted">{step.of ? `${Math.round((step.count / step.of) * 100)}%` : "None yet"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 max-w-prose text-sm leading-relaxed text-muted">
        {minutes ? `Signup to first finished run: ${minutes.median} minutes in the middle case, over ${minutes.of}. The aim is under ${JOURNEY_TARGET.firstRunMinutes}.` : "No outside account has finished a run yet, so there is no time to first run."}{" "}
        An authenticated MCP request can count before a tool succeeds. Finishes can include partial or failed work. This separate view uses retained journey and run history. {report.excluded} owner, staff and test accounts are left out.{report.partial ? " Only the newest 2,000 accounts were read." : ""}
      </p>
    </section>
  );
}
