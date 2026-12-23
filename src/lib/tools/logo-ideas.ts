/**
 * One drawing for each kind of business: the object or gesture a customer would
 * name, reduced to a few flat shapes. These are the `idea` starters. Each is a
 * drawing of the subject, not of the brand, so its `why` says what it is and
 * the answer tells the agent to change something about it before it is anyone's
 * logo.
 *
 * Rules every one follows: 64 grid, artwork from 4 to 60, nothing thinner than
 * 4 units, and at least 4 units between parts, so it still reads at 16px and in
 * one ink. P is the brand colour, S the second colour, K the background.
 */
export interface LogoIdea {
  title: string;
  why: string;
  draw: (p: string, s: string, k: string) => string;
}

const path = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;
const rect = (x: number, y: number, w: number, h: number, fill: string, rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ""} fill="${fill}"/>`;
const circle = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const line = (d: string, stroke: string, width: number, cap: "butt" | "round" = "butt") =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}"${cap === "round" ? ' stroke-linecap="round"' : ""}/>`;

export const LOGO_IDEAS: Record<string, LogoIdea[]> = {
  keyboard: [
    { title: "Two keys and a spacebar", why: "The bottom corner of a keyboard: two keys and the long one under them.", draw: (p, s) => rect(4, 8, 26, 22, p, 5) + rect(34, 8, 26, 22, p, 5) + rect(4, 34, 56, 22, s, 5) },
    { title: "One key down", why: "Three keys in a row, the middle one pressed.", draw: (p, s) => rect(4, 12, 16, 40, p, 5) + rect(24, 26, 16, 26, s, 5) + rect(44, 12, 16, 40, p, 5) },
  ],
  developer: [
    { title: "A diff", why: "Two lines of a diff: the same length, one moved. It is the change a developer reads all day.", draw: (p, s) => rect(4, 10, 40, 20, p) + rect(20, 34, 40, 20, s) },
    { title: "A merge", why: "A branch joining the main line, drawn in one weight.", draw: (p, s) => rect(8, 4, 12, 56, p) + path("M24 36H30A14 14 0 0 0 44 22V4H56V22A26 26 0 0 1 30 48H24Z", s) },
  ],
  ai: [{ title: "Question and answer", why: "Two people talking: a large question and a smaller, exact answer. No sparkle and no brain.", draw: (p, s) => path("M4 36V20A16 16 0 0 1 20 4H32A16 16 0 0 1 32 36Z", p) + path("M60 60H38A10 10 0 0 1 38 40H50A10 10 0 0 1 60 50Z", s) },
    { title: "Rough, then right", why: "The same half circle twice: a first guess, and the corrected version of it.", draw: (p, s) => path("M30 6L15 12L5 26L8 44L20 55L30 58Z", p) + path("M34 6A26 26 0 0 1 34 58Z", s) },
  ],
  coffee: [
    { title: "A cup from above", why: "What a barista sees: the cup from above, with its handle and the coffee in it.", draw: (p, s, k) => rect(44, 26, 16, 12, p, 5) + circle(28, 32, 24, p) + circle(28, 32, 17, k) + circle(28, 32, 12, s) },
    { title: "The ring on the table", why: "The ring a cup leaves behind, and the last drop beside it.", draw: (p, s) => line("M37.5 9.7A23 23 0 1 0 54.3 26.5", p, 9) + circle(51, 13, 7, s) },
  ],
  bakery: [{ title: "A scored loaf", why: "A loaf with three cuts across the crust, the part a baker does by hand.", draw: (p, _s, k) => rect(4, 15, 56, 34, p, 17) + line("M17 23L23 41M29 23L35 41M41 23L47 41", k, 5) },
    { title: "One slice", why: "A slice from the middle of the loaf, with a crust worth having.", draw: (p, s, k) => path("M12 29A13 13 0 0 1 16 4H48A13 13 0 0 1 52 29V60H12Z", p) + path("M20 25A5 5 0 0 1 21 13H43A5 5 0 0 1 44 25V52H20Z", k) + rect(26, 30, 12, 12, s, 6) },
  ],
  finance: [
    { title: "In balance", why: "Two equal blocks, one lifted. The same amount on each side of the line.", draw: (p, s) => rect(4, 20, 26, 40, p) + rect(34, 4, 26, 40, s) },
    { title: "Coins, edge on", why: "Three coins from the side, each set a step along from the last.", draw: (p, s) => rect(4, 45, 40, 13, p, 6.5) + rect(12, 25.5, 40, 13, p, 6.5) + rect(20, 6, 40, 13, s, 6.5) },
  ],
  crypto: [
    { title: "Two halves of a key", why: "One coin split in two and slipped: neither half works without the other, like a key pair.", draw: (p, s) => path("M30 4A26 26 0 0 0 30 56Z", p) + path("M34 8A26 26 0 0 1 34 60Z", s) },
    { title: "Linked blocks", why: "Two blocks sharing a corner, each holding on to the one before it.", draw: (p, s) => `<path d="M8 8H38V38H8Z" fill="none" stroke="${p}" stroke-width="8"/><path d="M26 26H56V56H26Z" fill="none" stroke="${s}" stroke-width="8"/>` },
  ],
  health: [{ title: "A plaster", why: "A plaster, set at the angle one ends up on a knee. It says care without a cross or a heart.", draw: (p, s, k) => line("M16 48L48 16", p, 24, "round") + line("M26 38L38 26", s, 24) + line("M30 17L47 34M17 30L34 47", k, 4) },
    { title: "Somebody to lean on", why: "One upright, one leaning against it.", draw: (p, s) => line("M15 51V13", p, 18, "round") + line("M51 51L39 21", s, 18, "round") },
  ],
  movement: [
    { title: "A bridge on a mat", why: "A body arched over a mat, in one curve.", draw: (p, s) => line("M11 42V33A21 21 0 0 1 53 33V42", p, 12) + rect(4, 48, 56, 8, s, 4) },
    { title: "First light", why: "A low sun over still water, wide lines getting shorter, like a breath going out.", draw: (p, s) => path("M8 34A24 24 0 0 1 56 34Z", p) + rect(4, 40, 56, 7, s, 3.5) + rect(16, 51, 32, 7, s, 3.5) },
  ],
  fitness: [{ title: "A loaded bar", why: "A barbell from the front, plates tight to the collars.", draw: (p, s) => rect(4, 20, 8, 24, s) + rect(16, 8, 12, 48, p) + rect(28, 28, 8, 8, p) + rect(36, 8, 12, 48, p) + rect(52, 20, 8, 24, s) },
    { title: "One more set", why: "Chalk marks on the wall: four strokes and the one across them.", draw: (p, s, k) => rect(6, 6, 7, 52, p) + rect(21, 6, 7, 52, p) + rect(36, 6, 7, 52, p) + rect(51, 6, 7, 52, p) + line("M11 43L53 21", k, 16) + line("M6 46L58 18", s, 8) },
  ],
  food: [
    { title: "A table for four", why: "A table seen from above with four places at it. It is about the room as much as the plate.", draw: (p, s) => circle(32, 32, 13, p) + circle(32, 9.5, 5.5, s) + circle(32, 54.5, 5.5, s) + circle(9.5, 32, 5.5, s) + circle(54.5, 32, 5.5, s) },
    { title: "The knife", why: "A cook's knife, blade down on the board.", draw: (p, s) => path("M40 14V50H4C6 30 20 14 40 14Z", p) + rect(44, 14, 16, 13, s, 3) },
  ],
  logistics: [
    { title: "The route", why: "Where it starts, the one turn, where it ends.", draw: (p, s) => line("M12 48V32A16 16 0 0 1 28 16H36", p, 8) + circle(12, 52, 8, p) + circle(50, 16, 10, s) },
    { title: "An open parcel", why: "A box with its lid lifted and one side left off.", draw: (p, s) => path("M32 4L58 17L32 30L6 17Z", s) + path("M6 23L30 35V60L6 48Z", p) },
  ],
  fashion: [
    { title: "A swing tag", why: "The tag on a garment: two cut corners and the hole for its string.", draw: (p, _s, k) => path("M20 4H44L55 17V60H9V17Z", p) + circle(32, 19, 5, k) },
    { title: "A shirt button", why: "A four-hole button, the smallest part of the garment that still has to be right.", draw: (p, _s, k) => circle(32, 32, 28, p) + circle(23.5, 23.5, 4.5, k) + circle(40.5, 23.5, 4.5, k) + circle(23.5, 40.5, 4.5, k) + circle(40.5, 40.5, 4.5, k) },
  ],
  property: [{ title: "A door on a plan", why: "The corner of a floor plan: two walls, and the sweep of a door opening into the room.", draw: (p, s) => line("M8 60V8H60", p, 8) + path("M60 20V60H20A40 40 0 0 1 60 20Z", s) },
    { title: "The open shutter", why: "A window with one shutter folded back to let the light in.", draw: (p, s) => rect(4, 4, 28, 56, p) + path("M36 4L58 13V51L36 60Z", s) },
  ],
  furniture: [
    { title: "A chair, side on", why: "A chair in profile, one thickness all the way round, as if cut from a single board.", draw: (p) => path("M14 4H25V31H50V60H39V42H25V60H14Z", p) },
    { title: "The joint", why: "Two boards about to meet: the tongue on one and the slot it fits.", draw: (p, s) => path("M4 4H28V24H40V40H28V60H4Z", p) + path("M34 4H60V60H34V46H46V18H34Z", s) },
  ],
  education: [
    { title: "Marked", why: "A tick beside a margin rule: work that somebody has read.", draw: (p, s) => rect(4, 4, 9, 56, s) + line("M20 34L33 47L57 15", p, 11) },
    { title: "Steps", why: "Three even steps, the pace of a course that builds on itself.", draw: (p) => path("M4 60V42H22V23H41V4H60V60Z", p) },
  ],
  audio: [{ title: "Two faders", why: "Two faders on a desk, one up and one down: somebody is mixing this by ear.", draw: (p, s) => rect(13, 4, 8, 56, p, 4) + rect(4, 35, 26, 13, s, 3) + rect(43, 4, 8, 56, p, 4) + rect(34, 14, 26, 13, s, 3) },
    { title: "One clean cycle", why: "A single cycle of a square wave, the simplest sound a synthesiser makes.", draw: (p) => line("M4 32H12V12H32V52H52V32H60", p, 9) },
  ],
  security: [
    { title: "The missing piece", why: "A closed ring with one opening, and the piece that fits it.", draw: (p, s) => line("M49.3 19.9A21 21 0 1 0 49.3 44.1", p, 13) + rect(42, 27, 18, 10, s) },
    { title: "Tongue and slot", why: "Two halves cut to fit only each other.", draw: (p, s) => path("M4 4H28V24H40V40H28V60H4Z", p) + path("M34 4H60V60H34V46H46V18H34Z", s) },
  ],
  travel: [
    { title: "The switchback", why: "A mountain path turning twice on its way up.", draw: (p) => line("M5 54H43A11 11 0 0 0 43 32H21A11 11 0 0 1 21 10H59", p, 11) },
    { title: "The needle", why: "A compass needle on its own, without the compass.", draw: (p, s) => path("M59 5L41 37L27 23Z", p) + path("M5 59L23 27L37 41Z", s) },
  ],
  photography: [{ title: "The frame", why: "The four corners of a viewfinder closing on one point.", draw: (p, s) => line("M8 22V8H22M42 8H56V22M56 42V56H42M22 56H8V42", p, 8) + circle(32, 32, 9, s) },
    { title: "The one you print", why: "Three frames of a contact strip, and the one that gets enlarged.", draw: (p, s) => rect(4, 21, 13, 22, p) + rect(21, 8, 22, 48, s) + rect(47, 21, 13, 22, p) },
  ],
  design: [{ title: "Off the grid", why: "Four squares on a grid, one moved on purpose.", draw: (p, s) => rect(4, 10, 22, 22, p) + rect(4, 38, 22, 22, p) + rect(32, 38, 22, 22, p) + rect(38, 4, 22, 22, s) },
    { title: "Where they meet", why: "Two squares, and the part they share picked out on its own.", draw: (p, s, k) => rect(4, 4, 38, 38, p) + rect(22, 22, 38, 38, p) + rect(18, 18, 28, 28, k) + rect(22, 22, 20, 20, s) },
  ],
  books: [{ title: "One off the shelf", why: "Two books upright and one leaning, the gap left by the copy someone just took.", draw: (p, s) => rect(4, 6, 13, 54, p) + rect(21, 14, 11, 46, p) + path("M36 13L47 9L60 56L49 60Z", s) },
    { title: "A kept place", why: "A page with its corner turned down.", draw: (p, s) => path("M10 4H36V24H56V60H10Z", p) + path("M40 4L56 20H40Z", s) },
  ],
  retail: [{ title: "The awning", why: "A striped awning over a shop window, hung in four panels.", draw: (p, s) => [0, 1, 2, 3].map((i) => path(`M${4 + i * 14} 12H${18 + i * 14}V45A7 7 0 0 1 ${4 + i * 14} 45Z`, i % 2 ? s : p)).join("") },
    { title: "On the counter", why: "One thing worth buying, on a long counter.", draw: (p, s) => rect(4, 40, 56, 20, p) + rect(34, 8, 18, 28, s, 5) },
  ],
  garden: [
    { title: "A tulip", why: "A tulip cut from paper: one cup, one stem.", draw: (p, s) => path("M9 5L21 16L32 4L43 16L55 5V20A23 21 0 0 1 9 20Z", p) + rect(27, 45, 10, 15, s) },
    { title: "Two leaves", why: "The first two leaves of a seedling, one ahead of the other.", draw: (p, s) => path("M29 40H20A16 16 0 0 1 4 24V15H13A16 16 0 0 1 29 31Z", p) + path("M35 29V20A16 16 0 0 1 51 4H60V13A16 16 0 0 1 44 29Z", s) + rect(27, 44, 10, 16, p) },
  ],
  children: [{ title: "Three blocks", why: "A square, a ball and the arch that balances on them, straight from the toy box.", draw: (p, s) => path("M10 29A22 22 0 0 1 54 29H42A10 10 0 0 0 22 29Z", s) + rect(4, 34, 26, 26, p) + circle(47, 47, 13, p) },
    { title: "How tall now", why: "Pencil marks on a door frame, the newest one longest.", draw: (p, s) => rect(4, 4, 10, 56, p) + rect(20, 50, 16, 7, p) + rect(20, 37, 16, 7, p) + rect(20, 24, 16, 7, p) + rect(20, 8, 40, 9, s) },
  ],
  community: [{ title: "Two hooks", why: "Two hooks holding on to each other. Take either away and the other lets go.", draw: (p, s) => line("M12 4V31A13 13 0 0 0 38 31V22", p, 10) + line("M52 60V33A13 13 0 0 0 26 33V42", s, 10) },
    { title: "Something in the crate", why: "An open crate with something in it: you bring what you can.", draw: (p, s) => path("M4 24H15V49H49V24H60V60H4Z", p) + circle(32, 20, 13, s) },
  ],
  legal: [{ title: "The indented clause", why: "Three lines of a contract, the middle one set in: the clause that matters.", draw: (p, s) => rect(4, 8, 56, 12, p) + rect(22, 26, 38, 12, s) + rect(4, 44, 56, 12, p) },
    { title: "Sign here", why: "The line at the foot of the page, and the cross that shows where.", draw: (p, s) => rect(4, 50, 56, 9, p) + line("M8 9L36 37M36 9L8 37", s, 9) },
  ],
  energy: [
    {
      title: "A panel",
      why: "Four cells of a roof panel, seen from the garden.",
      draw: (p, s) => path("M16 12H36L30.6 30H10.6Z", p) + path("M40 12H60L54.6 30H34.6Z", s) + path("M9.4 34H29.4L24 52H4Z", p) + path("M33.4 34H53.4L48 52H28Z", p),
    },
    { title: "Past halfway", why: "A meter with its needle over the middle, on the side you want.", draw: (p, s) => line("M9 45A23 23 0 0 1 55 45", p, 10) + line("M32 42L41 27", s, 9, "round") },
  ],
  data: [{ title: "Where they leave", why: "Three widths of a funnel: how many started, stayed and finished.", draw: (p, s) => rect(4, 7, 56, 13, p) + rect(13, 25.5, 38, 13, p) + rect(23, 44, 18, 13, s) },
    { title: "The one that matters", why: "Four bars of a chart, and the one worth a second look.", draw: (p, s) => rect(4, 28, 11, 32, p) + rect(19, 28, 11, 32, p) + rect(34, 4, 11, 56, s) + rect(49, 28, 11, 32, p) },
  ],
  hiring: [{ title: "The open seat", why: "An empty chair, side on: the seat someone is about to take.", draw: (p) => path("M14 4H25V31H50V60H39V42H25V60H14Z", p) },
    { title: "Room for one", why: "Four places at a table, one still open.", draw: (p, s) => circle(17, 17, 13, p) + circle(47, 17, 13, p) + circle(17, 47, 13, p) + line("M47 36.5A10.5 10.5 0 1 1 46.9 36.5Z", s, 5) },
  ],
  trades: [{ title: "A hex nut", why: "A hex nut, flat to the bench. Plain, heavy and exactly to size.", draw: (p, _s, k) => path("M18 7.8H46L60 32L46 56.2H18L4 32Z", p) + circle(32, 32, 12, k) },
    { title: "Dead level", why: "A spirit level with the bubble where it should be.", draw: (p, s, k) => rect(4, 18, 56, 28, p, 4) + rect(15, 25, 34, 14, k, 7) + circle(32, 32, 5, s) },
  ],
  hair: [
    { title: "The comb", why: "A comb, teeth down, the first thing out of the pocket.", draw: (p, s) => rect(4, 8, 56, 15, p, 4) + [0, 1, 2, 3, 4].map((i) => rect(4 + i * 12, 22, 8, 32, i === 4 ? s : p, 3)).join("") },
    { title: "The parting", why: "Two falls of hair and the parting between them.", draw: (p, s) => path("M25 5C11 11 4 27 4 60H19C19 40 20 21 25 5Z", p) + path("M31 5C50 9 60 28 60 60H44C44 38 41 20 31 5Z", s) },
  ],
  pets: [
    { title: "Collar and tag", why: "A collar with its tag, the part with the name on it.", draw: (p, s) => line("M32 8A16 16 0 1 1 31.9 8Z", p, 8) + circle(32, 52, 8, s) },
    { title: "The bowl by the door", why: "A pet bowl, full to the brim.", draw: (p, s) => path("M12 30H52L60 54H4Z", p) + path("M14 26A18 14 0 0 1 50 26Z", s) },
  ],
  brewery: [
    { title: "A fresh pint", why: "A pint with its head on, straight from the tap.", draw: (p, s) => path("M9 4H55L53 20H11Z", s) + path("M11.5 24H52.5L48 60H16Z", p) },
    { title: "The barrel", why: "A barrel on its end: two hoops and the bung.", draw: (p, s, k) => path("M16 4H48C58 22 58 42 48 60H16C6 42 6 22 16 4Z", p) + rect(4, 15, 56, 5, k) + rect(4, 44, 56, 5, k) + circle(32, 32, 6, s) },
  ],
  cleaning: [
    { title: "The squeegee", why: "A squeegee at the top of a clean window.", draw: (p, s) => rect(4, 8, 56, 14, p, 2) + rect(26, 26, 12, 34, s, 6) },
    { title: "The bucket", why: "A bucket with its handle up, ready to go.", draw: (p, s) => path("M9 28H55L49 60H15Z", p) + line("M12 24A20 16 0 0 1 52 24", s, 7) },
  ],
  funeral: [
    { title: "A light in the doorway", why: "A light left on in a doorway.", draw: (p, s) => path("M6 60V30A26 26 0 0 1 58 30V60H46V30A14 14 0 0 0 18 30V60Z", p) + rect(27, 32, 10, 28, s, 5) },
    { title: "Two lines", why: "Two lines side by side. One stops; the other carries on.", draw: (p, s) => rect(4, 16, 30, 12, p) + rect(4, 36, 56, 12, s) },
  ],
  church: [
    { title: "The west door", why: "A pointed door standing open.", draw: (p, s) => path("M6 60V34C6 20 16 10 30 4V60Z", p) + path("M34 4C48 10 58 20 58 34V60H46V30Z", s) },
    { title: "Two windows", why: "A pair of lancet windows, one taller than the other.", draw: (p, s) => path("M6 60V32C6 24 10 18 17 14C24 18 28 24 28 32V60Z", s) + path("M34 60V24C34 14 39 8 46 4C53 8 58 14 58 24V60Z", p) },
  ],
  bells: [
    { title: "Changing places", why: "The lines ringers read: two bells swapping places in the row.", draw: (p, s, k) => line("M12 4V16L52 48V60", p, 9) + line("M42 24L22 40", k, 17) + line("M52 4V16L12 48V60", s, 9) },
    { title: "The bell", why: "A bell in section: heavy at the lip, where the note comes from.", draw: (p, s) => path("M22 4H42V11C49 16 48 30 52 38L60 46V50H4V46L12 38C16 30 15 16 22 11Z", p) + circle(32, 55, 5, s) },
  ],
  bees: [
    { title: "The hive", why: "A hive in the corner of a field: two boxes, a roof and the way in.", draw: (p, s) => rect(4, 5, 56, 10, s) + rect(10, 19, 44, 18, p) + path("M10 41H54V60H39V52H25V60H10Z", p) },
    { title: "A frame of honey", why: "A frame lifted out of the hive, partly filled.", draw: (p, s) => rect(4, 5, 56, 10, p) + line("M14 15V56H50V15", p, 7) + rect(22, 28, 20, 20, s) },
  ],
  wedding: [
    { title: "Two chairs", why: "Two chairs drawn up to face each other.", draw: (p, s) => path("M4 6H13V34H29V60H20V43H13V60H4Z", p) + path("M60 6H51V34H35V60H44V43H51V60H60Z", s) },
    { title: "The aisle", why: "Rows of seats either side of the aisle, seen from above.", draw: (p, s) => [0, 1, 2].map((i) => rect(4, 7 + i * 18, 22, 13, p, 3) + rect(38, 7 + i * 18, 22, 13, s, 3)).join("") },
  ],
  cars: [
    { title: "One wipe", why: "A windscreen after one pass of the wiper: the only clear part is the part that matters.", draw: (p, _s, k) => path("M13 9H51L60 55H4Z", p) + path("M32 48L15 27A28 28 0 0 1 49 27Z", k) },
    { title: "The wheel", why: "A wheel from the side: tyre, then hub.", draw: (p, s) => line("M32 11A21 21 0 1 1 31.9 11Z", p, 14) + circle(32, 32, 8, s) },
  ],
  sauna: [
    { title: "The ladle", why: "The ladle that throws water on the stones.", draw: (p, s) => circle(21, 43, 17, p) + line("M34 30L56 8", s, 9) },
    { title: "The top bench", why: "Two benches, one above the other. The top one is hotter.", draw: (p, s) => rect(24, 8, 36, 11, s) + rect(4, 34, 56, 11, p) + rect(49, 19, 11, 41, p) + rect(4, 45, 11, 15, p) },
  ],
  museum: [
    { title: "On a plinth", why: "One object on a plinth, with space around it.", draw: (p, s) => path("M15 28A17 24 0 0 1 49 28Z", s) + rect(9, 32, 46, 11, p) + rect(16, 43, 32, 17, p) },
    { title: "The label", why: "A picture on the wall and the small card that explains it.", draw: (p, s) => line("M8 8H42V56H8Z", p, 8) + rect(50, 42, 10, 18, s) },
  ],
  gaming: [
    { title: "The last piece", why: "Four blocks falling into place.", draw: (p, s) => rect(4, 12, 16, 16, p) + rect(24, 12, 16, 16, p) + rect(44, 12, 16, 16, p) + rect(24, 32, 16, 16, s) },
    { title: "The jump", why: "Two ledges, and the moment in between.", draw: (p, s) => rect(4, 44, 20, 16, p) + rect(40, 30, 20, 30, p) + circle(27, 16, 10, s) },
  ],
  tickets: [
    { title: "Torn at the door", why: "A ticket and its stub, just after the tear.", draw: (p, s) => path("M4 12H37V52H4V41A9 9 0 0 0 4 23Z", p) + path("M42 12H60V23A9 9 0 0 0 60 41V52H42Z", s) },
    { title: "Your seat", why: "Two rows of seats, and yours.", draw: (p, s) => [0, 1, 2].map((i) => rect(4 + i * 20, 8, 16, 21, p, 5) + rect(4 + i * 20, 35, 16, 21, i === 1 ? s : p, 5)).join("") },
  ],
  weather: [
    { title: "A front", why: "The sign for a front on a weather map: warm air one side, cold the other.", draw: (p, s) => rect(4, 40, 56, 9, p) + path("M6 36A11 11 0 0 1 28 36Z", s) + path("M34 36L46 16L58 36Z", p) },
    { title: "The rain gauge", why: "A rain gauge in the garden, after a wet night.", draw: (p, s) => line("M12 4V56H52V4", p, 8) + rect(20, 28, 24, 20, s) },
  ],
  ceramics: [
    { title: "Off the wheel", why: "A footed bowl, thrown in one go, with a line of glaze at the rim.", draw: (p, s) => path("M4 18H60C60 36 50 46 41 49V60H23V49C14 46 4 36 4 18Z", p) + rect(4, 5, 56, 9, s, 2) },
    { title: "Throwing lines", why: "A jar with the line a finger leaves as the clay goes round.", draw: (p, _s, k) => path("M21 4H43V14C54 19 57 29 57 37C57 49 49 60 41 60H23C15 60 7 49 7 37C7 29 10 19 21 14Z", p) + rect(4, 31, 56, 6, k) },
  ],
  watches: [
    { title: "The crown", why: "The crown of a watch, pulled out to set the time.", draw: (p, s, k) => rect(4, 10, 32, 44, p, 3) + rect(4, 21, 32, 5, k) + rect(4, 38, 32, 5, k) + rect(40, 26, 20, 12, s) },
    { title: "Five minutes", why: "Four minutes and the longer mark for the fifth, from the edge of a dial.", draw: (p, s) => [0, 1, 2, 3].map((i) => rect(4 + i * 12, 4, 7, 26, p)).join("") + rect(52, 4, 8, 56, s) },
  ],
  hobby: [
    { title: "The points", why: "A railway line and the branch leaving it, seen from above.", draw: (p, s) => rect(8, 4, 10, 56, p) + line("M52 4C52 32 30 30 30 60", s, 10) },
    { title: "Still on the sprue", why: "Two parts of a kit, still on the frame they came on.", draw: (p, s) => rect(4, 4, 56, 8, p) + rect(14, 12, 6, 14, p) + rect(44, 12, 6, 14, p) + circle(17, 38, 13, p) + rect(36, 26, 22, 25, s) },
  ],
};
