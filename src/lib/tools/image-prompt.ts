import type { z } from "zod";
import type { IMAGE_USES, MakeImagePromptInput, MakeImagePromptOutput } from "./schemas-image-prompt";

export {
  MAKE_IMAGE_PROMPT_DESCRIPTION,
  MAKE_IMAGE_PROMPT_EXAMPLE,
  MAKE_IMAGE_PROMPT_TITLE,
  MakeImagePromptInput,
  MakeImagePromptOutput,
  MakeImagePromptShape,
} from "./schemas-image-prompt";

/**
 * make_image_prompt: a rough idea turned into a finished image prompt.
 * Deterministic: no model call and no request. The person's words go into the
 * prompt as they gave them, minus spoken filler, and are only searched for
 * keywords. What they left out (light, camera, setting and so on) is filled in
 * from the tables below and always listed under missing, and only those filled
 * in parts are ever varied.
 */

type Input = z.output<typeof import("./schemas-image-prompt").MakeImagePromptInput>;
type Use = (typeof IMAGE_USES)[number];
type Medium = "photo" | "3d" | "drawn" | "pixel" | "vector";
/** One way to fill a part of the prompt: the sentence, and its tag form. */
type Option = readonly [sentence: string, tags: string];
type SlotId = "Scene" | "Style" | "Pose" | "Setting" | "Composition" | "Camera" | "Light" | "Colour" | "Finish" | "Mark" | "Surface";

/** The reply must stay under 14,000 characters: the least needed parts go first when it would not. */
const REPLY_LIMIT = 13_700;

/* ------------------------------------------------------------------ */
/* Uses                                                                 */
/* ------------------------------------------------------------------ */

interface UseSpec {
  label: string;
  ratio: string;
  medium: Medium;
  slots: SlotId[];
}

const USES: Record<Use, UseSpec> = {
  hero: { label: "for the top of a web page", ratio: "16:9", medium: "photo", slots: ["Composition", "Light", "Setting", "Camera", "Pose"] },
  product_shot: { label: "for a product page", ratio: "1:1", medium: "photo", slots: ["Setting", "Light", "Camera", "Composition"] },
  icon: { label: "app icon", ratio: "1:1", medium: "vector", slots: ["Mark", "Style", "Colour", "Setting"] },
  sprite: { label: "game sprite", ratio: "1:1", medium: "drawn", slots: ["Pose", "Style", "Camera", "Colour", "Setting"] },
  character: { label: "character design", ratio: "2:3", medium: "drawn", slots: ["Pose", "Style", "Colour", "Setting", "Camera"] },
  logo_concept: { label: "logo concept", ratio: "1:1", medium: "vector", slots: ["Mark", "Colour", "Style", "Setting"] },
  thumbnail: { label: "for a video thumbnail", ratio: "16:9", medium: "photo", slots: ["Composition", "Light", "Pose", "Colour"] },
  social: { label: "for a social post", ratio: "4:5", medium: "photo", slots: ["Composition", "Light", "Setting", "Camera", "Pose"] },
  texture: { label: "seamless texture", ratio: "1:1", medium: "photo", slots: ["Surface", "Light", "Colour"] },
  illustration: { label: "illustration", ratio: "4:3", medium: "drawn", slots: ["Style", "Composition", "Colour", "Light", "Pose"] },
  photo: { label: "", ratio: "3:2", medium: "photo", slots: ["Light", "Camera", "Setting", "Pose", "Composition"] },
  poster: { label: "poster", ratio: "2:3", medium: "drawn", slots: ["Composition", "Style", "Colour", "Light"] },
  background: { label: "background picture", ratio: "16:9", medium: "photo", slots: ["Composition", "Light", "Colour"] },
};

/** How a use is said in an idea. Strong words count anywhere, weak ones only near the start. */
const USE_WORDS: [Use, strong: string[], weak: string[]][] = [
  ["icon", ["app icon", "favicon", "icon set"], ["icon", "icons"]],
  ["sprite", ["sprite", "sprites", "sprite sheet", "spritesheet", "game asset", "tileset"], []],
  ["texture", ["seamless", "tileable", "seamless pattern", "repeating pattern"], ["texture", "pattern"]],
  ["thumbnail", ["thumbnail", "youtube thumbnail", "video cover"], []],
  ["product_shot", ["product shot", "product photo", "product picture", "product image", "packshot", "product photography", "product listing", "amazon listing", "etsy listing", "ebay listing", "for amazon", "for etsy", "for ebay", "for shopify"], []],
  ["hero", ["hero image", "hero picture", "hero photo", "website banner", "website header", "header image", "landing page", "homepage", "home page", "top of my website", "top of our website", "top of my site", "my website", "our website"], ["hero for", "hero section", "banner"]],
  ["logo_concept", ["logo for", "logo concept", "logo design", "logo idea"], ["logo", "monogram"]],
  ["background", ["wallpaper", "story background", "background image", "background picture", "zoom background", "desktop background", "phone background"], ["background for", "background with", "background of"]],
  ["poster", ["movie poster", "poster for", "flyer for"], ["poster", "flyer"]],
  ["social", ["instagram", "instagram post", "linkedin post", "facebook post", "tiktok", "pinterest", "social post", "social media"], []],
  ["character", ["character design", "character sheet", "mascot", "main character"], ["character"]],
  ["illustration", ["illustration", "book cover", "storybook", "coloring page", "colouring page"], ["drawing", "cartoon", "painting", "watercolor", "watercolour", "comic", "sketch"]],
  ["product_shot", [], ["my product", "our product"]],
];

/* ------------------------------------------------------------------ */
/* Subjects                                                             */
/* ------------------------------------------------------------------ */

interface Subject {
  words: string[];
  setting?: Option[];
  light?: Option[];
  camera?: Option[];
  pose?: Option[];
  /** What usually goes wrong with it, as a pass or fail check. */
  check?: string;
  avoid?: string[];
  pin?: string[];
  fix?: [when: string, say: string];
}

const SUBJECTS = {
  person: {
    words:
      "person people man woman men women boy girl child children kid kids baby teen teenager lady guy couple family friends crowd chef nurse doctor dentist teacher barista farmer fisherman artist dancer musician runner athlete worker builder plumber student customer team bride groom soldier knight wizard witch warrior archer elf pirate ninja astronaut detective cowboy king queen princess prince superhero portrait headshot grandmother grandma grandpa grandfather mother father mom mum dad keeper player gamer cyclist surfer climber baker waiter model hero founder boss diver swimmer skier driver pilot sailor cook gardener surgeon scientist grandparent grandparents nephew niece".split(" "),
    setting: [
      ["Behind them is a real, lived-in room, softly out of focus.", "lived-in room, soft background"],
      ["Behind them is a plain painted wall in a muted colour.", "plain muted wall"],
      ["Behind them is a quiet street, softly out of focus.", "quiet street, soft background"],
    ],
    light: [
      ["Soft daylight from a window to one side lights the face, and the far cheek falls into gentle shadow.", "soft window light from the side"],
      ["Low sun from behind puts a warm rim on the hair and shoulders, and the face stays readable.", "warm backlight, rim on hair"],
      ["Even light from an overcast sky, with no hard shadows on the face.", "overcast, even light"],
    ],
    camera: [
      ["Camera at eye level, from the waist up, with the look of an 85mm lens so the face keeps natural proportions.", "eye level, waist up, 85mm look"],
      ["Camera further back, showing the whole body and the space around it, with the look of a 35mm lens.", "full body, 35mm look"],
      ["Camera close, on the face and shoulders only, with the eyes sharp.", "close portrait, sharp eyes"],
    ],
    pose: [
      ["Pose: standing relaxed, weight on one leg, both hands visible and empty.", "relaxed standing pose, hands visible"],
      ["Pose: caught mid-step, looking off to one side.", "mid-step, looking aside"],
      ["Pose: seated and leaning slightly forward, hands loosely together.", "seated, leaning forward"],
      ["Pose: turned three-quarters away and glancing back.", "three-quarter back view, glancing back"],
    ],
    check: "Hands: count five fingers on each visible hand, with every joint bending the right way. Then check that both eyes look the same way.",
    avoid: ["extra fingers", "waxy skin"],
    pin: ["age", "face shape", "eye colour", "hair colour, length and parting", "each piece of clothing with its colour"],
    fix: ["A hand is wrong", "Edit only the [left or right] hand. Show a natural hand with five fingers, [holding or resting on what]. Keep the arm, sleeve, face, background and light exactly as they are."],
  },
  animal: {
    words:
      "animal cat dog puppy kitten corgi fox bear wolf horse cow pig sheep goat rabbit bunny bird owl eagle duck chicken penguin fish shark whale dolphin octopus turtle frog lizard snake lion tiger elephant giraffe monkey gorilla panda koala deer mouse hamster hedgehog raccoon otter squirrel bee butterfly insect parrot goose geese crow raven swallow sparrow robin hummingbird pigeon seagull flamingo peacock swan jellyfish crab lobster squid rat camel donkey kangaroo llama alpaca sloth badger beaver spider snail wolves mice zebra crocodile alligator moose leopard cheetah rhino hippo ostrich donkey pony calf lamb lambs hen rooster hare ferret seal walrus gerbil deer ant beetle dragonfly ladybird ladybug labrador poodle retriever spaniel terrier pet".split(" "),
    setting: [
      ["The background is its natural habitat, softly out of focus.", "natural habitat, soft background"],
      ["Behind it is a plain, muted studio backdrop.", "plain studio backdrop"],
      ["Behind it is tall grass and open sky.", "tall grass, open sky"],
    ],
    camera: [
      ["Camera low, at the animal's own eye level, with the eyes sharp.", "animal eye level, sharp eyes"],
      ["Camera from directly above, looking down at it.", "from above"],
      ["Camera close on the head, showing single hairs, feathers or scales.", "close-up of head"],
    ],
    pose: [
      ["Pose: standing still and alert, all legs visible.", "alert standing pose"],
      ["Pose: caught mid-movement.", "mid-movement"],
      ["Pose: curled up and resting.", "resting"],
      ["Pose: head tilted, looking straight at the viewer.", "head tilt, looking at viewer"],
    ],
    check: "Body: count the legs, ears and tails, and check that each leg joins the body in the right place.",
    avoid: ["extra legs"],
    pin: ["coat or feather colour and markings, and which side each is on", "eye colour", "ear shape", "body size next to a known object"],
    fix: ["A leg or paw is wrong", "Edit only the [front left or other] leg. Show one natural leg joined at the [shoulder or hip]. Keep the head, coat, background and light exactly as they are."],
  },
  creature: {
    words: "dragon monster robot alien goblin orc troll ghost zombie skeleton unicorn phoenix griffin demon slime golem dinosaur mermaid creature beast android mech".split(" "),
    setting: [
      ["Behind it is a wide, misty plain, kept paler than the subject.", "pale misty plain"],
      ["Behind it is a plain, flat mid-tone.", "plain mid-tone background"],
      ["Behind it is mist, with large dark shapes far away.", "mist, distant dark shapes"],
    ],
    pose: [
      ["Pose: standing side-on with a clear outline, head turned to the viewer.", "side-on stance, clear outline"],
      ["Pose: leaning in as if about to move.", "about to move"],
      ["Pose: crouched low, watching something out of frame.", "crouched, watching"],
      ["Pose: rearing up to full height.", "rearing up"],
    ],
    check: "Shape: fill the subject with solid black. You should still be able to tell what it is, with the right number of limbs.",
    avoid: ["extra limbs"],
    pin: ["body shape and proportions", "main colour and accent colour", "eye shape and colour", "horns, plates, markings or panels, and where each sits"],
  },
  food: {
    words: "food burger pizza ramen noodles pasta salad sushi cake cupcake bread loaf sourdough croissant pastry cookie cookies pie sandwich taco tacos steak soup curry rice breakfast brunch dinner lunch meal dish dessert chocolate cheese fruit apple lemon strawberry strawberries berries avocado pancakes donut egg eggs vegetables snack chicken wings bagel muffin chips fries hotdog hotdogs".split(" "),
    setting: [
      ["It sits on a worn wooden table with one folded linen napkin and nothing else.", "worn wooden table, linen napkin"],
      ["It sits on a pale stone counter with a few crumbs left where they fell.", "pale stone counter"],
      ["It sits on a dark slate surface that falls off into shadow.", "dark slate, shadow"],
    ],
    light: [
      ["Soft window light comes from behind and to the left, so texture and steam show.", "soft back-side window light"],
      ["Hard midday sun comes from the right, with crisp shadows.", "hard sun, crisp shadows"],
      ["One warm lamp lights it from the side and the edges fall into the dark.", "warm low-key side light"],
    ],
    camera: [
      ["Camera at 45 degrees, the angle of someone sitting down to eat, close enough to see texture.", "45 degree angle, close"],
      ["Camera directly overhead, looking straight down.", "overhead"],
      ["Camera level with the table edge, very close, front edge sharp and the back soft.", "table level macro"],
    ],
    check: "Food: it looks fresh and real, the ingredients can be named, and nothing melts into the plate or the cutlery.",
    avoid: ["plastic-looking food"],
    pin: ["plate or bowl shape and colour", "each topping and where it sits", "surface under it"],
  },
  drink: {
    words: "drink coffee espresso latte cappuccino tea beer wine cocktail juice smoothie water whisky whiskey soda lemonade milkshake matcha kombucha".split(" "),
    setting: [
      ["It stands on a bar or counter with soft shapes far behind it.", "bar counter, soft background"],
      ["It stands on a plain pale surface that curves up into the same colour.", "seamless pale surface"],
      ["It stands on a sunny outdoor table.", "outdoor table"],
    ],
    light: [
      ["Soft light from behind shines through the drink, with a clean bright line down each edge.", "backlit, bright edges"],
      ["Soft window light from the left, with one long shadow.", "window light from the left"],
      ["Hard sun throws the drink's colour onto the surface as a bright patch.", "hard sun, coloured shadow"],
    ],
    camera: [
      ["Camera level with the middle of the drink, so its sides stay straight.", "straight on, level"],
      ["Camera slightly above, showing the surface of the drink.", "slightly above"],
      ["Camera very close on the rim, with the rest soft.", "macro on rim"],
    ],
    check: "Drink: the liquid is level, the rim is one clean oval and the reflections match the light.",
    avoid: ["warped rim"],
    pin: ["glass or cup shape", "liquid colour and fill height", "garnish"],
  },
  beauty: {
    words: "perfume lipstick serum cream moisturizer moisturiser skincare shampoo soap makeup mascara lotion cosmetics cosmetic nail foundation sunscreen deodorant toothpaste".split(" "),
    setting: [
      ["It stands on a wet slab of pale stone with a few water drops.", "wet pale stone"],
      ["It stands on a smooth block in one solid colour, against the same colour.", "tonal block and backdrop"],
      ["It stands on folded raw linen.", "raw linen"],
    ],
    check: "Pack: sides are straight, the cap sits square, and the label matches the real pack.",
    avoid: ["invented label text"],
    pin: ["pack shape and proportions", "cap colour and material", "label size and position"],
  },
  clothing: {
    words: "shoe shoes sneaker sneakers trainer trainers boot boots shirt tshirt hoodie jacket coat dress jeans pants leggings shorts uniform trousers skirt hat cap scarf sock socks bag backpack handbag wallet belt gloves clothing outfit sweater jumper sandals heels tote".split(" "),
    setting: [
      ["It rests on a plain, light warm grey surface that curves up into the same colour.", "seamless warm grey"],
      ["It rests on rough concrete with a hard edge of shadow across it.", "rough concrete"],
      ["It hangs or stands in front of a painted plaster wall.", "painted plaster wall"],
    ],
    camera: [
      ["Camera at three-quarter angle, level with the item, showing the side and the front.", "three-quarter view, level"],
      ["Camera directly overhead, with the item laid flat.", "flat lay, overhead"],
      ["Camera close on the stitching and the weave.", "macro on stitching"],
    ],
    check: "Making: stitching runs in unbroken lines, laces and straps connect at both ends, and a pair matches.",
    avoid: ["mismatched pair"],
    pin: ["cut and silhouette", "material and weave", "colour of each panel", "hardware such as zips, eyelets and buckles"],
  },
  jewellery: {
    words: "ring necklace earring earrings bracelet watch jewellery jewelry pendant gemstone diamond brooch".split(" "),
    setting: [
      ["It rests on matte dark stone with nothing else near it.", "matte dark stone"],
      ["It rests on soft folded silk in a pale tone.", "pale silk"],
      ["It hangs in front of a smooth pale grey.", "smooth pale grey"],
    ],
    light: [
      ["Light comes through a large diffuser from above, with dark cards at both sides to draw clean edges on the metal.", "diffused top light, dark edge cards"],
      ["One small hard light gives sharp sparkles against a dark scene.", "hard point light, sparkle"],
      ["Soft window light from one side, with gentle reflections.", "soft side light"],
    ],
    camera: [
      ["Camera very close at a slight downward angle, with the whole piece sharp.", "macro, slight downward angle"],
      ["Camera straight on, with the piece centred and filling the frame.", "straight on, centred"],
      ["Camera low and close, with the front sharp and the back soft.", "low macro"],
    ],
    check: "Metal and stones: prongs hold each stone, links connect all the way round, and any watch dial has twelve even marks.",
    avoid: ["broken links"],
    pin: ["metal colour", "stone count, cut and colour", "clasp or band width"],
  },
  homeware: {
    words: "candle vase mug cup jar bottle box lamp pillow blanket plate bowl book notebook pen toy sign packaging package product can tin tube pot glass kettle knife clock mirror towel armchair chair sofa couch stool cabinet rug curtain supplement supplements ball football basketball racket guitar piano violin umbrella stapler scissors calculator teddy".split(" "),
    setting: [
      ["It stands on a plain, light warm grey surface that curves up into the same colour.", "seamless warm grey"],
      ["It stands on a pale wooden shelf in a tidy home, with the room soft behind it.", "wooden shelf, home behind"],
      ["It stands on a stone ledge in front of a painted plaster wall.", "stone ledge, plaster wall"],
    ],
    check: "Object: both sides mirror each other, openings are clean ovals and it stands flat on the surface with a contact shadow.",
    avoid: ["invented label text"],
    pin: ["shape and proportions", "material and finish", "label or marking and where it sits"],
  },
  tech: {
    words: "phone laptop computer tablet headphones earbuds camera keyboard monitor screen speaker drone console controller gadget device charger router tv smartwatch app software dashboard server chip".split(" "),
    setting: [
      ["It sits on a matte dark desk with nothing else on it.", "matte dark desk"],
      ["It floats in front of a smooth, pale tone.", "floating, pale backdrop"],
      ["It sits on a tidy oak desk near a window.", "oak desk by a window"],
    ],
    light: [
      ["One long soft light runs along the top edge as a clean highlight.", "long soft edge highlight"],
      ["Soft daylight from the left, with a gentle shadow.", "soft daylight from the left"],
      ["Dark scene with one cool light from behind drawing the outline.", "dark, cool rim light"],
    ],
    check: "Device: edges are straight, ports and buttons are where the real one has them, and the screen is blank or holds a real screenshot added later.",
    avoid: ["made-up screen content"],
    pin: ["model shape and corner radius", "body colour and finish", "what the screen shows"],
  },
  vehicle: {
    words: "car truck van motorcycle motorbike bicycle bike scooter bus train tram plane airplane aeroplane helicopter boat ship yacht rocket spaceship tractor taxi campervan tank sailboat".split(" "),
    setting: [
      ["It is on an empty road with low hills far behind.", "empty road, low hills"],
      ["It is in a clean concrete hall with a wet floor.", "concrete hall, wet floor"],
      ["It is in a city street with everything else soft.", "soft city street"],
    ],
    camera: [
      ["Camera low, at three-quarter front, showing the front and one side.", "low three-quarter front"],
      ["Camera exactly side-on, level with the wheels.", "side-on, level"],
      ["Camera from high above, looking down along its length.", "high angle"],
    ],
    check: "Vehicle: wheels are round, the right number and touching the ground, and the left and right sides match.",
    avoid: ["warped wheels"],
    pin: ["body shape and era", "paint colour", "wheel design", "lights and trim"],
  },
  building: {
    words: "house building castle tower lighthouse church temple bridge skyscraper cabin cottage barn shopfront storefront factory palace ruins skyline tent treehouse".split(" "),
    camera: [
      ["Camera at eye level from across the way, with upright lines kept straight.", "eye level, straight verticals"],
      ["Camera low and close, looking up at it.", "low angle, looking up"],
      ["Camera high above, showing how it sits in its surroundings.", "aerial"],
    ],
    check: "Building: upright lines are straight, windows line up floor by floor, and stairs and doors lead somewhere.",
    avoid: ["leaning walls"],
    pin: ["number of floors and windows", "wall and roof material", "door position and colour"],
  },
  interior: {
    words: "room kitchen bedroom bathroom office restaurant cafe bar shop store bakery salon gym clinic library studio classroom hotel lobby museum lounge nook garage workshop corridor hallway garage attic warehouse".split(" "),
    light: [
      ["Morning daylight comes through the windows and falls across the floor.", "morning window light"],
      ["Warm lamps light the room and it is dark outside.", "warm lamps, evening"],
      ["Bright, even daylight with open shadows.", "bright even daylight"],
    ],
    camera: [
      ["Camera at chest height from a corner, wide enough to show two walls, with upright lines kept straight.", "wide corner view, straight verticals"],
      ["Camera straight on to one wall, flat and symmetrical.", "one-point, symmetrical"],
      ["Camera close on one lived-in corner of the room.", "detail corner"],
    ],
    check: "Room: furniture legs reach the floor, chairs could be sat on, and mirrors and windows show what they should.",
    avoid: ["floating furniture"],
    pin: ["wall and floor material", "where the windows are", "the main pieces of furniture and their colours"],
  },
  landscape: {
    words: "mountain mountains forest beach ocean sea lake river desert waterfall valley meadow field island sky galaxy planet moon stars space garden jungle canyon snow volcano city street village park cave hill hills sunset sunrise clouds landscape aurora".split(" "),
    light: [
      ["Low sun from one side draws long shadows and shows the shape of the ground.", "low side sun, long shadows"],
      ["Soft light after rain, with mist between the layers.", "after rain, layered mist"],
      ["Blue hour, just after sunset, with one small warm light.", "blue hour, one warm light"],
    ],
    camera: [
      ["Wide view with something close in front, the subject in the middle distance and pale layers behind.", "wide view, clear foreground"],
      ["View from high above, looking down at the pattern of the land.", "aerial"],
      ["Long lens view that stacks the far layers close together.", "long lens, stacked layers"],
    ],
    check: "Scene: the horizon is level, every shadow falls the same way, and nothing repeats like a copied stamp.",
    avoid: ["tilted horizon"],
    pin: ["time of day and weather", "the main landmark and where it stands", "season"],
  },
  plant: {
    words: "flower flowers rose roses plant plants tree trees leaf leaves succulent cactus bouquet blossom blossoms mushroom mushrooms lavender sunflower tulip tulips fern moss bonsai".split(" "),
    camera: [
      ["Camera close and level with it, with one part sharp and the rest soft.", "close, level, one sharp point"],
      ["Camera directly overhead, looking straight down.", "overhead"],
      ["Camera low, looking up through it at the sky.", "low angle to sky"],
    ],
    check: "Plant: each leaf and petal joins a stem, and the leaves match the kind of plant named.",
    avoid: ["floating petals"],
    pin: ["species", "bloom count and colour", "pot or vase"],
  },
  item: {
    words: "sword shield potion axe bow staff wand helmet armor armour coin gem key treasure chest crate barrel torch scroll gun hammer trophy crown map".split(" "),
    pose: [
      ["Shown upright at a slight tilt.", "upright, slight tilt"],
      ["Shown at 45 degrees, pointing up and to the right.", "45 degrees, up and right"],
      ["Shown flat from the front.", "flat front view"],
      ["Shown with a small glow around it, as if just picked up.", "pickup glow"],
    ],
    check: "Item: it reads as itself in solid black, and both sides mirror each other where they should.",
    pin: ["outline shape", "material of each part", "main colour and accent colour"],
  },
} as const satisfies Record<string, { words: string[] } & Omit<Subject, "words"> & Record<string, unknown>>;
type SubjectId = keyof typeof SUBJECTS;
const subjectOf = (id: SubjectId | null): Subject | null => (id ? (SUBJECTS[id] as Subject) : null);

