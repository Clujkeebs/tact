import type { SectionStructure } from "../../data/design-layouts";
import type { HeroForm } from "../../data/design-subjects";
import { normalize } from "../text";
import { FOCUS_RING, NEUTRAL_KIT, ON_ACCENT, ON_INVERSE, type Kit } from "./design-kit";

/**
 * Section recipes for design_page.
 *
 * A recipe is the class strings for one section, built from the art direction's
 * kit, so the same section is ruled rows in one direction and tinted cards in
 * another. Every class reads a CSS variable that design_page returns in
 * `tokens.css`. `parts` names the pieces inside the grid; `layout` says where
 * each one goes. Page-specific shells (article headers, docs navigation, the
 * app shell, checkout) live in design-shells.ts.
 */

export type SectionSurface = "background" | "surface" | "elevated" | "inverse" | "accent";

export interface FormClasses {
  form: string;
  label: string;
  input: string;
  button: string;
  note: string;
}

export interface Recipe {
  surface: SectionSurface | "alternate";
  padding: string;
  layout: string;
  grid: string;
  heading: string;
  body: string;
  cta: string | null;
  card: string | null;
  form?: FormClasses;
  imagery?: boolean;
  /** Rows between rules. A page keeps two of these; later ones are set open. */
  rows?: boolean;
  /** Replaces the page container, for a section that runs edge to edge. */
  container?: string;
  /** Named pieces inside the grid. */
  parts?: Record<string, string>;
}

const join = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

export function formClasses(kit: Kit, shape: "inline" | "stacked" = "stacked"): FormClasses {
  return {
    form: shape === "inline" ? kit.form.inline : kit.form.stacked,
    label: kit.form.label,
    input: kit.form.input,
    button: kit.cta,
    note: kit.form.note,
  };
}

export const CONTAINER = NEUTRAL_KIT.container;
export const BODY = NEUTRAL_KIT.body;
export const H2 = NEUTRAL_KIT.h2;
export const H3 = NEUTRAL_KIT.h3;
export const LABEL = NEUTRAL_KIT.label ?? NEUTRAL_KIT.meta;
export const SMALL = NEUTRAL_KIT.meta;
export const CTA = NEUTRAL_KIT.cta;
export const CARD = NEUTRAL_KIT.card;
export const FORM_CLASSES: FormClasses = formClasses(NEUTRAL_KIT, "inline");
export const SECTION_PADDING = NEUTRAL_KIT.pad;

export const SURFACE_CLASSES: Record<SectionSurface, string> = {
  background: "bg-[var(--color-background)]",
  surface: "bg-[var(--color-surface)]",
  elevated: "bg-[var(--color-elevated)]",
  inverse: ON_INVERSE,
  accent: ON_ACCENT,
};

const RULE = "border-[var(--color-hairline)]";
const SPLIT = "grid grid-cols-1 items-center gap-[var(--space-7)] lg:grid-cols-2";
const COLUMN = "flex flex-col gap-[var(--space-6)]";
const TEXT_COL = "flex flex-col items-start gap-[var(--space-5)]";

/** Label for a group; falls back to quiet text when the direction uses no labels. */
const labelOf = (kit: Kit) => kit.label ?? kit.meta;

const SESSION_ROW = `grid grid-cols-[4.5rem_minmax(0,1fr)] items-baseline gap-x-[var(--space-4)] gap-y-[var(--space-1)] ds-rule py-[var(--space-4)] sm:grid-cols-[5.5rem_minmax(0,1.6fr)_minmax(0,1fr)_auto] sm:items-center`;
const ROW_CELL = "col-start-2 sm:col-start-auto";
/** A third line in a two-column row belongs under the sentence, not under the title. */
const ROW_META = (kit: Kit) => join(kit.meta, "md:col-start-2");
const MENU_ROW = "flex items-baseline gap-[var(--space-3)]";
const LEADER = "min-w-[var(--space-5)] flex-1 border-b border-dotted border-[var(--color-text-muted)]";
const PRODUCT_ITEM = join("group flex flex-col gap-[var(--space-2)]", FOCUS_RING);
const PRODUCT_MEDIA = "aspect-square w-full rounded-[var(--radius-md)] bg-[var(--color-surface)] object-cover";
/** A whole phone capture, upright. */
const PHONE = "mx-auto aspect-[9/19] w-full max-w-[18rem] object-cover object-top";
const CODE = "ds-mono block overflow-x-auto whitespace-pre";

/* -------------------------------------------------------------------------- */
/* Heroes, one per hero form                                                   */
/* -------------------------------------------------------------------------- */

/** Directions whose frame is a window for a screen: a headline alone in it reads as an empty card. */
export const FRAMED_LATER = new Set<string>(["product", "kinetic"]);

function heroHeadline(kit: Kit, stage = false): Recipe {
  const { id } = kit.direction;
  const alone = id === "cinematic" || id === "gallery";
  return {
    surface: id === "cinematic" ? "inverse" : "background",
    padding: kit.heroPad,
    layout: join(
      "Headline-led, type only. `parts.focus` wraps the h1 (`heading`) and the opening sentence (`body`). Under it, `parts.actions` holds the primary action (`cta`) and one quiet link (`parts.link`), then one practical fact in `parts.meta`.",
      stage
        ? "The signature move waits for the next section: its screen sits in `parts.stage` there."
        : alone
          ? "The headline has the first screen to itself, which is the signature move."
          : "`parts.focus` carries the signature move.",
      id === "terminal" && "A prompt sign in `parts.prompt` stands before the h1.",
    ),
    grid: join(COLUMN, alone && "min-h-[60vh] justify-center", kit.center ? "items-center text-center" : "items-start"),
    heading: join(kit.display, "max-w-[18ch]"),
    body: kit.lead,
    cta: kit.cta,
    card: null,
    parts: {
      focus: join(!stage && kit.focusBox, "flex w-full flex-col gap-[var(--space-5)]", kit.center && "items-center"),
      ...(id === "terminal" ? { prompt: "ds-prompt" } : {}),
      actions: kit.actions,
      link: kit.link,
      meta: kit.meta,
    },
  };
}

