"use client";
import { getVia } from "@/lib/via";
import { useHydrated } from "@/lib/use-hydrated";

import { useRouter } from "next/navigation";
import { trackXConversion } from "@/lib/x-pixel";
import { useEffect, useRef, useState } from "react";
import { TAP_TARGET } from "./tap-target";

type Mode = "supabase" | "access" | "password" | "dev" | "unconfigured";

/** The same verb while the request is out, so the button never changes its meaning. */
const WAITING: Record<string, string> = {
  "Sign in": "Signing in…",
  "Create account": "Creating account…",
  "Verify code": "Verifying code…",
  "Unlock account": "Unlocking account…",
  "Email me a code": "Emailing you a code…",
  Continue: "Continuing…",
};

/** Where the visitor lands after signing in, for the line shown while the page loads. */
function arriving(next: string): string {
  if (next === "/dashboard" || next.startsWith("/dashboard?")) return "Opening your dashboard…";
  if (next.startsWith("/oauth/authorize")) return "Opening the app's request…";
  if (next.startsWith("/pricing")) return "Taking you back to pricing…";
  return "Taking you back to where you were…";
}

export function LoginForm({
  mode,
  next,
  supportEmail,
  signup = false,
  fromApp = false,
  passwordMinLength,
}: {
  signup?: boolean;
  /** Sent here by an app that is connecting. New and returning people arrive alike, and the email tells which. */
  fromApp?: boolean;
  mode: Mode;
  next: string;
  supportEmail: string;
  /** The shortest password the server accepts, read from the server's own rule. */
  passwordMinLength?: number;
}) {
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
  // Signed in, and the next page is on its way: the form stays locked until it arrives.
  const [done, setDone] = useState<"signed-in" | "created" | null>(null);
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

  // A page restored by the Back button comes back with the state it left in.
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setDone(null);
      setLoading(false);
      setMessage(null);
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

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
          : payload.error?.message ?? `Tact could not sign you in and gave no reason. Try again in a minute, or email ${supportEmail} if it keeps happening.`);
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
          : fromApp && !payload.existing ? "This email is new here. Choose a password to make your free account, or change the email if you already have one."
          : !payload.existing && !creating ? "No account found for this email. Check the spelling or create a free account below."
          : payload.message ?? "Enter your password.");
        return;
      }
      if (payload.created) trackXConversion("signup");
      setDone(payload.created ? "created" : "signed-in");
      setMessage(`${payload.created ? "Account created." : "Signed in."} ${arriving(next)}`);
      // The page's own return path wins (an approval page, Studio); the API only knows the default.
      router.push(next !== "/dashboard" ? next : (payload.next ?? next));
      router.refresh();
    } catch {
      fail("Could not reach Tact. Check your connection and try again.");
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

  const busy = loading || done !== null;
  const errorProps = error ? { "aria-invalid": true as const, "aria-describedby": "login-error" } : {};
  // What the button does at this step. It keeps this name while the request is out.
  const action =
    step === "code"
      ? isAccess
        ? "Unlock account"
        : "Verify code"
      : step === "password"
        ? existing
          ? "Sign in"
          : "Create account"
        : mode === "dev"
          ? "Sign in"
          : mode === "password"
            ? fromApp
              ? "Continue"
              : creating
                ? "Create account"
                : "Sign in"
            : isAccess
              ? "Continue"
              : "Email me a code";

  // Under the field it is about: fail() puts the caret back in that field.
  const errorNote = error ? (
    <p id="login-error" role="alert" className="border-l-2 border-danger pl-3 text-sm leading-relaxed text-danger">
      {error}
    </p>
  ) : null;
  const statusNote = message ? (
    <p role="status" className="border-l-2 border-accent/70 pl-3 text-sm leading-relaxed text-ink">
      {message}
    </p>
  ) : null;
  const changeEmail =
    step === "email" ? null : (
      <button
        type="button"
        disabled={busy}
        className="inline-flex min-h-10 items-center justify-self-start text-sm text-ink link-underline disabled:opacity-60"
        onClick={() => {
          setStep("email");
          setPassword("");
          setCode("");
          setError(null);
          setMessage(null);
          requestAnimationFrame(() => emailRef.current?.focus());
        }}
      >
        Change email
      </button>
    );

  return (
    <form method="post" onSubmit={submit} className="grid gap-4">
      {mode === "password" && step === "email" && !fromApp ? (
        <fieldset disabled={busy} className="grid grid-cols-[1.3fr_1fr] gap-2 text-sm">
          <legend className="sr-only">Account action</legend>
          {[true, false].map(value => (
            <label
              key={String(value)}
              className="flex min-h-11 cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-control border border-line/50 px-3 text-muted transition-colors hover:border-line has-[:checked]:border-accent/70 has-[:checked]:bg-accent/10 has-[:checked]:text-ink"
            >
              <input className="h-[18px] w-[18px] shrink-0" type="radio" name="action" checked={creating === value} onChange={() => setCreating(value)} />
              {value ? "Create account" : "Sign in"}
            </label>
          ))}
        </fieldset>
      ) : null}

      <div className="grid gap-1.5">
        <label className="field">
          <span className="field-label">Email</span>
          <input
            ref={emailRef}
            id="login-email"
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={step !== "email"}
            placeholder="you@company.com"
            className="field-input"
            {...(step === "email" ? errorProps : {})}
          />
        </label>
        {step === "email" ? errorNote : changeEmail}
      </div>

      {step !== "email" && !done ? statusNote : null}

      {step === "code" ? (
        <div className="grid gap-1.5">
          <label className="field">
            <span className="field-label">{isAccess ? "Access code" : "Code from your email"}</span>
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
              className={`field-input font-mono ${isAccess ? "" : "!text-lg tracking-[0.35em]"}`}
              {...errorProps}
            />
          </label>
          {errorNote}
        </div>
      ) : null}

      {step === "password" ? (
        <div className="grid gap-1.5">
          <label className="field">
            <span className="field-label">{existing ? "Password" : "Choose a password"}</span>
            <input
              ref={passwordRef}
              id="login-password"
              name="password"
              type="password"
              autoComplete={existing ? "current-password" : "new-password"}
              minLength={existing ? undefined : passwordMinLength}
              maxLength={200}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={existing ? "Your password" : undefined}
              className="field-input"
              {...(error ? errorProps : !existing && passwordMinLength ? { "aria-describedby": "login-password-hint" } : {})}
            />
          </label>
          {!existing && passwordMinLength && !error ? (
            <p id="login-password-hint" className="field-hint">
              At least {passwordMinLength} characters.
            </p>
          ) : null}
          {errorNote}
        </div>
      ) : null}

      <button type="submit" disabled={busy || !hydrated} aria-busy={busy} className={`btn-primary w-full disabled:opacity-60 ${busy ? "cursor-wait" : ""}`}>
        {busy ? (
          <>
            <span
              aria-hidden="true"
              className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-current border-r-transparent"
            />
            {done ? (done === "created" ? "Account created" : "Signed in") : (WAITING[action] ?? action)}
          </>
        ) : (
          action
        )}
      </button>

      {step === "email" || done ? statusNote : null}

      {mode === "access" ? (
        <p className="text-[13px] leading-relaxed text-muted">
          <span className="font-medium text-ink">Private preview.</span> One shared access code unlocks account
          creation. No email is sent.
        </p>
      ) : mode === "password" ? (
        <p className="text-[13px] leading-relaxed text-muted">
          Forgot your password? Email{" "}
          <a href={`mailto:${supportEmail}?subject=${encodeURIComponent("Password reset")}`} className={`${TAP_TARGET} text-ink link-underline`}>
            {supportEmail}
          </a>{" "}
          from the address you signed up with. We reply with a link that lets you choose a new one.
        </p>
      ) : mode === "dev" ? (
        <p className="rounded-control border border-line/40 bg-background/50 px-3 py-2 text-[13px] leading-relaxed text-muted">
          <span className="font-medium text-ink">Dev mode.</span> No email is sent and nothing is checked, so any
          address signs in. Set DATABASE_URL or Supabase for real accounts.
        </p>
      ) : null}
    </form>
  );
}