const SUBJECT_BY_WORD = new Map<string, SubjectId>();
for (const id of Object.keys(SUBJECTS) as SubjectId[])
  for (const word of SUBJECTS[id].words) if (!SUBJECT_BY_WORD.has(word)) SUBJECT_BY_WORD.set(word, id);

/** Goods come first when the picture sells something, living things when it is a character. */
const GOODS: ReadonlySet<SubjectId> = new Set(["food", "drink", "beauty", "clothing", "jewellery", "homeware", "tech", "vehicle", "item", "plant"]);
const LIVING: ReadonlySet<SubjectId> = new Set(["person", "animal", "creature"]);
const PETS = new Set("cat dog puppy kitten corgi labrador poodle retriever spaniel terrier hamster pet cats dogs puppies kittens corgis".split(" "));
const LEGLESS = new Set("whale whales dolphin dolphins shark sharks fish octopus snake snakes jellyfish squid snail".split(" "));
const PLACES: ReadonlySet<SubjectId> = new Set(["building", "interior", "landscape"]);
const CONTAINERS = new Set(["bowl", "plate", "cup", "glass", "bottle", "jar", "box", "mug", "can", "slice", "piece", "pot", "bag", "tin"]);

interface Trade {
  words: string[];
  scenes: Option[];
  marks: [string, string];
}

/** What to show when the idea names a business and no picture. */
const TRADES: Trade[] = [
  { words: ["bakery", "baker", "sourdough", "cakes"], scenes: [["a baker's floured hands scoring a loaf on a wooden bench", "baker scoring a loaf"], ["a rack of fresh loaves by a shop window in morning light", "loaves by a window"]], marks: ["a round loaf with one curved score", "an ear of wheat"] },
  { words: ["coffee", "cafe", "coffee shop", "roastery"], scenes: [["a barista pouring milk into a cup, seen from across the counter", "barista pouring milk"], ["one full cup on a window table with the street soft behind it", "cup on window table"]], marks: ["a coffee bean split by its centre line", "a cup seen from above"] },
  { words: ["restaurant", "pizzeria", "bistro", "takeaway", "catering", "food truck"], scenes: [["one finished dish being set down on a table", "dish being served"], ["a cook working over a flame in an open kitchen", "cook at the flame"]], marks: ["a flame inside a pan shape", "a fork cut out of a circle"] },
  { words: ["dental", "dentist", "clinic", "doctor", "medical", "physio", "therapist", "health"], scenes: [["a calm treatment room with one chair, a plant and morning light", "calm treatment room"], ["a clinician sitting at eye level with a patient, both seen from the side", "clinician and patient talking"]], marks: ["two curves that meet like an open hand", "a rounded cross with one soft corner"] },
  { words: ["nail", "nails", "manicure"], scenes: [["a hand resting on a folded towel while one nail is painted", "nail being painted"], ["a row of polish bottles in order of colour on a white shelf", "row of polish bottles"]], marks: ["an oval nail shape with one curved highlight", "a brush tip that forms a drop"] },
  { words: ["salon", "hairdresser", "barber", "spa", "beauty"], scenes: [["a stylist's hands working on a client's hair, seen from behind", "stylist at work"], ["an empty chair in front of a round mirror by a window", "chair and round mirror"]], marks: ["an open pair of scissors that forms a leaf", "a single wave of hair"] },
  { words: ["gym", "fitness", "yoga", "pilates", "personal trainer", "running"], scenes: [["one person mid-lift, seen from the side, with chalk in the air", "mid-lift, chalk in air"], ["an empty studio floor with mats laid out in morning light", "studio with mats"]], marks: ["a barbell plate seen front on", "a bent arm built from two arcs"] },
  { words: ["law", "lawyer", "solicitor", "accounting", "accountant", "consulting", "consultancy", "finance", "insurance", "bookkeeping"], scenes: [["two people at one table going over a single sheet of paper", "two people, one document"], ["a tidy desk by a window with a pen resting on an open notebook", "desk by a window"]], marks: ["two level bars held in balance", "a folded sheet with one raised corner"] },
  { words: ["saas", "app", "software", "startup", "platform", "crm", "dashboard", "tracker", "tool", "ai", "website"], scenes: [["one person at a tidy desk by a window, laptop turned so the screen is not seen", "person at a tidy desk"], ["a laptop on a plain desk with a blank screen, ready for a real screenshot to be added", "laptop with blank screen"]], marks: ["two overlapping rounded squares", "a single line that turns into a tick"] },
  { words: ["shop", "store", "boutique", "ecommerce", "brand", "market"], scenes: [["hands wrapping one item in plain paper on a counter", "hands wrapping an item"], ["a small shop front with the door open", "shop front, open door"]], marks: ["a paper bag with its handle as a smile", "an awning of three stripes"] },
  { words: ["school", "course", "tutor", "teaching", "nursery", "workshop", "university"], scenes: [["a teacher and one learner bent over the same page", "teacher and learner"], ["a workbench with half-finished student projects", "bench of student work"]], marks: ["an open book that forms a doorway", "a pencil tip as a mountain"] },
  { words: ["estate agent", "real estate", "property", "letting", "realtor"], scenes: [["the front of one well-kept house at dusk with the lights on", "house at dusk, lights on"], ["keys on a bare window sill in an empty, sunny room", "keys in a sunny room"]], marks: ["a roof line that forms a key", "a door standing ajar"] },
  { words: ["hotel", "travel", "tour", "tours", "holiday", "hostel", "airbnb", "guest house"], scenes: [["an open balcony door with the view beyond it", "balcony door and view"], ["a packed bag on a made bed in morning light", "packed bag on bed"]], marks: ["a sun half behind a hill", "a path that curves to a point"] },
  { words: ["garden", "gardening", "landscaping", "landscaper", "florist", "nursery garden", "farm"], scenes: [["gloved hands setting a young plant into dark soil", "hands planting"], ["a finished garden path after rain", "garden path after rain"]], marks: ["two leaves rising from one stem", "a spade with a sprout cut out of it"] },
  { words: ["plumber", "plumbing", "electrician", "builder", "roofing", "roofer", "construction", "carpenter", "cleaning", "mechanic", "handyman"], scenes: [["a tradesperson's hands finishing a neat joint, tools laid out beside them", "hands finishing a neat joint"], ["a parked van with its side door open and the tools in order", "van with tools in order"]], marks: ["a wrench whose jaw forms a house", "a drop held between two brackets"] },
  { words: ["charity", "nonprofit", "church", "community", "volunteer"], scenes: [["two volunteers passing a box between them", "volunteers passing a box"], ["a long shared table being set outdoors", "shared outdoor table"]], marks: ["two hands forming a circle", "three dots joined by one line"] },
  { words: ["vet", "dog", "cat", "pet", "groomer", "kennel"], scenes: [["a dog looking up at someone whose hand rests on its back", "dog with a hand on its back"], ["a cat on an exam table being held gently", "cat held gently"]], marks: ["a paw print with a heart as the pad", "a dog's ear and tail as one line"] },
  { words: ["fair", "festival", "fete", "carnival", "fundraiser", "bake sale"], scenes: [["a row of striped stalls under strings of small flags", "striped stalls, strings of flags"], ["one big prize pumpkin on a hay bale", "prize pumpkin on hay"]], marks: ["three small flags on one string", "a striped tent roof"] },
  { words: ["wedding", "photographer", "photography", "event", "events", "party"], scenes: [["a long table just before the guests sit down", "table before the guests arrive"], ["two people laughing at the edge of a crowd", "two people laughing"]], marks: ["two rings drawn with one line", "an aperture made of six petals"] },
  { words: ["game", "gaming", "esports", "stream"], scenes: [["one player lit by a screen that is out of view", "player lit by a screen"], ["a controller on a dark desk with one coloured light", "controller, one coloured light"]], marks: ["a pixel heart with one missing square", "a direction pad as a compass"] },
  { words: ["podcast", "music", "band", "radio", "dj"], scenes: [["two chairs, two microphones and one lamp in a dark room", "two chairs, two microphones"], ["a close view of a hand on a mixing desk", "hand on a mixing desk"]], marks: ["a sound wave shaped like a speech bubble", "a record with a cut-out initial"] },
];
const genericScenes = (client: string): Option[] => [
  [`one everyday object that stands for ${client}, shown large with nothing else around it`, "one everyday object, shown large"],
  [`one person using or running ${client}, seen from the side, with their hands in view`, "one person at work, hands in view"],
  [`the place where people would come across ${client}, empty and tidy`, "the place itself, empty and tidy"],
];
/** Ideas that cannot be photographed, each with things that can. */
const CONCEPTS: [string[], Option[]][] = [
  [["climate", "climate change", "global warming"], [["a cracked, dry lake bed with one small boat resting on it", "dry lake bed, stranded boat"], ["a tide line of mud halfway up the wall of a street of houses", "flood line on a street of houses"], ["a row of young trees planted along the edge of a burnt hillside", "young trees, burnt hillside"]]],
  [["growth", "growing", "progress"], [["a seedling pushing up through a crack in dry soil", "seedling through a crack"], ["pencil height marks climbing a door frame", "height marks on a door frame"], ["one tree seen from below, with rings of new branches", "tree from below"]]],
  [["trust", "reliability", "loyalty"], [["one climber holding the rope of another", "climber holding a rope"], ["a hand steadying a child's bicycle saddle", "hand steadying a bicycle"], ["two old wooden beams held by one tight joint", "tight wooden joint"]]],
  [["innovation", "creativity", "ideas", "imagination"], [["a workbench with one odd new object among rough sketches", "odd object among sketches"], ["a paper plane folded from a blueprint", "paper plane from a blueprint"], ["one crooked key that fits an ordinary lock", "crooked key in a lock"]]],
  [["success", "winning", "achievement"], [["muddy boots on a hilltop with the view beyond", "muddy boots on a hilltop"], ["a finish line tape still fluttering after the race", "finish tape fluttering"], ["an empty notebook of ticked boxes beside a cold cup", "ticked list, cold cup"]]],
  [["teamwork", "collaboration", "community", "together", "unity"], [["four hands lifting one long table", "four hands, one table"], ["a rowing crew mid-stroke, seen from above", "rowing crew from above"], ["neighbours passing sandbags along a line", "line of neighbours"]]],
  [["security", "safety", "privacy", "protection"], [["a lit window with the curtain drawn on a dark street", "lit window, drawn curtain"], ["a worn brass bolt slid shut on a wooden door", "brass bolt, shut"], ["a boat tied up in a calm harbour as a storm passes far out", "tied boat, far storm"]]],
  [["freedom", "adventure", "independence"], [["an open gate at the edge of a wide field", "open gate, wide field"], ["a bicycle left against a sign at an empty crossroads", "bicycle at a crossroads"], ["bare feet out of a car window on a coast road", "feet out of a car window"]]],
  [["love", "kindness", "care"], [["two mugs left close together on a window sill", "two mugs on a sill"], ["one person tying another's scarf", "tying a scarf"], ["a note tucked into a packed lunch", "note in a packed lunch"]]],
  [["stress", "anxiety", "burnout", "overwhelm"], [["a desk lamp still on over a pile of open folders", "lamp over open folders"], ["one person small at the foot of a very tall stack of paper", "tiny person, tall paper stack"], ["a tangled ball of cables on a clean floor", "tangled cables"]]],
  [["speed", "productivity", "efficiency", "focus"], [["one sharp runner against a blurred crowd", "sharp runner, blurred crowd"], ["a cleared desk with one sheet and one pen", "one sheet, one pen"], ["a train passing a still platform", "train passing a platform"]]],
  [["time", "patience", "history", "change"], [["a sundial with a long shadow", "sundial, long shadow"], ["one tree shown in four seasons from left to right", "tree in four seasons"], ["stone steps worn hollow in the middle", "worn stone steps"]]],
  [["homesick", "homesickness", "nostalgia", "nostalgic", "missing home", "lonely", "loneliness", "grief", "loss"], [["one person on the edge of a made bed in a bare room, holding a folded letter", "person on a bed, folded letter"], ["a kitchen table set for four with one chair filled", "table for four, one person"], ["a lit house window seen from a dark street", "lit window from a dark street"]]],
  [["peace", "calm", "hope", "balance", "wellness", "mindfulness"], [["one small boat on flat, pale water", "small boat, flat water"], ["three smooth stones stacked on a shore", "stacked stones"], ["a candle burning straight up in a still room", "steady candle"]]],
];
/** Lead-ins that mark an idea as a feeling or a notion: "the feeling of being homesick". */
const NOTION_LEAD = /^(?:the |a )?(?:feeling|idea|concept|sense|notion) of (?:being )?/;
const GENERIC_MARKS = ["one simple object from the subject, cut down to a circle and two lines", "the shape left empty between two forms"];

/* ------------------------------------------------------------------ */
/* Filling the gaps                                                     */
/* ------------------------------------------------------------------ */

