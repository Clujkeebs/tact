import type { ScreenShape } from "../../data/design-subjects";
import { DIRECTION_BY_ID, type DesignDirection, type DesignDirectionId } from "../../data/design-directions";

/**
 * The class atoms an art direction builds every section from.
 *
 * A direction is more than a palette: the same section is a ruled row in one
 * direction and a tinted card in another. Every class reads a CSS variable that
 * design_page returns in `tokens.css`, and none needs a Tailwind config entry,
 * so the strings work in Tailwind 3 and in the Tailwind 4 browser runtime.
 *
 * The type, button and field styles repeat in every section, so they are named
 * classes (`ds-h2`, `ds-cta`) written once at the end of `tokens.css`. Layout
 * stays in utilities. A named class never shares a property with the utilities
 * beside it, because unlayered CSS would win over them in Tailwind 4.
 *
 * Colour follows the surface: a band or frame that sets `ON_ACCENT` or
 * `ON_INVERSE` re-points `--color-text`, `--color-cta` and friends for
 * everything inside it, so text and buttons never land on their own colour.
 */

export const FH = "font-[family-name:var(--font-heading)]";
export const FB = "font-[family-name:var(--font-body)]";
export const FM = "font-[family-name:var(--font-mono)]";

export const FOCUS_RING = "focus-visible:[outline:2px_solid_var(--color-text)] focus-visible:[outline-offset:2px]";

/** Variable overrides for content that sits on the accent colour. */
export const ON_ACCENT =
  "bg-[var(--color-accent)] [--color-background:var(--color-accent)] [--color-text:var(--color-accent-text)] [--color-text-muted:var(--color-accent-text)] [--color-hairline:var(--color-accent-text)] [--color-border:var(--color-accent-text)] [--color-accent-ink:var(--color-accent-text)] [--color-cta:var(--color-accent-text)] [--color-cta-text:var(--color-accent)] text-[var(--color-text)]";

/** Variable overrides for content that sits on the ink colour. */
export const ON_INVERSE =
  "bg-[var(--color-ink)] [--color-background:var(--color-ink)] [--color-text:var(--color-paper)] [--color-text-muted:var(--color-paper)] [--color-hairline:var(--color-paper)] [--color-border:var(--color-paper)] [--color-accent-ink:var(--color-paper)] [--color-cta:var(--color-paper)] [--color-cta-text:var(--color-ink)] text-[var(--color-text)]";

export type HeadingStep = "display" | "h1" | "h2" | "h3";

export interface KitForm {
  /** One field and a button on a row from 640px. */
  inline: string;
  /** Labelled fields stacked in a column. */
  stacked: string;
  label: string;
  input: string;
  note: string;
}

export interface Kit {
  direction: DesignDirection;
  center: boolean;
  container: string;
  /** Section padding. */
  pad: string;
  heroPad: string;
  /** Hero padding when an object, not the headline, leads: it has to reach the first screen. */
  objectPad: string;
  display: string;
  h1: string;
  h2: string;
  h3: string;
  /** Larger opening sentence in the body face. */
  lead: string;
  body: string;
  /** Quiet supporting text: captions, times, sources. */
  meta: string;
  /** Short label above a group. Null when the direction uses none. */
  label: string | null;
  mono: string;
  /** Figures that must align: prices, times, amounts. */
  figure: string;
  cta: string;
  ctaSmall: string;
  /** Quiet text link for a second action. */
  link: string;
  card: string;
  /** One ruled row. */
  row: string;
  /** Wrapper under a section heading. */
  head: string;
  /** A vertical stack of copy. */
  stack: string;
  actions: string;
  /** Default frame for a photograph. */
  media: string;
  /** The frame that carries the signature move, sized for an image that fills it. */
  focus: string;
  /** The same frame with padding, for a headline, a table, a form or code. */
  focusBox: string;
  /** Body-size text at the strong weight: names, item titles. */
  strong: string;
  form: KitForm;
  /** What a "screen" is on this page. */
  screen: ScreenShape;
  /** How people reach the business: by phone, by walking in, or by link. */
  reach: "phone" | "address" | "links";
  /** The action is too long to sit beside the name on a phone. */
  longAction?: boolean;
}

const join = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

interface NamedRule {
  /** Class names the rule applies to. */
  on: string[];
  /** A state or attribute after each name, such as ":hover". */
  suffix?: string;
  body: string;
}