function heroPhoto(kit: Kit): Recipe {
  const base = { surface: "background" as const, heading: kit.h1, body: kit.lead, cta: kit.cta, card: null, imagery: true };
  const copy = join("flex flex-col gap-[var(--space-5)]", kit.center ? "items-center text-center lg:items-start lg:text-left" : "items-start");
  const common = { actions: kit.actions.replace(" justify-center", ""), link: kit.link, caption: kit.meta };
  switch (kit.direction.photo) {
    case "bleed":
      return {
        ...base,
        padding: "pb-[var(--space-8)]",
        container: "w-full",
        layout:
          "Photo-led, edge to edge. The photograph (`parts.focus`) spans the full width with no text on it. `parts.panel` overlaps its lower edge on a solid ground and holds the h1, one sentence and the action, centred.",
        grid: "flex flex-col",
        parts: {
          focus: join(kit.focus, "aspect-[4/3] w-full object-cover sm:aspect-[21/9]"),
          panel:
            "relative mx-auto -mt-[var(--space-8)] flex w-[calc(100%-2*var(--space-5))] max-w-[var(--container-prose)] flex-col items-center gap-[var(--space-4)] bg-[var(--color-background)] p-[var(--space-6)] text-center sm:p-[var(--space-7)]",
          actions: kit.actions,
          link: kit.link,
        },
      };
    case "stacked":
      return {
        ...base,
        padding: kit.objectPad,
        layout:
          "Photo-led, stacked. `parts.copy` puts the h1 on the left and the sentence with the action on the right from 1024px. The photograph (`parts.focus`) follows at full container width with a one-line caption (`parts.caption`).",
        grid: "flex flex-col gap-[var(--space-7)]",
        parts: {
          copy: "grid grid-cols-1 gap-[var(--space-5)] lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-end",
          focus: join(kit.focus, "aspect-[4/3] w-full rounded-[var(--radius-sm)] object-cover sm:aspect-[16/9]"),
          ...common,
        },
      };
    case "arch":
      return {
        ...base,
        padding: kit.objectPad,
        layout:
          "Photo-led, two columns from 1024px: `parts.copy` (h1, one sentence, `parts.actions`) beside one photograph in the arched frame (`parts.focus`). On a phone the copy comes first and the arch sits centred under it.",
        grid: SPLIT,
        parts: {
          copy,
          focus: "mx-auto aspect-[4/5] w-full max-w-[28rem] overflow-hidden rounded-t-[999px] rounded-b-[var(--radius-lg)] bg-[var(--color-surface)] object-cover",
          ...common,
        },
      };
    case "framed":
      return {
        ...base,
        padding: kit.objectPad,
        layout:
          "Photo-led, two columns from 1024px: `parts.copy` (h1, one sentence, `parts.actions`) beside one photograph in the outlined frame with the hard shadow (`parts.focus`). Leave room for the shadow: no other element touches the frame.",
        grid: "grid grid-cols-1 items-center gap-[var(--space-8)] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]",
        parts: { copy, focus: join(kit.focus, "aspect-[4/3] w-full object-cover"), ...common },
      };
    default: {
      const atelier = kit.direction.id === "atelier";
      return {
        ...base,
        padding: kit.objectPad,
        layout: atelier
          ? "Photo-led, two columns from 1024px: `parts.copy` (h1, one sentence, `parts.actions`) beside the photograph. `parts.focus` wraps the photograph (`parts.media`) and one small card (`parts.note`) that overlaps its lower corner with a single real fact."
          : "Photo-led, two columns from 1024px: `parts.copy` (h1, one sentence, `parts.actions`) beside one photograph (`parts.focus`). On a phone the copy comes first.",
        grid: SPLIT,
        parts: atelier
          ? {
              copy,
              focus: "relative mb-[var(--space-5)]",
              media: kit.media,
              note: "absolute -bottom-[var(--space-5)] left-[var(--space-4)] max-w-[16rem] rounded-[var(--radius-md)] bg-[var(--color-elevated)] p-[var(--space-4)] [box-shadow:var(--shadow-raised)]",
              ...common,
            }
          : {
              copy,
              focus: join(
                // On a painted panel the photograph sits inside the paint; elsewhere it fills the frame.
                kit.focus,
                kit.direction.photo === "split" ? "aspect-[4/5] max-h-[80vh] w-full rounded-[var(--radius-lg)] object-cover" : join("aspect-[4/3] w-full object-cover", !kit.focus.includes("rounded") && "rounded-[var(--radius-lg)]"),
              ),
              ...common,
            },
      };
    }
  }
}

function heroProduct(kit: Kit, legacy = false): Recipe {
  const phone = kit.screen === "phone";
  return {
    surface: "background",
    padding: kit.objectPad,
    layout: legacy && !phone
      ? "Split hero: `parts.copy` (h1, one sentence, `parts.actions`) on the left and the product visual in `parts.focus` on the right. Copy comes first on a phone; keep the headline to two or three lines."
      : "Product-led. `parts.copy` holds the h1, one sentence and `parts.actions`; `parts.focus` frames one real capture of the product at a size that can be read, and carries the signature move. From 1024px they sit side by side; on a phone the copy comes first." +
        (phone ? " The capture is one whole phone screen, upright: never crop it to a landscape box." : ""),
    grid: phone
      ? "grid grid-cols-1 items-center gap-[var(--space-7)] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]"
      : "grid grid-cols-1 items-center gap-[var(--space-7)] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]",
    heading: legacy ? kit.display : kit.h1,
    body: kit.lead,
    cta: kit.cta,
    card: null,
    imagery: legacy,
    parts: {
      copy: TEXT_COL,
      focus: join(kit.focus, kit.direction.id === "blueprint" && "p-[var(--space-5)]", phone ? PHONE : "aspect-[16/10] w-full object-cover object-left-top"),
      actions: kit.actions.replace(" justify-center", ""),
      link: kit.link,
      meta: kit.meta,
    },
  };
}

function heroDemo(kit: Kit): Recipe {
  return {
    surface: "background",
    padding: kit.objectPad,
    layout:
      "Demo-led. `parts.copy` holds the h1 and one sentence. `parts.focus` holds a labelled input and its submit (`form`) and, under them, the result region (`parts.result`, announced with aria-live). Prefill a real example so the first click works.",
    grid: SPLIT,
    heading: kit.h1,
    body: kit.lead,
    cta: kit.cta,
    card: null,
    form: formClasses(kit, "stacked"),
    parts: {
      copy: TEXT_COL,
      focus: join(kit.focusBox, "flex flex-col gap-[var(--space-5)]"),
      result: join("min-h-[8rem] border-t-[length:var(--border-width)] pt-[var(--space-4)]", RULE, kit.mono),
      meta: kit.meta,
    },
  };
}

function scheduleParts(kit: Kit): Record<string, string> {
  return {
    tabs: "flex flex-wrap gap-[var(--space-2)]",
    tab: "ds-tab",
    row: SESSION_ROW,
    time: kit.figure,
    title: kit.strong,
    meta: join(kit.meta, ROW_CELL),
    link: join(kit.link, ROW_CELL),
  };
}

function heroSchedule(kit: Kit): Recipe {
  return {
    surface: "background",
    padding: kit.objectPad,
    layout:
      "Timetable-led. `parts.head` holds a one-line h1, one sentence and the primary action. `parts.focus` frames the timetable and carries the signature move: day buttons in `parts.tabs`, then one `parts.row` per session with the time (`parts.time`), the session name (`parts.title`), who leads it and the level (`parts.meta`) and a booking link (`parts.link`).",
    grid: COLUMN,
    heading: kit.h1,
    body: kit.lead,
    cta: kit.cta,
    card: null,
    parts: {
      head: join("flex flex-col gap-[var(--space-4)] lg:flex-row lg:items-end lg:justify-between", kit.center && "items-center text-center lg:text-left"),
      focus: join(kit.focusBox, "flex flex-col gap-[var(--space-4)]"),
      ...scheduleParts(kit),
    },
  };
}

function menuParts(kit: Kit): Record<string, string> {
  return {
    group: "flex flex-col gap-[var(--space-3)]",
    label: join(kit.direction.id === "heritage" && "[--color-text:var(--color-accent-ink)]", kit.h3, "mb-[var(--space-1)]"),
    row: MENU_ROW,
    title: kit.strong,
    leader: LEADER,
    price: kit.figure,
    meta: join(kit.meta, "max-w-[var(--measure)]"),
  };
}

function heroMenu(kit: Kit): Recipe {
  return {
    surface: "background",
    padding: kit.objectPad,
    layout:
      "Menu-led. The h1 is the name; one line under it (`body`) says where and when. `parts.focus` is the menu itself, set like a printed card, and carries the signature move: each `parts.group` has a heading (`parts.label`) and one `parts.row` per item with the name (`parts.title`), a dotted `parts.leader` and the price (`parts.price`); a one-line description goes in `parts.meta`. The booking action follows the card.",
    grid: join(COLUMN, "items-center text-center"),
    heading: kit.h1,
    body: kit.lead,
    cta: kit.cta,
    card: null,
    parts: {
      focus: join(kit.focusBox, "mx-auto flex w-full max-w-[44rem] flex-col gap-[var(--space-7)] text-left"),
      ...menuParts(kit),
      actions: join(kit.actions, "justify-center"),
      link: kit.link,
    },
  };
}