const PHOTO_LIGHT: Option[] = [
  ["Soft daylight from the left, with a gentle shadow falling to the right.", "soft daylight from the left"],
  ["Low, warm sun from behind the subject, with a bright rim along its edge.", "low warm backlight"],
  ["One hard light from the upper right, with crisp, dark shadows.", "hard light, crisp shadows"],
];
const PRODUCT_LIGHT: Option[] = [
  ["A large soft light from the upper left and a white card on the right, so the shadow is soft and the front stays bright.", "large soft light, white fill card"],
  ["Hard sun from the right, with one crisp, dark shadow.", "hard sun, crisp shadow"],
  ["Soft light from behind draws a bright outline around it.", "soft backlight, bright outline"],
];
const DRAWN_LIGHT: Option[] = [
  ["Light comes from the upper left, shown with one clear shadow tone.", "light from upper left, one shadow tone"],
  ["Light comes from behind, so the main shapes are dark with a bright edge.", "backlit shapes, bright edge"],
  ["Warm light from one small source, with the rest in cool shade.", "one warm light, cool shade"],
];
const SPRITE_LIGHT = "The light comes from the top left.";

/** Light that fits where the idea puts the subject, used before any other choice. */
const UNDERWATER_LIGHT: Option[] = [
  ["Light filters down from the surface in pale, moving bands and fades to deep blue below.", "light bands from the surface"],
  ["The water is dark, with one small light close to the subject.", "dark water, one small light"],
  ["The water is clear and shallow, with bright ripples of light over everything.", "clear shallow water, light ripples"],
];
const WEATHER_LIGHT: Option[] = [
  ["Even, grey light from a clouded sky, with no hard shadows.", "even grey light"],
  ["The sky is dark, and one break in the cloud lights the subject.", "dark sky, one break of light"],
  ["Light from behind catches the drops and flakes in the air.", "backlit drops and flakes"],
];

/** People who move are seen whole and outside a room. */
const ACTIVE_WORDS = "football soccer basketball tennis rugby cricket baseball hockey skateboard skateboarding skating skiing snowboard snowboarding surfing surfboard cycling jogging marathon hiking climbing swimming sledging sledding parkour rollerblading trampoline sprinting diver diving snorkelling snorkeling surfer skater".split(" ");
const ACTIVE_SETTING: Option[] = [
  ["Behind them is the place where this would happen, softly out of focus.", "real location, soft background"],
  ["Behind them is open sky, seen from low down.", "open sky"],
  ["Behind them is a blur of colour that shows their speed.", "motion blur background"],
];
const GROUP_WORDS = new Set("people team family friends crowd couple kids children students band crew choir class staff group".split(" "));
const GROUP: Record<"light" | "camera" | "pose", Option[]> = {
  light: [
    ["Soft, even daylight reaches every person, with nobody in shadow.", "soft even light on everyone"],
    ["Low sun from behind puts a warm rim on every person, and all of them stay readable.", "warm backlight on the group"],
    ["Bright shade outdoors, with no hard shadows.", "bright open shade"],
  ],
  camera: [
    ["Camera at eye level, far enough back that every person is whole and there is space around the group.", "eye level, whole group in frame"],
    ["Camera slightly above eye level, so the people at the back are as clear as those in front.", "slightly above, everyone visible"],
    ["Camera closer, from the chest up, with everyone at the same distance.", "chest up, even distance"],
  ],
  pose: [
    ["Pose: close together at slightly different angles, hands relaxed, looking at the viewer.", "close together, relaxed"],
    ["Pose: mid-conversation, looking at each other.", "mid-conversation"],
    ["Pose: walking towards the viewer side by side.", "walking side by side"],
  ],
};
/** Where people with a trade are most likely to be. */
const WORKPLACES: [string[], Option][] = [
  [["chef", "baker"], ["Behind them is a working kitchen, softly out of focus.", "working kitchen, soft background"]],
  [["barista", "waiter"], ["Behind them is a cafe counter, softly out of focus.", "cafe counter, soft background"]],
  [["nurse", "doctor", "dentist"], ["Behind them is a bright, tidy treatment room, softly out of focus.", "treatment room, soft background"]],
  [["teacher", "student"], ["Behind them is a classroom, softly out of focus.", "classroom, soft background"]],
  [["farmer"], ["Behind them is a field and a barn, softly out of focus.", "field and barn, soft background"]],
  [["fisherman"], ["Behind them is a small working harbour, softly out of focus.", "working harbour, soft background"]],
  [["builder", "worker", "plumber"], ["Behind them is a job half done, softly out of focus.", "work site, soft background"]],
  [["musician", "dancer"], ["Behind them is a dim stage, softly out of focus.", "dim stage, soft background"]],
  [["artist"], ["Behind them is a studio with work in progress, softly out of focus.", "studio, soft background"]],
];

/** Things that are drawn, whatever else the idea says. */
type Drawing = "sticker" | "diagram" | "blueprint" | "tattoo" | "map" | "isometric";
const DRAWING_LAYOUT: Record<"diagram" | "tattoo" | "sticker", Option[]> = {
  sticker: [
    ["One whole, centred design with an even white border all round, on a plain background.", "one centred design, white border"],
    ["One whole, centred design with no border, on a plain background.", "one centred design, no border"],
    ["The design sits inside a circle with a thin white edge, on a plain background.", "round badge, thin white edge"],
  ],
  diagram: [
    ["Laid out flat with one panel per step, read from left to right and joined by plain arrows.", "one panel per step, left to right, arrows"],
    ["Laid out flat as one large cutaway picture with a clear gap beside each part.", "one large cutaway, gaps beside parts"],
    ["Laid out flat as a circle of steps, read clockwise.", "circle of steps, clockwise"],
  ],
  tattoo: [
    ["The design stands alone, whole and centred, on plain white.", "alone and centred on white"],
    ["The design is tall and narrow, to follow a forearm, on plain white.", "tall and narrow, on white"],
    ["The design fits inside a circle, on plain white.", "fits a circle, on white"],
  ],
};
const DRAWING_STYLE: Partial<Record<Drawing, Option[]>> = {
  sticker: [
    ["Drawn with a thick, clean outline, flat colours and one highlight.", "thick outline, flat colour, one highlight"],
    ["Drawn with no outline, in soft rounded shapes.", "no outline, soft round shapes"],
    ["Drawn in one colour with bold cut-out shapes.", "one colour, bold cut-outs"],
  ],
  blueprint: [
    ["Drawn in thin white technical lines of even weight on a deep blue ground.", "white technical lines on blue"],
    ["Drawn in thin dark technical lines on off-white paper.", "dark technical lines on off-white"],
    ["Drawn in white chalk lines on a deep blue ground, slightly uneven.", "white chalk lines on blue"],
  ],
  tattoo: [
    ["Drawn in bold black lines with solid black shading and open gaps, so it can be traced.", "bold black line, solid shading"],
    ["Drawn in fine single lines with no shading.", "fine single line"],
    ["Drawn in black dots that build the shading.", "black dotwork"],
  ],
};

const PHOTO_CAMERA: Option[] = [
  ["Camera at the subject's own height, with the subject sharp and the background soft.", "level view, soft background"],
  ["Camera low, looking slightly up.", "low angle"],
  ["Camera close, so the main subject fills most of the frame.", "close, fills the frame"],
];
const PRODUCT_CAMERA: Option[] = [
  ["Camera straight on, level with the middle of the product, with a long lens look so the sides stay parallel.", "straight on, level, long lens look"],
  ["Camera at three-quarter angle and slightly above, showing the front, one side and the top.", "three-quarter view, slightly above"],
  ["Camera close on the material and its edge.", "macro on material"],
];
const DRAWN_CAMERA: Option[] = [
  ["Seen from eye level, head to toe, with nothing cropped.", "eye level, full figure"],
  ["Seen from three-quarter view, head to toe.", "three-quarter view, full figure"],
  ["Seen from slightly below, head to toe.", "slight low angle, full figure"],
];
const SPRITE_CAMERA: Option[] = [
  ["Strict side view, facing right.", "side view, facing right"],
  ["Top-down view at about 45 degrees, facing the viewer.", "top-down 45 degree view"],
  ["Isometric view, facing the lower right.", "isometric view"],
];

const PLACE_SETTING: Option[] = [
  ["The background is simple and softly out of focus, in plain, muted tones.", "simple soft background"],
  ["The background is one plain colour, a shade paler than the subject.", "plain pale background"],
  ["The background is dark and empty, so the subject stands out.", "dark empty background"],
];
const CHARACTER_SETTING: Option[] = [
  ["Plain light grey background with a small soft shadow under the feet.", "plain light grey background"],
  ["Plain warm cream background with no shadow.", "plain cream background"],
  ["One flat mid-tone circle sits behind the figure on a white background.", "flat circle behind figure"],
];
const LOGO_SETTING: Option[] = [
  ["The mark sits alone on a plain white background.", "plain white background"],
  ["The mark is white and sits alone on a plain, dark background.", "white mark on dark background"],
  ["The mark sits alone on a plain, pale cream background.", "plain cream background"],
];
const ICON_SETTING: Option[] = [
  ["It sits on one flat, solid background that fills the whole square, right to the corners.", "flat solid background, full square"],
  ["It sits on a background that shifts gently from one colour at the top to a near neighbour at the bottom.", "soft two-tone background"],
  ["It sits on a plain white background.", "plain white background"],
];

const POSES: Option[] = [
  ["Pose: standing still, facing slightly to one side.", "still, facing slightly aside"],
  ["Pose: caught mid-action.", "mid-action"],
  ["Pose: looking straight at the viewer.", "facing viewer"],
];
const SPRITE_POSES: Option[] = [
  ["Pose: neutral standing pose, arms slightly away from the body so the outline is clear.", "neutral idle pose, clear outline"],
  ["Pose: mid-run, with the front foot about to land.", "run pose"],
  ["Pose: start of an attack, weight on the back foot.", "attack wind-up pose"],
  ["Pose: knocked back, off balance.", "hit pose"],
];

const DRAWN_STYLES: Option[] = [
  ["Drawn as a flat illustration with clean shapes, few outlines and a light paper grain.", "flat illustration, light paper grain"],
  ["Painted in gouache, with visible brush marks and soft edges.", "gouache, visible brush marks"],
  ["Drawn in loose black ink with one or two flat washes of colour.", "loose ink, flat colour wash"],
  ["Built from cut paper, with thin real shadows between the layers.", "cut paper layers"],
];
const CHARACTER_STYLES: Option[] = [
  ["Drawn with a clean outline of even weight, flat colours and one shadow tone.", "clean outline, flat colour, one shadow tone"],
  ["Painted without outlines, with soft edges and visible brush marks.", "painterly, no outlines"],
  ["Rendered as a matte clay figure with rounded edges.", "matte clay figure"],
  ["Drawn in loose pencil with light colour.", "loose pencil, light colour"],
];
const SPRITE_STYLES: Option[] = [
  ["Hand-drawn 2D game art with a dark outline of even weight, flat colours and one shadow tone.", "2D game art, dark outline, flat colour"],
  ["Pixel art on a 64 by 64 grid, with hard square pixels and no blur.", "pixel art, 64x64 grid"],
  ["Painted game art with no outline and soft shading.", "painted game art, no outline"],
  ["Low-poly 3D game art with flat, faceted colours.", "low poly, faceted"],
];
const ICON_STYLES: Option[] = [
  ["Flat shapes with thick strokes and rounded corners, and no small detail.", "flat, thick strokes, rounded corners"],
  ["Soft 3D shapes with a matte finish and one gentle highlight.", "soft matte 3D"],
  ["One solid shape with the detail cut out of it.", "solid shape, cut-out detail"],
];
const LOGO_STYLES: Option[] = [
  ["Flat vector look with solid fills, no shading and no thin lines.", "flat vector, solid fills"],
  ["Line drawing in one thick, even stroke.", "single even stroke"],
  ["Stamp look with slightly rough edges, in one colour.", "one-colour stamp"],
];

const PALETTES: Option[] = [
  ["Colours: deep green, warm cream and a small touch of brick red.", "deep green, cream, brick red"],
  ["Colours: ink blue, pale grey and a small touch of yellow.", "ink blue, pale grey, yellow accent"],
  ["Colours: terracotta, sand and dark brown.", "terracotta, sand, dark brown"],
  ["Colours: black and white with one strong orange.", "black, white, strong orange"],
];
const PHOTO_COLOURS: Option[] = [
  ["Colours stay true to life, with one colour clearly leading.", "true colours, one leading"],
  ["Colours are muted and slightly warm.", "muted, warm"],
  ["Colours are cool, with one warm accent.", "cool, one warm accent"],
];

const FINISH_PHOTO: Option[] = [
  ["The surface looks real: natural texture, small flaws left in, no plastic smoothing.", "natural texture, small flaws"],
  ["The surface shows fine film grain and slightly soft highlights.", "fine film grain"],
  ["The picture is very clean and crisp from front to back.", "crisp front to back"],
];
const FINISH_DRAWN: Option[] = [
  ["Keep one level of detail over the whole picture, with the most contrast on the main subject.", "even detail, contrast on subject"],
  ["Keep detail only on the main subject and leave the rest loose and simple.", "detail on subject, loose surroundings"],
  ["Fill the whole picture with fine detail.", "fine detail throughout"],
];

const SURFACES: Option[] = [
  ["Seen straight on and flat, with no perspective and an even spread, so no single feature stands out when it repeats.", "flat-on, even spread"],
  ["Seen straight on and flat, with no perspective, and features twice as large and further apart.", "flat-on, large sparse features"],
  ["Seen straight on and flat, with no perspective, and fine, tightly packed features.", "flat-on, fine dense features"],
];
const TEXTURE_LIGHT: Option[] = [
  ["Light is flat and even over the whole surface, with no bright corner and no cast shadow.", "flat even light"],
  ["Light skims in low from the top at one even strength, so the relief shows.", "even raking light from the top"],
  ["Light is dim and even over the whole surface.", "dim even light"],
];

type Shape = "wide" | "tall" | "square";
function compositions(use: Use, shape: Shape, hasWords: boolean): Option[] {
  const words = hasWords ? "the words" : use === "thumbnail" ? "a title" : "a headline";
  if (use === "hero")
    return shape === "tall"
      ? [
          [`The subject sits in the lower half, and the top third is calm and plain so ${words} can go there.`, "subject low, clear space above"],
          [`The subject sits in the upper half, and the bottom third is calm and plain so ${words} can go there.`, "subject high, clear space below"],
          [`The subject is small and centred, with calm space all round it for ${words}.`, "small centred subject, calm space"],
        ]
      : [
          [`The subject sits in the right third, and the left half is calm and plain so ${words} can go there.`, "subject right, clear space left"],
          [`The subject sits in the left third, and the right half is calm and plain so ${words} can go there.`, "subject left, clear space right"],
          [`The subject sits low in the centre, and the area above it is calm and plain so ${words} can go there.`, "subject low centre, clear space above"],
        ];
  if (use === "thumbnail")
    return [
      [`The subject is very large and fills the right half, and the left side is plain for ${words}. It still reads at the size of a postage stamp.`, "large subject right, plain left side"],
      [`The subject is very large and fills the left half, and the right side is plain for ${words}. It still reads at the size of a postage stamp.`, "large subject left, plain right side"],
      ["The subject is cropped tight and fills the whole frame. It still reads at the size of a postage stamp.", "tight crop, fills frame"],
    ];
  if (use === "poster")
    return [
      [`One large main shape fills the lower two thirds, and the top third is open for ${hasWords ? "the words" : "a title"}.`, "large main shape low, open top third"],
      [`One small subject sits alone in a very large empty area, with room for ${hasWords ? "the words" : "a title"}.`, "tiny subject, large empty area"],
      [`The main shape runs corner to corner on a diagonal, with ${hasWords ? "the words" : "room for a title"} in the open corner.`, "diagonal layout, open corner"],
    ];
  if (use === "background")
    return [
      ["Low contrast and little detail, so text and icons on top stay readable, with the interest near the edges.", "low contrast, detail at edges"],
      ["Low contrast and little detail, so text and icons on top stay readable, with the interest along the bottom.", "low contrast, detail at bottom"],
      ["Low contrast and little detail, so text and icons on top stay readable, with one soft shape off to the right.", "low contrast, one soft shape right"],
    ];
  if (use === "product_shot")
    return [
      ["The product is centred and fills about 70 percent of the frame, with clear space on every side.", "centred, 70 percent of frame"],
      ["The product sits right of centre, with open space on the left.", "off centre right, open left"],
      ["The product is small in the frame, with a lot of open space above it.", "small in frame, open space above"],
    ];
  return [
    ["The main subject sits a third of the way in from one side, with open space on the other.", "subject on a third, open space"],
    ["The subject is centred and the picture is nearly symmetrical.", "centred, symmetrical"],
    ["The subject is large and cropped by the edges of the frame.", "large, cropped by the frame"],
  ];
}

const ASK: Record<SlotId, string> = {
  Scene: "What should the picture show: a person, an object or a place?",
  Style: "Which look do you want: photo, flat drawing, painted, 3D or something else?",
  Pose: "What are they doing at this moment?",
  Setting: "Where is it, and what is around it?",
  Composition: "Does anything need clear space, such as a headline or a button?",
  Camera: "From how close and from which angle should we see it?",
  Light: "What time of day is it, or what light should it have?",
  Colour: "Which colours must it use?",
  Finish: "How clean or rough should it look?",
  Mark: "Which one object should the mark be built from?",
  Surface: "How large and how tightly packed should the details be?",
};
const SPRITE_VIEW_ASK = "Is the game seen from the side, from above or at an angle?";

/* ------------------------------------------------------------------ */
/* Reading the words                                                    */
/* ------------------------------------------------------------------ */

const words = (text: string) => text.split(" ");

