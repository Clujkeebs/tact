"use client";

import Link from "next/link";
import { useState } from "react";

export function ResetForm({ minLength, supportEmail }: { minLength: number; supportEmail: string }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  async function submit() {
    const token = window.location.hash.slice(1);
    if (!token) return setError(`This page needs the link from your email. Ask ${supportEmail} for one.`);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password }) });
      const reply = (await response.json()) as { ok?: boolean; message?: string };
      if (reply.ok) {
        window.history.replaceState(null, "", window.location.pathname);
        setDone(true);
      } else setError(reply.message ?? "Tact could not save that. Try again in a minute.");
    } catch {
      setError("Could not reach Tact. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  if (done) {
    return (
      <div role="status" className="grid gap-4">
        <p>Your new password is saved.</p>
        <Link className="btn-primary" href="/login">Sign in</Link>
      </div>
    );
  }
  return (
    <form method="post" className="grid gap-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <label className="field">
        <span className="field-label">New password</span>
        <input className="field-input" type="password" name="password" autoComplete="new-password" minLength={minLength} maxLength={200} required
          value={password} onChange={(event) => setPassword(event.target.value)} aria-describedby={error ? "reset-error" : "reset-hint"} aria-invalid={error ? true : undefined} />
      </label>
      {error ? <p id="reset-error" role="alert" className="border-l-2 border-danger pl-3 text-sm leading-relaxed text-danger">{error}</p> : <p id="reset-hint" className="field-hint">At least {minLength} characters.</p>}
      <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save new password"}</button>
    </form>
  );
}
