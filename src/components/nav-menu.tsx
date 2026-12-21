"use client";

import Link from "next/link";
import { InstallLink } from "@/components/install-choice";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

const NAV_LINKS = [
  // The agent manager first: how it works, what it carries, then the page library.
  { href: "/go", label: "Go" }, { href: "/redesign", label: "Redesign" },
  { href: "/docs", label: "Docs" },
  { href: "/skills", label: "Skills" },
  { href: "/#tools", label: "Tools" },
  { href: "/agents", label: "Agents" },
  { href: "/prompts", label: "Prompts" },
  { href: "/templates", label: "Templates" },
  { href: "/pricing", label: "Pricing" },
  { href: "/blog", label: "Blog" },
] as const;

function isCurrent(pathname: string, href: string): boolean {
  if (href.includes("#")) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({
  href,
  label,
  className,
  onNavigate,
}: {
  href: string;
  label: string;
  className: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname() ?? "";
  // A client-side transition retains the previous document’s microphone policy.
  const Target = ["/go", "/redesign", "/prompts"].includes(href) ? "a" : Link;
  return (
    <Target
      href={href}
      onClick={onNavigate}
      aria-current={isCurrent(pathname, href) ? "page" : undefined}
      className={className}
    >
      {label}
    </Target>
  );
}

/** Desktop links, with the current page exposed to assistive technology. */
export function NavLinks({ className = "" }: { className?: string }) {
  return (
    <div className={className}>
      {NAV_LINKS.map((link) => (
        <NavLink key={link.href} href={link.href} label={link.label} className="inline-flex min-h-10 items-center transition hover:text-ink aria-[current=page]:text-ink" />
      ))}
    </div>
  );
}

/**
 * Small-screen navigation. A disclosure button rather than a CSS-only
 * `<details>`: React can close it on navigation, an outside pointer, focus
 * leaving the menu, or Escape, and it restores focus to the trigger.
 */
export function MobileMenu({ signedIn = false }: { signedIn?: boolean }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onPointerDown = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) close();
    };
    const onFocusIn = (event: FocusEvent) => {
      if (!container.current?.contains(event.target as Node)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      close();
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={container} className="relative lg:hidden">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 items-center gap-1.5 rounded-full border border-line/60 px-3.5 py-2 text-xs text-ink transition hover:border-ink/40"
      >
        Menu
        <span aria-hidden="true" className={`font-mono text-muted transition ${open ? "rotate-45" : ""}`}>
          +
        </span>
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="absolute right-0 top-[calc(100%+0.75rem)] max-h-[calc(100dvh-6rem)] w-56 overflow-y-auto overscroll-contain rounded-panel border border-line/40 bg-elevated p-2 shadow-2xl"
      >
        <ul className="text-sm">
          {NAV_LINKS.map((link) => (
            <li key={link.href}>
              <NavLink
                href={link.href}
                label={link.label}
                onNavigate={() => setOpen(false)}
                className="flex min-h-11 items-center rounded-control px-3 py-2 text-muted transition hover:bg-surface hover:text-ink aria-[current=page]:text-ink"
              />
            </li>
          ))}
          {!signedIn && <li className="mt-1 border-t border-line/30 pt-1">
            <InstallLink
              href="/login"
              onClick={() => setOpen(false)}
              className="flex min-h-11 items-center rounded-control px-3 py-2 text-muted transition hover:bg-surface hover:text-ink"
            >
              Sign in
            </InstallLink>
          </li>}
        </ul>
      </div>
    </div>
  );
}