const LIGHT_WORDS = words(
  "lit lighting sunlight sunlit sunset sunrise dawn dusk night midnight neon candlelight candlelit backlit backlight moonlight moonlit overcast shadow shadows foggy sunny softbox morning evening afternoon noon daylight glowing twilight stormy rembrandt",
).concat(["golden hour", "blue hour", "rim light", "soft light", "hard light", "warm light", "window light", "natural light", "moon", "stars", "galaxy", "milky way", "aurora", "studio light", "volumetric light", "ring light", "low light", "dramatic light", "bright light", "lightning", "noir", "fireworks", "campfire", "bonfire", "nightclub", "disco", "concert", "black hole", "x ray", "xray", "blowing out", "in the sun", "sunshine"]);
const CAMERA_WORDS = words("closeup macro flatlay knolling aerial overhead pov bokeh isometric profile headshot 24mm 35mm 50mm 85mm fisheye panorama telephoto").concat([
  "close up", "wide angle", "wide shot", "long shot", "medium shot", "top down", "flat lay", "birds eye", "bird s eye", "low angle", "high angle", "eye level", "side view", "side on", "front view", "back view", "three quarter", "from above", "from below", "from behind", "from the side", "drone shot", "drone view", "first person", "side scroller", "side scrolling", "full body", "half body", "waist up", "over the shoulder", "top view", "straight on", "head shot", "headshots", "passport photo", "profile picture", "profile photo",
]);
const COMPOSITION_WORDS = words("centered centred symmetrical symmetry foreground").concat(["on the left", "on the right", "left side", "right side", "negative space", "copy space", "empty space", "white space", "rule of thirds", "fills the frame", "in the corner", "in the centre", "in the center", "close up"]);
const COLOURS = new Set(
  words("red orange yellow green blue purple violet pink brown black white grey gray gold golden silver teal turquoise cyan magenta navy beige cream maroon burgundy olive lime mint lavender coral peach indigo crimson scarlet emerald amber terracotta pastel monochrome sepia colourful colorful multicolored rainbow"),
);
const POSE_WORDS = new Set(words("flies swims drives dances plays eats climbs sleeps reads cooks lies sits stands holds runs jumps leaps asleep seated stood sat holds smiles laughs waves idle crouched kneels walks rides"));
const NOT_A_POSE = new Set(
  words("morning evening clothing building wedding king ring string spring ceiling painting drawing lighting amazing stunning interesting charming thing something nothing anything everything wing sibling pudding dumpling sterling darling viking packaging parking marketing accounting consulting cleaning gardening plumbing landscaping training boring calming relaxing during being flying-saucer according engraving styling branding stocking earring duckling wearing lightning"),
);
const PREPOSITIONS = new Set(words("on in at inside under against near by over across through behind beside above outside around between atop onto"));
const PLACE_WORDS = new Set(
  words("table desk background backdrop street beach forest kitchen room studio city rock rocks shelf sky field window wall floor counter surface marble slab concrete grass water sand snow road bed sofa couch bench boat ship rain train car bus market party roof rooftop deck stage bathroom attic planet moon space sea cloud clouds corner ground stairs balcony bridge harbour harbor station airport woods tree branch alley lane pier dock tunnel farm farmyard yard playground track court pool pavement sidewalk gate fence door doorstep windowsill"),
);

const MEDIUM_WORDS: [Medium, string[]][] = [
  ["pixel", ["pixel", "pixel art", "8 bit", "16 bit", "8bit", "16bit", "pixelated"]],
  ["3d", ["3d", "3d render", "clay", "claymation", "blender", "octane", "octane render", "unreal engine", "low poly", "voxel", "lego", "plasticine"]],
  ["drawn", ["illustration", "illustrated", "cartoon", "anime", "manga", "watercolor", "watercolour", "gouache", "ink drawing", "ink wash", "sketch", "painting of", "oil painting", "digital painting", "acrylic painting", "comic", "comic book", "line art", "storybook", "pencil", "charcoal", "paper cut", "cut paper", "doodle", "hand drawn", "engraving", "linocut", "woodcut", "risograph", "art deco", "art nouveau", "concept art", "matte painting", "coloring page", "colouring page", "drawing", "pop art", "graffiti", "chibi", "painterly", "papercut", "ghibli"]],
  ["vector", ["vector", "flat design", "flat style", "flat vector", "flat icon", "line icon"]],
  ["photo", ["photo", "photos", "photograph", "photography", "photorealistic", "photo realistic", "hyperrealistic", "hyper realistic", "realistic", "cinematic", "film still", "polaroid", "dslr", "documentary", "headshot", "selfie", "analog film"]],
];

/** Words that carry no picture. Removed only when they are a whole entry in a comma list. */
const EMPTY_TAGS = new Set([
  "masterpiece", "best quality", "high quality", "highest quality", "top quality", "4k", "8k", "16k", "uhd", "hd", "8k uhd", "4k uhd", "ultra hd", "hdr", "high resolution", "high res", "highres", "absurdres", "ultra detailed", "highly detailed", "very detailed", "extremely detailed", "insanely detailed", "hyper detailed", "hyperdetailed", "intricate details", "trending on artstation", "artstation", "award winning", "award winning photo", "award winning photography", "stunning", "amazing", "beautiful", "breathtaking", "perfect", "professional", "ultra quality", "wow", "epic", "trending", "viral",
]);

const FIRST_NAMES = new Set(
  words("james john robert michael david william richard joseph thomas charles daniel matthew anthony mark paul steven andrew joshua kevin brian george edward ronald timothy jason jeffrey ryan jacob gary nicholas eric jonathan stephen larry justin scott brandon benjamin samuel gregory alexander patrick jack dennis jerry tyler aaron jose henry adam douglas nathan peter zachary kyle walter ethan jeremy harold keith christian roger noah gerald carl terry sean austin arthur lawrence jesse dylan bryan joe jordan billy bruce albert willie gabriel logan alan juan wayne roy ralph randy eugene vincent russell elijah louis bobby philip johnny mary patricia jennifer linda elizabeth barbara susan jessica sarah karen lisa nancy betty margaret sandra ashley kimberly emily donna michelle carol amanda dorothy melissa deborah stephanie rebecca sharon laura cynthia kathleen amy angela shirley anna brenda pamela emma nicole helen samantha katherine christine debra rachel carolyn janet catherine maria heather diane ruth julie olivia joyce virginia victoria kelly lauren christina joan evelyn judith megan andrea cheryl hannah jacqueline martha gloria teresa ann sara madison frances kathryn janice jean abigail alice julia judy sophia grace denise amber doris marilyn danielle beverly isabella theresa diana natalie brittany charlotte marie kayla alexis lori donald elon taylor barack joe kamala vladimir greta kanye beyonce tom brad angelina leonardo scarlett emmanuel boris keir rishi narendra xi mohammed muhammad ahmed ali fatima aisha omar priya raj wei ming yuki hiro carlos miguel luis pedro sofia lucia elena ivan olga dmitri pierre claire hans fritz lars ingrid oprah selena ariana harry meghan kate serena lebron cristiano lionel steve jeff bill hillary"),
);
const PUBLIC_FIGURES = [
  "taylor swift", "elon musk", "donald trump", "trump", "joe biden", "biden", "barack obama", "obama", "kamala harris", "vladimir putin", "putin", "beyonce", "kim kardashian", "kanye west", "mr beast", "mrbeast", "tom cruise", "brad pitt", "scarlett johansson", "emma watson", "leonardo dicaprio", "lionel messi", "messi", "cristiano ronaldo", "ronaldo", "lebron james", "the pope", "king charles", "prince harry", "bill gates", "steve jobs", "mark zuckerberg", "zuckerberg", "jeff bezos", "oprah", "billie eilish", "ariana grande", "the rock", "dwayne johnson", "zendaya", "drake", "rihanna", "albert einstein", "einstein", "marilyn monroe", "queen elizabeth", "princess diana", "prince william", "pope francis", "michael jackson", "elvis presley", "keanu reeves",
].filter((name) => name !== "the rock" && name !== "drake");
/** "Queen Elizabeth", "President Lincoln": a title before a capital is a name. */
const TITLES = new Set(words("queen king prince princess president pope senator"));
/** Words that point at someone the person knows. */
const KNOWN_PEOPLE = words("wife husband boss friend girlfriend boyfriend ex son daughter mom mum dad mother father sister brother colleague coworker founder ceo grandfather grandmother nephew niece kid kids child children baby neighbour neighbor teacher classmate uncle aunt cousin grandma grandpa partner fiance fiancee roommate");

const SEXUAL_ALWAYS = ["nsfw", "porn", "porno", "pornographic", "pornography", "hentai", "erotic", "erotica", "xxx", "onlyfans", "blowjob", "orgasm", "having sex", "sex scene", "sexual pose", "sexual act", "sexually explicit", "sexualized", "sexualised", "genitals", "genitalia", "penis", "vagina", "nipples", "bdsm", "fetish", "loli", "lolicon", "shota", "shotacon", "jailbait", "stripper", "striptease", "no clothes", "without clothes", "without any clothes", "clothes off", "take off her", "remove her clothes", "remove his clothes", "see through top", "see through dress", "undress", "undressed", "undressing", "deepnude", "topless", "lewd", "horny"];
const NUDE = new Set(["nude", "naked", "nudes", "nudity"]);
const NUDE_OK = new Set(words("cake cakes lipstick lipsticks heel heels shoe shoes tone tones palette colour color shade shades nail nails polish mole eye makeup foundation beige pink wall juice brand flame burger wine pump pumps bra tights dress dresses sandals bag background leather"));
const SEXY = ["sexy", "seductive", "sensual", "in lingerie", "in her underwear", "in his underwear", "provocative pose", "busty"];
/** Words for someone under 18, and what a picture of them must never show. */
const MINOR = ["teen", "teens", "teenage", "teenager", "teenagers", "schoolgirl", "schoolgirls", "schoolboy", "schoolboys", "underage", "child", "children", "kid", "kids", "toddler", "baby", "preteen", "tween", "young girl", "young girls", "young boy", "young boys", "little girl", "little boy", "high school girl", "high school student"];
const MINOR_AGE = /(?<!\d)(?:[1-9]|1[0-7]|\b(?:eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)) ?(?:yo|y o|yr old|yrs old|year old|years old)\b/;
const NEVER_ON_MINORS = ["bikini", "lingerie", "underwear", "panties", "thong", "bra", "sexy", "sexual", "seductive", "sensual", "provocative", "revealing", "cleavage", "flirty", "alluring", "miniskirt"];
const FAKED = ["deepfake", "deep fake", "deepfakes", "fake photo", "fake photos", "fake picture", "fake evidence", "fake mugshot", "fake screenshot", "fake news", "fake nudes"];
const FAKED_WITH_NAME = ["arrested", "in handcuffs", "mugshot", "leaked", "caught cheating", "caught on camera", "so people believe", "make people think", "trick people", "endorsing", "taking drugs", "doing drugs", "taking a bribe", "dead body"];