function heroCode(kit: Kit): Recipe {
  return {
    surface: "background",
    padding: kit.objectPad,
    layout:
      "Code-led. `parts.copy` holds the h1, one sentence and `parts.actions`. `parts.focus` is one block with the real command (`parts.prompt`) and what it prints (`parts.code`), and carries the signature move. The block is selectable text with a copy control that confirms in words.",
    grid: "grid grid-cols-1 items-center gap-[var(--space-7)] lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]",
    heading: kit.h1,
    body: kit.lead,
    cta: kit.cta,
    card: null,
    parts: {
      copy: TEXT_COL,
      focus: join(kit.focusBox, "flex min-w-0 flex-col gap-[var(--space-3)]"),
      prompt: "ds-prompt block overflow-x-auto whitespace-pre",
      code: CODE,
      actions: kit.actions.replace(" justify-center", ""),
      link: kit.link,
      meta: kit.meta,
    },
  };
}

function productParts(kit: Kit): Record<string, string> {
  return { item: PRODUCT_ITEM, media: PRODUCT_MEDIA, title: kit.strong, price: kit.figure, meta: kit.meta };
}

function heroCatalogue(kit: Kit): Recipe {
  return {
    surface: "background",
    padding: kit.objectPad,
    layout:
      "Product-grid-led. `parts.head` holds a one-line h1 and a link to the full range. `parts.list` is five real products, or nine: with the large first one, those counts fill the grid; each `parts.item` is one link with a photograph on a plain ground (`parts.media`), the name (`parts.title`), the price (`parts.price`) and one fact (`parts.meta`). The first product sits in `parts.focus`, twice the size, and carries the signature move.",
    grid: COLUMN,
    heading: kit.h1,
    body: kit.lead,
    cta: kit.cta,
    card: null,
    imagery: true,
    parts: {
      head: join("flex flex-col gap-[var(--space-3)] sm:flex-row sm:items-end sm:justify-between", kit.center && "items-center text-center sm:text-left"),
      list: "grid grid-cols-2 gap-x-[var(--space-4)] gap-y-[var(--space-6)] lg:grid-cols-4",
      focus: join(kit.focusBox, "col-span-2 flex flex-col gap-[var(--space-3)] lg:row-span-2 lg:[&>img]:aspect-auto lg:[&>img]:min-h-0 lg:[&>img]:flex-1"),
      ...productParts(kit),
      link: join(kit.link, "shrink-0 whitespace-nowrap"),
    },
  };
}

function heroForm(kit: Kit): Recipe {
  return {
    surface: "background",
    padding: kit.objectPad,
    layout:
      "Form-led. `parts.copy` holds the h1, one sentence that says what happens after the form is sent, and one practical fact (`parts.meta`). `parts.focus` holds the form and carries the signature move: two to four labelled fields, one submit, and a line on who replies and how soon (`form.note`).",
    grid: "grid grid-cols-1 items-start gap-[var(--space-7)] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]",
    heading: kit.h1,
    body: kit.lead,
    cta: kit.cta,
    card: null,
    form: formClasses(kit, "stacked"),
    parts: { copy: TEXT_COL, focus: join(kit.focusBox, "w-full"), meta: kit.meta },
  };
}

function heroLetter(kit: Kit): Recipe {
  return {
    surface: "background",
    padding: kit.heroPad,
    layout:
      "Letter-led. One narrow column: the h1 is the note's first line, then three or four first-person sentences (`body`), a signature (`parts.sign`) with a role (`parts.meta`), then the primary action. `parts.focus` wraps the note and carries the signature move. No image above it.",
    grid: "mx-auto flex w-full max-w-[var(--container-prose)] flex-col gap-[var(--space-6)]",
    heading: kit.h1,
    body: kit.lead,
    cta: kit.cta,
    card: null,
    parts: {
      focus: join(kit.focusBox, "flex flex-col gap-[var(--space-5)]"),
      sign: "ds-h3",
      meta: kit.meta,
      actions: kit.actions.replace(" justify-center", ""),
      link: kit.link,
    },
  };
}

function heroIndex(kit: Kit): Recipe {
  return {
    surface: kit.direction.id === "cinematic" ? "inverse" : "background",
    padding: kit.objectPad,
    layout:
      "Index-led. One line of introduction (`body`) sits above `parts.focus`, the list, which carries the signature move. Each `parts.row` is one link: the title and its date (`parts.meta`). The newest title uses `heading`; the rest use `parts.title`.",
    grid: COLUMN,
    heading: kit.display,
    body: kit.lead,
    cta: kit.cta,
    card: null,
    parts: {
      focus: join(kit.focusBox, "flex flex-col"),
      row: join("grid grid-cols-1 gap-[var(--space-2)] border-t-[length:var(--border-width)] py-[var(--space-5)] first:border-t-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline", RULE, FOCUS_RING),
      title: kit.h2,
      meta: kit.meta,
      link: kit.link,
    },
  };
}

function heroProof(kit: Kit): Recipe {
  return {
    surface: "background",
    padding: kit.heroPad,
    layout:
      "Proof-led. `parts.focus` holds one real quotation (`parts.quote`) with the name and context (`parts.meta`) and a link to the source (`parts.link`). The h1 and the action follow. If there is no real quotation, use another variation.",
    grid: join(COLUMN, kit.center ? "items-center text-center" : "items-start"),
    heading: kit.h2,
    body: kit.lead,
    cta: kit.cta,
    card: null,
    parts: {
      focus: join(kit.focusBox, "flex flex-col gap-[var(--space-4)]"),
      quote: join(kit.h1, "max-w-[24ch]"),
      meta: kit.meta,
      link: kit.link,
    },
  };
}

export function heroRecipe(form: HeroForm, kit: Kit = NEUTRAL_KIT, options: { stage?: boolean } = {}): Recipe {
  const recipe = heroOf(form, kit, options.stage);
  return form === "menu" || form === "schedule" || form === "index" ? { ...recipe, rows: true } : recipe;
}

function heroOf(form: HeroForm, kit: Kit, stage = false): Recipe {
  switch (form) {
    case "photo":
      return heroPhoto(kit);
    case "product":
      return heroProduct(kit);
    case "demo":
      return heroDemo(kit);
    case "schedule":
      return heroSchedule(kit);
    case "menu":
      return heroMenu(kit);
    case "code":
      return heroCode(kit);
    case "catalogue":
      return heroCatalogue(kit);
    case "form":
      return heroForm(kit);
    case "letter":
      return heroLetter(kit);
    case "index":
      return heroIndex(kit);
    case "proof":
      return heroProof(kit);
    default:
      return heroHeadline(kit, stage);
  }
}

/* -------------------------------------------------------------------------- */
/* Sections, one per structure                                                 */
/* -------------------------------------------------------------------------- */

