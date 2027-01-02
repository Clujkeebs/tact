"use client";

import { useSyncExternalStore, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

const subscribe = () => () => {};

type Action =
  | { action: "decline" }
  | { action: "apply" }
  | { action: "visit"; code: string }
  | { action: "review"; state: "approved" | "declined" | "paused"; id: string; revision: number }
  | { action: "payout"; id: string; revision: number; cents: number };

export function PartnerAction({ body, label }: { body: Action; label: string }) {
  const router = useRouter();
  // Block native POSTs to the current page before the JSON action is hydrated.
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const extra =
      body.action === "apply"
        ? { channel: form.get("channel"), disclose: form.has("consent") }
        : body.action === "visit"
          ? { consent: form.has("consent") }
          : body.action === "payout"
            ? { receipt: form.get("receipt"), confirmed: form.has("consent") }
            : {};
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/partners", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...body, ...extra }),
      });
      if (!r.ok) {
        setError(
          r.status === 409
            ? "Already recorded or out of date. Refresh to check."
            : r.status === 403 && body.action === "visit"
              ? "Attribution needs analytics consent, no prior invite and a signed-out browser. You can continue without it."
              : r.status === 400
                ? "Check the requested format."
                : "Could not confirm. Refresh before trying again.",
        );
      } else if (body.action === "visit" || body.action === "decline") {
        router.replace("/login?mode=signup");
      } else {
        router.refresh();
      }
    } catch {
      setError("Could not confirm. Refresh to check the history before retrying.");
    } finally {
      setBusy(false);
    }
  }
  const field = "mt-2 block w-full rounded-control border border-line bg-background p-3 text-base text-ink";
  return (
    <form onSubmit={submit} method="post" className="max-w-lg space-y-4 text-sm">
      {body.action === "apply" && (
        <>
          <label className="block">
            Public channel URL
            <input
              name="channel"
              required
              type="url"
              maxLength={200}
              placeholder="https://example.org/channel"
              className={field}
            />
            Use HTTPS without tracking parameters. Only the reviewer sees your application.
          </label>
          <label className="block">
            <input name="consent" required type="checkbox" /> I accept the affiliate terms and will disclose the
            relationship next to every link and only use channels I control.
          </label>
        </>
      )}
      {body.action === "visit" && (
        <label className="block">
          <input type="checkbox" name="consent" required /> I agree to this creator attribution for my new account.
        </label>
      )}
      {body.action === "payout" && (
        <>
          <label className="block">
            Unique offline receipt reference
            <input className={field} required name="receipt" pattern={"[A-Za-z0-9_\\-]{6,64}"} maxLength={64} />
            6–64 letters, numbers, hyphens or underscores. No payment details.
          </label>
          <label className="block">
            <input type="checkbox" name="consent" required /> I reconciled this completed payout with its receipt.
            Record it once. No money will be sent.
          </label>
        </>
      )}
      <button type="submit" disabled={!ready || busy} className="btn-ghost min-h-11">
        {busy ? "Checking…" : label}
      </button>
      {error && (
        <p role="alert" className="text-warning">
          {error}
        </p>
      )}
    </form>
  );
}
