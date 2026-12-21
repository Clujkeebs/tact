# Local feedback review prototype

Use one local instance per assignment. Disabled by default. Enable only for
an opted-in session. The caller explicitly selects assignment, idea or
follow-up. Enthusiasm is never authorization. There is no delegation,
publishing, deployment, financial operation, credential handling or network I/O.
A worker assertion alone keeps the item open. Supply observedResult only after
checking the result against the request. Provider confirmation, if needed,
must be checked separately.

Use strictly increasing local sequence numbers starting at zero. A callback
and fallback for the same event must use the same number. Duplicate and
older events are ignored. Pass only outcome, finish time, evidence flag, retry count and a correction
classification once per event. No transcript or account lookup. A single
correction applies to the turn. Explicit durable preferences go to private
review only. To keep one, use the existing scoped remember flow with consent,
then recall to review, forget to undo, or replace it with corrected wording.
No automatic promotion. Two workflow corrections of one class make a local
candidate from fixed synthetic text. A human reviews relevance and reruns the
same synthetic case before and after. The helper compares supplied results,
not independent proof of testing. Keep failed or missing checks visible.

Call delete to clear state, or disable to clear and stop. Discarding the
instance also clears it. Undo a mistaken classification by clearing and
replaying only approved signals. This does not remove existing Tact memory.
No automatic enrollment, historical import, telemetry, training or sharing.
The prototype is not connected to production or the dashboard.

## Status and schedule review

Use one ownerQueue per task while enabled. Pass the complete, revalidated
blocker set, a clock and the owner's local quiet-hours decision each turn.
End substantive status with only the returned action, adding the specific
target from current authorized context at display time. Leave it out when
absent. The queue retains only action codes and dispositions across calls
until resolution or clear. Clear it on opt-out. It does not persist across
process restarts. Reopen completed work only on new contrary evidence with a
reason, never on a retry. A fresh assignment gets a new instance.

Run coverage once per intended check with the matching schedules only. The
proposed first run is now and the end is exclusive. Review missing,
duplicate, failing, stale, no-evidence and over-budget findings. A missing
access grant requires owner review. No schedule is installed and no spending
or external action is authorized. A future adapter must provide validated
signals, per-task isolation and explicit consent before any persistence.