/** The named classes as grouped rules; design_page writes the ones a spec uses into `tokens.css`. */
function namedRules(d: DesignDirection): NamedRule[] {
  const caps = d.type.caps ? " text-transform: uppercase;" : "";
  const quiet = d.cta === "underline";
  const [skin, hover] = ctaSkin(d);
  const heading = (step: HeadingStep): NamedRule => ({
    on: [`ds-${step}`],
    body: `font-size: var(--text-${step}); line-height: var(--leading-${step}); font-weight: var(--weight-${step}); letter-spacing: var(--tracking-${step});`,
  });
  return [
    { on: ["ds-wrap"], body: "max-width: var(--container-page); padding-inline: clamp(var(--space-4), 5vw, var(--space-6));" },
    { on: ["ds-rule"], body: "border-top: var(--border-width) solid var(--color-hairline);" },
    { on: ["ds-display", "ds-h1", "ds-h2", "ds-h3"], body: "font-family: var(--font-heading); color: var(--color-text); overflow-wrap: break-word;" },
    { on: ["ds-display", "ds-h1", "ds-h2"], body: `text-wrap: balance;${caps}` },
    heading("display"),
    heading("h1"),
    heading("h2"),
    heading("h3"),
    {
      on: ["ds-lead", "ds-strong", "ds-label", "ds-link", "ds-nav-link", "ds-tab"],
      body: "font-family: var(--font-body); font-size: var(--text-body); color: var(--color-text);",
    },
    { on: ["ds-body", "ds-meta"], body: "font-family: var(--font-body); color: var(--color-text-muted);" },
    { on: ["ds-lead"], body: "font-size: var(--text-h3); line-height: var(--leading-body); max-width: var(--measure);" },
    {
      on: ["ds-body"],
      body: "font-size: var(--text-body); line-height: var(--leading-body); font-weight: var(--weight-body); max-width: var(--measure);",
    },
    { on: ["ds-meta"], body: "font-size: var(--text-small); line-height: var(--leading-small);" },
    { on: ["ds-strong", "ds-label"], body: "font-weight: var(--weight-strong);" },
    { on: ["ds-label", "ds-nav-link", "ds-tab"], body: "font-size: var(--text-small);" },
    { on: ["ds-mono", "ds-prompt"], body: "font-family: var(--font-mono); font-size: var(--text-small); line-height: 1.7; color: var(--color-text);" },
    { on: ["ds-prompt"], body: "font-weight: 600; color: var(--color-accent-ink);" },
    {
      on: ["ds-link", "ds-nav-link", "ds-tab", "ds-cta", "ds-cta-sm"],
      body: "display: inline-flex; align-items: center; min-height: 2.75rem;",
    },
    { on: ["ds-cta", "ds-cta-sm"], body: "flex-shrink: 0; max-width: 100%;" },
    { on: ["ds-link"], body: "text-decoration: underline; text-underline-offset: 0.25em;" },
    { on: ["ds-link"], suffix: ":hover", body: "color: var(--color-accent-ink);" },
    { on: ["ds-nav-link"], suffix: ":hover", body: "text-decoration: underline; text-underline-offset: 0.25em;" },
    {
      on: ["ds-cta", "ds-cta-sm"],
      body: `justify-content: center; font-family: var(--font-body); font-size: var(--text-body); font-weight: var(--weight-strong);${
        d.cta === "block" ? caps : ""
      }${quiet ? "" : " padding: var(--space-3) var(--space-5);"} ${skin} transition: all var(--motion-ms) var(--motion-ease);`,
    },
    ...(quiet ? [] : [{ on: ["ds-cta-sm"], body: "padding: var(--space-2) var(--space-4);" }]),
    { on: ["ds-cta", "ds-cta-sm"], suffix: ":hover", body: hover },
    {
      on: ["ds-tab"],
      body: "padding: 0 var(--space-4); border: var(--border-width) solid var(--color-border); border-radius: var(--radius-pill);",
    },
    {
      on: ["ds-tab"],
      suffix: '[aria-selected="true"]',
      body: "background: var(--color-text); border-color: var(--color-text); color: var(--color-background);",
    },
    {
      on: ["ds-input"],
      body: "font-family: var(--font-body); font-size: var(--text-body); color: var(--color-ink); background: var(--color-elevated); border: var(--border-width) solid var(--color-border); border-radius: var(--radius-md); padding: var(--space-2) var(--space-4);",
    },
    { on: ["ds-input"], suffix: "::placeholder", body: "color: var(--color-ink-muted);" },
    {
      on: ["ds-link", "ds-nav-link", "ds-cta", "ds-cta-sm", "ds-tab", "ds-input"],
      suffix: ":focus-visible",
      body: "outline: 2px solid var(--color-text); outline-offset: 2px;",
    },
  ];
}

