"use client";
import { getVia } from "@/lib/via";
import { useHydrated } from "@/lib/use-hydrated";

import { useRouter } from "next/navigation";
import { trackXConversion } from "@/lib/x-pixel";
import { useEffect, useRef, useState } from "react";

type Mode = "supabase" | "access" | "password" | "dev" | "unconfigured";

export function LoginForm({ mode, next, supportEmail, signup = false }: { signup?: boolean; mode: Mode; next: string; supportEmail: string }) {
  const [creating, setCreating] = useState(signup);
  const isAccess = mode === "access";
  const router = useRouter();
  const [email, setEmail] = useState("");
  const hydrated = useHydrated();
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [existing, setExisting] = useState(false);
  const [step, setStep] = useState<"email" | "code" | "password">("email");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  // The second field only exists after the first response, so focus it once it
  // renders instead of leaving focus on a disabled input.
  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
    if (step === "password") passwordRef.current?.focus();
  }, [step]);

  function fail(text: string) {
    setError(text);
    // Put the caret back in the field the error is about; the alert announces
    // the message and the input's aria-describedby points at it.
    const field = step === "code" ? codeRef : step === "password" ? passwordRef : emailRef;
    field.current?.focus();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          { ...(step === "code" ? { email, code } : step === "password" ? { email, password } : { email }), ...(getVia() ? { via: getVia() } : {}) },
        ),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        step?: string;
        existing?: boolean;
        created?: boolean;
        next?: string;
        message?: string;
        error?: { code?: string; message?: string };
      };
      if (!response.ok || !payload.ok) {
        fail(payload.error?.code === "invalid_password"
          ? "That email and password do not match. Check your password or choose Change email."
          : payload.error?.message ?? "Could not sign in. Check your connection and try again.");
        return;
      }
      if (payload.step === "code") {
        setStep("code");
        setMessage(payload.message ?? "Check your email for a code.");
        return;
      }
      if (payload.step === "password") {
        setExisting(payload.existing === true);
        setStep("password");
        setMessage(payload.existing && creating ? "This email already has an account. Sign in below or change email."
          : !payload.existing && !creating ? "No account found for this email. Check the spelling or create a free account below."
          : payload.message ?? "Enter your password.");
        return;
      }
      if (payload.created) trackXConversion("signup");
      // The page's own return path wins (an approval page, Studio); the API only knows the default.
      router.push(next !== "/dashboard" ? next : (payload.next ?? next));
      router.refresh();
    } catch {
      fail("Network error. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  if (mode === "unconfigured") {
    return (
      <div className="rounded-card border border-line/40 bg-surface/60 p-5 text-sm leading-relaxed text-muted">
        <p className="font-medium text-ink">Sign-in is not configured.</p>
        <p className="mt-2">
          Set <code className="font-mono text-ink">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code className="font-mono text-ink">SUPABASE_SERVICE_ROLE_KEY</code>, then apply every migration (
          <code className="font-mono text-ink">npm run db:print</code>) and add{" "}
          <code className="font-mono text-ink">{"{{ .Token }}"}</code> to the Magic Link email template. For local
          development, start with <code className="font-mono text-ink">npm run dev</code>.
        </p>
      </div>
    );
  }

  const errorProps = error ? { "aria-invalid": true as const, "aria-describedby": "login-error" } : {};

  return (
    <form method="post" onSubmit={submit} className="space-y-4">
      {mode === "password" && step === "email" ? (
        <fieldset disabled={loading} className="flex flex-wrap gap-4 text-sm">
          <legend className="sr-only">Account action</legend>
          {[true, false].map(value => (
            <label key={String(value)} className="flex items-center gap-2 py-2">
              <input type="radio" name="action" checked={creating === value} onChange={() => setCreating(value)} />
              {value ? "Create account" : "Sign in"}
            </label>
          ))}
        </fieldset>
      ) : null}
      <label className="block">
        <span className="eyebrow">Email</span>
        <input
          ref={emailRef}
          id="login-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={step !== "email"}
          placeholder="you@company.com"
          className="mt-1.5 w-full rounded-control border border-line/50 bg-background/60 px-3.5 py-3 text-sm text-ink outline-none transition focus:border-accent disabled:opacity-60"
          {...errorProps}
        />
      </label>

      {step === "code" ? (
        <label className="block">
          <span className="eyebrow">{isAccess ? "Access code" : "Code from your email"}</span>
          <input
            ref={codeRef}
            id="login-code"
            name="code"
            type={isAccess ? "password" : "text"}
            inputMode={isAccess ? "text" : "numeric"}
            autoComplete={isAccess ? "off" : "one-time-code"}
            pattern={isAccess ? undefined : "[0-9]*"}
            maxLength={isAccess ? 128 : 10}
            required
            value={code}
            onChange={(event) => setCode(isAccess ? event.target.value : event.target.value.replace(/\D/g, ""))}
            placeholder={isAccess ? "Private access code" : "123456"}
            className={`mt-1.5 w-full rounded-control border border-line/50 bg-background/60 px-3.5 py-3 text-ink outline-none transition focus:border-accent ${
              isAccess ? "font-mono text-sm" : "font-mono text-lg tracking-[0.35em]"
            }`}
            {...errorProps}
          />
        </label>
      ) : null}

      {step === "password" ? (
        <label className="block">
          <span className="eyebrow">{existing ? "Password" : "Choose a password"}</span>
          <input
            ref={passwordRef}
            id="login-password"
            name="password"
            type="password"
            autoComplete={existing ? "current-password" : "new-password"}
            minLength={existing ? undefined : 10}
            maxLength={200}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={existing ? "Your password" : "10+ characters"}
            className="mt-1.5 w-full rounded-control border border-line/50 bg-background/60 px-3.5 py-3 text-sm text-ink outline-none transition focus:border-accent"
            {...errorProps}
          />
        </label>
      ) : null}

      <button type="submit" disabled={loading || !hydrated} className="btn-primary w-full disabled:opacity-60">
        {loading
          ? "Working…"
          : step === "code"
            ? isAccess
              ? "Unlock account"
              : "Verify code"
            : step === "password"
              ? existing
                ? "Sign in"
                : "Create account"
              : mode === "dev"
                ? "Sign in"
                : isAccess || mode === "password"
                  ? "Continue"
                  : "Email me a code"}
      </button>

      {step === "password" ? (
        <button type="button" disabled={loading} className="link-underline text-sm" onClick={() => {
          setStep("email");
          setPassword("");
          setError(null);
          setMessage(null);
          requestAnimationFrame(() => emailRef.current?.focus());
        }}>Change email</button>
      ) : null}
      {message ? (
        <p role="status" className="text-xs leading-relaxed text-muted">
          {message}
        </p>
      ) : null}
      {error ? (
        <p id="login-error" role="alert" className="text-xs leading-relaxed text-danger">
          {error}
        </p>
      ) : null}

      {mode === "access" ? (
        <p className="rounded-control border border-line/40 bg-background/50 px-3 py-2 text-[11px] leading-relaxed text-muted">
          <span className="font-medium text-ink">Private preview.</span> One shared access code unlocks account
          creation; no email is sent. Use Supabase for per-user email verification.
        </p>
      ) : mode === "password" ? (
        <p className="text-[11px] leading-relaxed text-muted">
          New accounts start on the free plan: 50 calls a month, no card. Forgot your password? Email{" "}
          <a href={`mailto:${supportEmail}?subject=${encodeURIComponent("Password reset")}`} className="text-ink link-underline">
            {supportEmail}
          </a>{" "}
          from the address you signed up with.
        </p>
      ) : mode === "dev" ? (
        <p className="rounded-control border border-line/40 bg-background/50 px-3 py-2 text-[11px] leading-relaxed text-muted">
          <span className="font-medium text-ink">Dev mode.</span> No email is sent and the password is never checked.
          Configure Supabase for real accounts.
        </p>
      ) : (
        <p className="text-[11px] leading-relaxed text-muted">
          We send a one-time code. No password to remember. New accounts start on the free plan: 50 calls a month, no
          card.
        </p>
      )}
    </form>
  );
}