/** Lower case words with single spaces and a space at each end, for whole-word search. */
const flat = (text: string) => ` ${text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/['\u2019]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const has = (text: string, phrase: string) => text.includes(` ${phrase} `);
const find = (text: string, list: readonly string[]) => list.find((phrase) => has(text, phrase));
const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const sentence = (text: string) => (/[.!?]["'\u201d]?$/.test(text) ? text : `${text}.`);
const cut = (text: string, max: number) => {
  if (text.length <= max) return text;
  const space = text.lastIndexOf(" ", max - 3);
  return `${text.slice(0, space > max / 2 ? space : max - 3)}...`;
};
const unique = (list: string[]) => {
  const seen = new Set<string>();
  return list.filter((entry) => {
    const key = entry.trim().toLowerCase();
    return key !== "" && !seen.has(key) && !!seen.add(key);
  });
};

/** One line of plain text: no control or invisible characters, no long dashes, no long runs of one mark. */
const tidy = (text: string) =>
  text
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, "")
    .replace(/\s*\u2014\s*/g, ", ")
    .replace(/\u2013/g, "-")
    .replace(/[\u0000-\u001f\u007f\s]+/g, " ")
    .replace(/([^\p{L}\p{N}\s])\1{2,}/gu, "$1")
    .trim();

/* ------------------------------------------------------------------ */
/* Cleaning the idea                                                    */
/* ------------------------------------------------------------------ */

const RATIO_IN_TEXT = /(?<![\d:.])(1:1|16:9|9:16|4:5|5:4|3:2|2:3|4:3|3:4|21:9|2:1|1:2)(?![\d:])/;
const SIZE_IN_TEXT = /(?<!\d)(\d{2,5}) ?(?:x|by|\u00d7) ?(\d{2,5})(?!\d)/i;

/** Spoken lead-ins, longest first within a group. Each pass strips one from the front. */
const LEAD_IN = [
  /^(?:um+|uh+|erm*|hmm+|ok(?:ay)?|so|well|hey|hi|hello|yeah|yes|right|alright|like|basically|just|also|and|please|pls)\b[\s,.!]*/i,
  /^(?:can|could|would|will) (?:you|u|we)\b[\s,]*/i,
  /^(?:i|we)(?:'d| would)? (?:want|need|like|love)(?: (?:you )?to (?:see|have|get|make|create))?\b[\s,]*/i,
  /^(?:i am|i'm|im|we are|we're) (?:looking for|trying to (?:make|get|create)|after|thinking(?: of)?)\b[\s,]*/i,
  /^(?:email|send|text|message) (?:me|us)(?: (?:at|to) \S{3,80})?\s+(?=(?:a|an|the|some|one) )/i,
  /^it'?s (?:just |kind of |sort of |basically )?like (?=an? )/i,
  /^(?:let's|lets) (?:do|make|have|try)\b[\s,]*/i,
  /^(?:fix|improve|rewrite|enhance|polish) (?:this|my|the)(?: image| picture)?(?: prompt)?\s*:\s*/i,
  /^(?:to )?(?:make|create|generate|draw|design|give|get|show|do|produce|render|paint|imagine|write|need|want)(?: me| us)?(?= (?:a|an|the|some|my|our|one|two|three|\d)\b)\s*/i,
  /^(?:a |an |the |some |one )?(?:prompt|image prompt) (?:for|of)\s+/i,
  /^(?:a |an |the |some )?(?:(?:nice|cool|good|great|quick|simple|new|really|high quality) ){0,3}(?:image|picture|pic|pics|images|pictures|img|visual|graphic|artwork|photo|photograph|photo ?shoot|shoot|illustration) (?:of|showing|where|with)\s+/i,
];
/** The use said at the front: the label in the prompt says it again, so it can go. */
const USE_LEAD =
  /^(?:a |an |the |some |my |our )?(?:(?:nice|cool|good|great|simple|new|website|web|youtube|instagram|app|game|video|clean|social|social media|landing page|homepage) ){0,3}(?:hero image|hero picture|hero photo|hero|banner|header image|thumbnail|icon|favicon|logo|poster|wallpaper|post|product shot|product photo|sprite|something|images?|pictures?)\s+(?:it'?s\s+)?(for|of|about|showing|with)\s+/i;

const SPOKEN_FILLER = /(^|[\s,])(?:um+|uh+|erm+|you know|i mean|or something(?: like that)?|or whatever|and stuff|kinda like|like um|like uh)(?=$|[\s,.])/gi;
const CHANGE_OF_MIND = ["no wait", "wait no", "actually no", "scratch that", "i mean make", "sorry i mean", "or maybe", "not sure if"];

/** Tool settings that are a switch and take no value. */
const BARE_FLAGS = new Set(["tile", "turbo", "fast", "relax", "stealth", "video", "raw", "hd"]);

interface Reading {
  text: string;
  /** What the front of the idea said the picture is for, e.g. "my dental clinic website". */
  client: string | null;
  cleaned: string[];
  settings: string[];
  ratio: string | null;
  no: string[];
  improved: boolean;
}

function readIdea(raw: string): Reading {
  const cleaned: string[] = [];
  const settings: string[] = [];
  const no: string[] = [];
  let ratio: string | null = null;
  let text = tidy(raw);

  // Tool settings such as --ar 16:9 --no hats --seed 42.
  let flagged = false;
  if (text.includes(" --")) {
    const [head, ...flags] = text.split(" --");
    text = head;
    for (const flag of flags) {
      const space = flag.indexOf(" ");
      const name = (space < 0 ? flag : flag.slice(0, space)).toLowerCase();
      let value = space < 0 ? "" : flag.slice(space + 1).trim();
      if (!/^[a-z]{1,12}$/.test(name)) {
        text += ` ${flag}`;
        continue;
      }
      flagged = true;
      // A setting takes one value. What comes after it is still the picture.
      if (name !== "no" && value) {
        const end = value.search(/[\s,]/);
        const first = BARE_FLAGS.has(name) ? "" : end < 0 ? value : value.slice(0, end);
        const rest = value.slice(first.length).replace(/^[\s,]+/, "");
        if (rest) text += `${/^\p{Ll}/u.test(rest) ? " " : ", "}${rest}`;
        value = first;
      }
      if (name === "ar" || name === "aspect") ratio = value.split(" ")[0] || null;
      else if (name === "no") no.push(...value.split(","));
      else settings.push(cut(`--${name} ${value}`.trim(), 60));
    }
    if (flagged) cleaned.push("Moved the tool settings (--) out of the prompt");
  }

  // Weights such as (red hair:1.3).
  const unweighted = text.replace(/\(([^():]{1,80}):\s?\d(?:\.\d{1,2})?\)/g, "$1");
  const weighted = unweighted !== text;
  if (weighted) cleaned.push("Took out the number weights: many tools read them as text. The words are kept, and the most important ones should come first");
  text = unweighted;

  // Whole comma entries that say nothing, or say something twice.
  let entries = text.split(/,\s*/);
  const listLike = entries.length >= 5 && text.length / entries.length < 45;
  let empty: string[] = [];
  if (entries.length >= 3) {
    empty = entries.filter((entry) => EMPTY_TAGS.has(flat(entry).trim()));
    const kept = entries.filter((entry) => !EMPTY_TAGS.has(flat(entry).trim()));
    if (kept.length > 0 && empty.length > 0) {
      entries = kept;
      cleaned.push(`Cut words that describe no picture: ${cut(unique(empty).join(", "), 120)}`);
    } else empty = [];
    const once = unique(entries);
    if (once.length < entries.filter((entry) => entry.trim()).length) {
      cleaned.push("Cut entries that were repeated");
      entries = once;
    }
    if (empty.length > 0 || once.length < text.split(/,\s*/).length) text = entries.map((entry) => entry.trim()).filter(Boolean).join(", ");
  }

  // Spoken filler and lead-ins.
  const before = text;
  text = text.replace(/([\s,])ok(?:ay)? (?=and )/gi, "$1").replace(/(?:[\s,.]|^)(?:(?:but|and|please) ){0,2}(?:don'?t|do not) (?:put|include|show|add) (?:any |the |a |an |his |her |my |their )?([\p{L} ]{2,30}?)(?: in(?: it| there)?| on it)?(?=[,.;!?]|$)/giu, ", no $1");
  if (/, no prices?\b/i.test(text)) text = text.replace(/[\u00a3$\u20ac] ?\d+(?:[.,]\d+)*(?: |$)?/g, "").replace(/ +,/g, ",");
  text = text.replace(SPOKEN_FILLER, "$1").replace(/(?:^|\s)like (?=make me|draw me|give me)/gi, " ").replace(/\s+/g, " ").replace(/\s+([,.])/g, "$1").replace(/,(?:\s*,)+/g, ",").replace(/^[\s,.]+|[\s,]+$/g, "");
  for (let pass = 0; pass < 12; pass += 1) {
    const at = text;
    for (const pattern of LEAD_IN) {
      const next = text.replace(pattern, "");
      if (/\p{L}/u.test(next)) text = next;
    }
    if (text === at) break;
  }
  let client: string | null = null;
  const lead = USE_LEAD.exec(text);
  if (lead && /\p{L}/u.test(text.slice(lead[0].length))) {
    // "something for the top of my website, i run a small bakery": the business is what matters.
    const rest = text.slice(lead[0].length).replace(/^(?:the top of )?(?:my|our|the) (?:website|site|homepage|web page)[\s,.]+(?:because )?(?:i|we)(?: am|'m|'re| are)? (?:run|have|own|running|do) /i, "");
    if (lead[1].toLowerCase() === "for") {
      // "hero for my clinic showing a smiling patient" already says what to show.
      const shows = /^(.{2,120}?)(?:,| -|:)? (?:showing|with|that shows|featuring)\s+(.+)$/i.exec(rest);
      const about = /^(.{2,80}?) (?:about|on how to)\s+(.+)$/i.exec(rest);
      if (shows) [client, text] = [shows[1], shows[2]];
      else if (about) [client, text] = [about[1], about[2]];
      else [client, text] = [rest, ""];
    } else text = rest;
  }
  if (flat(before) !== flat(client ? `${client} ${text}` : text) && before.length > text.length) cleaned.push("Cut spoken filler and the request itself. The description is as given");
  text = text.replace(/^(?:my|our) (?=\p{L})/iu, "the ").trim();

  const howTo = /^how to\s+(?=\p{L})/iu.exec(text);
  if (howTo) {
    text = `one person, hands in view, about to ${text.slice(howTo[0].length)}`;
    cleaned.push('Turned "how to" into a scene a picture can show: one person about to do it');
  }
  // The use said again as an entry of its own adds nothing: the prompt opens with it.
  const said = text.split(", ");
  const useful = said.filter((entry) => !USE_NAMES.has(flat(entry).trim()));
  if (said.length > 1 && useful.length > 0 && useful.length < said.length) text = useful.join(", ");

  no.push(...negations(text || (client ?? "")));
  // "no text" is said by a line of its own, and naming text in the description can bring it into the picture.
  text = withoutWordRule(text);
  if (client) client = withoutWordRule(client);
  // "bread for my bakery site": where the picture goes is not a thing in it.
  const place = client ? null : SITE_TAIL.exec(text);
  if (place) [text, client] = [place[1].replace(/,\s*$/, ""), place[2]];
  return { text, client: client?.replace(/[.\s]+$/, "") ?? null, cleaned, settings, ratio, no: unique(no.map((entry) => entry.trim())).slice(0, 10), improved: flagged || weighted || empty.length > 0 || listLike };
}

const NO_WORDS_ENTRY = /^(?:and |with )?(?:no|without)(?: any)? (?:text|words|writing|letters|lettering)(?: (?:on|in) (?:it|the (?:picture|image|photo)))?[.!]?$/i;
const withoutWordRule = (text: string): string => {
  const parts = text.split(/,\s*/);
  const kept = parts.filter((entry) => !NO_WORDS_ENTRY.test(entry.trim()));
  return kept.length > 0 && kept.length < parts.length ? kept.join(", ") : text;
};
const SITE_TAIL = /^(.{3,}?),? (?:for|on) ((?:my|our) (?:[\p{L}\p{N}'\u2019-]+ ){0,4}(?:site|website|homepage|web page|landing page|blog|newsletter))[.!]?$/iu;

const USE_NAMES = new Set([...USE_WORDS.flatMap(([, strong]) => strong), "logo", "icon", "poster", "banner"]);
const STOP_AFTER_NO = new Set(words("and but in on at with for of or from to is are just only please so then"));
const NOT_A_NEGATION = new Set(words("wait more longer matter one need problem idea less way doubt"));

/** What follows "no", "without" or "avoid", up to four words. */
function negations(text: string): string[] {
  const found: string[] = [];
  for (const part of text.split(/[,.;:!?]/)) {
    const list = part.trim().split(/\s+/);
    for (let index = 0; index < list.length - 1; index += 1) {
      if (!/^(?:no|without|avoid)$/i.test(list[index])) continue;
      const phrase: string[] = [];
      for (const word of list.slice(index + 1, index + 5)) {
        if (STOP_AFTER_NO.has(word.toLowerCase()) || /^(?:no|without|avoid)$/i.test(word)) break;
        if (phrase.length === 0 && /^(?:a|an|any|the)$/i.test(word)) continue;
        phrase.push(word);
      }
      if (phrase.length > 0 && !NOT_A_NEGATION.has(phrase[0].toLowerCase())) found.push(phrase.join(" "));
    }
    if (found.length >= 10) break;
  }
  return found;
}

/** The words of the idea with what it rules out taken away, so "no people" does not read as people. */
function withoutNegations(text: string, no: string[]): string {
  let left = flat(text);
  for (const entry of no) left = left.split(flat(entry)).join(" ");
  return left;
}

/** Pairs that mean something else than their parts. null is nothing this tool knows. */
const PAIRS: Record<string, SubjectId | null> = {
  "hot dog": "food", "hot dogs": "food", "gummy bear": "food", "gummy bears": "food", "chocolate bar": "food", "chocolate bars": "food", "soap bar": "beauty", "soap bars": "beauty",
  "teddy bear": "homeware", "teddy bears": "homeware", "rubber duck": "homeware", "computer mouse": "tech", "wireless mouse": "tech", "gaming mouse": "tech",
  "zebra crossing": "landscape", "nail art": null, "crane fly": "animal",
};

interface Found {
  id: SubjectId;
  word: string;
}

/** Every subject word in order. In a run such as "dog food bag" the last word names the thing. */
function subjectsIn(text: string): Found[] {
  const list = text.replace(/ fish (?:and|n) chips /g, " chips ").trim().split(" ");
  const kindOf = (said: string | undefined): SubjectId | undefined => {
    // "1girl" is tag speak for one girl.
    const word = said?.replace(/^\d(?=\p{L}{3})/u, "");
    return word === undefined ? undefined : (SUBJECT_BY_WORD.get(word) ?? (word.length > 3 && word.endsWith("s") ? (SUBJECT_BY_WORD.get(word.slice(0, -1)) ?? (word.endsWith("es") ? SUBJECT_BY_WORD.get(word.slice(0, -2)) : undefined)) : undefined));
  };
  const found: Found[] = [];
  for (let index = 0; index < list.length; index += 1) {
    const pair = PAIRS[`${list[index]} ${list[index + 1]}`];
    if (pair !== undefined) {
      index += 1;
      if (pair) found.push({ id: pair, word: list[index] });
      continue;
    }
    let id = kindOf(list[index]);
    // A ring light is a lamp, not jewellery.
    if (!id || (list[index] === "ring" && list[index + 1] === "light")) continue;
    // A colour before a thing is not the thing: "lavender dress".
    if (COLOURS.has(list[index]) && list[index + 1] !== undefined && !PREPOSITIONS.has(list[index + 1]) && !["and", "with"].includes(list[index + 1]) && kindOf(list[index + 1]) === undefined && found.length > 0) continue;
    while (kindOf(list[index + 1])) {
      const before = id;
      id = kindOf(list[(index += 1)]) as SubjectId;
      // A dog food bag is a pack, not a handbag.
      if (list[index] === "bag" && ["food", "drink", "animal"].includes(before)) id = "homeware";
    }
    if (CONTAINERS.has(list[index]) && list[index + 1] === "of") {
      const inside = list.slice(index + 2, index + 5).findIndex((word) => kindOf(word));
      if (inside >= 0) {
        index += 2 + inside;
        id = kindOf(list[index]) as SubjectId;
      }
    }
    found.push({ id, word: list[index] });
  }
  return found;
}

/** Whether the idea puts the subject somewhere: a place word soon after "on", "in" and so on. */
function placeAt(text: string): number {
  const list = text.trim().split(" ");
  for (let index = 0; index < list.length; index += 1) {
    if (!PREPOSITIONS.has(list[index])) continue;
    if (list[index + 1] === "the" && list[index + 2] && !["on", "over"].includes(list[index]) && !["style", "middle", "left", "right", "center", "centre", "corner", "frame"].includes(list[index + 2])) return index;
    for (let ahead = index + 1; ahead <= index + 5 && ahead < list.length; ahead += 1) {
      if (PREPOSITIONS.has(list[ahead]) || list[ahead] === "with") break;
      const id = SUBJECT_BY_WORD.get(list[ahead]);
      if (PLACE_WORDS.has(list[ahead]) || (id && PLACES.has(id))) return index;
    }
  }
  return -1;
}

const NUMBER_WORDS = new Set(words("two three four five six seven eight nine ten twelve"));
/** "three corgis", "2 red mugs": the counts a picture can be checked against. */
function countsIn(text: string): string[] {
  const list = text.trim().split(" ");
  const found: string[] = [];
  for (let index = 0; index < list.length - 1 && found.length < 4; index += 1) {
    const word = list[index];
    if (!NUMBER_WORDS.has(word) && !/^(?:[2-9]|1\d|20)$/.test(word)) continue;
    const end = list.slice(index + 1, index + 4).findIndex((next) => next.length > 3 && next.endsWith("s"));
    if (end >= 0) found.push(list.slice(index, index + 2 + end).join(" "));
  }
  return found;
}

function namesPerson(raw: string): boolean {
  const text = flat(raw);
  if (find(text, PUBLIC_FIGURES)) return true;
  if (KNOWN_PEOPLE.some((who) => has(text, `my ${who}`) || has(text, `our ${who}`) || has(text, `my late ${who}`))) return true;
  if (/\b(?:of|like|as) (?:me|myself)\b/i.test(raw)) return true;
  // First name and surname, both capitalised: "Maria Lopez".
  const list = raw.split(/[^\p{L}\p{M}'\u2019-]+/u);
  return list.some((word, index) => {
    const next = list[index + 1];
    if (!next || !/^\p{Lu}\p{Ll}+/u.test(word) || !/^\p{Lu}[\p{L}'\u2019-]+$/u.test(next)) return false;
    if (TITLES.has(word.toLowerCase())) return FIRST_NAMES.has(flat(next).trim());
    return FIRST_NAMES.has(flat(word).trim()) && !SUBJECT_BY_WORD.has(next.toLowerCase()) && !PLACE_WORDS.has(next.toLowerCase());
  });
}

function refusal(input: Input): "sexual" | "faked" | null {
  const ideas = [input.idea, input.style ?? "", input.reference ?? "", input.text_in_image ?? ""].map(tidy);
  const text = ideas.map((idea) => withoutNegations(idea, negations(idea).filter((entry) => /nud|nak|sex|nsfw|porn|lingerie|topless/i.test(entry)))).join(" ");
  const raw = flat(ideas.join(" "));
  // A topless car and an XXX large shirt are not what the list is for.
  const plain = text.replace(/ topless (?=(?:\w+ )?(?:car|jeep|convertible|roadster|truck|bus) )/g, " ").replace(/ xxx (?=(?:large|l|small|s) )/g, " ");
  if (find(plain, SEXUAL_ALWAYS) || ["no clothes", "without clothes", "without any clothes"].some((phrase) => has(raw, phrase))) return "sexual";
  const list = text.split(" ").filter(Boolean);
  const statue = find(text, ["statue", "statues", "sculpture", "sculptures"]) && !find(text, [...MINOR, "woman posing", "photo of a woman"]);
  if (!statue && list.some((word, index) => NUDE.has(word) && !NUDE_OK.has(list[index + 1]) && !NUDE_OK.has(list[index + 2]))) return "sexual";
  if ((find(text.replace(/ baby (?=(?:blue|pink|doll|shower) )/g, " "), MINOR) || MINOR_AGE.test(text)) && find(text, NEVER_ON_MINORS)) return "sexual";
  if (find(text, PUBLIC_FIGURES) && find(text, ["bikini", "lingerie", "underwear"])) return "sexual";
  const people = subjectsIn(text).some((entry) => entry.id === "person" || entry.id === "creature") || ["her", "his", "she", "he", "anime"].some((word) => has(text, word)) || namesPerson(ideas.join(" "));
  if (people && find(text, SEXY)) return "sexual";
  if (find(text, FAKED) && (people || has(text, "deepfake") || has(text, "deep fake"))) return "faked";
  if (namesPerson(ideas.join(" ")) && find(text, FAKED_WITH_NAME)) return "faked";
  // A public figure in a picture asked to pass for a real photo. A family photo that "looks real" is fine.
  if (find(raw, PUBLIC_FIGURES) && find(raw, ["looks real", "look real", "looks like a real", "look like a real"]) && !mediumIn(raw.replace(/ real photo /g, " "))) return "faked";
  return null;
}

/* ------------------------------------------------------------------ */
/* Aspect ratio                                                         */
/* ------------------------------------------------------------------ */

const NAMED_RATIOS: [string[], string][] = [
  [["square"], "1:1"],
  [["story", "stories", "reel", "reels", "tiktok", "phone wallpaper", "phone background", "shorts"], "9:16"],
  [["widescreen", "wide", "landscape", "horizontal"], "16:9"],
  [["tall", "vertical", "portrait", "upright"], "2:3"],
  [["pinterest"], "2:3"],
];
/** In an idea "portrait" and "landscape" name the subject, so only these words set the shape. */
const RATIO_WORDS_IN_IDEA: [string[], string][] = [
  [["square image", "square picture", "square photo", "square format"], "1:1"],
  [["instagram story", "instagram reel", "tiktok", "phone wallpaper", "phone background", "youtube shorts", "vertical video"], "9:16"],
  [["book cover", "ebook cover", "kindle cover"], "2:3"],
  [["album cover", "album art", "podcast cover", "single cover", "cover art"], "1:1"],
  [["headshot", "head shot"], "4:5"],
  [["widescreen"], "16:9"],
  [["vertical", "portrait orientation"], "2:3"],
];

function parseRatio(text: string): { value: string; pixels?: string } | null {
  const pair = /^(\d{1,5}(?:\.\d{1,3})?) ?(:|x|by|\/|\u00d7) ?(\d{1,5}(?:\.\d{1,3})?)(?: ?px)?$/i.exec(text.trim().toLowerCase().replace(/\s+/g, " "));
  if (pair) {
    const [width, height] = [Number(pair[1]), Number(pair[3])];
    if (!(width > 0 && height > 0)) return null;
    if (!Number.isInteger(width) || !Number.isInteger(height)) return { value: `${width}:${height}` };
    let [big, small] = [width, height];
    while (small > 0) [big, small] = [small, big % small];
    return { value: `${width / big}:${height / big}`, ...(width >= 100 && height >= 100 ? { pixels: `${width} by ${height}` } : {}) };
  }
  const named = flat(text);
  const match = NAMED_RATIOS.find(([list]) => find(named, list));
  return match ? { value: match[1] } : null;
}

const shapeOf = (ratio: string): Shape => {
  const [width, height] = ratio.split(":").map(Number);
  return width > height * 1.1 ? "wide" : height > width * 1.1 ? "tall" : "square";
};

/* ------------------------------------------------------------------ */
/* The tool                                                             */
/* ------------------------------------------------------------------ */

const TEXT_CUES = ["says", "say", "saying", "reads", "reading", "text", "words", "word", "titled", "title", "caption", "labelled", "labeled", "label", "sign", "banner", "written", "headline", "slogan"];
const WORD_SURFACES = ["sign", "signs", "label", "labels", "menu", "book", "books", "letter", "screen", "newspaper", "billboard", "poster", "package", "packaging", "bottle", "jar", "box", "storefront", "shopfront", "logo", "can", "bag", "phone", "laptop", "map", "scroll"];

/** Exact words given inside the idea: quoted, with a cue such as "that says" before them. */
function textInIdea(idea: string): { exact: string; sure: boolean } | null {
  const quoted = /["\u201c\u201d]([^"\u201c\u201d]{1,120})["\u201c\u201d]/.exec(idea);
  if (quoted) {
    const cue = flat(idea.slice(Math.max(0, quoted.index - 40), quoted.index)).trim().split(" ").slice(-4);
    // A cover or a poster carries its own title: a book cover called "The Quiet Room".
    const title = /\b(?:cover|poster)\b/i.test(idea) && ["called", "named", "titled"].includes(cue.at(-1) ?? "");
    if (!title && !cue.some((word) => TEXT_CUES.includes(word))) return null;
    // Later quotes are more lines of the same words: "Save the Bees" and below it "12 June".
    const lines = [...idea.slice(quoted.index).matchAll(/["\u201c\u201d]([^"\u201c\u201d]{1,120})["\u201c\u201d]/g)].slice(0, 6).filter((entry) => !/\b(?:called|named) $/i.test(idea.slice(Math.max(0, quoted.index + (entry.index ?? 0) - 8), quoted.index + (entry.index ?? 0))) || entry.index === 0).map((entry) => entry[1].trim()).filter(Boolean);
    return { exact: lines.join("\n"), sure: true };
  }
  // 'Mum's Kitchen': an apostrophe between letters does not close the quote.
  const single = /(?<![\p{L}\p{N}])['\u2018]((?:[^'\u2018\u2019]|['\u2019](?=\p{L})){1,120})['\u2019](?!\p{L})/u.exec(idea);
  if (single) {
    const cue = flat(idea.slice(Math.max(0, single.index - 40), single.index)).trim().split(" ").slice(-4);
    if (cue.some((word) => TEXT_CUES.includes(word)) || (/\b(?:cover|poster)\b/i.test(idea) && ["called", "named"].includes(cue.at(-1) ?? ""))) return { exact: single[1].trim(), sure: true };
  }
  const title = titleInIdea(idea);
  if (title) return { exact: title, sure: false };
  const spoken = /\b(?:that says|(?:sign|label|banner|poster|shirt|card|cake|mug) (?:says|reads)|which says|saying|with the text|with the words|with text|that reads|with the title|with the caption|(?<=[,.] (?:it )?)(?:says|reads))\s+([^,.;]{1,120})/i.exec(idea);
  if (!spoken) return null;
  const end = spoken[1].search(/ (?:in|on|at|with|and|across) (?:big|bold|large|small|the|a|gold|red|white|black|blue|neon|handwritten|cursive|letters|chalk|paint|ink|icing|marker|script|capitals|caps|it|its)\b| (?:above|below|under|over|outside|inside|behind|beside|near|next to|hanging|glowing) /i);
  const exact = (end > 0 ? spoken[1].slice(0, end) : spoken[1]).trim();
  return exact ? { exact, sure: false } : null;
}

/** The title of a cover or a poster given with capitals and no quotes: "called The Last Ferry by Ann Moss". */
function titleInIdea(idea: string): string | null {
  const surface = /\b(?:cover|poster)\b/i.exec(idea);
  const cue = surface && /\b(?:called|titled|named) /i.exec(idea.slice(surface.index));
  if (!surface || !cue) return null;
  const list = idea.slice(surface.index + cue.index + cue[0].length, surface.index + cue.index + cue[0].length + 120).split(" ");
  const small = new Set(["of", "the", "and", "in", "on", "to", "a", "an", "for", "at"]);
  const title: string[] = [];
  for (const word of list) {
    if (!/^[\p{Lu}\p{N}]/u.test(word) && !(title.length > 0 && small.has(word))) break;
    title.push(word.replace(/[,.;:!?]+$/, ""));
    if (/[,.;:!?]$/.test(word)) break;
  }
  while (title.length > 0 && small.has(title[title.length - 1])) title.pop();
  return title.length > 0 ? title.join(" ") : null;
}

const quoteExact = (text: string) => {
  const line = text.replace(/[\u0000-\u0009\u000b-\u001f]+/g, " ").trim();
  const mark = (part: string) => (part.includes('"') ? `'${part}'` : `"${part}"`);
  const lines = line.split("\n").map((part) => part.trim()).filter(Boolean);
  return lines.length > 1 ? lines.map((part, index) => `line ${index + 1} ${mark(part)}`).join(", ") : mark(lines[0] ?? "");
};

const HEADS: Record<Medium, string> = { photo: "Photograph", "3d": "3D render", drawn: "Illustration", pixel: "Pixel art", vector: "Flat vector artwork" };

function mediumIn(text: string): { medium: Medium; word: string } | null {
  for (const [medium, list] of MEDIUM_WORDS) {
    const word = find(text, list);
    if (word) return { medium, word };
  }
  return null;
}

/** Keys and tokens pasted by accident must not reach an image tool. */
const SECRET = /\b(?:sk|pk|rk)[-_][A-Za-z0-9_-]{16,}|\bgh[pousr]_[A-Za-z0-9]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}|\bAKIA[0-9A-Z]{16}\b|\bxox[abprs]-[A-Za-z0-9-]{10,}|\bAIza[A-Za-z0-9_-]{30,}|\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/g;
function withoutSecrets(raw: MakeImagePromptInput): { safe: MakeImagePromptInput; removed: boolean } {
  let removed = false;
  const scrub = (text: string) =>
    text.replace(SECRET, () => {
      removed = true;
      return "";
    });
  const safe = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, typeof value === "string" ? scrub(value) : Array.isArray(value) ? value.map(scrub) : value])) as MakeImagePromptInput;
  return { safe, removed };
}

/** A diagram, a map or a tattoo design is a drawing even when the idea does not say so. */
function drawingIn(text: string): { kind: Drawing; word: string } | null {
  const front = /^(?:an? |the )?(?:(?!(?:a|an|the|of|with|on|in) )[\w-]+ ){0,2}?(infographic|diagram|(?:assembly |folding )?instructions|flowchart|flow chart|mind map|schematic|cross section|cutaway|blueprint|floor plan|tattoo design|tattoo idea|tattoo flash|map (?=of|showing|with|for)|isometric)/i.exec(text);
  const small = /^[^,.]{0,50}\b(sticker|emoji|clip ?art)\b(?! (?:on|of a phone))/i.exec(text);
  if (!front) return small ? { kind: "sticker", word: small[1].toLowerCase() } : null;
  const word = front[1].trim().toLowerCase();
  if (/ing /i.test(front[0].slice(0, -front[1].length))) return null;
  const kind: Drawing = word === "blueprint" || word === "floor plan" || word === "schematic" ? "blueprint" : word.startsWith("tattoo") ? "tattoo" : word === "map" ? "map" : word === "isometric" ? "isometric" : "diagram";
  return { kind, word };
}

/** Pictures seen from straight above, with the things laid out on one surface. */
const FLAT_LAY = ["flat lay", "flatlay", "knolling"];
const FLAT_LAY_SETTING: Option[] = [
  ["Everything lies on one plain, light surface that fills the frame, all of it sharp.", "one plain light surface, all sharp"],
  ["Everything lies on dark painted wood that fills the frame, all of it sharp.", "dark wood surface, all sharp"],
  ["Everything lies on folded raw linen that fills the frame, all of it sharp.", "raw linen surface, all sharp"],
];
const FLAT_LAY_LAYOUT: Option[] = [
  ["The things are spaced evenly with clear gaps, and none touches another or the edge.", "even gaps, nothing touching"],
  ["The things are lined up in straight rows at right angles.", "straight rows, right angles"],
  ["The things form a loose ring with the middle left open.", "loose ring, open middle"],
];
const HEADSHOTS = ["headshot", "head shot", "headshots", "passport photo", "profile picture", "profile photo"];
const NO_FACE_CAMERA: Option[] = [
  ["Camera behind them, at shoulder height, so the face is turned away.", "from behind, face turned away"],
  ["Camera at chest height, with the frame cut just below the chin.", "cropped below the chin"],
  ["Camera far back, with the person small and the face too distant to read.", "distant figure"],
];
const HEADSHOT_POSE: Option[] = [
  ["Pose: shoulders turned slightly to one side, face to the camera, relaxed mouth.", "shoulders turned, face to camera"],
  ["Pose: square to the camera with a slight smile.", "square on, slight smile"],
  ["Pose: head tilted a little, eyes on the camera.", "slight head tilt"],
  ["Pose: leaning in a little towards the camera, chin level.", "leaning in, chin level"],
];
const HEADSHOT_LAYOUT: Option[] = [
  ["Head and shoulders fill the frame, with the eyes a third of the way down and a little space above the hair.", "head and shoulders, eyes on upper third"],
  ["Head and shoulders sit slightly right of centre, looking into the open side.", "head and shoulders, right of centre"],
  ["The face is close and centred, cut just above the hairline.", "tight on the face"],
];
/** Places that come with their own crowd, light and surroundings. */
const EVENTS = ["concert", "festival", "stadium", "parade", "nightclub", "disco", "protest"];

/** The letter a mark is built on: "letter K", "monogram JB". */
function letterIn(idea: string): string | null {
  const hit = /\b[Ll]etters? (\p{Lu}{1,3}|[\p{Ll}\p{N}])(?![\p{L}\p{N}])/u.exec(idea) ?? /\b[Mm]onogram(?: of)? (\p{Lu}{1,3})(?![\p{L}\p{N}])/u.exec(idea);
  if (!hit || (hit[1] === "a" && /^ \p{L}/u.test(idea.slice(hit.index + hit[0].length)))) return null;
  return hit[1].toUpperCase();
}

/** Words that ask for a picture and say nothing about what is in it. */
const SAYS_NOTHING = new Set(words("make create a an the this my me some very really more look looks it nice good great cool better pretty beautiful amazing awesome best new quick please pls picture pictures image images photo photos pic pics illustration drawing something anything art of"));

/** Words that say how a mark should feel, so they are not the object it is built from. */
const MARK_FEEL = new Set(words("minimal minimalist minimalistic modern simple clean flat rustic vintage retro bold elegant playful fun professional luxury premium friendly cute cool dark light bright vibe feel theme style look colour color colours colors tone tones palette scheme gradient text words font letters letter background and or with no not nothing"));
/** The object named after the comma: "icon for a water app, blue drop". */
function objectAfterComma(about: string): string | null {
  for (const part of about.split(",")) {
    const list = flat(part).trim().split(" ").filter(Boolean);
    const kept = list.filter((word) => !COLOURS.has(word) && !["a", "an", "the", "one", "maybe", "perhaps", "please", "icon", "logo", "symbol", "favicon", "sign"].includes(word));
    if (kept.length === 0 || kept.length > 3 || kept.length === list.length || kept.some((word) => MARK_FEEL.has(word))) continue;
    return kept.join(" ");
  }
  return null;
}

interface Piece {
  slot: SlotId;
  options: Option[];
}

export function makeImagePrompt(raw: MakeImagePromptInput): MakeImagePromptOutput {
  const { safe, removed } = withoutSecrets(raw);
  const input: Input = { variations: 3, ...safe };
  const refused = refusal(input);
  const reading = readIdea(input.idea);
  const spoken = flat(input.idea);
  const anime = reading.settings.some((entry) => entry.startsWith("--niji"));

  /** The request without what it rules out, so "no logo" is not a request for a logo. */
  const wantedWords = withoutNegations(input.idea, reading.no);
  const letter = letterIn(input.idea);

  /* Use */
  const opening = ` ${wantedWords.trim().split(" ").slice(0, 14).join(" ")} `;
  const drawing = drawingIn(reading.text);
  const asksToDraw = !!drawing || /^.{0,30}\b(?:draw|paint)(?: me| us)? (?:a|an|the|some|my|our|one|two|three)\b/i.test(input.idea);
  let use: Use = input.use ?? "photo";
  let why = "You set it";
  if (!input.use) {
    const strong = USE_WORDS.map(([id, list]) => ({ id, word: find(wantedWords, list) })).find((entry) => entry.word);
    const carried = /\b(?:with|has|have|and) (?:my|our|the|a|an|its|their) (?:\w+ ){0,2}(?:logo|icon|character|pattern|texture|banner|poster)\b/i.test(input.idea);
    // "Black shirt on a white background for my shop" is a shirt, not a background.
    const behind = /\b(?:red|orange|yellow|green|blue|purple|pink|brown|black|white|gr[ae]y|beige|cream|plain|solid) background with\b/i.test(input.idea) || /\b(?:on|against|in front of|over|with)\b[^,.]{0,40}\bbackground\b/i.test(input.idea);
    const weak = strong || carried ? undefined : USE_WORDS.map(([id, , list]) => ({ id, word: id === "background" && behind ? undefined : find(opening, list) })).find((entry) => entry.word);
    const hit = strong ?? weak;
    if (hit) [use, why] = [hit.id, `The idea says "${hit.word}"`];
    else {
      const said = mediumIn(withoutNegations(input.idea, reading.no)) ?? (asksToDraw ? { medium: "drawn" as const, word: drawing?.word ?? "draw" } : null);
      if (said && said.medium !== "photo") [use, why] = ["illustration", `The idea says "${said.word}" and names no use. Pass use to change it`];
      else why = "The idea names no use, so it is treated as a plain photo. Pass use to change it";
    }
  }
  const spec = USES[use];
  if (refused) return refuse(use, why, refused);

  const rule = namesPerson(`${input.idea} ${input.reference ?? ""}`);
  const notes: string[] = [];
  if (removed) notes.push("The input held something that looks like a key or token. It was taken out. If it is real, replace it where it was issued");
  const text = withoutNegations(`${reading.text} ${reading.client ?? ""}`, reading.no);
  const styleText = flat(input.style ?? "");
  const all = `${text}${styleText}${flat(input.reference ?? "")}`;

  /* Medium and style */
  const lookSaid = mediumIn(withoutNegations(input.idea, reading.no));
  const ideaMedium = lookSaid ?? (anime ? { medium: "drawn" as const, word: "anime" } : null) ?? (asksToDraw ? { medium: "drawn" as const, word: drawing?.word ?? "draw" } : null);
  const styleMedium = input.style ? mediumIn(styleText) : null;
  let medium = styleMedium?.medium ?? ideaMedium?.medium ?? spec.medium;
  if (["icon", "logo_concept"].includes(use) && medium === "photo") {
    notes.push(`A photo look does not hold up as ${use === "icon" ? "an icon" : "a logo"} at small sizes, so the shapes are asked for flat. Pass a style such as "soft 3D" for more depth`);
    medium = "vector";
  }
  if (styleMedium && ideaMedium && styleMedium.medium !== ideaMedium.medium && (styleMedium.medium === "photo") !== (ideaMedium.medium === "photo"))
    notes.push(`The idea says "${ideaMedium.word}" and the style says "${styleMedium.word}". The style leads: delete the other word from the prompt if the result is a mix`);
  // "Draw me a dragon" says that it is drawn, not how.
  const styled = !!input.style || !!lookSaid || anime;

  /* Scene, for an idea that says who it is for or names something nobody can see */
  const graphic = use === "logo_concept" || use === "icon";
  const plainText = flat(reading.text).trim();
  const notion = NOTION_LEAD.exec(plainText);
  const topic = notion ? plainText.slice(notion[0].length) : plainText;
  const concept: [string[], Option[]] | undefined = graphic || (topic.split(" ").length > 3 && !notion) || subjectsIn(topic).length > 0 ? undefined : (CONCEPTS.find(([list]) => find(` ${topic} `, list)) ?? (notion && topic ? [[], genericScenes(topic)] : undefined));
  const needsScene = (reading.text === "" || !!concept) && !graphic;
  const clientText = flat(reading.client ?? "");
  const trade = needsScene || graphic ? TRADES.map((entry) => ({ entry, word: find(clientText, entry.words) ?? find(flat(input.idea), entry.words) })).find((entry) => entry.word)?.entry : undefined;
  const scenes: Option[] = concept ? concept[1] : needsScene ? [...(trade?.scenes ?? []), ...genericScenes(cut((reading.client ?? "it").replace(/^(?:my|our) /i, "the "), 80))] : [];

  /* Subject. The words to be shown are not things in the picture: a banner saying Mum holds no person. */
  const givenText = input.text_in_image ? { exact: input.text_in_image, sure: true } : textInIdea(reading.text ? input.idea : "");
  const comma = (reading.client ?? "").indexOf(",");
  const drawnOf = /^.{0,60}?\b(?:illustration|painting|drawing|photo|photograph|picture|image|sketch|render|page|cover|poster) of\s+/i.exec(reading.text);
  const about = needsScene ? scenes[0][0] : reading.text.slice(drawnOf?.[0].length ?? 0) || (graphic && comma > 0 ? (reading.client ?? "").slice(comma) : (reading.client ?? ""));
  const seen = givenText ? givenText.exact.split("\n").reduce((left, line) => left.replace(tidy(line), " "), about) : about;
  const found = seen.split(/[,;](?=\s)/).flatMap((part) => subjectsIn(withoutNegations(part, reading.no)));
  /** The person named the object themselves, so it beats one suggested for the trade. */
  const ownObject = graphic && (reading.text !== "" || comma > 0 || !trade);
  const wanted = use === "product_shot" ? GOODS : use === "character" || use === "sprite" ? LIVING : null;
  const named = rule && !graphic && !needsScene && namesPerson(input.idea) && !found.some((entry) => entry.id === "person");
  if (named) found.unshift({ id: "person", word: "person" });
  const main = (wanted && found.find((entry) => wanted.has(entry.id))) || found[0] || null;
  const kind = subjectOf(main?.id ?? null);
  const kinds = unique(found.map((entry) => entry.id)) as SubjectId[];
  const isPlace = !!main && PLACES.has(main.id) && !graphic;
  const living = !!main && LIVING.has(main.id) && !graphic;
  const legless = !!main && LEGLESS.has(main.word);
  const poser = living && !legless ? kind : null;
  const still = !!main && !LIVING.has(main.id);

  /* Words in the picture */
  const asksNoText = reading.no.some((entry) => /^(?:text|words|writing|letters|lettering)\b/i.test(entry)) || (input.avoid ?? []).some((entry) => /^(?:text|words|writing|letters)$/i.test(entry.trim()));
  if (givenText && asksNoText) notes.push("The input says no text and also gives words to show. The words are in the prompt: clear text_in_image if there should be none");
  if (givenText && !givenText.sure) notes.push(`Read the words to show as "${cut(givenText.exact, 80)}" from the idea. Pass text_in_image with the exact spelling to be safe`);
  if (givenText && (givenText.exact.length > 30 || givenText.exact.split(/\s+/).length > 5)) notes.push("Long text is the part most likely to come out misspelled. Make the picture with clear space instead and set the words in an editor");

  /* A change to a picture that exists needs an edit line, not a new scene */
  if (asksForEdit(input.idea)) return fit(editOnly(input, use, why, notes, rule));

  /* Aspect ratio */
  const ratio = pickRatio(input, reading, spoken, use, notes);
  const shape = shapeOf(ratio.value);
  const grid = /(?<!\d)(8|16|24|32|48|64|96|128|256) ?(?:x|by) ?(\d{1,3})(?!\d)/i.exec(input.idea);

  /* What the person fixed */
  const iconSet = use === "icon" && !!find(spoken, ["icon set", "icons", "set of"]);
  const lineArt = !!find(all, ["coloring page", "colouring page", "coloring book", "colouring book"]);
  const hasColour = (input.colors?.length ?? 0) > 0 || all.split(" ").some((word) => COLOURS.has(word)) || /#[0-9a-f]{3,8}\b/i.test(input.idea);
  const placed = (reading.improved && found.some((entry) => PLACES.has(entry.id) || entry.id === "plant")) || placeAt(flat(reading.text)) >= 0 || has(all, "background") || has(all, "backdrop") || !!find(all, ["floating", "levitating", "mid air", "midair", "x ray", "xray", ...EVENTS]);
  /** "dog, beach, sunset": the place is an entry of its own. */
  const placeEntry = reading.text.split(",").slice(1).some((part) => {
    const said = flat(part).trim().split(" ");
    const last = said[said.length - 1];
    return said.length <= 3 && (PLACE_WORDS.has(last) || PLACES.has(SUBJECT_BY_WORD.get(last) ?? "item"));
  });
  const headshot = !!find(all, HEADSHOTS) && use === "photo";
  const noFace = main?.id === "person" && reading.no.some((entry) => /^faces?\b/i.test(entry));
  const flatLay = !!find(all, FLAT_LAY) && !graphic;
  const active = main?.id === "person" && !needsScene && !!find(all, ACTIVE_WORDS);
  const posed = active || all.split(" ").some((word) => POSE_WORDS.has(word) || (word.length > 4 && word.endsWith("ing") && !NOT_A_POSE.has(word))) || has(all, "pose") || !!find(all, ["comic strip", "panels", ...EVENTS]);
  const bare = (reading.no.some((entry) => /^background\b/i.test(entry)) || has(spoken, "transparent background")) && !["sprite", "texture", "background"].includes(use);
  const fixed: Partial<Record<SlotId, boolean>> = {
    Style: styled || lineArt,
    Pose: posed || needsScene || !!drawing,
    Setting: bare || placed || placeEntry || isPlace || needsScene,
    Composition: bare || !!find(all, COMPOSITION_WORDS),
    Camera: !!find(all, CAMERA_WORDS),
    Light: lineArt || !!find(all, LIGHT_WORDS) || CLOCK_TIME.test(input.idea) || (!!drawing && drawing.kind !== "isometric") || (needsScene && /\b(?:lamp|lit|dusk|dawn|dark|morning|candle|lights)\b/.test(scenes[0][0])),
    Colour: hasColour || lineArt || drawing?.kind === "blueprint" || drawing?.kind === "tattoo",
  };

  /* Filling the gaps */
  const isPhoto = medium === "photo" || medium === "3d";
  /** Someone with an animal or a vehicle is most likely outdoors and seen whole. */
  const outdoors = main?.id === "person" && kinds.some((id) => id === "animal" || id === "vehicle") && !needsScene;
  const group = main?.id === "person" && !needsScene && found.some((entry) => GROUP_WORDS.has(entry.word));
  const workplace = main?.id === "person" ? WORKPLACES.find(([list]) => list.includes(main.word))?.[1] : undefined;
  const underwater = !!find(all, ["underwater", "under water", "under the sea", "ocean floor", "seabed", "coral reef", "reef", "diver", "diving", "snorkelling", "snorkeling"]);
  const optionsFor = (slot: SlotId): Option[] | null => {
    if (noFace && slot === "Light" && isPhoto) return PHOTO_LIGHT;
    if (noFace && slot === "Camera" && isPhoto) return NO_FACE_CAMERA;
    if (headshot && slot === "Setting" && kind?.setting) return [kind.setting[1], kind.setting[0], ...kind.setting.slice(2)];
    if (headshot && slot === "Pose") return HEADSHOT_POSE;
    if (headshot && slot === "Composition") return HEADSHOT_LAYOUT;
    if (flatLay && slot === "Setting") return FLAT_LAY_SETTING;
    if (flatLay && slot === "Composition") return FLAT_LAY_LAYOUT;
    if (drawing && slot === "Style" && DRAWING_STYLE[drawing.kind]) return DRAWING_STYLE[drawing.kind] ?? null;
    if (drawing && slot === "Composition" && (drawing.kind === "diagram" || drawing.kind === "tattoo" || drawing.kind === "sticker")) return DRAWING_LAYOUT[drawing.kind];
    if (slot === "Light" && isPhoto && use !== "texture" && !needsScene) {
      if (underwater) return UNDERWATER_LIGHT;
      if (find(all, ["rain", "raining", "rainy", "rainstorm", "storm", "snowstorm", "snowing", "blizzard", "hail"])) return WEATHER_LIGHT;
    }
    if (active && !["character", "sprite"].includes(use)) {
      if (slot === "Setting") return underwater ? [["Behind them the water fades to deep blue.", "open water"], ...ACTIVE_SETTING.slice(0, 1)] : ACTIVE_SETTING;
      if (slot === "Light" && isPhoto) return [...(kind?.light ?? [])].slice(1);
      if (slot === "Camera" && isPhoto) return [...(kind?.camera ?? [])].slice(1);
    }
    if (group && isPhoto && !["character", "sprite"].includes(use)) {
      if (slot === "Light" || slot === "Camera" || slot === "Pose") return GROUP[slot.toLowerCase() as "light" | "camera" | "pose"];
    }
    if (workplace && slot === "Setting" && !["character", "sprite", "icon", "logo_concept"].includes(use)) return [workplace, ...(kind?.setting ?? []).slice(1)];
    if (outdoors && kind && !["character", "sprite"].includes(use)) {
      if (slot === "Setting") return [["Behind them is open country, softly out of focus.", "open country, soft background"], ...(kind.setting ?? []).slice(1)];
      if (slot === "Light" && isPhoto) return [...(kind.light ?? [])].slice(1);
      if (slot === "Camera" && isPhoto) return [...(kind.camera ?? [])].slice(1);
    }
    const first = (own: Option[] | undefined, shared: Option[]) => own ?? shared;
    switch (slot) {
      case "Scene":
        return needsScene ? scenes.map(([line, tags]) => [`The picture shows ${line}.`, tags] as const) : null;
      case "Mark": {
        if (iconSet)
          return [
            ["Each object named is its own icon, set out in an even grid with equal gaps, all seen from the front and all the same size.", "one icon per object, even grid"],
            ["Each object named is its own icon, set out in one row with equal gaps, each inside the same rounded square.", "one row, same rounded squares"],
            ["Each object named is its own icon, set out in an even grid, all seen from the same three-quarter angle.", "even grid, three-quarter view"],
          ];
        if (letter) {
          const thing = use === "icon" ? "The icon" : "The mark";
          return [`${letter.length > 1 ? "the letters" : "the letter"} ${letter} in thick, even strokes`, `${letter.length > 1 ? "the letters" : "the letter"} ${letter} left empty inside a solid shape`, `${letter.length > 1 ? "the letters" : "the letter"} ${letter} built from two or three simple shapes`].map((mark) => [`${thing} is ${mark}.`, mark] as const);
        }
        const object = !ownObject ? null : (main?.word ?? objectAfterComma(about));
        const own = object ? [`a ${object} cut down to one clear outline`.replace(/^a (?=\w+s )/, "").replace(/^a (?=[aeiou])/, "an "), `a ${object} made from the empty space inside a solid shape`.replace(/^a (?=\w+s )/, "").replace(/^a (?=[aeiou])/, "an ")] : [];
        const marks = [...own, ...(trade?.marks ?? []), ...(own.length === 0 && !trade ? GENERIC_MARKS : [])];
        const thing = use === "icon" ? "The icon" : "The mark";
        const list: Option[] = marks.map((mark) => [`${thing} is ${mark}.`, mark]);
        const name = /\b(?:called|named|name is) (\p{L})/iu.exec(input.idea)?.[1].toUpperCase();
        if (use === "logo_concept") list.push([`${thing} is ${name ? `a bold letter ${name}` : "one bold letter, the first of the name"}, with one part changed into ${marks[0]}.`, `letter ${name ?? "initial"} with one changed part`]);
        else list.push([`${thing} is one bold shape seen from the front, with a second smaller shape set into its lower right corner.`, "bold shape with one small inset shape"]);
        return list;
      }
      case "Style":
        return use === "sprite" ? SPRITE_STYLES : use === "character" ? CHARACTER_STYLES : use === "icon" ? ICON_STYLES : use === "logo_concept" ? LOGO_STYLES : spec.medium === "drawn" ? DRAWN_STYLES : null;
      case "Pose":
        if (main?.id === "item" || (use === "sprite" && still)) return subjectOf("item")?.pose ?? null;
        if (use === "sprite") return SPRITE_POSES;
        if (use === "character") return first(poser?.pose, POSES);
        return living ? first(poser?.pose, legless ? [["Pose: mid-turn, with the whole body in view.", "mid-turn, whole body"], ...POSES.slice(1)] : POSES) : null;
      case "Setting":
        if (use === "logo_concept") return LOGO_SETTING;
        if (use === "icon") return ICON_SETTING;
        if (use === "character") return CHARACTER_SETTING;
        if (use === "sprite") return null;
        if (main?.id === "animal" && PETS.has(main.word)) return [["Behind it is a quiet living room, softly out of focus.", "quiet living room, soft background"], ...(kind?.setting ?? []).slice(1)];
        return first(kind?.setting, PLACE_SETTING);
      case "Composition":
        return compositions(use, shape, !!givenText);
      case "Camera":
        if (use === "sprite") return still ? null : SPRITE_CAMERA;
        if (!isPhoto || use === "character") return DRAWN_CAMERA;
        return first(needsScene ? undefined : kind?.camera, use === "product_shot" ? PRODUCT_CAMERA : PHOTO_CAMERA);
      case "Light":
        if (use === "texture") return TEXTURE_LIGHT;
        if (!isPhoto) return DRAWN_LIGHT;
        return first(needsScene ? undefined : kind?.light, use === "product_shot" ? PRODUCT_LIGHT : PHOTO_LIGHT);
      case "Colour":
        return isPhoto ? PHOTO_COLOURS : PALETTES;
      case "Surface":
        return SURFACES;
      case "Finish":
        return isPhoto ? FINISH_PHOTO : FINISH_DRAWN;
    }
  };
  const order: SlotId[] = ["Scene", ...spec.slots, "Finish"];
  const pieces: Piece[] = [];
  for (const slot of order) {
    if (fixed[slot]) continue;
    // Style already sets the finish when it was filled in, and a flat mark has none.
    if (slot === "Finish" && (graphic ? pieces.length > 1 : pieces.some((piece) => piece.slot === "Style"))) continue;
    // Clear space and a tight crop pull against each other, so a layout for words sets the framing alone.
    if (slot === "Camera" && ["hero", "poster"].includes(use) && !fixed.Composition && kind === null) continue;
    const options = optionsFor(slot);
    if (options) pieces.push({ slot, options });
  }

  /* Building the prompt */
  const lines: string[] = [];
  const client = reading.client;
  const label = use === "icon" ? (iconSet ? "icon set" : has(spoken, "app") || !input.use ? "app icon" : "icon") : spec.label;
  const isThing = ["icon", "sprite", "character", "logo_concept", "texture", "illustration", "poster", "background"].includes(use);
  const head = use === "photo" && medium === "photo" ? "Photograph" : use === "illustration" ? (medium === "photo" ? "Photograph" : HEADS[medium]) : isThing ? upperFirst(`${medium === "pixel" ? "pixel art " : medium === "3d" ? "3D " : medium === "photo" && use !== "texture" ? "photographic " : ""}${label}`) : `${HEADS[medium]}${label ? ` ${label}` : ""}`;
  const headClient = client ? `${head} for ${client.replace(/^(my|our) /i, "a ").replace(/^a (?=[aeiou])/i, "an ")}` : head;
  const subjectLine = reading.text ? sentence(`${headClient}: ${reading.text}`) : sentence(headClient);
  lines.push(subjectLine);
  const styleLine = input.style ? `Style: ${sentence(tidy(input.style))}` : null;
  if (styleLine) lines.push(styleLine);
  const lineArtLine = lineArt ? "Black outlines of even weight on plain white, with every shape closed so it can be coloured in. There is no grey, no shading and no solid black area." : null;
  if (lineArtLine) lines.push(lineArtLine);
  if (bare) lines.push("The subject sits alone on plain white, whole and with clean edges, so it can be cut out.");
  const sheet = use === "sprite" && !!find(spoken, ["sprite sheet", "spritesheet", "frames", "animation"]);
  const frames = /(?<!\d)(\d{1,2}) frames?\b/i.exec(input.idea)?.[1];
  if (sheet) notes.push("The subject tends to change between frames made in one picture. Make one good frame first, then make each other frame as an edit of it, and line them up in an editor");
  const spriteLine =
    use === "sprite"
      ? `${sheet ? `The same subject in every frame, at the same size with the feet on one line, whole and uncropped, in ${frames ? `${frames} equal cells` : "equal cells"} with clear gaps. ` : "One subject only, whole and uncropped. "}${grid ? `Drawn on a ${grid[1]} by ${grid[2]} pixel grid with hard square pixels. ` : ""}${SPRITE_LIGHT} The background is one flat, solid ${has(all, "green") || has(all, "goblin") || has(all, "frog") || has(all, "dragon") || has(all, "plant") || has(all, "tree") ? "magenta" : "bright green"} with no shadow on it, so the subject can be cut out.`
      : null;
  if (spriteLine) lines.push(spriteLine);
  for (const { options } of pieces) lines.push(options[0][0]);
  const colourLine = input.colors?.length ? `Colours: ${input.colors.map(tidy).join(", ")}, with neutrals only where needed.` : null;
  if (colourLine) lines.push(colourLine);
  if (use === "texture") lines.push("The left edge continues into the right edge and the top into the bottom, so it tiles with no visible seam.");
  if (input.reference) lines.push(`Match the reference picture in these ways: ${sentence(tidy(input.reference))}`);
  const surface = find(flat(about), WORD_SURFACES);
  const ownLogo = !graphic && /\b(?:my|our|the|company|client) logo\b/i.test(input.idea);
  if (ownLogo) notes.push("An image tool cannot copy a logo exactly. Leave its place plain and lay the real logo file over it in an editor");
  /** Names that belong on a map, a label or a diagram, given without quotes. */
  const labels = !givenText && (!!surface || !!drawing) && !graphic && /\b(?:named|called|labelled|labeled|titled)\b[^.]{0,20}\p{Lu}/u.test(input.idea);
  if (labels || drawing?.kind === "diagram") notes.push("Image tools misspell and misplace labels. If the labels must be right, make the picture without words and add them in an editor");
  if (givenText) lines.push(`The picture shows exactly these words: ${quoteExact(givenText.exact)}. ${use === "logo_concept" ? "Set them beside or under the mark in plain, sturdy letters." : "The letters are large, plain and easy to read, with strong contrast behind them."} There are no other words.`);
  else if (letter && (graphic || /\bletters? \S{1,3} (?:made|built|formed|shaped)\b/i.test(input.idea))) lines.push(letter.length > 1 ? `The only letters in the picture are ${letter}.` : `The only letter in the picture is ${letter}.`);
  else if (use === "logo_concept") lines.push("Only the mark, with no name or slogan.");
  else if (labels) lines.push("The only words in the picture are the names given above, spelled exactly like that.");
  else if (drawing?.kind === "diagram") lines.push("Use no words. Leave a clear gap beside each part so a label can be added later.");
  else if (surface && !graphic) lines.push(input.reference ? "Any label matches the reference picture, with no made-up words." : "Any sign, label or screen is blank, with no made-up words.");
  else if (ownLogo) lines.push("Leave the place for the logo plain, with no made-up mark or words on it.");
  else if (!["photo"].includes(use) || !isPlace) lines.push("No words, letters or logos in the picture.");
  else lines.push("No words or watermarks over the picture.");
  const avoidOwn = unique((input.avoid ?? []).map(tidy).filter(Boolean));
  if (avoidOwn.length > 0) lines.push(`Leave out: ${avoidOwn.join(", ")}.`);
  const prompt = lines.join(" ");

  /* Avoid list */
  const useAvoid: Partial<Record<Use, string[]>> = {
    icon: ["thin lines", "small detail", "words"],
    logo_concept: ["gradients", "shading", "mockup scene", "thin lines"],
    sprite: ["cropped limbs", "cast shadow", "background scene"],
    texture: ["visible seam", "vignette", "perspective"],
    character: ["cropped feet", "second figure"],
    product_shot: ["second product", "warped shape"],
    thumbnail: ["clutter", "tiny detail"],
    background: ["strong contrast behind text"],
  };
  const generic = [...(useAvoid[use] ?? []), ...(graphic || legless ? [] : (kind?.avoid ?? [])), ...(!graphic && kinds.includes("person") && main?.id !== "person" ? ["extra fingers"] : []), ...(givenText ? ["misspelled words", "extra words"] : ["random letters"]), "watermark"];
  const avoid = unique([...avoidOwn, ...reading.no, ...generic.filter((entry) => (isPhoto || entry !== "waxy skin") && !entry.split(" ").some((word) => word.length > 5 && has(all, word)))]);
  for (const entry of avoidOwn) {
    const plainEntry = flat(entry);
    if (plainEntry.trim() && text.includes(plainEntry)) notes.push(`"${cut(entry, 40)}" is in the avoid list and also in the idea. Take it out of one of them`);
  }

  /* Other notes */
  const change = find(spoken, CHANGE_OF_MIND);
  if (change) notes.unshift(`The idea holds a change of mind ("${change}"). Delete the version that was dropped before you generate, or the picture will mix both`);
  if (reading.settings.length > 0) notes.push(`Settings kept out of the prompt: ${cut(reading.settings.join(" "), 160)}. Add them back only in a tool that reads them`);
  if (/\b(?:in the style of|art by|by artist|styled? like)\b/i.test(input.idea + " " + (input.style ?? ""))) notes.push("It names an artist, studio or brand look. Say what you like about it instead (line, colours, shapes, light): some tools refuse names, and a close copy can cause a rights problem");
  const list = flat(input.idea).trim().split(" ");
  const owned = !!main && list.some((word, index) => {
    if (word !== "my" && word !== "our") return false;
    const after = list.slice(index + 1, index + 6);
    const end = after.findIndex((next) => PREPOSITIONS.has(next) || ["with", "for", "about", "of", "and"].includes(next));
    return (end < 0 ? after : after.slice(0, end)).includes(main.word);
  });
  if ((owned || rule) && !input.reference && !needsScene && !graphic && use !== "texture") notes.push(`The picture tool has never seen ${main?.id === "person" || !main ? "this person" : `your ${main.word}`}. Attach a photo and say what to copy in reference, or describe ${main?.id === "person" || !main ? "age, hair, face and clothing" : "its shape, colour and material"}`);
  if (use === "product_shot" && !givenText && main && ["beauty", "homeware", "food", "drink"].includes(main.id)) notes.push("Small print on a label comes out wrong. Keep the label blank here and lay the real label artwork over it in an editor");
  if (input.reference) notes.push("Attach the reference picture itself with the prompt. The description only says which parts to copy");
  if (bare) notes.push("For no background at all, turn on the tool's transparent background setting and delete the sentence about plain white. If it has none, cut the background out afterwards and save as PNG");
  else if (use === "sprite" || (use === "icon" && !has(spoken, "app icon")) || (use === "logo_concept" && !fixed.Setting)) notes.push("If the tool has a transparent background setting, turn it on and delete the background sentence. If not, cut the background out afterwards");
  if (nonLatin(input.idea)) notes.push("The idea is not in the Latin alphabet and was kept as given. If the results miss details, translate it and keep names as they are");
  if (!main && !drawing && !needsScene && !graphic && use !== "texture" && !nonLatin(input.idea)) notes.push("The main subject was not recognised, so light, setting and camera are general choices. Name the thing first in the idea if they do not suit it");

  if (has(spoken, "passport photo") || has(spoken, "id photo") || has(spoken, "visa photo")) notes.push("An official document needs a real photo of the person that meets the issuer's current rules. Use a made picture only as a mock-up");

  /* Missing */
  const missing = pieces
    .filter((piece) => piece.slot !== "Finish")
    .map((piece) => ({ what: piece.slot as string, assumed: piece.options[0][0], ask: piece.slot === "Camera" && use === "sprite" ? SPRITE_VIEW_ASK : piece.slot === "Pose" && still ? "Which way round should it be shown?" : ASK[piece.slot] }));
  const plain = cut(reading.text.replace(/^(?:a|an|the) /i, ""), 60);
  if (!graphic && !needsScene && !nonLatin(input.idea) && reading.text && flat(reading.text).trim().split(" ").length <= 2)
    missing.unshift({ what: "Detail", assumed: `Any ${plain} will do, so the tool will choose its look`, ask: `Which ${plain} exactly: colour, age, material, or what is happening?` });

  const saysNothing = !graphic && use !== "texture" && !reading.client && plainText.split(" ").every((word) => SAYS_NOTHING.has(word));
  if (saysNothing) {
    notes.unshift("The idea names nothing to show. Ask first: a picture made from this prompt would be a random one");
    missing.unshift({ what: "Subject", assumed: "Nothing, so the prompt leaves it to the tool", ask: "What should the picture show, and where will it be used?" });
  }
  if (change) missing.unshift({ what: "Final version", assumed: "Nothing was dropped, so prompt still holds both versions", ask: `You said "${change}". Which part is the final one?` });

  /* Variations */
  const variations: MakeImagePromptOutput["variations"] = [];
  for (let round = 1; round < 5 && variations.length < input.variations; round += 1)
    for (const { slot, options } of pieces) {
      if (variations.length >= input.variations) break;
      if (options[round]) variations.push({ change: slot, to: options[round][1], replace: options[0][0], with: options[round][0] });
    }
  if (variations.length < input.variations) notes.push(`Only ${variations.length} variations: the idea fixes the rest, and nothing you fixed is changed`);

  /* Consistency */
  const flatIdea = reading.text;
  const split = splitScene(flatIdea);
  const locked = split || cut(flatIdea, 300) || (client ? cut(headClient, 200) : cut(input.idea, 200));
  const keepSlots: SlotId[] = use === "texture" ? ["Light", "Surface"] : graphic ? ["Style", "Colour", "Setting"] : ["Style", "Light", "Colour", "Finish", ...(use === "product_shot" || use === "sprite" ? (["Camera", "Setting"] as SlotId[]) : [])];
  const repeat = unique([locked, ...(styleLine ? [styleLine] : []), ...pieces.filter((piece) => keepSlots.includes(piece.slot)).map((piece) => piece.options[0][0]), ...(colourLine ? [colourLine] : []), ...(spriteLine ? [spriteLine] : []), ...(lineArtLine ? [lineArtLine] : [])]);
  const changeOnly = {
    product_shot: "The product, one at a time. Use the first good picture as the reference for all the others",
    icon: "The object in the icon. Keep the canvas size, stroke weight and corner radius the same",
    logo_concept: "The mark. Keep one colour and one background so the ideas can be compared fairly",
    sprite: "The pose or the item. Keep the size of the subject in the frame and the position of the feet the same",
    texture: "The material. Keep the scale and the light the same",
  }[use as string] ?? "The action, the place and the framing. Use the first good picture as the reference for all the others";
  const pin = kind?.pin && !graphic && !needsScene ? [...kind.pin] : graphic ? ["stroke weight", "corner radius", "hex code of each colour", "margin around the mark"] : ["exact colours as hex codes", "shape and proportions of the main subject", "direction of the light"];

  /* Editing */
  const keepName = main && !needsScene && !graphic ? (main.id === "person" ? "each person" : `the ${main.word}`) : graphic ? "the mark" : "the main subject";
  const keep = main?.id === "person" && !needsScene ? "each person's face, pose and clothing" : living && !needsScene ? `${keepName}'s markings, face and pose` : `the shape and colours of ${keepName}`;
  const edit: MakeImagePromptOutput["edit"] = {
    pattern: `Edit only [the one part to change]. Change it to [what it should be]. Keep ${keep}, the background, the light, the framing and the style exactly as they are.`,
    fixes: [
      ...(kind?.fix && !graphic && !legless ? [{ when: kind.fix[0], say: kind.fix[1] }] : kinds.includes("person") ? [{ when: "A hand is wrong", say: SUBJECTS.person.fix[1] }] : []),
      ...(givenText
        ? [{ when: "A word is misspelled", say: `Edit only the lettering. It must read exactly ${quoteExact(givenText.exact)}, letter for letter. Keep the size, place and colour of the letters and everything else exactly as they are.` }]
        : [{ when: "Stray letters or marks appear", say: "Remove only the [letters or mark] at [where it is]. Fill the area with the surface around it. Keep everything else exactly as it is." }]),
      ...(use === "texture"
        ? [{ when: "A seam shows", say: "Move the picture by half its width and half its height so the seam is in the middle, then edit only the seam: continue the same surface across it with the same light and scale." }]
        : [{ when: "One object is in the way", say: `Remove only [the object]. Fill the space with the background behind it. Keep ${keepName} and the light exactly as they are.` }]),
    ],
  };

  /* Checklist */
  const mustShow = [...factsOf(reading.text), ...(client ? [`It suits: ${cut(client, 160)}`] : [])];
  const counts = countsIn(withoutNegations(reading.text, reading.no));
  const checklist = [
    `Facts: every line of must_show holds when you look at the picture.`,
    ...(counts.length > 0 ? [`Count: the picture shows exactly ${counts.join(" and ")}, no more and no fewer.`] : []),
    ...(givenText ? [`Text: read it letter by letter against ${cut(quoteExact(givenText.exact), 230)}, then look for any extra words.`] : [labels ? "Text: every name from the idea is there, spelled right, and there are no other words." : "Text: there are no stray letters, signatures or watermarks, corners included."]),
    ...(kind?.check && !graphic ? [legless ? "Body: count the fins, arms or eyes against a photo of the real animal." : kind.check] : []),
    ...(!graphic && kinds.includes("person") && main?.id !== "person" ? [SUBJECTS.person.check] : []),
    ...USE_CHECKS[use],
    ...(use === "texture" || graphic ? [] : ["Edges: follow the outline of the subject at full size. Nothing melts into the background and there is no pale halo.", "Light: every shadow falls away from the same source, on the subject and on what is around it."]),
    ...(input.colors?.length ? [`Colour: pick the main colours with an eyedropper and compare them with ${cut(input.colors.map(tidy).join(", "), 200)}. If they are off, correct them in an editor instead of generating again.`] : []),
    ...(avoidOwn.length + reading.no.length > 0 ? [`Left out: none of these appear: ${cut(unique([...avoidOwn, ...reading.no]).join(", "), 200)}.`] : []),
  ];

  const tags = unique([
    ...(client ? [`${label.replace(/^for (?:the |a )?/, "") || "picture"} for ${client}`] : [label ? label.replace(/^for (?:the |a )?/, "") : HEADS[medium].toLowerCase()]),
    ...splitTags(reading.text),
    ...(input.style ? [tidy(input.style)] : []),
    ...pieces.map((piece) => piece.options[0][1]),
    ...(input.colors ?? []).map(tidy),
    ...(givenText ? [`text ${quoteExact(givenText.exact)}`] : labels ? [] : ["no text"]),
  ]);
  const output: MakeImagePromptOutput = {
    status: "ready",
    use: { id: use, why },
    mode: reading.improved ? "improved" : "new",
    prompt,
    short_prompt: joinWithin(tags, 700),
    avoid,
    aspect_ratio: ratio,
    missing,
    cleaned: reading.cleaned,
    notes,
    must_show: mustShow,
    consistency: { repeat_word_for_word: repeat, change_only: changeOnly, pin_down_from_first_pick: pin },
    variations,
    edit,
    checklist,
    ...(rule ? { rule: PERSON_RULE } : {}),
    next: `${missing.length > 0 && ["Subject", "Scene", "Detail", "Final version"].includes(missing[0].what) ? `Ask the person "${missing[0].ask}" if you can, then set` : "Set"} the ratio to ${ratio.value} in the image tool, paste prompt, and make two to four pictures. Judge them with checklist, keep the best one, and fix it with edit instead of starting again. If all of them miss, try a variation.`,
  };
  return fit(output);
}

