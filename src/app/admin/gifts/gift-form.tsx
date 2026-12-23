"use client";

import { useState } from "react";

type Receipt = {
  id: string; plan: string; eligible: boolean; active: boolean; trial: boolean;
  ticket: string | null; started: string | null; expires: string | null; revoked: string | null;
};

export function GiftForm() {
  const [email, setEmail] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  async function submit(action: "check" | "grant" | "revoke") {
    if (busy || (action !== "check" && (!confirmed || !receipt))) return;
    setBusy(true);
    setConfirmed(false);
    setMessage("");
    setReceipt(null);
    try {
      const response = await fetch("/api/admin/gifts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, email, id: action !== "check" ? receipt?.id : undefined,
          ticket: action === "revoke" ? receipt?.ticket : undefined }),
      });
      if (!response.ok) {
        if (response.status === 401) return setMessage("Sign in again and check the account.");
        if (action === "check" && response.status === 404) return setMessage("No matching password account or gift access unavailable.");
        throw Error();
      }
      setReceipt(await response.json());
      setMessage(action === "grant" ? "Pro gift confirmed." : action === "revoke" ? "Gift revoked." : "Account checked.");
    } catch {
      setMessage("Result unconfirmed. Check the account again before any further action.");
    } finally {
      setBusy(false);
    }
  }
  const revoke = receipt?.ticket && !receipt.revoked && receipt.expires && Date.parse(receipt.expires) > Date.now();
  return <div className="space-y-5">
    <p>One three-month gift per Free account. No card, charge or paid renewal. Independent subscriptions and trials keep their own terms.</p>
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); void submit("check"); }}>
      <label>Exact signup email
        <input className="mt-2 block min-h-12 w-full rounded-control border border-line bg-surface px-3" type="email"
          autoComplete="off" maxLength={254} required value={email} disabled={busy}
          onChange={e => { setEmail(e.target.value); setReceipt(null); setMessage(""); setConfirmed(false); }} />
      </label>
      <button className="btn-ghost" disabled={busy}>Check account</button>
    </form>
    <p role="status">{busy ? "Checking…" : message}</p>
    {receipt && <section className="card space-y-4 break-words p-5">
      <h2 className="text-h3">{email}</h2>
      <p>Account {receipt.id} · {receipt.plan} {receipt.trial && "(trial)"}</p>
      {receipt.ticket && <p>Gift {receipt.ticket}<br />Started {receipt.started}<br />Expires {receipt.expires}<br />
        {receipt.revoked ? "Revoked " + receipt.revoked : receipt.active ? "Providing Pro access" : "No current gift access"}</p>}
      {receipt.eligible || revoke ? <>
        <label className="flex min-h-12 items-center gap-3"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
          I verified this account and have approval to {revoke ? "end the gift now. It cannot be reissued." : "grant three calendar months of Pro."}</label>
        <button className="btn-primary min-h-12" disabled={!confirmed || busy} onClick={() => submit(revoke ? "revoke" : "grant")}>
          {revoke ? "Revoke gift" : "Grant three months"}
        </button>
      </> : <p>Ineligible for another grant. Check the plan, billing history, checkout or prior gift.</p>}
    </section>}
  </div>;
}
