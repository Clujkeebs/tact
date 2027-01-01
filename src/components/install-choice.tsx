"use client";

import Link from "next/link";
import { createContext, useContext, useState, type ReactNode } from "react";
import { goClient, installClients, installDashboard, type InstallClient } from "@/lib/install-client";

export const Choice = createContext<{ client?: InstallClient; select: (client: InstallClient) => void } | null>(null);

// Page-local only. No cookie or browser storage.
export function InstallChoice({ children }: { children: ReactNode }) {
  const [client, select] = useState<InstallClient>();
  return <Choice.Provider value={{ client, select }}>{children}</Choice.Provider>;
}

export function InstallLink({ href, ...props }: {
  href: "/go#connect" | "/login" | "/login?mode=signup" | "/login?next=/dashboard" | "/dashboard";
  className: string; children: ReactNode; onClick?: () => void;
}) {
  const client = useContext(Choice)?.client;
  const path = installDashboard(client);
  // The connect page lists Cursor under its own name.
  const app = client === "grok" ? "cursor" : goClient(client);
  const destination = href === "/go#connect" ? (app ? `/go?client=${app}#connect` : href)
    : href === "/dashboard" ? path
    : (href === "/login?mode=signup" ? "/login?mode=signup&next=" : "/login?next=") + encodeURIComponent(path);
  return <Link href={client ? destination : href} {...props} />;
}

/** Only carry across clients that have matching setup instructions on /go. */
export function FirstTaskLink() {
  const selected = useContext(Choice)?.client ?? "claude";
  const client = goClient(selected);
  return (
    <Link className="btn-ghost mt-4 min-h-11" href={client ? "/go?client=" + client : installDashboard(selected)}>
      {client ? "Try a first task with " + installClients[selected] : "Continue setup in your dashboard"}
    </Link>
  );
}