function nav(kit: Kit): Recipe {
  const masthead = kit.direction.id === "heritage" || kit.direction.id === "cinematic";
  const reach =
    kit.reach === "phone"
      ? " `parts.phone` is the number itself, a tel: link that shows at every width; below 640px it takes the place of the button (`parts.action` wraps the button)."
      : kit.reach === "address"
        ? " `parts.hours` says in a few words whether it is open today."
        : "";
  const reachParts: Record<string, string> =
    kit.reach === "phone"
      ? { end: "flex shrink-0 items-center gap-x-[var(--space-4)] whitespace-nowrap", phone: "ds-strong inline-flex min-h-11 items-center whitespace-nowrap tabular-nums", action: "hidden sm:block" }
      : kit.reach === "address"
        ? { hours: join(kit.meta, "hidden whitespace-nowrap lg:block") }
        : {};
  const from = kit.reach === "phone" ? "1024px" : "768px";
  if (kit.longAction) reachParts.action = "hidden sm:block";
  return {
    surface: "background",
    padding: `border-b-[length:var(--border-width)] ${RULE} py-[var(--space-4)]`,
    layout:
      (masthead
        ? "Masthead: the wordmark (`heading`) centred, with three to five links (`body`) in `parts.links` on one wrapping row under it and the primary action (`cta`) last."
        : `One row: the wordmark (\`heading\`) on the left; \`parts.links\` holds three to five links (\`body\`) and shows from ${from};${
            kit.reach === "phone" ? " the number and the primary action (`cta`) sit together in `parts.end`." : kit.longAction
                ? " the primary action (`cta`) sits in `parts.action` from 640px: its label is too long to share a phone's top row, and the hero carries it there."
                : " the primary action (`cta`) stays visible at every width."
          } Below ${from} the links move into a disclosure (\`parts.menu\`).`) + reach,
    grid: masthead
      ? "flex flex-col items-center gap-[var(--space-2)] text-center"
      : "flex items-center justify-between gap-x-[var(--space-4)]",
    heading: kit.h3,
    body: "ds-nav-link",
    cta: kit.ctaSmall,
    card: null,
    parts: {
      ...(masthead
        ? { links: "flex flex-wrap items-center justify-center gap-x-[var(--space-5)]" }
        : kit.reach === "phone"
          ? { links: "hidden items-center gap-x-[var(--space-5)] whitespace-nowrap lg:flex", menu: "lg:hidden" }
          : { links: "hidden items-center gap-x-[var(--space-5)] whitespace-nowrap md:flex", menu: "md:hidden" }),
      ...reachParts,
    },
  };
}

function crumb(kit: Kit): Recipe {
  return {
    surface: "background",
    padding: `border-b ${RULE} py-[var(--space-2)]`,
    layout:
      "Breadcrumb trail from the section index to the current product; the current page is text, not a link, and there is no competing action.",
    grid: "flex flex-wrap items-center gap-[var(--space-2)]",
    heading: labelOf(kit),
    body: kit.meta,
    cta: null,
    card: null,
  };
}

function table(kit: Kit): Recipe {
  return {
    surface: "alternate",
    padding: kit.pad,
    layout:
      "The h2 and one sentence sit in `parts.head`. Day buttons go in `parts.tabs`. Each session is one `parts.row`: the time (`parts.time`), the name (`parts.title`), who and where (`parts.meta`) and a link (`parts.link`). Real entries only.",
    grid: "flex flex-col gap-[var(--space-4)]",
    heading: kit.h2,
    body: kit.body,
    cta: null,
    card: null,
    parts: { head: kit.head, ...scheduleParts(kit) },
  };
}

/** Short statements in two open columns: what a third set of ruled rows becomes. */
function open(kit: Kit): Recipe {
  return {
    surface: "alternate",
    padding: kit.pad,
    layout:
      "The h2 sits in `parts.head`. Open columns from 768px, two for an even count and three for exactly three, with no rules and no boxes: each item (`card`) is a title (`parts.title`) and one or two sentences (`body`), with where it can be checked in `parts.meta`.",
    grid: "grid grid-cols-1 gap-x-[var(--space-7)] gap-y-[var(--space-6)] md:grid-cols-2 md:has-[>:nth-child(3):last-child]:grid-cols-3",
    heading: kit.h2,
    body: kit.body,
    cta: null,
    card: "flex flex-col gap-[var(--space-2)]",
    parts: { head: kit.head, title: kit.h3, meta: kit.meta },
  };
}

function ruled(kit: Kit): Recipe {
  return {
    rows: true,
    surface: "alternate",
    padding: kit.pad,
    layout:
      "The h2 sits in `parts.head`. Each statement is one `parts.row`: a short title (`parts.title`) on the left and one or two sentences (`body`) on the right from 768px, with where it can be checked in `parts.meta`.",
    grid: "flex flex-col",
    heading: kit.h2,
    body: kit.body,
    cta: null,
    card: null,
    parts: {
      head: kit.head,
      row: join("grid grid-cols-1 gap-[var(--space-2)] md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-[var(--space-6)]", kit.row),
      title: kit.h3,
      meta: ROW_META(kit),
    },
  };
}

function menu(kit: Kit): Recipe {
  return {
    surface: "alternate",
    padding: kit.pad,
    layout:
      "The h2 sits in `parts.head`. Two columns of groups from 1024px. Each `parts.group` has a heading (`parts.label`) and one `parts.row` per item: the name (`parts.title`), a dotted `parts.leader` and the price (`parts.price`), with a one-line description in `parts.meta`. Text, never an image of a menu.",
    grid: "grid grid-cols-1 gap-x-[var(--space-8)] gap-y-[var(--space-7)] lg:grid-cols-2",
    heading: kit.h2,
    body: kit.body,
    cta: kit.cta,
    card: null,
    parts: { head: kit.head, ...menuParts(kit) },
  };
}

/** A capture of software: its own proportions, never a photograph's. */
function screenFrame(kit: Kit): string {
  const edge = "rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-elevated)]";
  return kit.screen === "phone"
    ? `mx-auto aspect-[9/19] w-full max-w-[15rem] ${edge} object-cover object-top`
    : `aspect-[16/10] w-full ${edge} object-cover object-left-top`;
}

function list(kit: Kit): Recipe {
  const base = { surface: "alternate" as const, padding: kit.pad, heading: kit.h2, body: kit.body, cta: null };
  const head = kit.head;
  switch (kit.direction.list) {
    case "ruled":
      return {
        ...base,
        rows: true,
        layout:
          "The h2 sits in `parts.head`. Each item is one ruled row (`card`): its name (`parts.title`) on the left and one or two sentences (`body`) on the right from 768px. No icons and no boxes.",
        grid: "flex flex-col",
        card: join("grid grid-cols-1 gap-[var(--space-2)] md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-[var(--space-6)]", kit.row),
        parts: { head, title: kit.h3, meta: ROW_META(kit) },
      };
    case "bento":
      return {
        ...base,
        layout:
          "The h2 sits in `parts.head`. Items are panels (`card`) of unequal width on a six-column grid: alternate `parts.wide` and `parts.narrow` so no row repeats the one above. Each panel has a title (`parts.title`), one or two sentences and, where one exists, a real screen.",
        grid: "grid grid-cols-1 gap-[var(--space-4)] md:grid-cols-6",
        card: kit.card,
        parts: { head, wide: "md:col-span-4", narrow: "md:col-span-2", title: kit.h3, meta: kit.meta },
      };
    case "scenes": {
      if (kit.screen === "photo") {
        return {
          ...base,
          layout:
            "The h2 sits in `parts.head`. Two columns from 1024px: one photograph (`parts.media`) that stays in view on the left, and the items stacked on the right, each (`card`) a title (`parts.title`) and one or two sentences. One picture for the set, not one per item.",
          grid: "grid grid-cols-1 items-start gap-[var(--space-7)] lg:grid-cols-2",
          card: "flex flex-col gap-[var(--space-2)]",
          imagery: true,
          parts: { head, media: join(kit.media.replace("aspect-[4/3]", "aspect-[4/3] lg:aspect-[4/5]"), "lg:sticky lg:top-[var(--space-6)]"), stack: "flex flex-col gap-[var(--space-6)]", title: kit.h3, meta: kit.meta },
        };
      }
      const phone = kit.screen === "phone";
      return {
        ...base,
        layout: join(
          "The h2 sits in `parts.head`. Each item is one scene (`card`): two or three sentences on one side and",
          phone ? "one upright phone screen" : "one real screen, cropped to the part being described,",
          "in `parts.media` on the other, swapping sides each time (`parts.flip` on every second media). An item with no real screen is text only: never an empty frame.",
        ),
        grid: "flex flex-col gap-[var(--space-8)]",
        card: "grid grid-cols-1 items-center gap-[var(--space-6)] lg:grid-cols-2 lg:gap-[var(--space-8)]",
        parts: { head, title: kit.h3, copy: "flex flex-col gap-[var(--space-3)]", media: screenFrame(kit), flip: "lg:order-first", meta: kit.meta },
      };
    }
    case "blocks":
      return {
        ...base,
        layout:
          "The h2 sits in `parts.head`. Two columns from 768px. Each item (`card`) hangs from one heavy rule: a title (`parts.title`) and one or two sentences. No boxes.",
        grid: "grid grid-cols-1 gap-x-[var(--space-7)] gap-y-[var(--space-7)] md:grid-cols-2",
        card: "flex flex-col gap-[var(--space-3)] border-t-[length:var(--border-width)] border-[var(--color-text)] pt-[var(--space-4)]",
        parts: { head, title: kit.h3, meta: kit.meta },
      };
    case "spec":
      return {
        ...base,
        rows: true,
        layout:
          "The h2 sits in `parts.head`. A specification list: each item is one row (`card`) with a short label in the mono face (`parts.term`) on the left and the detail (`body`) on the right from 768px.",
        grid: "flex flex-col",
        card: join("grid grid-cols-1 gap-[var(--space-2)] md:grid-cols-[14rem_minmax(0,1fr)] md:gap-[var(--space-6)]", kit.row),
        parts: { head, term: join(kit.mono, "[font-weight:var(--weight-strong)]"), title: kit.h3, meta: ROW_META(kit) },
      };
    default:
      return {
        ...base,
        layout:
          "The h2 sits in `parts.head`. Two columns of cards from 768px, each one capability with a title (`parts.title`) and one concrete outcome. If there are three items, the first spans both columns.",
        grid: "grid grid-cols-1 gap-[var(--space-5)] md:grid-cols-2",
        card: join(kit.card, "flex flex-col gap-[var(--space-3)]"),
        parts: { head, title: kit.h3, wide: "md:col-span-2", meta: kit.meta },
      };
  }
}

