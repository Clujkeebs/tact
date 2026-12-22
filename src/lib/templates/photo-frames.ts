/**
 * Where the subject sits in each of the library's photographs, and whether the
 * left of the picture is empty enough to carry a panel of text.
 *
 * Every crop is taken around the point named here, never from a hash: a hashed
 * crop cut a coach out of a page about coaches and the head off a portrait.
 * Kept apart from the briefs in `photos` because the renderer is bundled into
 * Studio's editor and only needs these few numbers.
 */

interface Frame {
  /** The point to keep in view, in percent of the picture's width and height. */
  x: number;
  y: number;
  /** True when nothing that matters is in the left 46% of the picture. */
  clear?: boolean;
}

const FRAMES: Record<string, Frame> = {
  accounting: { x: 73, y: 25, clear: true },
  "ai-assistant": { x: 66, y: 60, clear: true },
  budgeting: { x: 72, y: 28, clear: true },
  clinic: { x: 60, y: 32 },
  coffee: { x: 72, y: 48, clear: true },
  course: { x: 72, y: 36 },
  devtools: { x: 62, y: 42 },
  energy: { x: 74, y: 34, clear: true },
  fashion: { x: 70, y: 18, clear: true },
  fitness: { x: 72, y: 36, clear: true },
  furniture: { x: 70, y: 50, clear: true },
  legal: { x: 62, y: 32 },
  logistics: { x: 62, y: 30, clear: true },
  nonprofit: { x: 52, y: 32 },
  photography: { x: 68, y: 40 },
  podcast: { x: 58, y: 38 },
  "real-estate": { x: 76, y: 48, clear: true },
  recruiting: { x: 62, y: 28 },
  restaurant: { x: 70, y: 60, clear: true },
  "saas-analytics": { x: 58, y: 28 },
  security: { x: 70, y: 48, clear: true },
  studio: { x: 74, y: 50, clear: true },
  travel: { x: 68, y: 52, clear: true },
  wellness: { x: 72, y: 28, clear: true },
  "coffee-detail": { x: 48, y: 42 },
  "energy-detail": { x: 44, y: 34 },
  "fashion-detail": { x: 52, y: 45 },
  "fitness-detail": { x: 50, y: 48 },
  "furniture-detail": { x: 45, y: 34 },
  "photography-detail": { x: 46, y: 20 },
  "real-estate-detail": { x: 52, y: 52 },
  "restaurant-detail": { x: 50, y: 50 },
  "travel-detail": { x: 62, y: 45 },
  "wellness-detail": { x: 50, y: 62 },
};

/** Somebody else's photograph: keep the upper middle, where faces are, and put no text over it. */
const UNKNOWN: Frame = { x: 50, y: 35 };

export function photoFrame(src: string | undefined): Frame {
  const name = /\/photos\/([a-z-]+?)(?:-sm)?\.webp$/.exec(src ?? "")?.[1];
  return (name && FRAMES[name]) || UNKNOWN;
}

/**
 * The `object-position` that keeps a point in view. A percentage lines the same
 * point of the picture and the frame up, so a subject at 72% would sit at 72%
 * of a narrow frame; this puts it near the middle of one that shows about half.
 */
export function objectPosition({ x, y }: { x: number; y: number }): string {
  const keep = (at: number) => Math.round(Math.min(100, Math.max(0, 2 * at - 50)));
  return `${keep(x)}% ${keep(y)}%`;
}

/** Close-ups inside the library's photographs, for a page of work that has fewer pictures than projects. */
export type CloseUp = { src: "hero" | "detail"; x: number; y: number; zoom: number };
const whole = (src: CloseUp["src"]): CloseUp => ({ src, x: 0, y: 0, zoom: 1 });
const part = (src: CloseUp["src"], x: number, y: number, zoom: number): CloseUp => ({ src, x, y, zoom });

const WORK: Record<string, CloseUp[]> = {
  clinic: [part("hero", 78, 40, 2), part("hero", 42, 40, 1.9), part("hero", 88, 42, 1.8), part("hero", 60, 62, 2.2)],
  coffee: [whole("detail"), part("hero", 24, 60, 2), part("hero", 72, 62, 2.2), part("detail", 30, 75, 1.8)],
  course: [part("hero", 68, 55, 2), part("hero", 82, 40, 2.1), part("hero", 42, 60, 1.9), whole("hero")],
  energy: [whole("hero"), part("hero", 78, 40, 2.2), whole("detail"), part("detail", 70, 25, 2)],
  fashion: [whole("hero"), part("hero", 72, 62, 2), whole("detail"), part("detail", 50, 35, 2)],
  fitness: [whole("hero"), part("hero", 68, 40, 2.2), whole("detail"), part("hero", 82, 28, 2.4)],
  furniture: [whole("hero"), part("hero", 48, 78, 2), part("hero", 92, 45, 2.2), whole("detail")],
  legal: [part("hero", 62, 62, 2), part("hero", 66, 38, 1.8), part("hero", 36, 38, 1.8), whole("hero")],
  nonprofit: [whole("hero"), part("hero", 60, 82, 2.1), part("hero", 62, 45, 2.2), part("hero", 42, 34, 2.1)],
  photography: [whole("detail"), part("hero", 72, 50, 2.1), part("hero", 34, 40, 2), whole("hero")],
  podcast: [whole("hero"), part("hero", 48, 38, 2.2), part("hero", 86, 34, 2), part("hero", 56, 66, 2.2)],
  "real-estate": [part("hero", 58, 60, 2), whole("hero"), part("detail", 30, 50, 1.6), whole("detail")],
  restaurant: [whole("hero"), part("hero", 24, 45, 2.2), whole("detail"), part("hero", 68, 20, 2.2)],
  studio: [part("hero", 43, 26, 2.6), part("hero", 72, 72, 2), part("hero", 77, 30, 2.6), whole("hero")],
  travel: [whole("detail"), part("hero", 60, 30, 2.2), whole("hero"), part("detail", 64, 62, 2)],
};

export function closeUps(seed: string | undefined): CloseUp[] {
  const pack = seed?.split("--")[1] ?? "";
  return Object.prototype.hasOwnProperty.call(WORK, pack) ? WORK[pack] : [];
}
