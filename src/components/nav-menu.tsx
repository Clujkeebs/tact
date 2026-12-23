"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { InstallLink } from "@/components/install-choice";

/**
 * One destination: where it goes, what it is called and one line on what it is.
 * `fullLoad` marks a page with speech input. A client-side transition keeps
 * the microphone policy of the document the visitor came from, so a link to
 * such a page is a plain anchor and the page loads as a document of its own.
 */
export type NavItem = { href: string; label: string; blurb: string; fullLoad?: boolean };
/** A top-level entry that opens a list of destinations. */
export type NavGroup = { label: string; items: readonly NavItem[] };

function isCurrent(pathname: string, href: string): boolean {
  if (href.includes("#")) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavAnchor({
  href,
  label,
  fullLoad = false,
  className,
  describedBy,
  onNavigate,
}: {
  href: string;
  label: string;
  fullLoad?: boolean;
  className: string;
  describedBy?: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname() ?? "";
  const Target = fullLoad ? "a" : Link;
  return (
    <Target
      href={href}
      onClick={onNavigate}
      aria-current={isCurrent(pathname, href) ? "page" : undefined}
      aria-describedby={describedBy}
      className={className}
    >
      {label}
    </Target>
  );
}

/**
 * A destination with its one-line description. The link keeps a short name
 * ("Blog"), the line is its description, and the whole row is the target.
 */
function NavRow({ item, layout, onNavigate }: { item: NavItem; layout: "panel" | "sheet"; onNavigate: () => void }) {
  const blurbId = useId();
  return (
    <li
      className={
        layout === "panel"
          ? "relative grid min-h-11 grid-cols-[7.5rem_minmax(0,1fr)] items-baseline gap-x-4 rounded-control px-3 py-2.5 transition-colors hover:bg-background/70"
          : "relative grid gap-0.5 py-3"
      }
    >
      <NavAnchor
        href={item.href}
        label={item.label}
        fullLoad={item.fullLoad}
        describedBy={blurbId}
        onNavigate={onNavigate}
        className={`stretch-link font-medium text-ink aria-[current=page]:text-accent ${layout === "panel" ? "text-sm" : "text-base"}`}
      />
      <span id={blurbId} className={`text-muted ${layout === "panel" ? "text-[13px] leading-snug" : "text-sm leading-snug"}`}>
        {item.blurb}
      </span>
    </li>
  );
}

/** Up, Down, Home and End move between the links of an open list. */
function moveWithArrows(event: ReactKeyboardEvent<HTMLElement>) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>("a[href]"));
  if (links.length === 0) return;
  const index = links.indexOf(document.activeElement as HTMLAnchorElement);
  const next =
    event.key === "Home" ? 0
    : event.key === "End" ? links.length - 1
    : event.key === "ArrowDown" ? (index + 1) % links.length
    : (index - 1 + links.length) % links.length;
  event.preventDefault();
  links[next].focus();
}

/**
 * The wide-screen bar: each group is a disclosure button with a list of pages
 * under it, and a plain link stays a plain link. One list is open at a time. It
 * closes on a choice, an outside pointer, focus leaving it, or Escape, which
 * also returns focus to the button.
 */