/** The rules for the named classes that appear in `classes`, one per line. */
export function namedCss(d: DesignDirection, classes: string): string[] {
  const used = new Set(classes.match(/(?<![\w-])ds-[a-z0-9-]+/g) ?? []);
  return namedRules(d).flatMap((rule) => {
    const names = rule.on.filter((name) => used.has(name));
    return names.length > 0 ? [`${names.map((name) => `.${name}${rule.suffix ?? ""}`).join(", ")} { ${rule.body} }`] : [];
  });
}

/** Rest and hover styles of the main button. */
function ctaSkin(d: DesignDirection): [string, string] {
  const filled = "border: var(--border-width) solid var(--color-cta); background: var(--color-cta); color: var(--color-cta-text);";
  const swap = "background: var(--color-cta-text); color: var(--color-cta);";
  switch (d.cta) {
    case "pill":
      return [`border-radius: var(--radius-pill); ${filled}`, swap];
    case "outline":
      return [
        "border-radius: var(--radius-sm); border: var(--border-width) solid var(--color-accent-ink); color: var(--color-accent-ink);",
        "border-color: var(--color-cta); background: var(--color-cta); color: var(--color-cta-text);",
      ];
    case "block":
      return [
        "border-radius: var(--radius-sm); border: var(--border-width) solid var(--color-text); background: var(--color-cta); color: var(--color-cta-text);",
        "background: var(--color-text); color: var(--color-background);",
      ];
    case "underline":
      return [
        "border-bottom: 2px solid var(--color-accent-ink); color: var(--color-text);",
        "border-color: var(--color-accent-ink); color: var(--color-accent-ink);",
      ];
    default:
      return [`border-radius: var(--radius-md); ${filled}`, swap];
  }
}

function cardFor(d: DesignDirection): string {
  switch (d.cards) {
    case "rows":
      return "ds-rule py-[var(--space-5)]";
    case "soft":
      return "rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-[var(--space-6)]";
    case "outline":
      return "rounded-[var(--radius-lg)] border-[length:var(--border-width)] border-[var(--color-text)] bg-[var(--color-elevated)] p-[var(--space-5)]";
    case "flat":
      return "flex flex-col gap-[var(--space-3)]";
    case "lift":
      return "rounded-[var(--radius-lg)] border border-[var(--color-hairline)] bg-[var(--color-elevated)] p-[var(--space-6)] [box-shadow:var(--shadow-card)] transition-transform duration-[var(--motion-ms)] ease-[var(--motion-ease)] hover:-translate-y-1";
    default:
      return "rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-elevated)] p-[var(--space-5)]";
  }
}

function labelFor(d: DesignDirection): string | null {
  switch (d.eyebrow) {
    case "none":
      return null;
    case "plain":
      return "ds-label";
    case "mono":
      return join(FM, "text-[length:var(--text-caption)] leading-[var(--leading-caption)] text-[var(--color-text-muted)]");
    default:
      return join(
        FB,
        "text-[length:var(--text-caption)] leading-[var(--leading-caption)] tracking-[var(--tracking-caption)] uppercase text-[var(--color-text-muted)]",
      );
  }
}

/** The frame for a photograph below the hero. Heroes set their own proportions. */
function mediaFor(d: DesignDirection): string {
  const corner =
    d.photo === "framed"
      ? "border-[length:var(--border-width)] border-[var(--color-text)]"
      : d.photo === "bleed"
        ? ""
        : d.photo === "stacked"
          ? "rounded-[var(--radius-sm)]"
          : "rounded-[var(--radius-lg)]";
  return join("aspect-[4/3] w-full", corner, "object-cover");
}

/**
 * The frame for the hero object: the only place the signature move appears.
 * `frame` suits an image that fills it; add `pad` when it holds text or a table.
 */