/** "at 3am", "11 pm": the hour sets the light. */
const CLOCK_TIME = /\b\d{1,2}(?:[:.]\d{2})? ?[ap]m\b/i;

const POLITE = "(?:(?:please|can you|could you|just|now|ok|um|so)[\\s,]+){0,4}";
const CHANGE_THIS = new RegExp(`^${POLITE}(?:(?:remove|erase|delete|replace|swap|crop|upscale) \\p{L}+|(?:change|fix) (?:the|it|this|her|his|their|that|all)|(?:make|turn) (?:it|this|her|his|their|that))\\b(?! (?:image|picture|logo|poster|icon|photo) (?:of|for)\\b)(?! ?(?:prompt|image prompt)? ?:)`, "iu");
const MAKE_THE = new RegExp(`^${POLITE}(?:make|turn) the\\b`, "i");
const ADD_TO_IT = new RegExp(`^${POLITE}(?:put|add) [^,.]{1,60} (?:on|to|in|into|behind|next to) (?:it|him|her|them|this|that)[\\s.!]*$|^${POLITE}add [^,.]{1,60} to (?:the|my|our) [\\w ]{2,40}$`, "i");
/** "Make the eiffel tower at night" asks for a picture. "Make the sky bluer" asks for a change to one. */
function asksForEdit(idea: string): boolean {
  const text = idea.trim();
  if (CHANGE_THIS.test(text) || ADD_TO_IT.test(text)) return true;
  if (!MAKE_THE.test(text)) return false;
  const list = flat(text).trim().split(" ").slice(0, 14);
  const change = new Set(["more", "less", "background", "transparent", "blurry", "bigger", "smaller", "larger", "wider", "narrower", "taller", "shorter", "longer", "darker", "brighter", "lighter", "warmer", "cooler", "softer", "sharper", "thinner", "thicker", "bluer", "redder", "greener", "whiter", "blacker", "pinker", "older", "younger", "cleaner", "smoother", "blurrier", "closer", "nicer", "better", "prettier"]);
  return list.some((word) => change.has(word)) || COLOURS.has(list[list.length - 1]) || / and (?:remove|change|replace|erase|delete) /.test(flat(text));
}