export function NavBar({
  groups,
  links,
  className = "",
}: {
  groups: readonly NavGroup[];
  links: readonly NavItem[];
  className?: string;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const baseId = useId();
  const pathname = usePathname() ?? "";
  const root = useRef<HTMLUListElement>(null);

  // Back and forward change the page without a press in the bar: an open list
  // belongs to the page it was opened on.
  const [openedOn, setOpenedOn] = useState(pathname);
  if (openedOn !== pathname) {
    setOpenedOn(pathname);
    setOpen(null);
  }

  useEffect(() => {
    if (open === null) return;
    const inOpenGroup = (target: EventTarget | null) =>
      target instanceof Element && target.closest(`[data-nav-group="${open}"]`) !== null && root.current?.contains(target);
    const close = () => setOpen(null);
    const onPointerDown = (event: PointerEvent) => {
      if (!inOpenGroup(event.target)) close();
    };
    const onFocusIn = (event: FocusEvent) => {
      if (!inOpenGroup(event.target)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      close();
      root.current?.querySelector<HTMLButtonElement>(`[data-nav-group="${open}"] > button`)?.focus();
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
    <ul ref={root} className={`items-center gap-1 ${className}`}>
      {groups.map((group, index) => {
        const isOpen = open === index;
        const panelId = `${baseId}-${index}`;
        const holdsCurrent = group.items.some((item) => isCurrent(pathname, item.href));
        return (
          <li key={group.label} data-nav-group={index} className="relative">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={panelId}
              data-current={holdsCurrent ? "" : undefined}
              onClick={() => setOpen(isOpen ? null : index)}
              onKeyDown={(event) => {
                if (event.key !== "ArrowDown") return;
                event.preventDefault();
                setOpen(index);
                // The list is in the page already, hidden: focus it once it shows.
                requestAnimationFrame(() => document.getElementById(panelId)?.querySelector<HTMLAnchorElement>("a[href]")?.focus());
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-control px-3 text-sm text-muted transition-colors hover:text-ink aria-expanded:text-ink data-[current]:text-ink"
            >
              {group.label}
              <svg aria-hidden="true" viewBox="0 0 10 6" className={`h-1.5 w-2.5 transition-transform ${isOpen ? "rotate-180" : ""}`}>
                <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <div id={panelId} hidden={!isOpen} className="absolute left-0 top-full z-10 w-[34rem] pt-2">
              <ul
                aria-label={group.label}
                onKeyDown={moveWithArrows}
                className="menu-in rounded-panel border border-line/60 bg-elevated p-2 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.8)]"
              >
                {group.items.map((item) => (
                  <NavRow key={item.href} item={item} layout="panel" onNavigate={() => setOpen(null)} />
                ))}
              </ul>
            </div>
          </li>
        );
      })}
      {links.map((link) => (
        <li key={link.href}>
          <NavAnchor
            href={link.href}
            label={link.label}
            fullLoad={link.fullLoad}
            className="inline-flex min-h-10 items-center rounded-control px-3 text-sm text-muted transition-colors hover:text-ink aria-[current=page]:text-ink"
          />
        </li>
      ))}
    </ul>
  );
}

/**
 * Small-screen navigation: one button that opens a sheet filling the screen
 * under the header. The sheet lists every page with its one line, scrolls on
 * its own while the page behind it holds still, and closes on a choice, on
 * Escape (focus returns to the button), on the button itself, or when focus
 * leaves it. A disclosure rather than a CSS-only `<details>`, so React can do
 * all of that.
 */
export function MobileMenu({
  groups,
  links,
  signedIn = false,
}: {
  groups: readonly NavGroup[];
  links: readonly NavItem[];
  signedIn?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  // Back and forward change the page under an open sheet: close it with them.
  const pathname = usePathname() ?? "";
  const [openedOn, setOpenedOn] = useState(pathname);
  if (openedOn !== pathname) {
    setOpenedOn(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const root = document.documentElement;

    // The sheet hangs from the header wherever the header is, including below
    // the consent bar, and ends at the bottom of the screen.
    const measure = () => {
      const sheet = panel.current;
      if (sheet) sheet.style.setProperty("--nav-sheet-top", `${Math.max(0, sheet.getBoundingClientRect().top)}px`);
    };
    measure();

    // Hold the page still behind the sheet, without a jump where the
    // scrollbar was.
    root.style.setProperty("--scrollbar-gap", `${window.innerWidth - root.clientWidth}px`);
    root.classList.add("nav-open");

    const desktop = window.matchMedia("(min-width: 1024px)");
    const onDesktop = () => {
      if (desktop.matches) close();
    };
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
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    desktop.addEventListener("change", onDesktop);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      root.classList.remove("nav-open");
      root.style.removeProperty("--scrollbar-gap");
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
      desktop.removeEventListener("change", onDesktop);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div ref={container} className="lg:hidden">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-10 items-center gap-2 rounded-control border border-line/80 px-3 text-[13px] font-medium text-ink transition-colors hover:border-ink/50"
      >
        Menu
        <span aria-hidden="true" className="menu-icon" data-open={open ? "" : undefined} />
      </button>
      <div
        ref={panel}
        id={panelId}
        hidden={!open}
        className="nav-sheet absolute inset-x-0 top-full overflow-y-auto overscroll-contain border-t border-line/40 bg-background"
      >
        <div className="container-page pb-12 pt-2 sm:grid sm:grid-cols-3 sm:gap-x-10">
          {groups.map((group, index) => {
            const headingId = `${panelId}-${index}`;
            return (
              <div key={group.label} className="pt-6">
                <p id={headingId} className="font-heading text-[1.375rem] leading-tight text-ink">
                  {group.label}
                </p>
                <ul aria-labelledby={headingId} onKeyDown={moveWithArrows} className="mt-1 divide-y divide-line/25">
                  {group.items.map((item) => (
                    <NavRow key={item.href} item={item} layout="sheet" onNavigate={close} />
                  ))}
                </ul>
              </div>
            );
          })}
          <ul className="mt-6 divide-y divide-line/25 border-t border-line/60 sm:col-span-3">
            {links.map((link) => (
              <NavRow key={link.href} item={link} layout="sheet" onNavigate={close} />
            ))}
            {!signedIn && (
              <li className="relative py-3">
                <InstallLink href="/login" onClick={close} className="stretch-link text-base font-medium text-ink">
                  Sign in
                </InstallLink>
              </li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