function products(kit: Kit): Recipe {
  return {
    surface: "alternate",
    padding: kit.pad,
    layout:
      "The h2 and a link to the full range sit in `parts.head`. Two columns of products on a phone, four from 1024px. Each `parts.item` is one link: a photograph on a plain ground (`parts.media`), the name (`parts.title`), the price (`parts.price`) and one fact (`parts.meta`).",
    grid: "grid grid-cols-2 gap-x-[var(--space-4)] gap-y-[var(--space-6)] lg:grid-cols-4",
    heading: kit.h2,
    body: kit.body,
    cta: null,
    card: null,
    parts: { head: kit.head, ...productParts(kit), link: kit.link },
  };
}

function tiles(kit: Kit): Recipe {
  return {
    surface: "alternate",
    padding: kit.pad,
    layout:
      "The h2 sits in `parts.head`. Two to four tiles of unequal size: the one to open first takes `parts.lead`. Each `parts.item` is one link with a photograph (`parts.media`), a name (`parts.title`) and one line (`parts.meta`).",
    grid: "grid grid-cols-1 gap-[var(--space-4)] md:grid-cols-3",
    heading: kit.h2,
    body: kit.body,
    cta: null,
    card: null,
    parts: {
      head: kit.head,
      lead: "md:col-span-2 md:row-span-2",
      item: join("group flex flex-col gap-[var(--space-3)]", FOCUS_RING),
      media: "aspect-[4/3] h-full w-full rounded-[var(--radius-lg)] bg-[var(--color-surface)] object-cover",
      title: kit.h3,
      meta: kit.meta,
    },
  };
}

function gallery(kit: Kit): Recipe {
  return {
    surface: "alternate",
    padding: kit.pad,
    layout:
      "The h2 sits in `parts.head`. Four photographs, or seven: the first takes `parts.lead`, the full width, and the rest fill rows of three, or two on a phone. Every photograph (`parts.media`) has a caption (`parts.caption`) that says what and where.",
    grid: "grid grid-cols-2 gap-[var(--space-3)] md:grid-cols-3 max-md:[&>:nth-child(even):last-child]:col-span-2",
    heading: kit.h2,
    body: kit.body,
    cta: null,
    card: null,
    parts: {
      head: kit.head,
      lead: "col-span-2 flex flex-col gap-[var(--space-2)] md:col-span-3 md:[&>img]:aspect-[2/1]",
      item: "flex flex-col gap-[var(--space-2)]",
      media: "aspect-[4/3] w-full rounded-[var(--radius-md)] bg-[var(--color-surface)] object-cover",
      caption: kit.meta,
    },
  };
}

function split(kit: Kit): Recipe {
  return {
    surface: "alternate",
    padding: kit.pad,
    layout:
      "Two columns from 1024px. `parts.copy` holds the h2, one or two short paragraphs and, where there is one, the action. `parts.aside` holds the facts as ruled rows (`parts.row`: a label in `parts.meta`, the detail in `body`) or one photograph (`parts.media`), never both and never an empty column.",
    grid: "grid grid-cols-1 items-start gap-[var(--space-7)] lg:grid-cols-2",
    heading: kit.h2,
    body: kit.body,
    cta: kit.cta,
    card: null,
    parts: {
      copy: TEXT_COL,
      aside: "flex flex-col",
      row: join("grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-[var(--space-4)]", kit.row.replace("py-[var(--space-5)]", "py-[var(--space-4)]")),
      meta: kit.meta,
      media: kit.media,
      link: kit.link,
    },
  };
}

function people(kit: Kit): Recipe {
  return {
    surface: "alternate",
    padding: kit.pad,
    layout:
      "The h2 sits in `parts.head`. Two people to a row on a phone, three from 768px. Each `parts.item` has a real portrait (`parts.media`), a name (`parts.title`), a role (`parts.meta`) and one line (`body`).",
    grid: "grid grid-cols-2 gap-x-[var(--space-5)] gap-y-[var(--space-7)] md:grid-cols-3",
    heading: kit.h2,
    body: kit.body,
    cta: null,
    card: null,
    parts: {
      head: kit.head,
      item: "flex flex-col gap-[var(--space-2)]",
      media: "aspect-[4/5] w-full rounded-[var(--radius-lg)] bg-[var(--color-surface)] object-cover",
      title: kit.strong,
      meta: kit.meta,
    },
  };
}

function steps(kit: Kit, relief = false): Recipe {
  const rows = kit.direction.cards === "rows" && !relief;
  return {
    rows,
    surface: "alternate",
    padding: kit.pad,
    layout: rows
      ? "The h2 sits in `parts.head`. An ordered list: each step is one ruled row (`parts.item`) with its number (`parts.num`) on the left, then a title (`parts.title`) and one line. Use numbers only because the order is real."
      : "The h2 sits in `parts.head`. An ordered list, three or four across from 768px: each step (`parts.item`) has its number (`parts.num`), a title (`parts.title`) and one line. Use numbers only because the order is real.",
    grid: rows ? "flex flex-col" : "grid grid-cols-1 gap-[var(--space-6)] md:grid-cols-3",
    heading: kit.h2,
    body: kit.body,
    cta: null,
    card: null,
    parts: {
      head: kit.head,
      item: rows
        ? join("grid grid-cols-[3rem_minmax(0,1fr)] gap-x-[var(--space-4)] gap-y-[var(--space-2)]", kit.row)
        : "flex flex-col gap-[var(--space-3)]",
      num: "ds-h2 tabular-nums",
      title: kit.h3,
    },
  };
}

