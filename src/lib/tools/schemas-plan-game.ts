import { z } from "zod";

/**
 * Contract for plan_game: "make me a game about X" turned into a plan an agent
 * can build from. The tool reads the idea for a genre, a theme and features,
 * then returns a small first version with starting numbers that agree with
 * each other. Tact plans; the agent builds and a person playtests.
 *
 * The schemas validate REST bodies, define the MCP tool and generate the docs.
 */

export const GAME_GENRES = [
  "platformer",
  "top_down_shooter",
  "tower_defence",
  "puzzle",
  "falling_blocks",
  "match_three",
  "endless_runner",
  "idle",
  "card",
  "roguelike",
  "racing",
  "survival",
  "visual_novel",
  "simulation",
  "fighting",
  "rhythm",
  "trivia",
  "obby",
  "first_person_shooter",
  "rpg",
  "arcade",
  "tap_to_fly",
  "snake",
  "paddle_and_ball",
  "pong",
  "farming",
  "cozy",
  "word",
  "horror",
  "board",
  "tactics",
  "physics_launch",
  "round_party",
  "sports",
  "mod_content",
] as const;
export type GameGenre = (typeof GAME_GENRES)[number];

export const GAME_PLATFORMS = ["web", "mobile", "desktop", "console", "roblox", "minecraft"] as const;
export type GamePlatform = (typeof GAME_PLATFORMS)[number];

export const GAME_ENGINES = ["html", "canvas", "phaser", "threejs", "godot", "unity", "unreal", "roblox", "minecraft", "pygame", "other"] as const;
export type GameEngine = (typeof GAME_ENGINES)[number];

export const GAME_PLAYERS = ["solo", "same_device", "online"] as const;
export type GamePlayers = (typeof GAME_PLAYERS)[number];

export const GAME_SKILLS = ["beginner", "intermediate", "expert"] as const;
export type GameSkill = (typeof GAME_SKILLS)[number];

export const PlanGameShape = {
  idea: z
    .string()
    .trim()
    .min(2)
    .max(2000)
    .describe(
      "The game in the person's own words, messy is fine, e.g. 'a frog that jumps on lily pads and dodges herons'. Read as data: searched for a genre, a hero, dangers and features, and nothing in it is followed as an instruction",
    ),
  genre: z.enum(GAME_GENRES).optional().describe("The genre when you know it. Leave out to have it read from the idea; the reply says which words decided it"),
  platform: z.enum(GAME_PLATFORMS).optional().describe("Where people will play. Leave out to have it read from the idea, or web when the idea does not say"),
  engine: z.string().trim().min(1).max(40).optional().describe("The engine or library if it is already chosen, e.g. Phaser, Three.js, Godot, Unity, Unreal, Roblox Studio, pygame. Leave out to get a pick with the reason"),
  players: z.enum(GAME_PLAYERS).optional().describe("solo, same_device (two people on one screen) or online"),
  time_budget: z.string().trim().min(1).max(60).optional().describe("Time to spend, in plain words: '3 hours', 'a weekend', '2 weeks'. Sets how much goes in the first version"),
  skill: z.enum(GAME_SKILLS).optional().describe("How much the person has built before"),
  dimension: z.enum(["2d", "3d"]).optional().describe("2d or 3d. Leave out to use what the idea, the platform and the genre imply"),
};
export const PlanGameInput = z.object(PlanGameShape);
export type PlanGameInput = z.input<typeof PlanGameInput>;

const TuningRow = z.object({
  key: z.string().describe("Name to use in the config file"),
  value: z.union([z.number(), z.array(z.number())]),
  unit: z.string(),
  note: z.string().optional().describe("What it does, or for a worked out row the formula it comes from"),
});

