"use client";

import Link from "next/link";
import { createContext, useContext, useState, type ReactNode } from "react";
import { installDashboard, type InstallClient } from "@/lib/install-client";

export const Choice = createContext<{ client?: InstallClient; select: (client: InstallClient) => void } | null>(null);

// Page-local only. No cookie or browser storage.
export function InstallChoice({ children }: { children: ReactNode }) {
  const [client, select] = useState<InstallClient>();
  return <Choice.Provider value={{ client, select }}>{children}</Choice.Provider>;
}

export function InstallLink({ href, ...props }: {
  href: "/login" | "/login?mode=signup" | "/login?next=/dashboard" | "/dashboard";
  className: string; children: ReactNode; onClick?: () => void;
}) {
  const client = useContext(Choice)?.client;
  const path = installDashboard(client);
  const destination = href === "/dashboard" ? path
    : (href === "/login?mode=signup" ? "/login?mode=signup&next=" : "/login?next=") + encodeURIComponent(path);
  return <Link href={client ? destination : href} {...props} />;
}