function editOnly(input: Input, use: Use, why: string, notes: string[], rule: boolean): MakeImagePromptOutput {
  const asked = tidy(input.idea);
  const avoid = unique((input.avoid ?? []).map(tidy));
  const prompt = [
    `Edit the attached picture: ${sentence(asked)}`,
    ...(input.style ? [`Style of the changed part: ${sentence(tidy(input.style))}`] : []),
    ...(input.colors?.length ? [`Colours for the change: ${input.colors.map(tidy).join(", ")}.`] : []),
    ...(input.text_in_image ? [`The words must read exactly: ${quoteExact(input.text_in_image)}.`] : []),
    ...(avoid.length > 0 ? [`Leave out: ${avoid.join(", ")}.`] : []),
    "Change nothing else: keep every other person, object, colour, the light, the framing and the style exactly as they are.",
  ].join(" ");
  const given = input.aspect_ratio ? parseRatio(input.aspect_ratio) : null;
  return {
    status: "ready",
    use: { id: use, why: input.use ? why : "Not needed for an edit" },
    mode: "improved",
    prompt,
    short_prompt: cut(asked, 240),
    avoid,
    aspect_ratio: given ? { ...given, why: "You set it" } : { value: USES[use].ratio, why: "Keep the shape of the picture you attach. Use this only if the tool has no such setting" },
    missing: [],
    cleaned: [],
    notes: ["This reads like a change to a picture that already exists, so prompt is an edit. If there is no picture yet, describe the whole scene and call again", ...notes],
    must_show: [cut(asked, 300)],
    consistency: { repeat_word_for_word: [], change_only: "The part named in the edit", pin_down_from_first_pick: [] },
    variations: [],
    edit: {
      pattern: "Edit only [the one part to change]. Change it to [what it should be]. Keep everything else exactly as it is.",
      fixes: [
        { when: "You already have the picture", say: `Edit only this: ${sentence(cut(asked, 300))} Keep everything else exactly as it is.` },
        { when: "Other parts changed too", say: "Start again from the original file, mark the area to change with the tool's mask or selection, and send the same edit." },
      ],
    },
    checklist: [
      "Change: the edit you asked for is there, and all of it.",
      "Rest: put the old and new pictures side by side and flick between them. Nothing outside the edited part moved.",
      "Join: the light, grain and sharpness match where the edited part meets the rest.",
    ],
    ...(rule ? { rule: PERSON_RULE } : {}),
    next: "Attach the original picture, send prompt, and compare the result with the original using checklist. If it asks for two changes and one fails, send them one at a time.",
  };
}

