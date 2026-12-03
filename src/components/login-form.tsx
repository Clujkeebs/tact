"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Mode = "supabase" | "dev" | "unconfigured";

export function LoginForm({ mode, next }: { mode: Mode; next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(step === "code" ? { email, code } : { email }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        step?: string;
        next?: string;
        message?: string;
        error?: { message?: string };
      };
      if (!response.ok || !payload.ok) {
        setError(payload.error?.message ?? "Something went wrong.");
        return;
      }
      if (payload.step === "code") {
        setStep("code");
        setMessage(payload.message ?? "Check your email for a code.");
        return;
      }
      router.push(payload.next ?? next);
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  }

  if (mode === "unconfigured") {
    return (
      <div className="rounded-xl border border-line/40 bg-surface/60 p-5 text-sm leading-relaxed text-muted">
        <p className="font-medium text-ink">Sign-in is not configured.</p>
        <p className="mt-2">
          Set <code className="font-mono text-ink">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code className="font-mono text-ink">SUPABASE_SERVICE_ROLE_KEY</code>, then apply every migration
          (`npm run db:print`) and add <code className="font-mono text-ink">{"{{ .Token }}"}</code> to the Magic Link
          email template. For local development, start with <code className="font-mono text-ink">npm run dev</code>.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="eyebrow">Email</span>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={step === "code"}
          placeholder="you@company.com"
          className="mt-1.5 w-full rounded-lg border border-line/50 bg-background/60 px-3.5 py-3 text-sm text-ink outline-none transition focus:border-accent disabled:opacity-60"
        />
      </label>

      {step === "code" ? (
        <label className="block">
          <span className="eyebrow">Code from your email</span>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={10}
            required
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
            placeholder="123456"
            className="mt-1.5 w-full rounded-lg border border-line/50 bg-background/60 px-3.5 py-3 font-mono text-lg tracking-[0.35em] text-ink outline-none transition focus:border-accent"
          />
        </label>
      ) : null}

      <button type="submit" disabled={loading} className="btn-primary w-full disabled:opacity-60">
        {loading ? "Working…" : step === "code" ? "Verify code" : mode === "dev" ? "Continue" : "Email me a code"}
      </button>

      {message ? <p className="text-xs leading-relaxed text-muted">{message}</p> : null}
      {error ? <p className="text-xs leading-relaxed text-danger">{error}</p> : null}

      {mode === "dev" ? (
        <p className="rounded-lg border border-line/40 bg-background/50 px-3 py-2 text-[11px] leading-relaxed text-muted">
          <span className="font-medium text-ink">Dev mode.</span> No email is sent and the password is never checked.
          Configure Supabase for real accounts.
        </p>
      ) : (
        <p className="text-[11px] leading-relaxed text-muted">
          We send a one-time code. No password to remember. New accounts start on the free plan with 50 calls.
        </p>
      )}
    </form>
  );
}
