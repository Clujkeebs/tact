"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** A guest who signs out cannot sign back in, so the button says so first. */
export function SignOutButton({ guest = false }: { guest?: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function signOut() {
    if (guest && !window.confirm("Leave this guest account? It has no email, so this browser cannot open it again. Apps you connected stay connected.")) return;
    setLoading(true);
    try {
      await fetch("/api/auth/signout", { method: "POST" });
    } finally {
      router.push("/");
      router.refresh();
    }
  }

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={loading}
      className="inline-flex min-h-10 items-center rounded-control px-3 text-sm text-muted transition hover:text-ink disabled:opacity-60"
    >
      {loading ? "Signing out…" : guest ? "Leave guest account" : "Sign out"}
    </button>
  );
}