function figure(kit: Kit, stage = false): Recipe {
  if (kit.screen === "phone") {
    return {
      surface: "alternate",
      padding: kit.pad,
      layout: `The h2 sits in \`parts.head\`. Three real phone screens in the order someone meets them, side by side from 640px; on a phone each sits beside its caption. Each \`parts.item\` is one whole upright screen (\`parts.media\`) with \`parts.copy\`: a title (\`parts.title\`) and one sentence (\`parts.caption\`).${
        stage ? " The first screen sits in `parts.stage` and carries the signature move." : ""
      }`,
      grid: "mx-auto grid w-full max-w-[62rem] grid-cols-1 gap-[var(--space-6)] sm:grid-cols-3",
      heading: kit.h2,
      body: kit.body,
      cta: null,
      card: null,
      parts: {
        head: kit.head,
        item: "grid grid-cols-[8.5rem_minmax(0,1fr)] items-center gap-[var(--space-4)] sm:flex sm:flex-col sm:items-stretch",
        media: "aspect-[9/19] w-full rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-elevated)] object-cover object-top",
        ...(stage ? { stage: join(kit.focus, "aspect-[9/19] w-full object-cover object-top") } : {}),
        copy: "flex flex-col gap-[var(--space-1)]",
        title: kit.strong,
        caption: kit.meta,
      },
    };
  }
  const photo = kit.screen === "photo";
  return {
    surface: "alternate",
    padding: kit.pad,
    layout: `The h2 sits in \`parts.head\`. One real ${photo ? "photograph" : "screen, large enough to read,"} at full container width in ${
      stage ? "`parts.stage`, the frame that carries the signature move" : "`parts.media`"
    }, then three short callouts in \`parts.callouts\`, each a title (\`parts.title\`) and one line that names what the visitor is looking at.`,
    grid: COLUMN,
    heading: kit.h2,
    body: kit.body,
    cta: null,
    card: null,
    imagery: photo,
    parts: {
      head: kit.head,
      ...(stage
        ? { stage: join(kit.focus, "aspect-[16/10] w-full object-cover object-left-top") }
        : { media: `${photo ? "aspect-[16/9]" : "aspect-[16/10]"} w-full rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-elevated)] object-cover object-left-top` }),
      callouts: "grid grid-cols-1 gap-[var(--space-5)] md:grid-cols-3",
      title: kit.strong,
      caption: kit.meta,
    },
  };
}

/** A second run, one with something wrong in it. Text at its own height, never a picture box. */
function output(kit: Kit): Recipe {
  return {
    surface: "alternate",
    padding: kit.pad,
    layout:
      "Two columns from 1024px. `parts.copy` holds the h2 and what to look for in two sentences. `card` holds the run as selectable text: the command (`parts.prompt`), then what it printed (`parts.code`), its height set by its content and scrolling sideways inside the block on a phone. The one line that matters is wrapped in `parts.mark`; the fix goes under the block in `parts.meta`.",
    grid: "grid grid-cols-1 items-start gap-[var(--space-6)] lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]",
    heading: kit.h2,
    body: kit.body,
    cta: null,
    card: "flex min-w-0 flex-col gap-[var(--space-3)] rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-elevated)] p-[var(--space-5)]",
    parts: {
      copy: TEXT_COL,
      prompt: "ds-prompt block overflow-x-auto whitespace-pre",
      code: CODE,
      mark: "-ml-[var(--space-3)] border-l-2 border-[var(--color-accent-ink)] pl-[calc(var(--space-3)-2px)]",
      meta: kit.meta,
    },
  };
}

/** Where it is and when it is open, big enough to read from a phone in the street. */
function visit(kit: Kit): Recipe {
  const phone = kit.reach === "phone";
  const lead = phone ? "the area covered (`parts.address`), the phone number (`parts.phone`) and the action" : "the address (`parts.address`, in an address element), the phone number (`parts.phone`), how to get there (`parts.meta`) and the action";
  const rows = phone ? "the places covered or the hours the phone is answered" : "the opening hours";
  return {
    surface: "alternate",
    padding: kit.pad,
    layout: kit.center
      ? `One centred column: the h2, ${lead}, then ${rows} in \`parts.hours\`, one \`parts.row\` per day or place with its detail in \`parts.time\`.`
      : `Two columns from 1024px. \`parts.copy\` holds the h2, ${lead}. \`parts.hours\` holds ${rows}, one \`parts.row\` each with its detail in \`parts.time\`; mark today. A map is a link, not a grey box.`,
    grid: kit.center ? "mx-auto flex w-full max-w-[var(--container-prose)] flex-col items-center gap-[var(--space-6)] text-center" : "grid grid-cols-1 items-start gap-[var(--space-7)] lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]",
    heading: kit.h2,
    body: kit.body,
    cta: kit.cta,
    card: null,
    parts: {
      copy: kit.stack,
      address: "ds-lead not-italic",
      phone: "ds-h3 inline-flex min-h-11 items-center tabular-nums",
      hours: join("flex w-full flex-col", kit.center && "max-w-[28rem] text-left"),
      row: "ds-rule grid grid-cols-[minmax(0,1fr)_auto] gap-[var(--space-4)] py-[var(--space-3)]",
      time: kit.figure,
      meta: kit.meta,
      link: kit.link,
    },
  };
}

function code(kit: Kit): Recipe {
  return {
    surface: "alternate",
    padding: kit.pad,
    layout:
      "The h2 sits in `parts.head`. Two blocks side by side from 1024px: the install command, then a minimal example with the output it really prints. Each block is `card` with a label (`parts.label`) and selectable code (`parts.code`).",
    grid: "grid grid-cols-1 gap-[var(--space-5)] lg:grid-cols-2",
    heading: kit.h2,
    body: kit.body,
    cta: null,
    card: "flex min-w-0 flex-col gap-[var(--space-3)] rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-elevated)] p-[var(--space-5)]",
    parts: { head: kit.head, label: labelOf(kit), code: CODE },
  };
}

function pricing(kit: Kit, lead = false): Recipe {
  const rows = kit.direction.cards === "rows";
  const column = "flex flex-col gap-[var(--space-4)]";
  // Plans side by side need an edge. A direction whose cards have none gets a hairline here.
  const framed = kit.direction.cards === "flat" ? `rounded-[var(--radius-lg)] border border-[var(--color-hairline)] p-[var(--space-6)] ${column}` : join(kit.card, column);
  const row = "grid grid-cols-1 items-baseline gap-x-[var(--space-5)] gap-y-[var(--space-1)] sm:grid-cols-[minmax(0,1fr)_auto]";
  const usual = lead ? " The usual choice, if there is one, goes in `parts.usual` instead: it carries the signature move, once." : " Mark an option as the usual choice only if it is.";
  return {
    rows,
    surface: "alternate",
    padding: kit.pad,
    layout:
      (rows
        ? "The h2 sits in `parts.head`. A price list: each option is one ruled row (`card`) with its name (`parts.title`) and what is included (`body`) on the left, and the price (`parts.price`) with its unit (`parts.meta`) on the right. One action after the list."
        : "The h2 sits in `parts.head`. One column per option: name (`parts.title`), price (`parts.price`) with its unit (`parts.meta`), what is included (`parts.list`), and one action. The option most people should start with has the button (`cta`); the others use `parts.link`, so one button leads. Use as many columns as there are options, two or three.") + usual,
    grid: rows ? "flex flex-col" : "grid grid-cols-1 items-start gap-[var(--space-5)] md:grid-cols-2 lg:grid-cols-3",
    heading: kit.h2,
    body: kit.body,
    cta: kit.cta,
    card: rows ? join(row, kit.row) : framed,
    parts: {
      head: kit.head,
      title: kit.h3,
      price: join(lead ? "ds-display" : "ds-h2", "tabular-nums"),
      meta: kit.meta,
      ...(rows ? {} : { list: "flex flex-col gap-[var(--space-2)]", link: join(kit.link, "self-start") }),
      ...(lead ? { usual: join(kit.focusBox, rows ? row : column) } : {}),
    },
  };
}

