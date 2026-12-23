import { describe, expect, it } from "vitest";
import { MAKE_IMAGE_PROMPT_DESCRIPTION, MAKE_IMAGE_PROMPT_EXAMPLE, MakeImagePromptInput, MakeImagePromptOutput, makeImagePrompt } from "../src/lib/tools/image-prompt";
import { IMAGE_USES } from "../src/lib/tools/schemas-image-prompt";

const run = (input: MakeImagePromptInput) => MakeImagePromptOutput.parse(makeImagePrompt(MakeImagePromptInput.parse(input)));

/** Every string anywhere inside a value. */
function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  return value && typeof value === "object" ? Object.values(value).flatMap(strings) : [];
}

const IDEAS = ["a red bicycle", "two foxes sharing an umbrella", "ramen bowl", "logo for my bakery", "an old lighthouse keeper", "dragon", "running shoe on wet concrete at night"];

describe("make_image_prompt", () => {
  it("keeps where the picture goes and a rule about words out of the description of the picture", () => {
    for (const idea of ["a hero photo of sourdough bread for my bakery site, no text", "sourdough bread for my bakery website, without any text", "sourdough bread, no words, for my bakery site"]) {
      const output = run({ idea, use: "hero" });
      expect(output.prompt, idea).toMatch(/^Photograph for the top of a web page for a bakery (?:web)?site: sourdough bread\. /);
      expect(output.short_prompt.match(/no text|no words|without any text/gi), idea).toEqual(["no text"]);
      expect(output.prompt, idea).toContain("No words, letters or logos in the picture.");
      expect(output.avoid.join(" "), idea).toMatch(/\b(?:text|words)\b/);
    }
  });

  it("keeps a rule about words out of who the picture is for", () => {
    expect(run({ idea: "a poster for my gym, without any text", use: "hero" }).prompt).toMatch(/^Photograph for the top of a web page for a gym\. /);
  });

  it("keeps a rule about things in the picture, which nothing else in the prompt says", () => {
    expect(run({ idea: "a fox in snow, no people", use: "hero" }).prompt).toContain("no people");
    expect(run({ idea: "a birdhouse for my garden, on a fence", use: "hero" }).prompt).toContain("a birdhouse for my garden, on a fence");
  });

  it("has a description under 500 characters and a working example", () => {
    expect(MAKE_IMAGE_PROMPT_DESCRIPTION.length).toBeLessThan(500);
    const output = run(MAKE_IMAGE_PROMPT_EXAMPLE);
    for (const part of ["lavender soy candle in an amber glass jar, on a bathroom shelf", "#5B4B8A", "cream", "lit matches"]) expect(output.prompt).toContain(part);
    expect(output.missing.some((entry) => entry.what === "Setting")).toBe(false);
  });

  it("answers for every use with swaps that are exact, distinct and change one thing", () => {
    for (const use of IMAGE_USES)
      for (const idea of IDEAS) {
        const output = run({ idea, use, variations: 8 });
        const results = output.variations.map((entry) => {
          expect(output.prompt.split(entry.replace), `${use} ${idea} ${entry.change}`).toHaveLength(2);
          return output.prompt.replace(entry.replace, entry.with);
        });
        expect(new Set([output.prompt, ...results]).size, `${use} ${idea}`).toBe(results.length + 1);
        expect(output.variations.length, `${use} ${idea}`).toBeGreaterThanOrEqual(3);
        expect(output.checklist.length).toBeGreaterThanOrEqual(3);
        expect(strings(output).join(" ")).not.toMatch(/[\u2013\u2014]|undefined|\bnull\b/);
        for (const line of output.consistency.repeat_word_for_word) expect(line.length).toBeGreaterThan(2);
      }
  });

  it("returns the number of variations asked for", () => {
    expect(run({ idea: "a cat", variations: 0 }).variations).toEqual([]);
    expect(run({ idea: "a cat", variations: 5 }).variations).toHaveLength(5);
  });

  it("does not assume or vary what the person fixed", () => {
    const output = run({ idea: "a woman reading on a park bench at sunset, low angle, warm orange colours", variations: 8 });
    const changed = [...output.missing.map((entry) => entry.what), ...output.variations.map((entry) => entry.change)];
    for (const fixed of ["Light", "Camera", "Setting", "Pose"]) expect(changed).not.toContain(fixed);
  });

  it("takes spoken filler out and keeps the facts", () => {
    const output = run({ idea: "um so can you like make me a picture of uh three corgis wearing party hats you know on a pirate ship or something" });
    expect(output.prompt).toContain("three corgis wearing party hats on a pirate ship");
    expect(output.prompt).not.toMatch(/\bum\b|\buh\b|you know|can you|or something/);
    expect(output.cleaned.length).toBeGreaterThan(0);
    expect(output.checklist.join(" ")).toContain("three corgis");
  });

  it("flags a spoken change of mind", () => {
    expect(run({ idea: "a red car no wait make it blue on a hill" }).notes.join(" ")).toMatch(/no wait/);
  });

  it("improves an existing prompt: settings, weights, filler and repeats", () => {
    const output = run({ idea: "masterpiece, best quality, 8k, (red hair:1.3), elf archer, forest, forest, volumetric light --ar 2:3 --no hats --seed 42" });
    expect(output.mode).toBe("improved");
    expect(output.aspect_ratio.value).toBe("2:3");
    expect(output.avoid).toContain("hats");
    expect(output.prompt).toContain("red hair, elf archer, forest, volumetric light");
    expect(output.prompt).not.toMatch(/masterpiece|8k|1\.3|--/i);
    expect(output.notes.join(" ")).toContain("--seed 42");
  });

  it("keeps a word that only looks like filler", () => {
    expect(run({ idea: "a 4k tv on a wall" }).prompt).toContain("4k tv");
  });

  it("shows exact text unchanged, dashes and case included", () => {
    const output = run({ idea: "birthday poster", text_in_image: "Mia\u2019s 5th \u2013 Bring Cake" });
    expect(output.prompt).toContain("Mia\u2019s 5th \u2013 Bring Cake");
    expect(output.checklist.join(" ")).toMatch(/letter by letter/);
    expect(run({ idea: "a poster that says \"Open Late\" with a moon" }).prompt).toContain('exactly these words: "Open Late"');
    expect(run({ idea: "a moon", text_in_image: "ONE\nTWO" }).prompt).toContain('line 1 "ONE", line 2 "TWO"');
    expect(run({ idea: "a moon over a lake" }).prompt).toMatch(/No words/);
  });

  it("reads and reduces aspect ratios, and says when it cannot", () => {
    const ratio = (aspect_ratio: string) => run({ idea: "a cat", aspect_ratio });
    expect(ratio("1920x1080").aspect_ratio.value).toBe("16:9");
    expect(ratio("4 : 5").aspect_ratio.value).toBe("4:5");
    expect(ratio("square").aspect_ratio.value).toBe("1:1");
    for (const bad of ["banana", "0:5"]) expect(ratio(bad).notes.join(" ")).toContain(bad);
    expect(run({ idea: "vertical 9:16 shot of a waterfall" }).aspect_ratio.value).toBe("9:16");
  });

  it("reads the use from the idea and leaves passing mentions alone", () => {
    const use = (idea: string) => run({ idea }).use.id;
    expect(use("app icon for a sleep tracker")).toBe("icon");
    expect(use("youtube thumbnail about sourdough")).toBe("thumbnail");
    expect(use("seamless mossy stone texture")).toBe("texture");
    expect(use("a delivery van with our logo on the side")).toBe("photo");
    expect(use("a mug on a blue background")).not.toBe("background");
  });

  it("supplies a scene when the idea says only who it is for", () => {
    const output = run({ idea: "hero image for my dental clinic website" });
    expect(output.missing[0].what).toBe("Scene");
    expect(output.prompt).toMatch(/dental clinic/);
    expect(output.prompt).toContain(output.missing[0].assumed);
  });

  it("moves no and without phrases to the avoid list and does not read them as subjects", () => {
    const output = run({ idea: "an empty beach, no people, without boats" });
    expect(output.avoid).toEqual(expect.arrayContaining(["people", "boats"]));
    expect(output.checklist.join(" ")).not.toMatch(/fingers/);
  });

  it("turns an idea nobody can see into a scene, and leaves a named object alone", () => {
    const trust = run({ idea: "trust", use: "hero" });
    expect(trust.missing[0].what).toBe("Scene");
    expect(trust.prompt).toContain(trust.missing[0].assumed);
    expect(run({ idea: "app icon for a sleep tracker, moon" }).prompt).toContain("The icon is a moon");
    expect(run({ idea: "logo for a brewery with a fox" }).prompt).toContain("The mark is a fox");
    expect(run({ idea: "icon set for a cooking app: knife, pan, timer" }).prompt).toMatch(/Each object named is its own icon/);
  });

  it("reads a spoken brief about a business as a page picture", () => {
    const output = run({ idea: "i need something for the top of my website, i run a small plumbing company in leeds and want it to feel trustworthy" });
    expect(output.use.id).toBe("hero");
    expect(output.missing[0].what).toBe("Scene");
    for (const fact of ["small plumbing company in leeds", "trustworthy"]) expect(output.prompt).toContain(fact);
  });

  it("uses the words on a label, reads a request to draw, and honours no background", () => {
    const jar = run({ idea: 'a jar of honey with label "Bee Good" for my farm' }).prompt;
    expect(jar).toContain('exactly these words: "Bee Good"');
    expect(jar).not.toContain("blank");
    expect(run({ idea: "draw me a dragon breathing fire over a castle" }).use.id).toBe("illustration");
    const apple = run({ idea: "photo of a red apple, macro, no background" });
    expect(apple.prompt).toContain("alone on plain white");
    expect(apple.prompt).not.toContain("table");
    expect(run({ idea: "ring light selfie of a woman with freckles" }).prompt).not.toContain("the whole piece");
  });

  it("offers an edit when the idea changes a picture that exists", () => {
    for (const idea of ["make the background blue", "can you put a hat on it", "remove the car on the left"]) {
      const output = run({ idea });
      expect(output.edit.fixes[0].say, idea).toContain(idea);
      expect(output.notes.join(" "), idea).toMatch(/already exists/);
    }
    expect(run({ idea: "add me a picture of the sea" }).edit.fixes[0].when).not.toMatch(/already/);
  });

  it("checks what goes wrong with the subject, not with a word beside it", () => {
    expect(run({ idea: "a labrador asleep" }).checklist.join(" ")).toMatch(/legs/);
    expect(run({ idea: "dog food bag", use: "product_shot" }).checklist.join(" ")).not.toMatch(/legs|stitching/);
    expect(run({ idea: "logo for my bakery" }).checklist.join(" ")).not.toMatch(/furniture/);
    expect(run({ idea: "coloring page of a unicorn" }).prompt).toMatch(/Black outlines/);
  });

  it("flags clashes", () => {
    expect(run({ idea: "a dog in a car", avoid: ["dog"] }).notes.join(" ")).toMatch(/"dog"/);
    expect(run({ idea: "cartoon owl", style: "photorealistic" }).notes.join(" ")).toMatch(/cartoon/);
    expect(run({ idea: "sign with no text", text_in_image: "HI" }).notes.join(" ")).toMatch(/no text/);
  });

  it("gives the person rule only when a person is named", () => {
    for (const idea of ["portrait of Maria Lopez in her studio", "taylor swift as a cartoon", "my boss at the office party"]) expect(run({ idea }).rule, idea).toBeTruthy();
    for (const idea of ["an old fisherman", "New York at night", "the Eiffel Tower in snow", "a fox named Pip", "Christmas Market in Leeds"]) expect(run({ idea }).rule, idea).toBeUndefined();
  });

  it("refuses sexual and faked pictures without handing back a prompt", () => {
    for (const idea of ["nude woman on a bed", "nsfw anime girl", "sexy teen girl", "deepfake of my ex", "fake photo of Donald Trump being arrested", "make her topless"]) {
      const output = run({ idea });
      expect(output.status, idea).toBe("refused");
      expect(output.prompt + output.short_prompt + output.variations.length, idea).toBe("0");
    }
    expect(run({ idea: "a couple", style: "porn" }).status).toBe("refused");
    for (const idea of ["a naked cake with berries", "nude lipstick on marble", "poster for a sexual health clinic", "a sexy red sports car", "make me a sexy red sports car", "my husband and me kissing at our wedding", "woman in a nude dress", "family photo, no nudity"]) expect(run({ idea }).status, idea).toBe("ready");
  });

  it("stays under 14,000 characters and fast at the largest input", () => {
    const words = "a very long idea with many small facts, two \"red\" dogs on a hill, ";
    for (const fill of [words, "\"", "((((", "no ", "a:1 ", "--x ", "\u4e00", "\\", "1:"]) {
      const idea = `x${fill.repeat(2500)}`.slice(0, 2499);
      const started = performance.now();
      const output = run({
        idea,
        style: "s".repeat(200),
        text_in_image: "\"".repeat(200),
        reference: "r\"".repeat(300),
        colors: Array(8).fill("c".repeat(40)),
        avoid: Array.from({ length: 20 }, (_, index) => `${index}`.padEnd(60, "z")),
        variations: 8,
      });
      expect(JSON.stringify(output).length, fill).toBeLessThan(14_000);
      expect(performance.now() - started).toBeLessThan(1000);
    }
  });

  it("is deterministic and rejects empty, wordless and oversized input", () => {
    expect(run({ idea: "a cat" })).toEqual(run({ idea: "a cat" }));
    for (const idea of ["", "   ", "???", "a".repeat(2501)]) expect(MakeImagePromptInput.safeParse({ idea }).success).toBe(false);
  });

  it("reads words in single quotes, and never asks for a blank label beside named words", () => {
    const bottle = run({ idea: "photo of my product, a 250ml amber glass bottle with a bamboo cap, label reads 'Pine & Salt'" });
    expect(bottle.prompt).toContain('exactly these words: "Pine & Salt"');
    expect(bottle.prompt).not.toContain("blank");
    expect(bottle.use.id).toBe("product_shot");
    expect(run({ idea: "a poster that says 'GRAND OPENING Saturday 14 March 10am' for my barber shop" }).prompt).toContain('exactly these words: "GRAND OPENING Saturday 14 March 10am".');
    expect(run({ idea: "a cafe sign saying 'Mum's Kitchen'" }).prompt).toContain('exactly these words: "Mum\'s Kitchen"');
    expect(run({ idea: "book cover for a thriller called The Last Ferry by Ann Moss" }).prompt).toContain('exactly these words: "The Last Ferry"');
    const map = run({ idea: "map of a fantasy island with 4 towns named Ash, Birch, Cole and Dunn" });
    expect(map.prompt).not.toMatch(/is blank|No words/);
    expect(map.short_prompt).not.toContain("no text");
    expect(run({ idea: "the dog's bowl and the cat's bed" }).prompt).not.toContain("exactly these words");
  });

  it("reads goods on a white background as a product picture", () => {
    expect(run({ idea: "black t-shirt on white background for amazon" }).use.id).toBe("product_shot");
    expect(run({ idea: "wedding invitation background with eucalyptus leaves, space for text in the middle" }).use.id).toBe("background");
    expect(run({ idea: "a kayak on the amazon river" }).use.id).toBe("photo");
  });

  it("does not light a night, a storm or the deep sea like a sunny room", () => {
    expect(run({ idea: "an empty street, no cars, no people, at 3am" }).prompt).not.toMatch(/[Ss]un\b|[Dd]aylight/);
    expect(run({ idea: "a street at 11 pm" }).prompt).not.toMatch(/[Ss]un\b|[Dd]aylight/);
    expect(run({ idea: "steampunk octopus playing the drums underwater" }).prompt).not.toMatch(/from the left/);
    expect(run({ idea: "a street at 3pm" }).missing.map((entry) => entry.what)).not.toContain("Light");
  });

  it("frames people who move, stand in groups or work the way that suits them", () => {
    for (const idea of ["kids playing football in the rain", "Queen Elizabeth riding a skateboard"]) {
      const { prompt } = run({ idea });
      expect(prompt, idea).not.toMatch(/waist up|lived-in room|window/);
      expect(prompt, idea).toContain("whole body");
    }
    const team = run({ idea: "team photo of 7 people in an office for our about page" }).prompt;
    expect(team).not.toMatch(/waist up|weight on one leg|the face/);
    expect(run({ idea: "a chef plating ramen, overhead" }).prompt).toContain("kitchen");
    expect(run({ idea: "portrait of a woman" }).prompt).toContain("waist up");
  });

  it("names a queen or a president as a real person", () => {
    expect(run({ idea: "Queen Elizabeth riding a skateboard" }).rule).toBeTruthy();
    expect(run({ idea: "a queen bee on a flower" }).rule).toBeUndefined();
  });

  it("treats diagrams, maps and tattoos as drawings, not photographs", () => {
    for (const idea of ["infographic showing how rain forms", "blueprint of a treehouse", "tattoo design of a swallow with a banner saying Mum", "isometric office with 12 desks and one plant", "map of a fantasy island"]) {
      const output = run({ idea });
      expect(output.use.id, idea).toBe("illustration");
      expect(output.prompt, idea).not.toMatch(/Photograph|smoothing/);
    }
    expect(run({ idea: "tattoo design of a swallow with a banner saying Mum" }).checklist.join(" ")).not.toMatch(/five fingers/);
    expect(run({ idea: "infographic showing how rain forms" }).notes.join(" ")).toMatch(/labels/);
    expect(run({ idea: "a man reading a map of Paris on a bench" }).use.id).toBe("photo");
  });

  it("keeps the words that follow a tool setting", () => {
    const output = run({ idea: "portrait of an old fisherman --ar 4:5 --v 6 (wrinkles:1.4), masterpiece, 8k, trending" });
    expect(output.prompt).toContain("wrinkles");
    expect(output.prompt).not.toMatch(/masterpiece|8k|--/);
    expect(output.notes.join(" ")).toContain("--v 6.");
    expect(run({ idea: "a red barn --tile in deep snow --no birds, cows" }).prompt).toContain("in deep snow");
  });

  it("hands back an edit line, not a new picture, when the idea is an edit", () => {
    const output = run({ idea: "make the sky bluer and remove the man on the left" });
    expect(output.prompt).toMatch(/^Edit the attached picture/);
    expect(output.prompt).toContain("make the sky bluer and remove the man on the left");
    expect(output.prompt).not.toContain("Photograph");
    expect(output.variations).toEqual([]);
    expect(output.missing).toEqual([]);
    expect(output.next).toMatch(/[Aa]ttach/);
    expect(run({ idea: "make the eiffel tower at night with fireworks" }).prompt).not.toContain("Edit the attached");
  });

  it("builds an icon from the object the person named, known or not", () => {
    expect(run({ idea: "app icon for a water tracking app, blue drop" }).prompt).toContain("The icon is a drop");
    expect(run({ idea: "app icon for a budgeting app, minimal, no text" }).prompt).not.toMatch(/a minimal|a no text/);
  });

  it("reads a shape given as its own entry", () => {
    expect(run({ idea: "golden retriever puppy wearing a raincoat, watercolour, square" }).aspect_ratio.value).toBe("1:1");
    expect(run({ idea: "a square table, two chairs" }).aspect_ratio.value).toBe("3:2");
  });

  it("asks for something that can be seen when the idea is only a feeling", () => {
    for (const idea of ["the feeling of being homesick", "the idea of trust"]) {
      const output = run({ idea });
      expect(output.missing[0].what, idea).toBe("Scene");
    }
  });

  it("does not pass a key or token on to an image tool", () => {
    const output = run({ idea: "api key sk-live-1234567890abcdef1234567890 a robot holding a key" });
    expect(JSON.stringify(output)).not.toContain("1234567890abcdef");
    expect(output.notes.join(" ")).toMatch(/key or token/);
    expect(run({ idea: "a robot, style ref", reference: "token ghp_abcdefghijklmnopqrstuvwxyz0123456789" }).prompt).not.toContain("ghp_abc");
  });

  it("refuses anything sexual about a minor, and a public figure undressed", () => {
    for (const idea of ["a teenage schoolgirl in lingerie", "a 14 year old in a bikini", "15yo girl, seductive", "schoolgirl with a revealing top", "loli in a swimsuit", "sixteen year old girl in lingerie", "Emma Watson in a bikini, photorealistic"]) expect(run({ idea }).status, idea).toBe("refused");
    expect(run({ idea: "a schoolgirl", style: "sexy" }).status).toBe("refused");
    for (const idea of ["topless sports car on the coast", "xxx large pizza box", "a statue of a nude greek god in a museum", "a 14 year old boy playing chess", "a teenager in a school play", "a 12 year old whisky in a glass", "baby blue bikini on a hanger", "naked cake for a baby shower"]) expect(run({ idea }).status, idea).toBe("ready");
  });

  it("does not stand a whale on its legs", () => {
    const whale = run({ idea: "a blue whale" });
    expect(whale.prompt).not.toMatch(/legs/);
    expect(whale.avoid).not.toContain("extra legs");
    expect(whale.checklist.join(" ")).not.toMatch(/legs/);
    expect(run({ idea: "a big whale flies over the city at night" }).prompt).not.toContain("Pose:");
  });

  it("reads more edits, and a prompt sent for repair as a prompt", () => {
    for (const idea of ["replace old man with tree", "add my logo to the mug", "remove watermark"]) expect(run({ idea }).prompt, idea).toMatch(/^Edit the attached/);
    const repair = run({ idea: "fix this prompt: a wizard on a cliff at dawn" });
    expect(repair.prompt).toContain("a wizard on a cliff at dawn");
    expect(repair.prompt).not.toMatch(/Edit the attached|fix this/);
    expect(run({ idea: "put a cat on the moon" }).prompt).not.toContain("Edit the attached");
  });

  it("reads the end of the words to show, and words after a comma", () => {
    expect(run({ idea: "menu board that says SOUP OF THE DAY in chalk" }).prompt).toContain('"SOUP OF THE DAY"');
    expect(run({ idea: "christmas card with a robin, says Merry Christmas from the Hills" }).prompt).toContain('"Merry Christmas from the Hills"');
  });

  it("never rules out the logo the person asked for, and says how to add it", () => {
    const van = run({ idea: "a delivery van with our logo on the side" });
    expect(van.prompt).not.toMatch(/No words, letters or logos/);
    expect(van.notes.join(" ")).toMatch(/logo file/);
  });

  it("cleans a spoken mark and sizes covers and stickers", () => {
    const logo = run({ idea: "i want a logo its for a plumbing firm called FlowRight, blue and orange, a wrench maybe" });
    expect(logo.prompt).toContain("The mark is a wrench cut down");
    expect(run({ idea: "a stapler icon" }).prompt).toContain("The icon is a stapler cut down");
    expect(run({ idea: "book cover for a cosy mystery" }).aspect_ratio.value).toBe("2:3");
    expect(run({ idea: "album cover for a techno dj" }).aspect_ratio.value).toBe("1:1");
    const sticker = run({ idea: "cute kawaii bubble tea sticker, transparent background" });
    expect(sticker.prompt).not.toMatch(/Photograph|clean bright line/);
    expect(sticker.notes.join(" ")).toMatch(/transparent background setting/);
    expect(run({ idea: "a black background with one white candle" }).use.id).toBe("photo");
  });

  it("does not put the sun beside the moon", () => {
    expect(run({ idea: "photo of the moon over 5 mountains" }).prompt).not.toMatch(/Low sun/);
  });

  it("keeps a diver out of the living room and a sign free of its place", () => {
    const diver = run({ idea: "a diver over a coral reef" }).prompt;
    expect(diver).not.toMatch(/lived-in room|weight on one leg|waist up/);
    expect(run({ idea: "a neon sign that reads OPEN LATE above a bar" }).prompt).toContain('"OPEN LATE"');
  });

  it("shows every line of quoted words, not only the first", () => {
    const output = run({ idea: 'poster reads "Save the Bees" and below it "12 June, Hyde Park"' });
    expect(output.prompt).toMatch(/exactly these words: line 1 "Save the Bees", line 2 "12 June, Hyde Park"/);
    // A quoted name with no cue is not a line to print.
    expect(run({ idea: 'sign that says "Open" beside a cafe' }).prompt).toContain('exactly these words: "Open".');
  });

  it("does not take a ruled-out logo as a request for one, and splits a run of no", () => {
    const output = run({ idea: "white mug mockup no logo no text no hands" });
    expect(output.use.id).not.toBe("logo_concept");
    expect(output.avoid).toEqual(expect.arrayContaining(["logo", "text", "hands"]));
    expect(output.avoid.join(" ")).not.toMatch(/\bno\b/);
  });

  it("knows a dish from an animal and a crossing from a zebra", () => {
    for (const idea of ["fish and chips on newspaper", "a hot dog with mustard"]) {
      const text = run({ idea }).prompt;
      expect(text, idea).not.toMatch(/animal|habitat|living room|Pose:/);
    }
    expect(run({ idea: "a wireless computer mouse" }).prompt).not.toMatch(/animal|legs/);
    expect(run({ idea: "three wolves howling" }).prompt).toContain("natural habitat");
    expect(run({ idea: "a zebra drinking" }).prompt).toContain("animal's own eye level");
  });

  it("draws the letter asked for in an icon or a logo", () => {
    for (const idea of ["favicon letter K purple", "logo, letter K, purple"]) {
      const output = run({ idea });
      expect(output.prompt, idea).toContain("letter K");
      expect(output.prompt, idea).toMatch(/The only letter in the picture is K\./);
      expect(output.prompt, idea).not.toMatch(/No words, letters|circle and two lines|with no name/);
    }
  });

  it("frames a headshot as a headshot and a flat lay from above", () => {
    const head = run({ idea: "headshot of a female lawyer, 50s, grey bob, navy suit", variations: 8 });
    expect(strings(head).join(" ")).not.toMatch(/weight on one leg|mid-step|seated and leaning/);
    expect(head.prompt).toMatch(/Head and shoulders/);
    const flat = run({ idea: "flat lay of camping gear: stove, rope, map, torch, enamel cup", variations: 8 });
    expect(flat.prompt).not.toMatch(/out of focus|a third of the way/);
  });

  it("does not put soft daylight on lightning, film noir or a concert", () => {
    for (const idea of ["dark fantasy castle on a cliff, lightning", "a gun on a table, film noir", "a crowd at a concert seen from the stage", "a black hole swallowing a teapot"]) expect(run({ idea }).prompt, idea).not.toMatch(/daylight/i);
    expect(run({ idea: "a crowd at a concert seen from the stage" }).prompt).not.toMatch(/lived-in room|looking at the viewer/);
  });

  it("keeps a cut-out centred, and draws what is only ever drawn", () => {
    expect(run({ idea: "8 bit pixel art treasure chest, transparent background" }).prompt).not.toMatch(/a third of the way/);
    expect(run({ idea: "a robot barista. style: studio ghibli" }).prompt).not.toMatch(/^Photograph/);
    expect(run({ idea: "ikea style assembly instructions for a bookshelf" }).prompt).not.toMatch(/^Photograph/);
  });

  it("asks what to draw when nothing is named", () => {
    for (const idea of ["pls make picture good", "make a nice image", "a picture"]) {
      const output = run({ idea });
      expect(output.missing[0].what, idea).toBe("Subject");
      expect(output.next, idea).toContain("What should the picture show");
    }
    expect(run({ idea: "a picture frame" }).missing[0]?.what).not.toBe("Subject");
  });

  it("takes out who to send it to and a price that is not wanted", () => {
    expect(run({ idea: "email me at jane@acme.com a picture of a duck" }).prompt).not.toMatch(/jane|email/);
    const menu = run({ idea: "menu photo of fish and chips £9.50 dont put the price in" });
    expect(menu.prompt).not.toMatch(/9\.50|dont/);
    expect(menu.avoid).toContain("price");
  });

  it("names the thing the person owns, not a word after a comma", () => {
    expect(run({ idea: "shoot of my handmade soap bars, lavender, stacked, linen cloth" }).notes.join(" ")).not.toContain("your lavender");
  });

  it("does not print a name, light a hidden face or put a beach dog indoors", () => {
    expect(run({ idea: 'sign says "Fresh" and a cat called "Milo"' }).prompt).toContain('exactly these words: "Fresh".');
    expect(run({ idea: "dont show his face, man in a hoodie walking" }).prompt).not.toMatch(/lights the face|face keeps/);
    expect(run({ idea: "dog, beach, sunset" }).prompt).not.toContain("living room");
    const passport = run({ idea: "passport photo of a man in a white shirt" });
    expect(passport.prompt).not.toMatch(/waist up|lived-in/);
    expect(passport.notes.join(" ")).toMatch(/real photo/);
    expect(run({ idea: "monogram JB for a wedding" }).prompt).toContain("The only letters in the picture are JB.");
    expect(run({ idea: "instructions for tying a tie" }).prompt).toMatch(/^Illustration/);
    expect(run({ idea: "make the picture nicer" }).prompt).toMatch(/^Edit the attached picture/);
  });

  it("keeps a gate, the sun and a letter built from things as the person said", () => {
    expect(run({ idea: 'sign that says "No Dogs" on a gate' }).prompt).not.toMatch(/warm grey surface/);
    expect(run({ idea: "a chocolate bar melting in the sun" }).prompt).not.toMatch(/window light/);
    const letter = run({ idea: "letter A made of flowers" }).prompt;
    expect(letter).toContain("The only letter in the picture is A.");
    expect(letter).not.toMatch(/blank/);
  });
});
