"use client";

import { useState } from "react";
import { CopyButton } from "@/components/copy-button";

export function ResetLinkForm() {
  const [email, setEmail] = useState("");
  const [link, setLink] = useState<{ link: string; hours: number } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    setLink(null);
    setMessage("");
    try {
      const response = await fetch("/api/admin/reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      if (response.ok) setLink(await response.json());
      else setMessage(response.status === 404 ? "No account with that email, or it is an operator account." : response.status === 401 ? "Sign in again, then retry." : "No link was made. Check the email and try again.");
    } catch {
      setMessage("Could not reach Tact. No link was made.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form method="post" className="grid gap-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <label className="field">
        <span className="field-label">Their sign-up email</span>
        <input className="field-input" type="email" autoComplete="off" maxLength={254} required value={email} disabled={busy}
          onChange={(event) => { setEmail(event.target.value); setLink(null); setMessage(""); }} />
      </label>
      <button className="btn-primary" disabled={busy}>{busy ? "Making the link…" : "Make reset link"}</button>
      <p role="status">{message}</p>
      {link ? (
        <section className="card grid gap-3 p-5" aria-label="Reset link">
          <p className="break-all text-sm">{link.link}</p>
          <p className="text-sm text-muted">Works once, for {link.hours} hours. Devices already signed in stay signed in.</p>
          <div><CopyButton value={link.link} label="Copy link" /></div>
        </section>
      ) : null}
    </form>
  );
}