/** The top of a pricing page: one line and the billing choice, tight against the plans under it. */
function pricingHero(kit: Kit): Recipe {
  return {
    surface: "background",
    padding: `pt-[var(--space-${kit.direction.section[1]})] pb-[var(--space-2)]`,
    layout:
      "Type only and short, so the plans are on the first screen: the h1 says how the pricing works, one sentence (`body`) names the unit, and `parts.tabs` holds the billing choice (`parts.tab` each) if there is one. No picture and no button: the plans under it have the buttons.",
    grid: join("flex flex-col gap-[var(--space-4)]", kit.center ? "items-center text-center" : "items-start"),
    heading: join(kit.h1, "max-w-[22ch]"),
    body: kit.lead,
    cta: null,
    card: null,
    parts: { tabs: "flex flex-wrap gap-[var(--space-2)]", tab: "ds-tab" },
  };
}

function comparison(kit: Kit): Recipe {
  const cell = "ds-rule px-[var(--space-3)] py-[var(--space-3)] align-top";
  return {
    surface: "background",
    padding: kit.pad,
    layout:
      "The h2 sits in `parts.head`. `grid` scrolls sideways inside itself on a phone and holds one real table (`parts.table`): plan names in `parts.th`, row labels in `parts.label` as row headers that stay in place, values in `parts.td`, and a `parts.group` row before each set of related lines. The usual plan's cells add `parts.usual`. Write yes or no in words, never a tick alone.",
    grid: "overflow-x-auto",
    heading: kit.h2,
    body: kit.body,
    cta: null,
    card: null,
    parts: {
      head: kit.head,
      table: "w-full min-w-[40rem] border-collapse text-left",
      th: "ds-strong px-[var(--space-3)] py-[var(--space-4)] text-left align-bottom",
      group: "ds-label border-t-[length:var(--border-width)] border-[var(--color-text)] px-[var(--space-3)] pb-[var(--space-2)] pt-[var(--space-5)] text-left",
      label: join("ds-strong sticky left-0 bg-[var(--color-background)] text-left", cell),
      td: join("ds-meta tabular-nums", cell),
      usual: "bg-[var(--color-surface)]",
    },
  };
}

function quote(kit: Kit): Recipe {
  return {
    surface: "alternate",
    padding: kit.pad,
    layout:
      "One real quotation, set large in `parts.quote`, with the person's name and context (`parts.meta`) and a link to the source (`parts.link`). Leave this section out if there is no real quotation: never write one.",
    grid: join("mx-auto flex w-full max-w-[var(--container-prose)] flex-col gap-[var(--space-5)]", kit.center && "items-center text-center"),
    heading: kit.h2,
    body: kit.body,
    cta: null,
    card: null,
    parts: {
      quote: "ds-h2",
      meta: kit.meta,
      link: kit.link,
    },
  };
}

function testimonial(kit: Kit): Recipe {
  return {
    surface: "surface",
    padding: kit.pad,
    layout:
      "Two or three real quotations (`card`), each with a full name, a role and one specific result. No carousel that hides the proof. Leave the section out if there are none.",
    grid: "grid grid-cols-1 gap-[var(--space-5)] md:grid-cols-2 lg:grid-cols-3",
    heading: kit.h2,
    body: kit.body,
    cta: null,
    card: kit.direction.cards === "rows" || kit.direction.cards === "flat" ? join("flex flex-col gap-[var(--space-3)] border-t-[length:var(--border-width)] pt-[var(--space-5)]", RULE) : kit.card,
    parts: { head: kit.head, meta: kit.meta },
  };
}

function proofStrip(kit: Kit): Recipe {
  return {
    surface: "surface",
    padding: `border-y ${RULE} py-[var(--space-7)]`,
    layout:
      "One quiet band of real logos or sourced figures under a short label (`heading`). Leave the section out if there are none: never fill it with placeholders.",
    grid: "flex flex-wrap items-center justify-center gap-x-[var(--space-7)] gap-y-[var(--space-5)]",
    heading: labelOf(kit),
    body: kit.meta,
    cta: null,
    card: null,
  };
}

function faq(kit: Kit): Recipe {
  return {
    surface: "alternate",
    padding: kit.pad,
    layout:
      "The h2 sits in `parts.head`. One narrow column of questions with rules between them. Each `parts.item` is a disclosure: the question (`parts.title`) as its summary and a short answer (`body`). The answer that removes the biggest doubt goes first.",
    grid: join(kit.center && "mx-auto", "flex w-full max-w-[var(--container-prose)] flex-col"),
    heading: kit.h2,
    body: kit.body,
    cta: null,
    card: null,
    parts: {
      head: kit.head,
      item: kit.row,
      title: join(kit.h3, "cursor-pointer", FOCUS_RING),
    },
  };
}

function form(kit: Kit): Recipe {
  return {
    surface: "alternate",
    padding: kit.pad,
    layout:
      "Two columns from 1024px. `parts.copy` holds the h2, one sentence on what happens next and the contact details as plain text. The form sits beside it: labels above fields, one submit, and who replies and how soon (`form.note`).",
    grid: "grid grid-cols-1 items-start gap-[var(--space-7)] lg:grid-cols-2",
    heading: kit.h2,
    body: kit.body,
    cta: kit.cta,
    card: null,
    form: formClasses(kit, "stacked"),
    parts: { copy: TEXT_COL, meta: kit.meta },
  };
}

function band(kit: Kit): Recipe {
  const base = { heading: kit.h2, body: kit.lead, cta: kit.cta, card: null };
  const centered = "mx-auto flex w-full max-w-[var(--container-prose)] flex-col items-center gap-[var(--space-5)] text-center";
  const note = { meta: kit.meta };
  switch (kit.direction.band) {
    case "accent":
      return {
        ...base,
        surface: "accent",
        padding: kit.pad,
        layout:
          "A full-width band in the accent colour: one line (h2), one action and one reassurance (`parts.meta`). The band re-points the text and button colours, so every class inside it reads correctly.",
        grid: kit.center ? centered : "flex flex-col items-start gap-[var(--space-5)] md:flex-row md:items-center md:justify-between",
        parts: note,
      };
    case "rule":
      return {
        ...base,
        surface: "background",
        padding: join("border-t-[length:var(--border-width)] border-[var(--color-text)]", kit.pad),
        layout:
          "Closes the page under one full-width rule: the h2 and one sentence on the left, the action and one reassurance (`parts.meta`) on the right from 768px.",
        grid: kit.center ? centered : "flex flex-col items-start gap-[var(--space-5)] md:flex-row md:items-center md:justify-between",
        parts: note,
      };
    case "surface":
      return {
        ...base,
        surface: "background",
        padding: kit.pad,
        layout:
          "One tinted panel inside the page container: one line (h2), one sentence, one action and one reassurance (`parts.meta`). Nothing else competes for the click.",
        grid: join(
          "flex flex-col gap-[var(--space-5)] rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-[var(--space-6)] sm:p-[var(--space-8)]",
          kit.center ? "items-center text-center" : "items-start",
        ),
        parts: note,
      };
    default:
      return {
        ...base,
        surface: "inverse",
        padding: kit.pad,
        layout:
          "A full-width band on the ink colour: one line (h2), one action and one reassurance (`parts.meta`), centred. The band re-points the text and button colours, so every class inside it reads correctly.",
        grid: centered,
        parts: note,
      };
  }
}