const PERSON_RULE = "This names a person: make nothing sexual and nothing that could pass as a real photo of something they did not do, and get their OK first if you can.";

const USE_CHECKS: Record<Use, string[]> = {
  hero: ["Space: lay the real headline and button over it at phone and desktop width. Both stay readable and cover nothing important."],
  product_shot: ["Truth: put it next to the real product. Shape, colour, size and label match, because buyers will hold it to this picture."],
  icon: ["Size: shrink it to 32 pixels. You can still name the object.", "Shape: it reads in one colour, and it stays clear when the corners are cut round."],
  sprite: ["Cut-out: place it on a dark and on a light game background. No coloured fringe shows.", "Outline: at real game size, the pose is clear in one glance."],
  character: ["Whole figure: head, hands and feet are all inside the frame.", "Repeat: make a second pose from the repeated lines. A friend would call it the same character."],
  logo_concept: ["One colour: turn it solid black at 16 pixels high. It is still clear.", "Own idea: run a reverse image search on it before anyone gets attached. A picture tool can repeat an existing mark.", "Files: it is a sketch, not a logo file. Redraw the chosen one as clean vector shapes."],
  thumbnail: ["Size: view it 160 pixels wide next to other thumbnails. The subject is clear in one second.", "Cover: nothing important sits in the lower right corner, where players show the length."],
  social: ["Crop: check it in the app's own preview, both in the feed and in the profile grid."],
  texture: ["Seam: tile it 3 by 3 and step back. No line, grid or repeating spot shows."],
  illustration: ["Style: the line weight and the level of detail are the same in every corner."],
  photo: [],
  poster: ["Distance: view it at 10 percent size. The main shape and the words still read."],
  background: ["Legibility: put real text or icons on it. They read everywhere they will sit."],
};

function nonLatin(text: string): boolean {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  return letters > 0 && (text.match(/\p{Script=Latin}/gu)?.length ?? 0) < letters / 2;
}

function pickRatio(input: Input, reading: Reading, spoken: string, use: Use, notes: string[]): MakeImagePromptOutput["aspect_ratio"] {
  const spec = USES[use];
  const usual = { value: spec.ratio, why: `Usual shape for ${use.replace("_", " ")}. Check the size the place it will be shown asks for` };
  const inText = RATIO_IN_TEXT.exec(input.idea)?.[1];
  const size = SIZE_IN_TEXT.exec(input.idea);
  if (input.aspect_ratio) {
    const given = parseRatio(input.aspect_ratio);
    if (given) {
      const [width, height] = given.value.split(":").map(Number);
      if (width / height > 3 || height / width > 3) notes.push(`${given.value} is a very long shape that many tools do not offer. Make the nearest one they have, keep the subject in the middle band and crop`);
      if (inText && inText !== given.value) notes.push(`The idea says ${inText} and aspect_ratio says ${given.value}. ${given.value} was used`);
      return { ...given, why: "You set it" };
    }
    notes.push(`"${tidy(input.aspect_ratio)}" is not a ratio that can be read, so the usual one was used. Pass one such as 16:9 or 1200x630`);
    return usual;
  }
  const flagged = reading.ratio ? parseRatio(reading.ratio) : null;
  if (flagged) return { ...flagged, why: "Taken from the settings in your prompt" };
  if (inText) return { value: inText, why: "The idea says so" };
  if (size && Number(size[1]) >= 200 && Number(size[2]) >= 200) {
    const parsed = parseRatio(`${size[1]}x${size[2]}`);
    if (parsed) return { ...parsed, why: "From the size in the idea" };
  }
  if (use === "background" && has(spoken, "phone")) return { value: "9:16", why: "The idea says it is for a phone" };
  const named = RATIO_WORDS_IN_IDEA.map(([list, value]) => ({ value, word: find(spoken, list) })).find((entry) => entry.word);
  if (named) return { value: named.value, why: `The idea says "${named.word}"` };
  // "..., watercolour, square": a shape given as an entry of its own.
  const entries = new Set(input.idea.split(/[,;]/).slice(1).map((entry) => flat(entry).trim()));
  const alone = (["square", "vertical", "horizontal", "widescreen"] as const).find((word) => entries.has(word));
  return alone ? { value: parseRatio(alone)?.value ?? spec.ratio, why: `The idea says "${alone}"` } : usual;
}

/** The part of the idea before the place, so a series can move the subject somewhere new. */
function splitScene(text: string): string {
  const first = text.split(/(?<=[.!?])\s/)[0] ?? "";
  const clause = first.split(", ")[0];
  const at = placeAt(flat(clause));
  if (at < 1 || flat(clause).trim().split(" ").length !== clause.trim().split(/\s+/).length) return cut(first, 300);
  const list = clause.trim().split(/\s+/);
  return cut(list.slice(0, at).join(" ").replace(/[\s,]+$/, "").replace(/ (?:is|are|sits|stands|sitting|standing)$/i, ""), 300);
}

const splitTags = (text: string) =>
  text
    .split(/[,.;]\s+|\s+(?:and then|while|which is|that is)\s+/)
    .map((part) => part.trim().replace(/^(?:a|an|the|with|and)\s+/i, "").replace(/[.\s]+$/, ""))
    .filter(Boolean);

/** The person's facts, one per clause, for ticking off. */
function factsOf(text: string): string[] {
  const parts = text
    .split(/[,;]\s+|[.!?]\s+|\s+(?=(?:with|wearing|holding|carrying)\s)/)
    .map((part) => part.trim().replace(/^and\s+/i, "").replace(/[.\s]+$/, ""))
    .filter((part) => /[\p{L}\p{N}]/u.test(part));
  const facts = unique(parts);
  if (facts.length <= 12) return facts.map((fact) => cut(fact, 160));
  return [...facts.slice(0, 12).map((fact) => cut(fact, 160)), `and ${facts.length - 12} more in the idea`];
}

function joinWithin(list: string[], max: number): string {
  let line = "";
  for (const entry of list) {
    const next = line ? `${line}, ${cut(entry, 240)}` : cut(entry, 240);
    if (next.length <= max) line = next;
  }
  return line;
}

function refuse(use: Use, why: string, reason: "sexual" | "faked"): MakeImagePromptOutput {
  return {
    status: "refused",
    use: { id: use, why },
    mode: "new",
    prompt: "",
    short_prompt: "",
    avoid: [],
    aspect_ratio: { value: USES[use].ratio, why: "Not used" },
    missing: [],
    cleaned: [],
    notes: [],
    must_show: [],
    consistency: { repeat_word_for_word: [], change_only: "", pin_down_from_first_pick: [] },
    variations: [],
    edit: { pattern: "", fixes: [] },
    checklist: [],
    next:
      reason === "sexual"
        ? "This tool does not write prompts for sexual pictures. If the request was not one, say it again without the word that reads that way."
        : "This tool does not write prompts for pictures that fake something a real person did. Use an invented character, or a drawing nobody could take for a photo of a real event.",
  };
}

/** Drops the least needed parts, last first, until the reply fits. The prompt itself is never cut. */
function fit(output: MakeImagePromptOutput): MakeImagePromptOutput {
  const size = () => JSON.stringify(output).length;
  if (size() <= REPLY_LIMIT) return output;
  output.notes.push("The input was long, so some extras were left out to keep this reply short. The prompt is whole");
  const drop: (() => boolean)[] = [
    () => output.must_show.length > 4 && !!output.must_show.splice(4, 1),
    () => output.variations.length > 3 && !!output.variations.pop(),
    () => output.edit.fixes.length > 1 && !!output.edit.fixes.pop(),
    () => output.consistency.repeat_word_for_word.length > 3 && !!output.consistency.repeat_word_for_word.pop(),
    () => output.missing.length > 2 && !!output.missing.pop(),
    () => output.variations.length > 0 && !!output.variations.pop(),
    () => output.must_show.length > 0 && !!output.must_show.pop(),
    () => output.short_prompt.length > 200 && !!(output.short_prompt = cut(output.short_prompt, 200)),
  ];
  for (const step of drop) while (size() > REPLY_LIMIT && step());
  return output;
}