function focusFor(d: DesignDirection): { frame: string; pad: string } {
  const roomy = "p-[var(--space-5)] sm:p-[var(--space-7)]";
  switch (d.id) {
    case "editorial":
      return { frame: "w-full border-t border-[var(--color-text)]", pad: "pt-[var(--space-6)]" };
    case "kinetic":
      return {
        frame:
          "overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-hairline)] bg-[var(--color-elevated)] [box-shadow:var(--shadow-raised)]",
        pad: roomy,
      };
    case "product":
      return {
        frame:
          "overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-elevated)] [box-shadow:var(--shadow-raised)]",
        pad: roomy,
      };
    case "poster":
      return {
        frame:
          "border-[length:var(--border-width)] border-[var(--color-text)] bg-[var(--color-elevated)] [box-shadow:var(--shadow-raised)]",
        pad: roomy,
      };
    case "organic":
      return {
        frame: "overflow-hidden rounded-t-[min(12rem,40vw)] rounded-b-[var(--radius-lg)] bg-[var(--color-surface)]",
        pad: "px-[var(--space-5)] pb-[var(--space-6)] pt-[var(--space-8)] sm:px-[var(--space-7)]",
      };
    case "blueprint":
      return {
        frame:
          "border border-[var(--color-border)] bg-[var(--color-elevated)] [background-image:linear-gradient(var(--color-hairline)_1px,transparent_1px),linear-gradient(90deg,var(--color-hairline)_1px,transparent_1px)] [background-size:24px_24px]",
        pad: "p-[var(--space-5)]",
      };
    case "atelier":
      return { frame: "relative", pad: "" };
    case "ledger":
      return {
        frame: "w-full border-y-[length:var(--border-width)] border-[var(--color-text)] tabular-nums",
        pad: "py-[var(--space-5)]",
      };
    case "signage":
      return { frame: ON_ACCENT, pad: "p-[var(--space-6)] sm:p-[var(--space-8)]" };
    case "playroom":
      return {
        frame: join(
          ON_ACCENT,
          "overflow-hidden rounded-[var(--radius-lg)] border-[length:var(--border-width)] border-[var(--color-ink)] [box-shadow:var(--shadow-raised)]",
        ),
        pad: roomy,
      };
    case "terminal":
      return {
        frame: "overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-elevated)]",
        pad: "p-[var(--space-5)]",
      };
    case "heritage":
      return { frame: "w-full border-y-[3px] border-double border-[var(--color-accent-ink)]", pad: "py-[var(--space-6)]" };
    case "civic":
      return { frame: "w-full border-[length:var(--border-width)] border-[var(--color-border)]", pad: "p-[var(--space-5)]" };
    default:
      return { frame: "w-full", pad: "" };
  }
}

export function kitFor(d: DesignDirection): Kit {
  const center = d.align === "center";
  const cta = d.cta === "block" ? "ds-cta w-full sm:w-auto" : "ds-cta";
  const focus = focusFor(d);
  return {
    direction: d,
    center,
    container: "ds-wrap mx-auto w-full",
    pad: `py-[var(--space-${d.section[0]})] sm:py-[var(--space-${d.section[1]})]`,
    heroPad: `py-[var(--space-${d.section[0]})] sm:py-[var(--space-${d.section[1]})] lg:py-[var(--space-${Math.min(10, d.section[1] + 1)})]`,
    objectPad: `pt-[var(--space-${d.section[0] - 1})] pb-[var(--space-${d.section[0]})] sm:pt-[var(--space-${d.section[0]})] sm:pb-[var(--space-${d.section[1]})]`,
    display: "ds-display",
    h1: "ds-h1",
    h2: "ds-h2",
    h3: "ds-h3",
    lead: "ds-lead",
    body: "ds-body",
    meta: "ds-meta",
    label: labelFor(d),
    mono: "ds-mono",
    figure: "ds-strong tabular-nums",
    cta,
    ctaSmall: "ds-cta-sm",
    link: "ds-link",
    card: cardFor(d),
    row: "ds-rule py-[var(--space-5)]",
    head: join("mb-[var(--space-7)] flex flex-col gap-[var(--space-3)]", center && "items-center text-center"),
    stack: join("flex flex-col gap-[var(--space-5)]", center ? "items-center text-center" : "items-start"),
    actions: join("flex flex-wrap items-center gap-x-[var(--space-5)] gap-y-[var(--space-3)]", center && "justify-center"),
    media: mediaFor(d),
    focus: focus.frame,
    focusBox: join(focus.frame, focus.pad),
    strong: "ds-strong",
    form: {
      inline: "flex w-full max-w-[var(--container-prose)] flex-col gap-[var(--space-3)] sm:flex-row",
      stacked: "flex w-full flex-col gap-[var(--space-4)]",
      label: "ds-label",
      input: "ds-input min-h-11 w-full",
      note: "ds-meta",
    },
    screen: "photo",
    reach: "links",
  };
}

const KITS = new Map<DesignDirectionId, Kit>();

export function kitById(id: DesignDirectionId): Kit {
  let kit = KITS.get(id);
  if (!kit) {
    kit = kitFor(DIRECTION_BY_ID.get(id)!);
    KITS.set(id, kit);
  }
  return kit;
}

export const NEUTRAL_KIT: Kit = kitById("neutral");