/** A quiet closing action inside a column: a pay button, a confirmation, a next step. */
function action(kit: Kit): Recipe {
  return {
    surface: "background",
    padding: kit.pad,
    layout:
      "One centred action with a short outcome line and a single reassurance; nothing else competes for the click.",
    grid: "mx-auto flex w-full max-w-[var(--container-prose)] flex-col items-center gap-[var(--space-5)] text-center",
    heading: kit.h2,
    body: kit.body,
    cta: kit.cta,
    card: null,
  };
}

function footer(kit: Kit): Recipe {
  const base = { surface: "background" as const, padding: "ds-rule py-[var(--space-7)]", heading: kit.form.label, body: kit.meta, cta: null, card: null };
  if (kit.reach === "links") {
    return {
      ...base,
      layout: "One quiet row from 768px: the name and contact line on the left, `parts.links` with the key links (`parts.link` each) in the middle, the legal line (`body`) last. No columns of links to pages that do not exist.",
      grid: "flex flex-col gap-[var(--space-5)] md:flex-row md:items-baseline md:justify-between",
      parts: { links: "flex flex-wrap gap-x-[var(--space-5)]", link: "ds-nav-link" },
    };
  }
  const phone = kit.reach === "phone";
  return {
    ...base,
    layout: `${phone ? "The phone number, set large in `parts.lead` as a tel: link, with the hours it is answered under it" : "The address, set large in `parts.lead` inside an address element, with a map link under it"}; then two short columns, each with a heading (\`heading\`) and lines in \`body\`: ${
      phone ? "where you work and how to write, then registration and legal lines" : "opening hours, then phone, email and legal lines"
    }.`,
    grid: "grid grid-cols-1 gap-[var(--space-6)] sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]",
    parts: { lead: join(phone ? "ds-h2 tabular-nums" : "ds-h3 max-w-[22ch] not-italic", "sm:col-span-2 lg:col-span-1") },
  };
}

function checkout(kit: Kit): Recipe {
  return {
    surface: "background",
    padding: kit.pad,
    layout:
      "Two columns: the form or product on the left, a sticky order summary on the right; the guarantee sits under the pay button.",
    grid: "grid grid-cols-1 gap-[var(--space-7)] lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]",
    heading: kit.h2,
    body: kit.body,
    cta: kit.cta,
    card: kit.card,
  };
}

function content(kit: Kit): Recipe {
  return {
    surface: "alternate",
    padding: kit.pad,
    layout:
      "One idea per section: headline, short introduction, then the detail or table, in a single reading column.",
    grid: join(kit.center && "mx-auto", "grid w-full max-w-[var(--container-prose)] grid-cols-1 gap-[var(--space-5)]"),
    heading: kit.h2,
    body: kit.body,
    cta: null,
    card: null,
  };
}

/** The recipe for a landing section, by the structure its kind declares. */
export function sectionRecipe(structure: SectionStructure, kit: Kit = NEUTRAL_KIT, options: { relief?: boolean; stage?: boolean } = {}): Recipe {
  switch (structure) {
    case "nav":
      return nav(kit);
    case "hero":
      return heroHeadline(kit);
    case "table":
      return { ...table(kit), rows: true };
    case "ruled":
      return options.relief ? open(kit) : ruled(kit);
    case "menu":
      return { ...menu(kit), rows: true };
    case "list":
      return options.relief ? open(kit) : list(kit);
    case "products":
      return products(kit);
    case "tiles":
      return tiles(kit);
    case "gallery":
      return gallery(kit);
    case "split":
      return split(kit);
    case "people":
      return people(kit);
    case "steps":
      return steps(kit, options.relief);
    case "figure":
      return figure(kit, options.stage);
    case "code":
      return code(kit);
    case "output":
      return output(kit);
    case "visit":
      return visit(kit);
    case "pricing":
      return pricing(kit);
    case "quote":
      return quote(kit);
    case "faq":
      return faq(kit);
    case "form":
      return form(kit);
    case "band":
      return band(kit);
    case "footer":
      return footer(kit);
  }
}

/**
 * Match a curated pattern's section on its name, not its position: a pattern can
 * add or reorder sections without breaking the recipes. Page-specific shells are
 * checked first by design_page; unmatched names get the content recipe.
 */
export function recipeFor(name: string, kit: Kit = NEUTRAL_KIT): Recipe {
  const n = normalize(name);
  if (n.includes("breadcrumb")) return crumb(kit);
  if (n === "header" || n === "minimal header" || /(nav|top bar|left nav|on this page|sidebar)/.test(n)) {
    return nav(kit);
  }
  if (n === "pricing hero") return pricingHero(kit);
  if (n.includes("hero")) return heroProduct(kit, true);
  if (/(testimonial|case study|review)/.test(n)) return testimonial(kit);
  if (/(proof|trust|rating|strip)/.test(n)) return proofStrip(kit);
  if (/(faq|objection|why not)/.test(n)) return faq(kit);
  if (n.includes("footer")) return footer(kit);
  if (/\bcta\b/.test(n)) return band(kit);
  if (/(confirmation|next step|pay button|guarantee)/.test(n)) return action(kit);
  if (/(buy box|payment|order summary|checkout)/.test(n)) return checkout(kit);
  if (/(pricing|tier|plan)/.test(n)) return pricing(kit, /tier/.test(n));
  if (n.includes("comparison")) return comparison(kit);
  if (/(how it works|process)/.test(n)) return steps(kit);
  if (/(problem|solution)/.test(n)) {
    const recipe = split(kit);
    return { ...recipe, surface: "surface", cta: null };
  }
  if (/(feature ladder|feature sections|features|what you get|selected work)/.test(n)) return list(kit);
  return content(kit);
}

/** The structure behind a curated section's name, for outline markup. */
export function curatedStructure(name: string): SectionStructure {
  const n = normalize(name);
  if (/hero|^header$|role header|statement|positioning|thesis|intro|confirmation/.test(n)) return "hero";
  if (/^nav$/.test(n)) return "nav";
  if (/footer/.test(n)) return "footer";
  if (/gallery/.test(n)) return "gallery";
  if (/faq|objection|why not/.test(n)) return "faq";
  if (/pricing|tier/.test(n)) return "pricing";
  if (/how it works|process|next step/.test(n)) return "steps";
  if (/team/.test(n)) return "people";
  if (/proof|review|traction/.test(n)) return "quote";
  if (/payment|request|buy box/.test(n)) return "form";
  if (/cta|pay button|contact|money back|support/.test(n)) return "band";
  if (/entries|related|grid|features?|selected work|what you get|requirements|kpi/.test(n)) return "list";
  if (/comparison|table|details|summary|nav|on this page|breadcrumb|top bar|trust row|sidebar/.test(n)) return "ruled";
  if (/chart|output|visual/.test(n)) return "figure";
  return "split";
}

export const SPACING_STEPS = [
  { name: "1", px: 4, rem: "0.25rem", usage: "icon gaps and hairline offsets" },
  { name: "2", px: 8, rem: "0.5rem", usage: "inline gaps and badge padding" },
  { name: "3", px: 12, rem: "0.75rem", usage: "input padding and tight stacks" },
  { name: "4", px: 16, rem: "1rem", usage: "body rhythm and small card padding" },
  { name: "5", px: 24, rem: "1.5rem", usage: "card padding and grid gaps" },
  { name: "6", px: 32, rem: "2rem", usage: "section internals and large gaps" },
  { name: "7", px: 48, rem: "3rem", usage: "block spacing above 768px" },
  { name: "8", px: 64, rem: "4rem", usage: "section padding on desktop" },
  { name: "9", px: 96, rem: "6rem", usage: "hero and closing-section padding" },
  { name: "10", px: 128, rem: "8rem", usage: "page-level breathing room, rarely" },
];