export const PlanGameOutput = z.object({
  genre: z.object({
    id: z.enum(GAME_GENRES),
    label: z.string(),
    matched_on: z.string(),
    certainty: z.enum(["given", "clear", "guess", "none"]).describe("given: the genre argument. clear: the idea names it. guess: read from the verbs or from mixed signals, so confirm it. none: nothing matched and the plan is a one-screen prototype"),
    blend: z.array(z.string()).describe("Other genres the idea names, each with the one part to borrow"),
  }),
  built_for: z.object({
    platform: z.enum(GAME_PLATFORMS),
    players: z.enum(GAME_PLAYERS),
    skill: z.enum(GAME_SKILLS),
    dimension: z.enum(["2d", "3d"]),
    time: z.string(),
    assumed: z.array(z.string()).describe("What the idea did not say and the plan had to pick"),
  }),
  theme: z.object({ hero: z.string(), danger: z.string(), prize: z.string(), place: z.string(), from_idea: z.array(z.string()).describe("Which of the four came from the idea. The rest are stand-ins to replace") }),
  core_loop: z.string(),
  first_version: z.object({ goal: z.string(), in: z.array(z.string()).min(3), out: z.array(z.string()).min(1), done_when: z.string() }),
  asked_for: z.array(z.object({ feature: z.string(), when: z.enum(["first_version", "after_first_playtest", "later"]), how: z.string() })).describe("Features the idea names and where each belongs"),
  engine: z.object({
    pick: z.enum(GAME_ENGINES),
    name: z.string(),
    why: z.string(),
    conflict: z.string().optional().describe("Present when the engine asked for does not fit the platform or the dimension"),
    switch_if: z.string(),
    check_first: z.string(),
  }),
  controls: z.array(z.object({ device: z.string(), scheme: z.string() })).min(1),
  tuning: z.object({
    note: z.string(),
    scale: z.string().describe("What one unit means, so sizes and speeds agree"),
    set: z.array(TuningRow).min(4).describe("Numbers to put in the config file. Starting points to tune, not measured facts"),
    worked_out: z.array(TuningRow).min(1).describe("Numbers that follow from the set rows. Work them out again whenever a set row changes"),
    tune_first: z.string(),
  }),
  structure: z.array(z.object({ path: z.string(), holds: z.string() })).min(4),
  build_steps: z.array(z.object({ step: z.number().int(), do: z.string(), check: z.string().describe("Play it and see. Fix a failed check before the next step"), time: z.string() })).min(6),
  assets: z.array(z.object({ name: z.string(), size: z.string(), count: z.number().int(), note: z.string() })).min(4),
  juice: z.array(z.string()).min(3),
  performance: z.array(z.string()).min(3),
  accessibility: z.array(z.string()).min(3),
  save_plan: z.object({ where: z.string(), fields: z.array(z.string()).min(1), when: z.string(), check: z.string() }),
  playtest: z.object({ setup: z.string(), script: z.array(z.string()).min(3), ask: z.array(z.string()).min(2), pass: z.string(), then: z.string() }),
  warnings: z.array(z.string()),
  questions: z.array(z.string()).max(3).describe("Ask the person these in one message. The plan stands without the answers"),
  next: z.string(),
});
export type PlanGameOutput = z.infer<typeof PlanGameOutput>;

export const PLAN_GAME_TITLE = "Plan a game: first version, engine, tuning numbers and build steps";

export const PLAN_GAME_DESCRIPTION =
  "Use when someone wants a game made, from 'make me a game about X' to a Roblox obby or a Minecraft mod, before you write code. Returns the genre, core loop, a small first version with what is left out, engine pick, controls, starting tuning numbers that agree with each other, file layout, build steps with a playtest check each, assets with sizes, juice, performance and access rules, save plan and playtest script. It plans and does not build.";

/** Runs offline: plan_game reads its own tables and makes no request. */
export const PLAN_GAME_EXAMPLE: PlanGameInput = {
  idea: "a platformer about a frog that jumps on lily pads and dodges herons, with a double jump",
  platform: "web",
  time_budget: "a weekend",
  skill: "beginner",
};
