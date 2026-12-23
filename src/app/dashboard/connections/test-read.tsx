"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function TestRead() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();
  async function test() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/connections/github", {
        method: "POST", body: new URLSearchParams({ test: "public_head" }), redirect: "error",
      });
      if (!response.ok) throw Error();
      const result = await response.json();
      if (result.status === "observed" && /^[0-9a-f]{40}$/.test(result.sha)) {
        setMessage("Observed commit " + result.sha);
      } else if (result.status === "limit") {
        setMessage("Read limit reached. Wait an hour before testing again.");
      } else throw Error();
      router.refresh();
    } catch {
      setMessage("No verified result. Refresh the page and check the branch and authorization.");
    } finally { setBusy(false); }
  }
  return <div>
    <button type="button" disabled={busy} onClick={test} className="btn-primary">{busy ? "Checking…" : "Test public branch"}</button>
    <p role="status" className="mt-2 break-all text-sm">{message}</p>
  </div>;
}
