import type { GameEngine, GameGenre, GamePlatform, GamePlayers, GameSkill, PlanGameInput, PlanGameOutput } from "./schemas-plan-game";
import { GAME_GENRES } from "./schemas-plan-game";

export {
  GAME_ENGINES,
  GAME_GENRES,
  GAME_PLATFORMS,
  PLAN_GAME_DESCRIPTION,
  PLAN_GAME_EXAMPLE,
  PLAN_GAME_TITLE,
  PlanGameInput,
  PlanGameOutput,
  PlanGameShape,
} from "./schemas-plan-game";

/**
 * plan_game: a game idea turned into a plan an agent can build from.
 * Deterministic: no model call and no request, so the same idea always gets the
 * same plan. The person's text is only searched for words; at most three plain
 * words are carried over for each theme slot.
 *
 * Sizes are written once, in tiles, and scaled to the engine's unit. Every
 * number that follows from another one is worked out here from the rounded
 * value in the reply, so the reader can check it with the formula beside it.
 */

/* ------------------------------ Genre tables ------------------------------ */

/** [key, value, unit, note]. The units L, V and A are tiles, tiles a second and tiles a second squared, scaled to the engine. */
type Row = [key: string, value: number, unit: string, note: string];
type Worked = [key: string, value: number | number[], unit: string, how: string];
type Read = (key: string) => number;
type Scheme = "run_jump" | "twin_stick" | "point" | "swipe_grid" | "one_button" | "steer" | "fight" | "lanes" | "first_person" | "choose" | "type" | "walk_use" | "blocks" | "aim_release" | "paddle" | "flippers" | "grid_move";

interface Genre {
  label: string;
  /** Words that name the genre. */
  names: string[];
  /** Words that only hint at it, mostly verbs. */
  hints: string[];
  /** Stand-ins for hero, danger, prize and place. */
  nouns: [hero: string, foe: string, prize: string, place: string];
  dim: "2d" | "3d";
  /** ui: menus, text and cards, so the page or UI kit does the work. action: needs a game loop. */
  kind: "ui" | "action";
  size: 1 | 2 | 3;
  scheme: Scheme;
  loop: string;
  goal: string;
  /** Most important first: a short time budget keeps the front of the list. */
  build: string[];
  leave: string[];
  rows: Row[];
  /** Metre values used in 3D where a tile count would look wrong. */
  metres?: Record<string, number>;
  jump?: true;
  worked: (read: Read) => Worked[];
  tuneFirst: string;
  modules: [name: string, holds: string][];
  steps: [act: string, check: string][];
  /** [name, width in tiles, height in tiles, count, note]. Zero width marks a full-screen or non-visual piece. */
  art: [name: string, wide: number, high: number, count: number, note: string][];
  sounds: string;
  juice: string[];
  load: string;
  access: string[];
  save: string[];
  ask: string;
  /** The one part worth borrowing when the idea blends this genre into another. */
  lend: string;
}

const round = (value: number, digits = 3): number => (value === 0 ? 0 : Number(value.toPrecision(digits)));
const curve = (start: number, growth: number, steps: number[]) => steps.map((step) => round(start * growth ** (step - 1)));

const GENRES: Record<GameGenre, Genre> = {
  platformer: {
    label: "Platformer",
    names: ["platformer", "platform game", "platforming", "platfomer", "plat former", "side scroller", "sidescroller", "metroidvania", "mario", "super mario", "celeste", "hollow knight", "sonic", "geometry dash", "doodle jump"],
    hints: ["jump", "jumps", "jumping", "hop", "hops", "climb", "climbs"],
    nouns: ["runner", "spikes", "coins", "rooftops"],
    dim: "2d", kind: "action", size: 2, scheme: "run_jump",
    loop: "Read the next gap, jump it, dodge {foe}, grab {prize}, reach the flag, then try a harder level.",
    goal: "One level across {place} that the {hero} can finish in about 60 seconds, with a start, a flag and a restart.",
    build: ["Run and jump with coyote time and a jump buffer", "One level of 5 to 7 screens built from solid tiles", "One danger: {foe}", "A flag, a fall limit and an instant restart", "{prize} to collect with a counter", "A checkpoint half way", "A second level that mixes the same parts"],
    leave: ["More than one danger type", "Moving platforms and slopes", "A world map", "Cutscenes"],
    rows: [["runSpeed", 5.4, "V", "Top ground speed"], ["accelTime", 0.08, "s", "Zero to top speed on the ground"], ["stopTime", 0.06, "s", "Top speed to zero after letting go"], ["maxFallSpeed", 19, "V", "Cap on fall speed, above normal landing speed"], ["jumpCut", 0.5, "x", "Multiply upward speed by this when jump is let go early"], ["coyoteTime", 0.1, "s", "Jump still works this long after leaving a ledge"], ["jumpBuffer", 0.12, "s", "A press this early before landing still jumps"], ["playerHealth", 3, "hits", "Falls cost one"]],
    jump: true,
    worked: () => [],
    tuneFirst: "gravity and jumpVelocity together, in an empty room, before you draw a level. Then rebuild gaps from safeGap.",
    modules: [["PlayerMotor", "run, jump, coyote time, buffer"], ["Level", "tiles, start, flag, fall limit"], ["Hazards", "{foe} and their movement"], ["FollowCamera", "smooth follow with level edges"]],
    steps: [["Build the run and jump in an empty room with a wall, a ledge and a gap", "The jump peaks near {=jumpHeight}. A jump pressed just after walking off a ledge still fires, and a tap jumps lower than a hold"], ["Lay out the level in grey blocks. Keep gaps at or under {=safeGap} and ledges at or under {=safeLedge}", "You can finish it three times in a row without a death you blame on the controls"], ["Add {foe} on a fixed, readable path and make a touch cost one hit", "You can see each one at least one second before it can hit you"], ["Add {prize}, the flag and the restart", "Dying puts you back in play in under one second, and touching the flag ends the level once"]],
    art: [["{hero}", 1, 1.5, 1, "idle 4 frames, run 6, jump 1, fall 1, hurt 1"], ["{foe}", 1, 1, 1, "move 4 frames"], ["Ground tile set for {place}", 1, 1, 16, "edges and corners"], ["{prize}", 0.5, 0.5, 1, "spin 6 frames"], ["Flag", 1, 2, 1, "2 states"]],
    sounds: "jump, land, collect, hurt, finish",
    juice: ["Squash the {hero} to 120% wide and 80% tall for 0.08 s on landing", "Dust puff on take-off and landing", "Camera eases 1.5 tiles ahead of the run direction", "Freeze the game 0.05 s on a hit"],
    load: "Only update {foe} within 1.5 screens of the player",
    access: ["Offer an assist mode: extra hits or slower game speed (80%)", "Let the player hold jump to jump again on landing"],
    save: ["highest level reached", "best time per level"],
    ask: "Which death felt unfair?",
    lend: "one jump with coyote time",
  },
  top_down_shooter: {
    label: "Top-down shooter",
    names: ["top down shooter", "topdown shooter", "twin stick", "twin stick shooter", "shoot em up", "shmup", "bullet hell", "space invaders", "space shooter", "vampire survivors", "bullet heaven", "galaga", "arena shooter", "2d shooter", "tank battle", "tank battles", "tank game", "bubble shooter", "shooter"],
    hints: ["shoot", "shoots", "shooting", "blast", "gun", "guns", "bullets", "lasers"],
    nouns: ["gunner", "drones", "energy cells", "an old factory"],
    dim: "2d", kind: "action", size: 2, scheme: "twin_stick",
    loop: "Move to open space, shoot {foe}, pick up {prize}, get stronger, meet a tougher wave.",
    goal: "One arena in {place} where you fight 5 waves of {foe} in about 3 minutes.",
    build: ["Move and aim separately, with a steady fire rate", "One enemy that walks straight at the player", "Waves with a short rest between them", "Hits, a short safe time after a hit, and a restart", "{prize} dropped by enemies", "One choice of upgrade after each wave", "A second enemy that shoots or circles"],
    leave: ["More than two weapons", "Several arenas", "Aim assist tuning for gamepads", "Destructible scenery"],
    rows: [["moveSpeed", 5, "V", "Faster than every basic enemy"], ["bulletSpeed", 15, "V", "Fast enough that aim feels direct"], ["fireInterval", 0.2, "s", "Time between shots"], ["bulletDamage", 10, "hp", "Damage per shot"], ["enemyHealth", 30, "hp", "Wave 1 enemy"], ["enemySpeed", 2.5, "V", "Basic chaser"], ["healthGrowth", 1.12, "x per wave", "Enemy health curve"], ["spawnInterval", 1.5, "s", "Wave 1 gap between enemies"], ["spawnCut", 0.92, "x per wave", "Spawn gap curve"], ["playerHealth", 5, "hits", "Lives per run"], ["safeTime", 1, "s", "No damage after a hit"]],
    worked: (v) => {
      const shots = Math.ceil(v("enemyHealth") / v("bulletDamage"));
      const last = round(v("enemyHealth") * v("healthGrowth") ** 9);
      return [["shotsToKill", shots, "shots", "enemyHealth / bulletDamage, rounded up"], ["timeToKill", round((shots - 1) * v("fireInterval")), "s", "(shotsToKill - 1) x fireInterval"], ["enemyHealthAtWave1_5_10", curve(v("enemyHealth"), v("healthGrowth"), [1, 5, 10]), "hp", "enemyHealth x healthGrowth ^ (wave - 1)"], ["shotsAtWave10NoUpgrades", Math.ceil(last / v("bulletDamage")), "shots", "Upgrades must bring this back to about shotsToKill + 2"], ["spawnIntervalAtWave1_5_10", curve(v("spawnInterval"), v("spawnCut"), [1, 5, 10]), "s", "spawnInterval x spawnCut ^ (wave - 1)"]];
    },
    tuneFirst: "enemySpeed against moveSpeed: the player should escape in the open and get caught in a corner.",
    modules: [["PlayerControl", "move, aim, fire timer"], ["BulletPool", "reused bullets and hits"], ["WaveSpawner", "wave table, spawn points off screen"], ["Upgrades", "choices after a wave"]],
    steps: [["Build move, aim and fire against one still target", "Shots leave from the {hero} toward the aim point and the target dies in {=shotsToKill}"], ["Add {foe} that walk at the player and hurt on touch", "Running in a straight line gets you away. Standing still gets you hit within a few seconds"], ["Add 5 waves from a table: count, spawn gap, health", "Wave 1 is easy to clear by a new player and wave 5 ends most first runs"], ["Add {prize} and one upgrade choice between waves", "After an upgrade you can feel the change in the next 10 seconds without reading a number"]],
    art: [["{hero}", 1, 1, 1, "8 directions or rotate one sprite"], ["{foe}", 1, 1, 2, "move 4 frames, death 4"], ["Bullet", 0.25, 0.25, 2, "player and enemy colours differ in shape too"], ["{prize}", 0.5, 0.5, 1, "pulse 4 frames"], ["Floor of {place}", 4, 4, 1, "repeats, low contrast"]],
    sounds: "shot, enemy hit, enemy death, player hurt, pick up",
    juice: ["Flash an enemy white for 0.06 s on each hit", "Push the camera 3 px against the shot direction", "Burst of 6 to 10 particles on death", "Pitch each shot sound up or down by up to 5%"],
    load: "Pool bullets and enemies: 200 bullets and 60 enemies made once at load",
    access: ["Offer auto fire and auto aim", "Give enemy bullets an outline so they show on every floor colour"],
    save: ["best wave", "best score", "unlocked upgrades"],
    ask: "What killed you, and did you see it coming?",
    lend: "a steady fire rate and one enemy that chases",
  },
  tower_defence: {
    label: "Tower defence",
    names: ["tower defence", "tower defense", "tower defend", "td game", "plants vs zombies", "bloons", "btd"],
    hints: ["defend", "defends", "defending", "protect", "protects", "protecting", "towers", "waves"],
    nouns: ["tower crew", "raiders", "gold", "a mountain pass"],
    dim: "2d", kind: "action", size: 2, scheme: "point",
    loop: "Spend gold on towers, watch {foe} test the layout, earn gold, fix the weak spot, start the next wave.",
    goal: "One path along {place}, 2 towers and 10 waves of {foe}.",
    build: ["A fixed path with an entry and an exit", "One tower that aims at the enemy closest to the exit", "Waves from a table, with a start button", "Gold, lives, win and lose", "A second tower that slows or splashes", "One upgrade level for each tower", "A fast enemy and a tough enemy"],
    leave: ["Players building the maze themselves", "More than 2 towers and 3 enemies", "Heroes with powers", "Several maps"],
    rows: [["startMoney", 150, "gold", "Buys 3 towers"], ["lives", 20, "lives", "One lost for each enemy that gets through"], ["towerCost", 50, "gold", "Basic tower"], ["towerDamage", 10, "hp", "Per shot"], ["towerFireInterval", 0.5, "s", "Time between shots"], ["towerRange", 3, "L", "Radius"], ["enemyHealth", 60, "hp", "Wave 1"], ["enemySpeed", 1.25, "V", "Along the path"], ["healthGrowth", 1.15, "x per wave", "Enemy health curve"], ["killReward", 8, "gold", "Same every wave"], ["waveSize", 10, "enemies", "Every wave to start with"], ["spawnInterval", 0.8, "s", "Gap between enemies"]],
    worked: (v) => {
      const inRange = (2 * v("towerRange")) / v("enemySpeed");
      const firing = (v("waveSize") - 1) * v("spawnInterval") + inRange;
      const damage = (firing / v("towerFireInterval")) * v("towerDamage");
      const start = Math.floor(v("startMoney") / v("towerCost"));
      const need = (wave: number) => (v("waveSize") * v("enemyHealth") * v("healthGrowth") ** (wave - 1)) / damage;
      return [["damagePerTowerPerWave", round(damage), "hp", "((waveSize - 1) x spawnInterval + 2 x towerRange / enemySpeed) / towerFireInterval x towerDamage, path through the middle of the range"], ["wave1Margin", round((start * damage) / (v("waveSize") * v("enemyHealth"))), "x", "Damage of the starting towers / health in wave 1. Keep it between 1.1 and 1.5"], ["enemyHealthAtWave1_5_10_20", curve(v("enemyHealth"), v("healthGrowth"), [1, 5, 10, 20]), "hp", "enemyHealth x healthGrowth ^ (wave - 1)"], ["towersNeededAtWave1_5_10_20", [1, 5, 10, 20].map((wave) => Math.ceil(need(wave))), "towers", "Wave health / damagePerTowerPerWave"], ["towersPaidForAtWave1_5_10_20", [1, 5, 10, 20].map((wave) => start + Math.floor(((wave - 1) * v("waveSize") * v("killReward")) / v("towerCost"))), "towers", "Start towers + gold earned / towerCost. Upgrades must cover any shortfall"]];
    },
    tuneFirst: "wave1Margin, then compare towers needed with towers paid for at each wave. Move killReward before you touch enemy health.",
    modules: [["PathMap", "way points and build spots"], ["Towers", "targeting, fire timer, upgrades"], ["WaveSpawner", "wave table"], ["Economy", "gold, lives, win and lose"]],
    steps: [["Walk one enemy along the path in {place} and take a life at the exit", "It follows every corner and exactly one life goes when it leaves"], ["Place a tower on a build spot, show its range, and shoot the enemy closest to the exit", "One tower deals close to {=damagePerTowerPerWave} over wave 1, counted with a debug total"], ["Add the wave table, gold and lives", "3 starting towers beat wave 1. Doing nothing after that loses before wave 10"], ["Add the second tower and one upgrade", "There is a wave that the first tower alone cannot beat and a mix can"]],
    art: [["{hero} tower", 1, 1.5, 2, "base and turning top, 2 levels each"], ["{foe}", 0.75, 0.75, 3, "basic, fast, tough. Walk 4 frames"], ["Path and ground for {place}", 1, 1, 12, "straight, corner, end"], ["Shot", 0.25, 0.25, 2, "one per tower"], ["Gold and life icons", 0.5, 0.5, 2, "shown with numbers"]],
    sounds: "place tower, shot, enemy death, life lost, wave start",
    juice: ["Ghost of the tower and its range ring while placing", "Gold number floats up 1 tile and fades in 0.6 s", "Shake the exit for 0.2 s when a life is lost", "Offer 2x speed from the first wave"],
    load: "Look for targets every 0.1 s per tower, not every frame, and pool shots",
    access: ["Let the player pause and still place towers", "Mark tower types by shape, not only by colour"],
    save: ["best wave", "stars per map", "settings for game speed"],
    ask: "Where did you lose, and what would you build differently?",
    lend: "waves from a table that attack a place you prepared",
  },
  puzzle: {
    label: "Puzzle with levels",
    names: ["puzzle", "puzzler", "puzzle game", "sokoban", "sudoku", "jigsaw", "escape room", "logic game", "maze game", "maze", "brain teaser", "2048", "minesweeper", "nonogram", "sliding tiles"],
    hints: ["solve", "solves", "solving", "push blocks", "unlock", "figure out"],
    nouns: ["block pusher", "dead ends", "keys", "a small temple"],
    dim: "2d", kind: "action", size: 1, scheme: "swipe_grid",
    loop: "Look at the board, try a move, see what it changes, undo, find the trick, open the next level.",
    goal: "10 short levels in {place}: 3 that teach the one rule and 7 that twist it.",
    build: ["One rule the player learns by doing", "A grid, moves and a win test", "Undo and restart on every level", "10 levels in order of difficulty", "Level select that shows solved levels", "A move counter with a par score", "A hint that shows the first move"],
    leave: ["A second rule", "Made-up random levels", "Timers and lives", "A level editor for players"],
    rows: [["gridWidth", 8, "cells", "Fits a phone in portrait"], ["gridHeight", 8, "cells", "Start smaller for the teaching levels"], ["moveTime", 0.12, "s", "Slide time for one cell"], ["teachLevels", 3, "levels", "Can only be solved by using the rule"], ["parStart", 4, "moves", "Shortest answer for level 1"], ["parStep", 2, "moves per level", "Difficulty curve"], ["undoSteps", 200, "steps", "More than any level needs"], ["hintAfter", 60, "s", "Offer a hint after this long without a win"]],
    worked: (v) => [["parAtLevel1_5_10", [1, 5, 10].map((level) => v("parStart") + v("parStep") * (level - 1)), "moves", "parStart + parStep x (level - 1)"], ["fastestSlideAcross", round(v("gridWidth") * v("moveTime")), "s", "gridWidth x moveTime. Queue the next input if it is over 0.5 s"]],
    tuneFirst: "level order. Time five people on each level and sort by the middle time, not by your own guess.",
    modules: [["Board", "grid state with no drawing code"], ["Rules", "legal moves and win test"], ["History", "undo stack"], ["LevelData", "levels as plain text maps"]],
    steps: [["Write the board and the rule as plain functions, with tests, before drawing anything", "A test plays the known answer for level 1 and the win test turns true on the last move only"], ["Draw the board and move the {hero} with keys and swipes", "Two fast inputs are both carried out, and none is lost during a slide"], ["Add undo and restart", "Undo back to the start gives exactly the first board, checked by comparing state"], ["Make 10 levels and a solver or a recorded answer for each", "Every level is proved solvable by replaying its stored answer"]],
    art: [["{hero}", 1, 1, 1, "4 directions"], ["Block or piece", 1, 1, 3, "shape differs, not only colour"], ["Floor, wall and goal tiles for {place}", 1, 1, 6, "flat and quiet"], ["{prize}", 0.6, 0.6, 1, "2 states"]],
    sounds: "move, blocked, piece in place, undo, level solved",
    juice: ["Nudge the piece 0.1 cell and back when a move is blocked", "Chime rises one note for each piece in place", "Tiles ripple out from the last move when a level is solved", "Next level opens after 0.8 s with no extra click"],
    load: "Redraw only when the board changes",
    access: ["No timers in the main mode", "Use shapes or symbols on top of colours"],
    save: ["solved levels", "best moves per level", "current level state"],
    ask: "Tell me the rule in your own words.",
    lend: "one locked room that needs a trick to open",
  },
  falling_blocks: {
    label: "Falling block puzzle",
    names: ["tetris", "falling blocks", "falling block", "block stacking", "puyo", "dr mario", "tetromino"],
    hints: [],
    nouns: ["stacker", "gaps", "full rows", "a deep well"],
    dim: "2d", kind: "action", size: 1, scheme: "blocks",
    loop: "Place the piece, clear a row, get a moment of space, face a faster drop.",
    goal: "One endless mode with 7 pieces, a next preview and a speed curve.",
    build: ["Move, turn, soft drop and hard drop", "Row clear and stack-out loss", "A shuffled bag so each piece comes up once in every 7", "Next piece preview and a landing ghost", "Levels that speed up", "Hold slot", "Score for 1, 2, 3 and 4 rows"],
    leave: ["Versus mode", "Special spins and their scores", "Themes", "Daily challenge"],
    rows: [["gridWidth", 10, "cells", "Classic width"], ["gridHeight", 20, "cells", "Plus 2 hidden rows on top"], ["dropInterval", 0.8, "s per row", "Level 1"], ["dropCut", 0.85, "x per level", "Speed curve"], ["rowsPerLevel", 10, "rows", "Level up"], ["softDropInterval", 0.05, "s per row", "While down is held"], ["repeatDelay", 0.17, "s", "Hold time before a sideways move repeats"], ["repeatInterval", 0.05, "s", "Time between repeats"], ["lockDelay", 0.5, "s", "Time to slide after touching down"]],
    worked: (v) => [["dropIntervalAtLevel1_5_10", curve(v("dropInterval"), v("dropCut"), [1, 5, 10]), "s per row", "dropInterval x dropCut ^ (level - 1)"], ["fallTimeAtLevel1", round(v("gridHeight") * v("dropInterval")), "s", "gridHeight x dropInterval"], ["fallTimeAtLevel10", round(v("gridHeight") * v("dropInterval") * v("dropCut") ** 9), "s", "Must stay longer than timeToWall"], ["timeToWall", round(v("repeatDelay") + (v("gridWidth") / 2 - 1) * v("repeatInterval")), "s", "repeatDelay + (gridWidth / 2 - 1) x repeatInterval"]],
    tuneFirst: "repeatDelay and repeatInterval at level 1, then dropCut.",
    modules: [["Board", "cells and row clear, no drawing"], ["Pieces", "shapes, turns, wall nudges"], ["Bag", "shuffled piece order"], ["InputRepeat", "hold and repeat timing"]],
    steps: [["Write the board, pieces and row clear as plain functions with tests", "Tests cover a 4 row clear and a turn beside each wall"], ["Draw it and add the drop timer and lock delay", "At level 1 a piece takes about {=fallTimeAtLevel1} to fall, and it can slide for {=lockDelay} after touching down"], ["Add hold-to-repeat, soft drop, hard drop and the ghost", "Holding a direction reaches the wall in about {=timeToWall}"], ["Add the bag, preview, levels and score", "Log 70 pieces: each of the 7 shapes appears exactly 10 times"]],
    art: [["Block cell", 1, 1, 7, "one pattern per piece, not only colour"], ["Well frame for {place}", 12, 22, 1, "border"], ["Preview box", 4, 4, 2, "next and hold"], ["Row clear strip", 10, 1, 1, "6 frames"]],
    sounds: "move, turn, lock, row clear, four rows, game over",
    juice: ["Flash the full rows for 0.2 s before they drop", "Drop trail on a hard drop", "Shake the well 2 px on a hard drop", "Bigger sound for each extra row cleared"],
    load: "One canvas redraw per frame is enough. Do not make an object per cell each frame",
    access: ["Let the player remap every key", "Offer a fixed slow speed"],
    save: ["best score", "best level", "key and repeat settings"],
    ask: "Did any piece land somewhere you did not mean?",
    lend: "pieces that fall and must be placed in time",
  },
  match_three: {
    label: "Match three",
    names: ["match three", "match 3", "match3", "candy crush", "bejeweled", "bejewelled", "gem swap", "tile matching"],
    hints: ["swap", "swaps", "match", "matching", "merge", "merging"],
    nouns: ["matcher", "blockers", "gems", "a jewel box"],
    dim: "2d", kind: "action", size: 1, scheme: "point",
    loop: "Spot a match, swap, watch the board fall, plan the next swap with fewer moves left.",
    goal: "One board of {prize} with 5 levels, a move limit and a score target.",
    build: ["A board that starts with no matches and at least one legal swap", "Swap, swap back when nothing matches", "Clear, fall and refill in a loop until still", "Move limit and target score", "Reshuffle when no move is left", "A special piece for a match of 4", "A second goal: collect 20 of one kind"],
    leave: ["Blockers and jelly", "Lives that refill over time", "A level map", "Boosters for sale"],
    rows: [["gridWidth", 8, "cells", ""], ["gridHeight", 8, "cells", ""], ["pieceTypes", 5, "types", "6 is clearly harder, 4 clears itself"], ["moves", 25, "moves", "Per level"], ["pointsPerPiece", 10, "points", ""], ["chainBonus", 0.5, "x per chain", "Added to the multiplier for each further fall"], ["targetScore", 900, "points", "Level 1"], ["targetGrowth", 1.15, "x per level", "Difficulty curve"], ["swapTime", 0.15, "s", ""], ["fallTimePerCell", 0.06, "s", ""]],
    worked: (v) => [["pointsPerPlainMatch", 3 * v("pointsPerPiece"), "points", "3 x pointsPerPiece"], ["neededPerMove", round(v("targetScore") / v("moves")), "points", "targetScore / moves. Above one plain match, so some moves must do better"], ["targetAtLevel1_5", curve(v("targetScore"), v("targetGrowth"), [1, 5]), "points", "targetScore x targetGrowth ^ (level - 1)"], ["longestFall", round(v("gridHeight") * v("fallTimePerCell")), "s", "gridHeight x fallTimePerCell"]],
    tuneFirst: "pieceTypes, then targetScore. Let a script play 1,000 random boards and set the target near its middle score.",
    modules: [["Board", "cells, matches, falls, no drawing"], ["MoveFinder", "legal swaps and reshuffle"], ["Animator", "plays the board's event list"], ["Goals", "moves, score, level table"]],
    steps: [["Write match finding, clear, fall and refill as plain functions with tests", "1,000 seeded start boards hold no ready match and at least one legal swap"], ["Draw the board and play events in order: swap, clear, fall, refill", "Input is ignored until the board is still, and it never sticks after a long chain"], ["Add moves, score and target", "A plain match adds {=pointsPerPlainMatch} and a second fall pays more"], ["Add the reshuffle and 5 levels from a table", "A board made with no legal swap reshuffles by itself"]],
    art: [["{prize} pieces", 1, 1, 5, "five different outlines, readable in grey"], ["Special piece overlay", 1, 1, 2, "line and burst"], ["Board frame for {place}", 9, 9, 1, "quiet background"], ["Clear burst", 1, 1, 1, "6 frames"]],
    sounds: "swap, bad swap, clear (rising notes for chains), special, level won",
    juice: ["Pieces land with a small bounce, 0.1 s", "Each chain step raises the clear sound one note", "Show a hint wiggle after 5 s with no move", "Score number pops at the match, not in the corner"],
    load: "Reuse the {=gridWidth} by {=gridHeight} piece sprites, never make new ones on refill",
    access: ["Different outline for each piece type", "Let the player tap two pieces as well as drag"],
    save: ["highest level", "best score per level"],
    ask: "Did you win by planning or by luck?",
    lend: "a board where three alike clear",
  },
  endless_runner: {
    label: "Endless runner",
    names: ["endless runner", "infinite runner", "auto runner", "autorunner", "temple run", "subway surfers", "runner game", "running game", "chrome dino", "dino game", "jetpack joyride"],
    hints: ["run", "runs", "running", "chased", "escape", "rolling", "roll", "downhill"],
    nouns: ["runner", "crates", "coins", "a city street"],
    dim: "2d", kind: "action", size: 1, scheme: "one_button",
    loop: "Read what is coming, jump or duck {foe}, grab {prize}, go faster, crash, restart at once.",
    goal: "One endless stretch of {place} where a first run lasts 20 to 40 seconds and restarting takes one press.",
    build: ["Automatic run with one jump", "{foe} built from a set of hand-made patterns", "Speed that climbs to a cap", "Crash, score and one-press restart", "{prize} placed on the best line", "Best distance kept", "A second move: duck or lane change"],
    leave: ["Missions", "Characters to unlock", "Power ups", "A story"],
    rows: [["startSpeed", 7.5, "V", "World speed at the start"], ["topSpeed", 15, "V", "Cap"], ["speedUpEvery", 10, "s", "Speed steps up this often"], ["speedStep", 1.08, "x", "Multiply speed at each step"], ["reactionTime", 0.35, "s", "Time to see and act between two dangers"], ["patterns", 8, "pieces", "Hand-made, each cleared by you 5 times"], ["jumpBuffer", 0.12, "s", "A press this early still jumps"]],
    jump: true,
    worked: (v) => [["obstacleGapStart", round(v("startSpeed") * (v("airTime") + v("reactionTime"))), "L", "startSpeed x (airTime + reactionTime)"], ["obstacleGapTop", round(v("topSpeed") * (v("airTime") + v("reactionTime"))), "L", "topSpeed x (airTime + reactionTime). Scale gaps with speed"], ["timeToTopSpeed", Math.ceil(Math.log(v("topSpeed") / v("startSpeed")) / Math.log(v("speedStep"))) * v("speedUpEvery"), "s", "Steps of speedStep needed x speedUpEvery"]],
    tuneFirst: "startSpeed and obstacleGapStart. The first 10 seconds should be safe for a person who has never played.",
    modules: [["Runner", "jump, buffer, crash"], ["TrackPieces", "patterns picked by speed"], ["Scroller", "speed curve, world movement"], ["Score", "distance, best, {prize}"]],
    steps: [["Build the jump with the world still, then scroll the ground", "You clear a block one tile high and lands with the ground still smooth at top speed"], ["Make 8 patterns of {foe} and pick them at random by speed", "Gaps never fall under {=obstacleGapStart} at the start or {=obstacleGapTop} at top speed, checked in the log"], ["Add the speed curve", "Top speed arrives after about {=timeToTopSpeed} of play"], ["Add the crash and the instant restart", "From crash to running again takes one press and under 0.5 s"]],
    art: [["{hero}", 1, 1.5, 1, "run 6 frames, jump 2, crash 1"], ["{foe}", 1, 1, 4, "clear outline against {place}"], ["{prize}", 0.5, 0.5, 1, "spin 6 frames"], ["Background layers of {place}", 20, 11, 3, "tile sideways, far layers slower"]],
    sounds: "jump, land, collect, crash, new best",
    juice: ["Speed lines above 80% of top speed", "Freeze 0.08 s, then shake 0.2 s on a crash", "Run animation speed follows world speed", "Show the best distance as a line on the track"],
    load: "Recycle track pieces: keep 4 on screen or waiting, never add without removing",
    access: ["The whole screen is the jump button", "Offer a 75% speed mode"],
    save: ["best distance", "total {prize}"],
    ask: "Did you want one more go? Why?",
    lend: "a speed that climbs until you miss",
  },
  idle: {
    label: "Idle or clicker game",
    names: ["idle", "idle game", "clicker", "clicker game", "cookie clicker", "incremental", "incremental game", "tapper", "adventure capitalist"],
    hints: ["click", "clicks", "clicking", "tap", "tapping"],
    nouns: ["maker", "rising costs", "coins", "a tiny workshop"],
    dim: "2d", kind: "ui", size: 1, scheme: "point",
    loop: "Click for {prize}, buy a helper that earns alone, watch the rate climb, save for the next one, come back later to a pile.",
    goal: "One screen in {place} with 4 helpers and about 15 minutes of fresh purchases.",
    build: ["One big button that earns {prize}", "Helpers with a price that grows", "A rate per second shown at all times", "Saving and earnings while away", "Upgrades that double one helper", "4 helpers in a table", "A reset that gives a lasting bonus"],
    leave: ["More than one currency", "Events by date", "Achievements beyond 5", "Ads for a bonus"],
    rows: [["clickValue", 1, "coins", "Per click"], ["baseCost", 10, "coins", "First helper"], ["costGrowth", 1.15, "x per buy", "Price curve"], ["baseIncome", 1, "coins/s", "First helper, each"], ["tierCostStep", 12, "x", "Next helper's price"], ["tierIncomeStep", 8, "x", "Next helper's income"], ["awayRate", 0.5, "x", "Share of income earned while closed"], ["awayCap", 8, "hours", "Longest paid absence"], ["saveEvery", 10, "s", "Autosave"]],
    worked: (v) => {
      const cost = (n: number) => v("baseCost") * v("costGrowth") ** (n - 1);
      const tier2 = (v("baseCost") * v("tierCostStep")) / (v("baseIncome") * v("tierIncomeStep"));
      return [["costOf10th", round(cost(10)), "coins", "baseCost x costGrowth ^ 9"], ["costOf25th", round(cost(25)), "coins", "baseCost x costGrowth ^ 24"], ["paybackOf1st", round(cost(1) / v("baseIncome")), "s", "price / income"], ["paybackOf10th", round(cost(10) / v("baseIncome")), "s", "price / income. Players feel over 5 minutes as a wall"], ["paybackOfHelper2", round(tier2), "s", "tierCostStep and tierIncomeStep applied to helper 1"], ["helper2BetterAfter", Math.ceil(Math.log((tier2 * v("baseIncome")) / v("baseCost")) / Math.log(v("costGrowth"))), "of helper 1", "Owning this many, helper 2 pays back sooner"]];
    },
    tuneFirst: "costGrowth. Simulate a player who always buys the best payback and print the time of each purchase.",
    modules: [["Economy", "prices, rates, buy, no drawing"], ["Helpers", "table of helpers"], ["AwayEarnings", "time closed, capped"], ["NumberFormat", "1.2K, 3.4M"]],
    steps: [["Write prices, rates and buying as plain functions with tests", "The 10th helper costs {=costOf10th} in the test"], ["Put the button, the total, the rate and the shop on one screen", "The first helper is affordable within 15 seconds of the first click"], ["Add 4 helpers and the upgrade from a table", "A simulated 15 minutes never goes over 90 s without something new to buy"], ["Add earnings while away", "Set the saved time back 2 hours: the reply is 2 hours x rate x {=awayRate}, and 3 days pays only {=awayCap}"]],
    art: [["Main button: {hero}", 4, 4, 1, "3 states"], ["Helper icons", 1.5, 1.5, 4, "one outline each"], ["{prize} icon", 0.75, 0.75, 1, ""], ["Background of {place}", 20, 11, 1, "gains one detail per helper"]],
    sounds: "click (3 variants), buy, cannot afford, milestone, welcome back",
    juice: ["Button shrinks to 95% for 0.05 s on press", "Numbers float up from the finger", "Shop row glows when it becomes affordable", "Count the total up smoothly, never in jumps"],
    load: "Work out income once a frame from the rate. Do not run a timer per helper",
    access: ["Hold to click, so no fast tapping is needed", "Read the rate out in words for screen readers, at most every 10 s"],
    save: ["total", "helpers owned", "upgrades", "time of last save"],
    ask: "What are you saving up for right now?",
    lend: "one thing that earns while you do something else",
  },
  card: {
    label: "Card battler",
    names: ["card game", "card battler", "deckbuilder", "deck builder", "deck building", "deckbuilding", "slay the spire", "hearthstone", "balatro", "trading card game", "tcg", "ccg", "cards"],
    hints: ["card", "deck", "draw cards"],
    nouns: ["duelist", "a rival", "new cards", "a back room table"],
    dim: "2d", kind: "ui", size: 2, scheme: "point",
    loop: "Draw a hand, spend energy, read what the {foe} will do, win, add a card, face a harder one.",
    goal: "3 fights in a row against {foe} with a 10 card deck and one new card after each win.",
    build: ["Draw, play, discard and reshuffle", "Energy each turn and an end turn button", "Attack and block cards", "One enemy that shows its next move", "Win, lose and pick 1 of 3 cards", "10 more cards from a table", "A second enemy with a different pattern"],
    leave: ["Card trading or packs", "Playing other people", "Relics and potions", "A branching map"],
    rows: [["deckSize", 10, "cards", "5 attack, 4 block, 1 special"], ["handSize", 5, "cards", "Drawn each turn"], ["energy", 3, "per turn", ""], ["attackDamage", 6, "hp", "Costs 1"], ["blockAmount", 5, "hp", "Costs 1, gone next turn"], ["playerHealth", 60, "hp", "Kept between fights"], ["enemyHealth", 40, "hp", "First fight"], ["enemyAttack", 8, "hp", "First fight, per turn"], ["enemyGrowth", 1.25, "x per fight", "Health and attack curve"]],
    worked: (v) => {
      const turns = Math.ceil(v("enemyHealth") / (v("energy") * v("attackDamage")));
      return [["fastestWin", turns, "turns", "enemyHealth / (energy x attackDamage), rounded up"], ["costOfFastestWin", (turns - 1) * v("enemyAttack"), "hp", "(fastestWin - 1) x enemyAttack, with no block"], ["damageWithTwoBlocks", Math.max(0, v("enemyAttack") - 2 * v("blockAmount")), "hp per turn", "enemyAttack - 2 x blockAmount. Safe but slow, which is the choice"], ["turnsToSeeDeck", Math.ceil(v("deckSize") / v("handSize")), "turns", "deckSize / handSize"], ["enemyHealthAtFight1_2_3", curve(v("enemyHealth"), v("enemyGrowth"), [1, 2, 3]), "hp", "enemyHealth x enemyGrowth ^ (fight - 1)"]];
    },
    tuneFirst: "enemyAttack against blockAmount. If blocking every turn wins, raise enemyAttack each turn.",
    modules: [["CardData", "cards as rows: cost, effects, text"], ["Battle", "turns, energy, effects, no drawing"], ["EnemyPlan", "next move shown before the turn"], ["Rewards", "pick 1 of 3"]],
    steps: [["Write the battle as plain functions with a seeded shuffle", "A test plays a full fight and no card is lost: hand + draw + discard always equals the deck"], ["Draw the hand, energy, health and the enemy's next move", "A new player can say what will happen when they press end turn"], ["Make effects from data, not one function per card", "You can add a new attack card by adding one row"], ["Add 3 fights and the pick of 1 card in 3", "Playing with no block loses by fight 3, and a mixed deck wins more often than not"]],
    art: [["Card frame", 4, 5.6, 1, "cost, name, picture, text"], ["Card pictures", 3.5, 2.5, 12, "one clear subject each"], ["{foe} portrait", 5, 6, 2, "idle, hurt, attack"], ["{hero} portrait", 5, 6, 1, "idle, hurt"], ["Icons: attack, block, energy", 0.75, 0.75, 3, ""]],
    sounds: "draw, play, hit, block, shuffle, win",
    juice: ["Cards fan out and lift 0.5 tile on hover", "Card flies to its target in 0.15 s before the effect", "Health bar drains in two steps so the loss is seen", "Enemy leans in before it attacks"],
    load: "Render card text once to a texture or let the page draw it",
    access: ["Card text at 16 px or more, with a zoom on hold", "Whole game playable with keys: number keys, enter, E to end turn"],
    save: ["deck", "health", "fight number", "random seed"],
    ask: "Which card did you never want to play?",
    lend: "a hand of choices that changes every turn",
  },
  roguelike: {
    label: "Roguelike",
    names: ["roguelike", "rogue like", "roguelite", "rogue lite", "dungeon crawler", "dungeon crawl", "hades", "binding of isaac", "permadeath"],
    hints: ["dungeon", "dungeons", "loot"],
    nouns: ["delver", "cave crawlers", "relics", "a shifting dungeon"],
    dim: "2d", kind: "action", size: 3, scheme: "twin_stick",
    loop: "Enter a room, beat {foe}, take one upgrade, go deeper, die, start again knowing more.",
    goal: "A 3 floor run through {place} of about 15 minutes, with a new room order each time.",
    build: ["One attack and one dodge that feel good", "6 hand-made rooms picked in random order", "One enemy type: {foe}", "Death ends the run and starts a new one", "Pick 1 of 3 upgrades every second room", "A harder enemy on floor 2", "A boss on floor 3"],
    leave: ["Rooms made fully by code", "Lasting upgrades between runs", "More than 8 upgrades", "Shops"],
    rows: [["moveSpeed", 5, "V", ""], ["dodgeTime", 0.25, "s", "No damage during it"], ["dodgeCooldown", 0.6, "s", ""], ["attackDamage", 10, "hp", ""], ["attackInterval", 0.35, "s", ""], ["enemyHealth", 30, "hp", "Floor 1"], ["floorGrowth", 1.35, "x per floor", "Enemy health curve"], ["playerHealth", 6, "hits", "Little healing"], ["floors", 3, "floors", ""], ["roomsPerFloor", 8, "rooms", ""], ["roomsPerUpgrade", 2, "rooms", ""], ["upgradeDamage", 0.1, "x each", "Added, not multiplied"], ["runTarget", 15, "min", "Full run"]],
    worked: (v) => {
      const growth = v("floorGrowth") ** (v("floors") - 1);
      const picks = Math.floor(((v("floors") - 1) * v("roomsPerFloor")) / v("roomsPerUpgrade"));
      return [["roomTime", round((v("runTarget") * 60) / (v("floors") * v("roomsPerFloor"))), "s", "runTarget x 60 / all rooms"], ["enemyHealthAtFloor1_2_3", curve(v("enemyHealth"), v("floorGrowth"), [1, 2, 3]), "hp", "enemyHealth x floorGrowth ^ (floor - 1)"], ["upgradesBeforeLastFloor", picks, "picks", "Rooms before the last floor / roomsPerUpgrade"], ["damageAtLastFloor", round(v("attackDamage") * (1 + picks * v("upgradeDamage"))), "hp", "attackDamage x (1 + picks x upgradeDamage), all picks on damage"], ["hitsToKillAtLastFloor", Math.ceil((v("enemyHealth") * growth) / (v("attackDamage") * (1 + picks * v("upgradeDamage")))), "hits", "Health / damage there. Other picks must make up for the rest"], ["hitsToKillAtStart", Math.ceil(v("enemyHealth") / v("attackDamage")), "hits", "enemyHealth / attackDamage"]];
    },
    tuneFirst: "one room with three enemies. If that room is dull, more rooms will not help.",
    modules: [["PlayerCombat", "move, attack, dodge"], ["RoomPicker", "seeded order, no repeats in a floor"], ["Enemies", "{foe} and their tells"], ["Upgrades", "table and stacking rules"]],
    steps: [["Build one room with move, attack and dodge against one still target", "The target dies in {=hitsToKillAtStart}, and a dodge through an attack takes no damage"], ["Add {foe} that show a clear wind-up of 0.4 s or more before they strike", "A new player can dodge the third attack they see"], ["Make 6 rooms and a seeded order with doors that lock until the room is clear", "The same seed gives the same run, and no room repeats inside a floor of 6"], ["Add upgrades and the run end", "Two runs with different picks need different play, and death to a new run takes under 3 s"]],
    art: [["{hero}", 1, 1.5, 1, "idle, move, attack, dodge, hurt"], ["{foe}", 1, 1, 2, "move, wind-up, strike, death"], ["Room tile set for {place}", 1, 1, 20, "floor, wall, door"], ["Upgrade icons", 1, 1, 8, "different outlines"]],
    sounds: "attack, hit, dodge, enemy wind-up, upgrade, death",
    juice: ["Freeze 0.05 s on a hit and 0.12 s on a kill", "Doors slam when the fight starts", "Slow to 30% for 0.5 s on the last kill in a room", "Death screen shows what killed you and the seed"],
    load: "Load a floor at a time and free the last one",
    access: ["Offer extra health as an assist, not as a different mode", "Show wind-ups with shape and sound as well as colour"],
    save: ["run state at each door", "best floor", "seed"],
    ask: "What will you do differently next run?",
    lend: "one life per run and a pick of 1 upgrade in 3",
  },
  racing: {
    label: "Racing",
    names: ["racing", "racing game", "racer", "kart", "mario kart", "karting", "car game", "driving game", "drift game", "drifting", "parking", "need for speed", "time trial", "flight sim", "flight simulator", "flying game", "horse riding", "horse riding game", "horse racing", "show jumping"],
    hints: ["race", "races", "drive", "drives", "driving", "car", "cars", "lap", "laps"],
    nouns: ["driver", "rival racers", "boost pads", "a coastal town"],
    dim: "2d", kind: "action", size: 2, scheme: "steer",
    loop: "Hold speed into the corner, pick a line, exit clean, beat your last lap.",
    goal: "One closed track in {place}, 3 laps, a lap timer and a ghost of your best lap.",
    build: ["Speed up, brake and steer that feel right on an empty plane", "One closed track with an edge that slows you", "Lap counting with checkpoints in order", "Lap time, best time and a restart", "A ghost of the best lap", "3 {foe} that follow the track line", "Drift with a small boost on exit"],
    leave: ["A garage and car stats", "Real physics for tyres", "Several tracks", "Racing people online"],
    rows: [["maxSpeed", 12.5, "V", ""], ["accelTime", 2.5, "s", "Zero to top speed"], ["brakeFactor", 1.6, "x", "Braking against acceleration"], ["turnRate", 150, "deg/s", "At half speed"], ["turnRateAtTop", 90, "deg/s", "At top speed"], ["offTrackSpeed", 0.5, "x of maxSpeed", "Edge penalty"], ["cornerSpeed", 0.75, "x of maxSpeed", "Average over a lap"], ["laps", 3, "laps", ""], ["lapTime", 30, "s", "Target for a fair lap"], ["catchUp", 0.05, "x", "Largest speed help for a rival that is behind"]],
    metres: { maxSpeed: 35 },
    worked: (v) => {
      const accel = v("maxSpeed") / v("accelTime");
      return [["acceleration", round(accel), "A", "maxSpeed / accelTime"], ["stopDistance", round(v("maxSpeed") ** 2 / (2 * accel * v("brakeFactor"))), "L", "maxSpeed ^ 2 / (2 x acceleration x brakeFactor). Show each corner at least this far ahead"], ["trackLength", round(v("maxSpeed") * v("cornerSpeed") * v("lapTime")), "L", "maxSpeed x cornerSpeed x lapTime"], ["tightestCorner", round(v("maxSpeed") / 2 / ((v("turnRate") * Math.PI) / 180)), "L radius", "half of maxSpeed / turnRate in radians"], ["raceTime", v("laps") * v("lapTime"), "s", "laps x lapTime"]];
    },
    tuneFirst: "turnRate and turnRateAtTop on an empty plane with cones, before you draw a track.",
    modules: [["Vehicle", "speed, brake, steer, grip"], ["Track", "line, width, edge"], ["LapCounter", "checkpoints in order"], ["Ghost", "record and replay the best lap"]],
    steps: [["Drive on an empty plane with a few cones", "From top speed you stop in about {=stopDistance}, and a slalom at half speed feels possible"], ["Draw a closed track {=trackLength} long with a few corner types. No corner tighter than {=tightestCorner}", "A clean lap takes about {=lapTime}, and cutting a corner is slower than driving it"], ["Add checkpoints, laps and times", "Driving backwards over the line does not count a lap"], ["Add the ghost of your best lap, then {foe}", "The ghost matches the recorded lap at the line to within 0.1 s"]],
    art: [["{hero} vehicle", 1.5, 1, 1, "rotates, brake light state"], ["{foe} vehicles", 1.5, 1, 3, "different outline and number"], ["Track pieces for {place}", 4, 4, 8, "straight, corners, start line"], ["Boost or pick-up", 1, 1, 1, "pulse 4 frames"]],
    sounds: "engine loop with pitch by speed, brake, off track, checkpoint, finish",
    juice: ["Pull the camera back 10% at top speed", "Tyre marks and dust in slides", "Show the split against your best at each checkpoint", "Three beat countdown that allows a timed start"],
    load: "Split the track into sections and draw only what the camera sees",
    access: ["Offer auto accelerate and steering help", "Do not mark the racing line with red and green only"],
    save: ["best lap", "best race", "ghost recording"],
    ask: "Which corner did you want to try again?",
    lend: "a clock to beat and a ghost of your best try",
  },
  survival: {
    label: "Survival",
    names: ["survival", "survival game", "survival crafting", "dont starve", "don t starve", "the forest", "ark", "rust game", "like minecraft", "minecraft clone", "minecraft style", "sandbox game", "sandbox", "voxel game", "terraria"],
    hints: ["survive", "surviving", "craft", "crafting", "build a base", "shelter", "hunger"],
    nouns: ["castaway", "night beasts", "firewood", "a cold island"],
    dim: "2d", kind: "action", size: 3, scheme: "walk_use",
    loop: "Gather by day, eat, craft one thing that helps, get through the night with {foe}, plan a better day.",
    goal: "3 days and nights in {place}: gather, eat, light a fire, live through {foe}.",
    build: ["Walk and gather one material: {prize}", "Hunger that drops and food that fills it", "Day and night with a clear warning at dusk", "Three recipes: tool, fire, wall", "{foe} that come at night and fear fire", "Health, death and a day counter", "Storage box and saving"],
    leave: ["More than 8 items", "Farming", "Endless made-up worlds", "Building with free placement"],
    rows: [["moveSpeed", 4.5, "V", ""], ["enemySpeed", 3.6, "V", "Slower than the player, but they do not stop"], ["dayLength", 300, "s", "Full day and night"], ["nightShare", 0.35, "x", "Part that is dark"], ["hungerMax", 100, "points", ""], ["hungerDrain", 0.35, "points/s", ""], ["foodValue", 25, "points", "One meal"], ["starveDamage", 1, "hp/s", "At zero hunger"], ["playerHealth", 100, "hp", ""], ["enemyDamage", 10, "hp", "Per hit"], ["gatherTime", 1.2, "s", "One unit"], ["fireCost", 5, "units", "One fire"], ["fireLife", 60, "s", "Per fire"]],
    worked: (v) => {
      const night = v("dayLength") * v("nightShare");
      const fires = Math.ceil(night / v("fireLife"));
      const meals = Math.ceil((v("hungerDrain") * v("dayLength")) / v("foodValue"));
      return [["nightLength", round(night), "s", "dayLength x nightShare"], ["mealsPerDay", meals, "meals", "hungerDrain x dayLength / foodValue, rounded up"], ["hungerLasts", round(v("hungerMax") / v("hungerDrain")), "s", "hungerMax / hungerDrain. About one day"], ["firesPerNight", fires, "fires", "nightLength / fireLife, rounded up"], ["gatherTimeForNight", round(fires * v("fireCost") * v("gatherTime")), "s", "firesPerNight x fireCost x gatherTime, plus the walking"], ["hitsToDie", Math.ceil(v("playerHealth") / v("enemyDamage")), "hits", "playerHealth / enemyDamage"]];
    },
    tuneFirst: "gatherTimeForNight against the length of the day. Aim for a player who is ready with 30 seconds to spare.",
    modules: [["Needs", "hunger, health"], ["Gathering", "nodes, time, amounts"], ["Crafting", "recipe table"], ["DayCycle", "light, dusk warning, night spawns"]],
    steps: [["Walk, gather {prize} and see the count go up", "One unit takes {=gatherTime} and the node visibly runs down"], ["Add hunger and food", "Doing nothing, hunger is empty after about {=hungerLasts}, and {=mealsPerDay} cover a day"], ["Add the recipe table: tool, fire, wall", "Everything needed for one night can be made in the first day"], ["Add dusk, night and {foe}", "With no fire you lose most of your health in night 1. With {=firesPerNight} you stay safe"]],
    art: [["{hero}", 1, 1.5, 1, "walk 4 directions, gather, hurt"], ["{foe}", 1.2, 1.2, 1, "move, attack, flee"], ["Ground and edge tiles for {place}", 1, 1, 16, "day and night through tint, not new art"], ["Item icons", 1, 1, 8, "{prize}, food, tool, fire, wall"], ["Gather nodes", 1.5, 2, 3, "full, half, empty"]],
    sounds: "gather, eat, craft, dusk warning, {foe} near, hurt",
    juice: ["Screen edges darken as dusk starts, 20 s before night", "Items arc into the bag when gathered", "Fire light flickers and shrinks as it runs out", "Hunger icon shakes under 25"],
    load: "Sleep everything more than 2 screens away and store it as plain data",
    access: ["Hold or toggle for gathering", "Offer slower hunger and quieter nights"],
    save: ["day and time", "bag", "health and hunger", "placed objects"],
    ask: "What did you wish you had made before night?",
    lend: "one need that drains and one night to prepare for",
  },
  visual_novel: {
    label: "Visual novel or story game",
    names: ["visual novel", "dating sim", "interactive story", "interactive fiction", "story game", "choose your own adventure", "text adventure", "narrative game", "branching story", "otome", "point and click", "twine", "walking simulator", "walking sim"],
    hints: ["story", "romance", "choices", "dialogue", "mystery", "detective"],
    nouns: ["narrator", "a hard choice", "trust", "a quiet town"],
    dim: "2d", kind: "ui", size: 1, scheme: "choose",
    loop: "Read a short scene, make a choice you can feel, see someone react, wonder what the other choice did.",
    goal: "5 scenes in {place}, 3 choices and 2 endings, about 10 minutes of reading.",
    build: ["A text box with typed-out lines and click to finish", "A script file the writer can edit without code", "3 choices that set a value", "2 endings that read that value", "2 characters with 3 faces each", "Back log and skip for read text", "Save slots"],
    leave: ["Voice acting", "Mini games", "More than 2 endings", "Animated characters"],
    rows: [["textSpeed", 40, "characters/s", "Offer instant too"], ["boxLimit", 180, "characters", "Longest line in one box"], ["scenes", 5, "scenes", ""], ["linesPerScene", 30, "lines", ""], ["wordsPerLine", 12, "words", "Average"], ["readingSpeed", 200, "words/min", "Planning figure, measure your testers"], ["autoPause", 1.5, "s", "Wait after a line in auto mode"], ["choices", 3, "choices", ""], ["endings", 2, "endings", ""]],
    worked: (v) => {
      const words = v("scenes") * v("linesPerScene") * v("wordsPerLine");
      return [["totalWords", words, "words", "scenes x linesPerScene x wordsPerLine"], ["readTime", round(words / v("readingSpeed")), "min", "totalWords / readingSpeed"], ["fullBoxTime", round(v("boxLimit") / v("textSpeed")), "s", "boxLimit / textSpeed. A click must finish the line at once"], ["linesBetweenChoices", Math.floor((v("scenes") * v("linesPerScene")) / (v("choices") + 1)), "lines", "All lines / (choices + 1)"]];
    },
    tuneFirst: "linesBetweenChoices. Read it aloud and cut any stretch where nothing changes.",
    modules: [["ScriptReader", "plain text script to steps"], ["TextBox", "typing, skip, back log"], ["Stage", "background, characters, faces"], ["StoryState", "values set by choices"]],
    steps: [["Write the 5 scenes as text first: one page, both endings", "A person who reads the page can say what the {hero} wants and what is in the way"], ["Build the script reader and the text box", "A click finishes the line, a second click moves on, and no click is lost"], ["Add choices that set a value, and both endings", "A test walks every choice path and each one reaches an ending"], ["Add backgrounds, faces, the back log and saving", "Closing in the middle of a line and coming back shows the same line"]],
    art: [["Main character: {hero}", 7, 10, 1, "3 faces, waist up"], ["Second character", 7, 10, 1, "3 faces"], ["Backgrounds of {place}", 20, 11, 3, "day and evening of one place count as two"], ["Text box and name plate", 18, 3.5, 1, "readable over any picture"]],
    sounds: "text tick (quiet, optional), choice, one mood loop per place, ending sting",
    juice: ["Speaker is bright, the listener dims to 70%", "Fade between places in 0.4 s", "Show that a choice was remembered with one short line", "Pause 0.3 s at full stops in key lines"],
    load: "Load the next scene's pictures while the current one is being read",
    access: ["Text size slider from 100% to 200%", "Keep the back log and let screen readers read each line"],
    save: ["scene and line", "choice values", "read lines", "text settings"],
    ask: "What did you think the other choice would do?",
    lend: "one choice that someone remembers later",
  },
  simulation: {
    label: "Simulation or tycoon",
    names: ["tycoon", "simulator", "simulation", "sim game", "management game", "lemonade stand", "cooking game", "restaurant game", "shop game", "zoo game", "football manager", "soccer manager", "sports manager", "team manager", "manager game"],
    hints: ["manage", "managing", "run a", "runs a", "running a", "cook", "cooking", "bake", "baking", "city builder", "the sims", "customers", "serve", "sell", "sells", "selling", "shop", "cafe", "restaurant", "barista", "waiter", "orders", "sim", "trade", "trading", "theme park", "rollercoaster"],
    nouns: ["owner", "impatient customers", "coins", "a corner shop"],
    dim: "2d", kind: "action", size: 2, scheme: "point",
    loop: "Serve, earn, find the slowest part, buy the one thing that fixes it, meet the next slow part.",
    goal: "3 working days in {place} with one product, customers and 3 upgrades.",
    build: ["Customers that arrive, wait and leave", "One product with a cost and a price", "Serving that takes time", "End of day: earned, spent, kept", "3 upgrades that each fix one slow part", "Patience that runs out", "A helper who serves alone"],
    leave: ["A second product line", "Staff moods", "Free building layout", "Loans and markets"],
    rows: [["startMoney", 60, "coins", ""], ["dayLength", 120, "s", ""], ["customerInterval", 6, "s", "Average gap"], ["price", 10, "coins", "Per sale"], ["unitCost", 4, "coins", "Per sale"], ["serveTime", 4, "s", "Must beat customerInterval on day 1"], ["patience", 20, "s", "Then the customer leaves"], ["rent", 50, "coins/day", ""], ["upgradeCost", 100, "coins", "First upgrade"], ["upgradeGrowth", 1.5, "x per upgrade", "Price curve"], ["upgradeDemand", 0.8, "x per upgrade", "Shortens customerInterval"]],
    worked: (v) => {
      const buyers = v("dayLength") / v("customerInterval");
      const profit = buyers * (v("price") - v("unitCost")) - v("rent");
      return [["customersPerDay", round(buyers), "customers", "dayLength / customerInterval"], ["firstDayProfit", round(profit), "coins", "customersPerDay x (price - unitCost) - rent"], ["breakEvenCustomers", Math.ceil(v("rent") / (v("price") - v("unitCost"))), "customers", "rent / (price - unitCost), rounded up"], ["daysToFirstUpgrade", Math.max(1, Math.ceil((v("upgradeCost") - v("startMoney")) / profit)), "days", "(upgradeCost - startMoney) / firstDayProfit, rounded up"], ["busyShare", round(v("serveTime") / v("customerInterval")), "x", "serveTime / customerInterval. Over 1 means the queue only grows"], ["upgradesUntilQueue", Math.ceil(Math.log(v("serveTime") / v("customerInterval")) / Math.log(v("upgradeDemand"))), "demand upgrades", "After this many, faster serving is the next thing to buy"], ["upgradeCostAt1_2_3", curve(v("upgradeCost"), v("upgradeGrowth"), [1, 2, 3]), "coins", "upgradeCost x upgradeGrowth ^ (number - 1)"]];
    },
    tuneFirst: "busyShare. Keep it from 0.6 to 0.9 on day 1 so the player is busy but not drowning.",
    modules: [["Customers", "arrive, queue, patience"], ["Service", "work time, stock"], ["Economy", "money, day report, no drawing"], ["Upgrades", "table with one effect each"]],
    steps: [["Write one day as a simulation with no drawing", "The test day ends with about {=firstDayProfit} profit when every customer is served"], ["Show customers walking in, a queue and the serving action by the {hero}", "You can point at the slowest part just by looking"], ["Add the end of day report", "Every coin is explained: the lines add up to the change in money"], ["Add 3 upgrades from a table", "The first is affordable after {=daysToFirstUpgrade}, and each one moves the slow part somewhere else"]],
    art: [["{hero}", 1, 1.5, 1, "idle, work, happy"], ["Customers", 1, 1.5, 3, "walk, wait, angry"], ["Counter, tools and goods for {place}", 1.5, 1.5, 6, "level 1 and level 2"], ["Room background", 20, 11, 1, "with space to grow"], ["Mood and money icons", 0.5, 0.5, 4, ""]],
    sounds: "door, serve, coins, customer leaves, day end",
    juice: ["Coins jump from the customer to the total", "Patience shows as a face, not only a bar", "New upgrade lands with a thump and dust", "Day report counts up line by line"],
    load: "Update customers 10 times a second and move them smoothly in between",
    access: ["Pause at any time and still give orders", "Show money changes as text, not only colour"],
    save: ["day", "money", "upgrades", "settings"],
    ask: "What was slowing you down, and what did you buy to fix it?",
    lend: "one shop loop: earn, find the slow part, upgrade it",
  },
  fighting: {
    label: "Fighting",
    names: ["fighting game", "fighting", "fighter", "street fighter", "mortal kombat", "tekken", "smash bros", "brawler", "beat em up", "1v1 fight", "boxing", "sumo", "wrestling"],
    hints: ["fight", "fights", "punch", "punches", "kick", "kicks", "duel", "sword"],
    nouns: ["fighter", "a rival", "rounds", "a rooftop ring"],
    dim: "2d", kind: "action", size: 2, scheme: "fight",
    loop: "Find the right distance, guess what the {foe} will do, land or block, press the advantage, win the round.",
    goal: "One fighter mirrored on both sides in {place}: walk, jump, block, light, heavy, throw, best of 3 rounds.",
    build: ["Walk, jump and crouch at a fixed 60 steps a second", "Light and heavy attack with hit boxes you can see in a debug view", "Block by holding back", "Health, rounds and a timer", "A throw that beats block", "A training mode with a dummy", "A simple computer rival"],
    leave: ["A second fighter", "Special move motions", "Long combos", "Online play"],
    rows: [["walkSpeed", 3.5, "V", "Backwards at 80%"], ["playerHealth", 100, "hp", ""], ["roundTime", 60, "s", ""], ["lightStartup", 5, "frames", "At 60 frames a second"], ["lightActive", 3, "frames", ""], ["lightRecovery", 8, "frames", ""], ["lightDamage", 5, "hp", ""], ["lightHitstun", 16, "frames", ""], ["lightBlockstun", 9, "frames", ""], ["heavyStartup", 12, "frames", ""], ["heavyActive", 4, "frames", ""], ["heavyRecovery", 20, "frames", ""], ["heavyDamage", 14, "hp", ""], ["heavyHitstun", 26, "frames", ""], ["heavyBlockstun", 16, "frames", ""], ["throwStartup", 6, "frames", "Cannot be blocked"]],
    jump: true,
    worked: (v) => {
      const left = (move: string) => v(`${move}Active`) - 1 + v(`${move}Recovery`);
      return [["lightOnHit", v("lightHitstun") - left("light"), "frames", "hitstun - (active - 1 + recovery). At least lightStartup means two lights link"], ["lightOnBlock", v("lightBlockstun") - left("light"), "frames", "blockstun - (active - 1 + recovery). Near zero is safe"], ["heavyOnHit", v("heavyHitstun") - left("heavy"), "frames", "same formula"], ["heavyOnBlock", v("heavyBlockstun") - left("heavy"), "frames", "same formula. Lower than -lightStartup, so a blocked heavy is punished"], ["heaviesToWin", Math.ceil(v("playerHealth") / v("heavyDamage")), "hits", "playerHealth / heavyDamage"], ["reactToHeavy", round((v("heavyStartup") / 60) * 1000), "ms", "heavyStartup / 60. Fast for a pure reaction, so the wind-up pose must be clear"]];
    },
    tuneFirst: "light attack range and lightStartup in training mode, before heavy, jump or throw.",
    modules: [["FighterState", "one state at a time, frame counts"], ["HitBoxes", "attack and body boxes per frame"], ["MatchRules", "rounds, timer, health"], ["InputHistory", "last 10 frames of input"]],
    steps: [["Run the game at a fixed 60 steps a second and move two boxes", "Walking across the ring takes the same time on a slow and a fast screen"], ["Add light and heavy from frame tables, with a debug view of the boxes", "Two lights link on hit, and a blocked heavy loses to a light every time"], ["Add block, throw, health and rounds", "Block beats attack, throw beats block, attack beats throw, tested in all three pairs"], ["Add a dummy, then a simple rival that sometimes waits", "A new player wins 1 round in their first 5 minutes"]],
    art: [["{hero} poses", 3, 3.5, 1, "idle, walk, jump, crouch, light, heavy, block, hurt, win: about 40 frames"], ["{foe} recolour or second look", 3, 3.5, 1, "must differ in outline too"], ["Ring background: {place}", 24, 11, 1, "calm behind the fighters"], ["Hit sparks", 1.5, 1.5, 2, "hit and block look different"]],
    sounds: "swing, light hit, heavy hit, block, round call",
    juice: ["Freeze both fighters 4 frames on light and 8 on heavy", "Shake the struck fighter, not the camera", "Different spark and sound for hit and block", "Slow the last hit of a round to 40% for 0.6 s"],
    load: "Keep one step under 4 ms so input delay stays low",
    access: ["Every move on one button, no motions needed", "Different sounds for hit, block and throw"],
    save: ["key bindings", "round and rival settings"],
    ask: "Why did you lose that round?",
    lend: "attack, block and throw where each beats one other",
  },
  rhythm: {
    label: "Rhythm",
    names: ["rhythm", "rhythm game", "music game", "guitar hero", "osu", "beat saber", "dance game", "friday night funkin", "fnf", "piano tiles", "ddr"],
    hints: ["beat", "beats", "drum", "drums", "dance", "song", "songs"],
    nouns: ["drummer", "missed beats", "combo", "a small stage"],
    dim: "2d", kind: "action", size: 1, scheme: "lanes",
    loop: "Hear the beat, see the note arrive, hit it on time, keep the combo, try for a cleaner run.",
    goal: "One song of 60 to 90 seconds with 2 difficulty charts and a score.",
    build: ["One song that starts on time, with a clock read from the audio", "Notes that arrive on 4 lanes", "Judging: perfect, good, miss", "Combo, score and a result screen", "A timing setup screen for sound and screen delay", "An easy chart and a normal chart", "Hold notes"],
    leave: ["A chart editor", "Songs you have no rights to", "Many songs", "Score sharing online"],
    rows: [["bpm", 120, "beats/min", "Read it from your song"], ["lanes", 4, "lanes", ""], ["perfectWindow", 45, "ms either side", ""], ["goodWindow", 90, "ms either side", "Outside it is a miss"], ["travelTime", 1.5, "s", "Note on screen before the hit"], ["laneLength", 8, "L", "Spawn to hit line"], ["songLength", 75, "s", ""], ["notesPerBeatEasy", 0.5, "notes", ""], ["notesPerBeatNormal", 1, "notes", ""], ["missDrain", 8, "health", "Out of 100"], ["hitGain", 2, "health", ""], ["delayRange", 200, "ms either side", "Setup slider"]],
    worked: (v) => {
      const beat = 60 / v("bpm");
      return [["beat", round(beat), "s", "60 / bpm"], ["closestNotes", round(beat / 2), "s", "Half a beat. Must stay above twice goodWindow so one press cannot hit two notes"], ["noteSpeed", round(v("laneLength") / v("travelTime")), "V", "laneLength / travelTime"], ["notesInNormalChart", Math.round((v("songLength") / beat) * v("notesPerBeatNormal")), "notes", "songLength / beat x notesPerBeatNormal"], ["missesInARowToFail", Math.ceil(100 / v("missDrain")), "misses", "100 / missDrain"], ["hitsToEarnBackAMiss", Math.ceil(v("missDrain") / v("hitGain")), "hits", "missDrain / hitGain"]];
    },
    tuneFirst: "the delay setting on your own device, then goodWindow. Never judge timing before the delay is set.",
    modules: [["SongClock", "time from the audio, never from frames"], ["Chart", "notes as beat and lane"], ["Judge", "windows, combo, score"], ["DelaySetup", "tap test, stored offset"]],
    steps: [["Play the song and print the beat number from the audio clock", "After a full song and one pause, the count is still on the beat"], ["Draw notes whose position comes from song time only", "Drop to 30 frames a second: notes still cross the line on the beat"], ["Judge presses and add the delay setup", "Auto play scores 100% perfect, and tapping by ear averages near zero after setup"], ["Write the easy and normal charts by ear, on the beat", "A first-time player finishes easy, and misses cluster in the parts you meant to be hard"]],
    art: [["Notes", 1, 0.5, 4, "one shape per lane"], ["Hit line and lanes", 6, 9, 1, "high contrast"], ["{hero} on stage", 4, 5, 1, "4 poses on the beat"], ["Background of {place}", 20, 11, 1, "moves with the beat, stays dim"]],
    sounds: "the song, hit tick, miss, result. Make it, license it or have written permission",
    juice: ["Hit line pulses on every beat", "Show early or late on a good hit", "Combo number grows at 10, 25 and 50", "Lower the song's treble for 0.3 s on a miss"],
    load: "Decode the song before play starts and keep 60 frames a second or more",
    access: ["Delay setup shown on first run", "Offer no-fail mode and fewer lanes"],
    save: ["delay offset", "best score and rank per chart"],
    ask: "Did any note feel early or late, and where?",
    lend: "actions that score higher on the beat",
  },
  trivia: {
    label: "Trivia or quiz",
    names: ["trivia", "quiz", "quizz", "quiz game", "trivia game", "kahoot", "jeopardy", "who wants to be a millionaire", "guess the", "flash cards", "flashcards", "geoguessr", "guessing game"],
    hints: ["questions", "question", "guess", "answers", "facts", "teach", "teaches", "learn", "revise", "revision", "fractions", "times tables", "maths", "math", "practise", "practising", "verbs", "vocabulary"],
    nouns: ["host", "the clock", "points", "a quiz stage"],
    dim: "2d", kind: "ui", size: 1, scheme: "choose",
    loop: "Read, pick before the clock runs out, learn the answer, keep the streak, beat your score.",
    goal: "10 questions about {topic} from a bank of 40, with a score to share.",
    build: ["One question, 4 answers, one right", "Show the right answer and one line of why", "Score, streak and a result screen", "A bank of 40 checked questions in one file", "Time bonus", "No repeats until the bank is used up", "A share text without spoilers"],
    leave: ["Questions sent in by players", "Live rooms", "Many topics", "Accounts"],
    rows: [["questions", 10, "per round", ""], ["bankSize", 40, "questions", ""], ["choices", 4, "answers", ""], ["answerTime", 15, "s", ""], ["revealTime", 3, "s", "Right answer and why"], ["basePoints", 100, "points", ""], ["speedBonus", 50, "points at most", "Falls to 0 over answerTime"], ["streakBonus", 10, "points per step", "Up to 5 steps"]],
    worked: (v) => {
      let streak = 0;
      for (let at = 0; at < v("questions"); at += 1) streak += Math.min(at, 5) * v("streakBonus");
      return [["longestRound", v("questions") * (v("answerTime") + v("revealTime")), "s", "questions x (answerTime + revealTime)"], ["topScore", v("questions") * (v("basePoints") + v("speedBonus")) + streak, "points", "Every answer right and instant, with streaks"], ["scoreByGuessing", round((v("questions") * v("basePoints")) / v("choices")), "points", "questions x basePoints / choices, before bonuses"], ["roundsBeforeRepeat", Math.floor(v("bankSize") / v("questions")), "rounds", "bankSize / questions"]];
    },
    tuneFirst: "question order. Put two easy ones first and drop any question that everyone or no one gets.",
    modules: [["QuestionBank", "question, answers, why, source"], ["Round", "order, timer, streak, no drawing"], ["AnswerButtons", "states: idle, picked, right, wrong"], ["Result", "score, best, share text"]],
    steps: [["Write 40 questions about {topic} as data, each with a source link and the date checked", "A second person can confirm each answer from its source, and no question has two right answers"], ["Build one question with 4 shuffled answers and the reveal", "The right answer is spread over all 4 places in 40 questions"], ["Add the timer, streak and result", "Doing nothing ends the question by itself. A round takes at most {=longestRound}"], ["Add no-repeat order and best score", "{=roundsBeforeRepeat} play with no question seen twice"]],
    art: [["Answer button states", 8, 1.5, 4, "idle, picked, right (tick), wrong (cross)"], ["Pictures for {topic}", 8, 4.5, 10, "own work or licensed, with credit"], ["Host: {hero}", 4, 5, 1, "ask, right, wrong"], ["Timer ring", 1.5, 1.5, 1, "shape and number"]],
    sounds: "pick, right, wrong, last 3 seconds, result",
    juice: ["Hold 0.4 s between the pick and the answer", "Score counts up, never jumps", "Streak flame grows at 3 and 5", "Timer ticks louder in the last 3 s"],
    load: "Load the next question's picture while the current one is on screen",
    access: ["Option to turn the timer off or double it", "Mark right and wrong with a tick, a cross and words"],
    save: ["best score", "questions already seen"],
    ask: "Which question felt unfair or wrong?",
    lend: "a question that opens the next part",
  },
  obby: {
    label: "Obby (obstacle course)",
    names: ["obby", "obstacle course", "tower of hell", "parkour", "parkour map", "parkour game", "only up", "fall guys"],
    hints: ["obstacles", "checkpoints", "lava"],
    nouns: ["jumper", "lava blocks", "trophies", "a floating course"],
    dim: "3d", kind: "action", size: 1, scheme: "run_jump",
    loop: "See the next jump, try it, fall, come back at the checkpoint at once, get one stage further.",
    goal: "10 stages through {place} with {foe}, a checkpoint on each and a finish.",
    build: ["10 stages made of simple parts", "A checkpoint on every stage and a fast respawn", "Touching {foe} sends you back", "A stage counter on screen", "3 obstacle ideas, each taught before it is mixed", "A finish with a prize", "10 more stages that mix the ideas"],
    leave: ["Skip-stage sales", "Pets", "A second course", "Jumps that need tricks"],
    rows: [["runSpeed", 5.4, "V", ""], ["stages", 10, "stages", ""], ["stageTime", 25, "s", "Clean run of one stage"], ["respawnTime", 1, "s", "Fall to standing again"], ["platformSize", 2, "L", "Early stages, square"], ["smallPlatform", 0.8, "L", "Last stages"], ["movingPlatformSpeed", 2, "V", "Slower than running"], ["movingPlatformPause", 0.6, "s", "At each end"]],
    jump: true,
    worked: (v) => [["cleanRun", round((v("stages") * v("stageTime")) / 60), "min", "stages x stageTime / 60"], ["movingShare", round(v("movingPlatformSpeed") / v("runSpeed")), "x", "movingPlatformSpeed / runSpeed. Under 0.5 lets the player catch up"]],
    tuneFirst: "gap sizes, one stage at a time, on a phone with touch controls: that is the hardest way to jump.",
    modules: [["Checkpoints", "touch, order, respawn place"], ["KillParts", "{foe} by tag, one script for all"], ["MovingParts", "path, speed, pause"], ["StageBoard", "stage number and best"]],
    steps: [["Build a flat test strip with gaps from half of {=safeGap} up to {=jumpDistance}", "Gaps up to {=safeGap} are cleared 9 times in 10 on a phone. If not, lower safeGap"], ["Add checkpoints and respawn", "After a fall you stand on the last checkpoint in about {=respawnTime}, facing the next jump"], ["Build stages 1 to 5: each idea alone, large platforms", "A new player reaches stage 5 without help"], ["Build stages 6 to 10: mix two ideas, smaller platforms", "Log falls by stage: no stage causes more than 3 times the falls of the one before it"]],
    art: [["Platform set for {place}", 2, 0.5, 6, "reuse with new colours"], ["{foe}", 2, 0.5, 2, "glow and pattern, not only red"], ["Checkpoint", 2, 2, 1, "off and on states"], ["Finish: {prize}", 3, 3, 1, ""]],
    sounds: "checkpoint, fall, finish, moving part, music loop",
    juice: ["Checkpoint lights up and chimes", "Stage number pops when it goes up", "Confetti at the finish for everyone in view", "Arrow or light shows the next platform for 1 s after a respawn"],
    load: "Reuse the same few parts, and switch off shadows on small ones",
    access: ["Do not mark danger with red alone", "Keep a wide path past any flashing part"],
    save: ["highest stage", "finishes", "best time"],
    ask: "Which stage made you want to stop?",
    lend: "a checkpoint every 25 seconds and a fast respawn",
  },
  first_person_shooter: {
    label: "First-person shooter",
    names: ["fps", "first person shooter", "first person", "doom", "call of duty", "counter strike", "valorant", "fortnite", "battle royale", "3d shooter", "halo", "third person shooter", "zombie shooter 3d"],
    hints: ["sniper", "headshot", "rifle"],
    nouns: ["marine", "sentries", "ammo", "an empty station"],
    dim: "3d", kind: "action", size: 3, scheme: "first_person",
    loop: "Peek, pick a target, shoot, reload behind cover, push to the next room.",
    goal: "3 rooms in {place} with one weapon and 8 {foe}, finished in about 4 minutes.",
    build: ["Look and move with a sensitivity setting", "One weapon: fire, reload, ammo count", "One enemy that sees, reacts and shoots", "Health, death and restart at the room door", "3 rooms with cover", "A headshot bonus", "A second enemy that rushes"],
    leave: ["More weapons", "Matches against people", "Vehicles", "Destructible walls"],
    rows: [["moveSpeed", 5.5, "V", ""], ["sprintSpeed", 8, "V", ""], ["fieldOfView", 90, "deg wide", "Slider from 70 to 110"], ["fireInterval", 0.12, "s", ""], ["bulletDamage", 20, "hp", "Hits at once, no travel time"], ["headshotBonus", 2, "x", ""], ["magazine", 30, "shots", ""], ["reloadTime", 1.8, "s", ""], ["enemyHealth", 100, "hp", ""], ["enemyReaction", 0.5, "s", "From seeing you to the first shot"], ["enemyDamagePerSecond", 15, "hp/s", "Average, counting misses"], ["playerHealth", 100, "hp", ""], ["healDelay", 5, "s", "No damage for this long, then heal"]],
    worked: (v) => {
      const shots = Math.ceil(v("enemyHealth") / v("bulletDamage"));
      return [["shotsToKill", shots, "shots", "enemyHealth / bulletDamage, rounded up"], ["timeToKill", round((shots - 1) * v("fireInterval")), "s", "(shotsToKill - 1) x fireInterval, all shots hit"], ["headshotsToKill", Math.ceil(v("enemyHealth") / (v("bulletDamage") * v("headshotBonus"))), "shots", "enemyHealth / (bulletDamage x headshotBonus)"], ["killsPerMagazine", Math.floor(v("magazine") / shots), "kills", "magazine / shotsToKill, no misses"], ["timeToDieToOne", round(v("enemyReaction") + v("playerHealth") / v("enemyDamagePerSecond")), "s", "enemyReaction + playerHealth / enemyDamagePerSecond"], ["timeToDieToThree", round(v("enemyReaction") + v("playerHealth") / (3 * v("enemyDamagePerSecond"))), "s", "Same with 3 enemies. Longer than one reload, so cover works"]];
    },
    tuneFirst: "look sensitivity and one enemy in one room. Then enemyReaction.",
    modules: [["LookAndMove", "camera, walk, sprint"], ["Weapon", "fire timer, ray hit, reload"], ["EnemyBrain", "idle, alert, shoot, cover"], ["RoomFlow", "doors, spawns, restart point"]],
    steps: [["Build look and move in one grey room", "Turning feels the same at 30 and 120 frames a second"], ["Add the weapon against still targets", "A target falls in {=shotsToKill} to the body, and the hit mark shows only on a real hit"], ["Add {foe} that react after {=enemyReaction}", "One enemy alone needs about {=timeToDieToOne} to beat you. You never die to something behind you with no sound"], ["Build 3 rooms with cover every 4 to 6 metres", "A first-time player finishes, and can name where they took cover"]],
    art: [["{foe}", 1, 1.8, 1, "about 5,000 triangles. Idle, walk, shoot, hurt, die"], ["Weapon in view", 0.8, 0.3, 1, "about 5,000 triangles. Fire, reload"], ["Room kit for {place}", 4, 3, 10, "wall, door, floor, cover, on a grid"], ["Hit mark and aim point", 0, 0, 2, "2 px lines, with an outline"]],
    sounds: "shot, reload, hit mark, enemy alert, footsteps, hurt",
    juice: ["Weapon kicks back 2 cm and returns in 0.1 s", "Hit mark with a sound, a different one for a kill", "Show the direction of damage at the screen edge", "Lower other sounds for 0.5 s when badly hurt"],
    load: "Bake lights for still rooms and keep moving lights to 2 in view",
    access: ["Sliders for field of view, sensitivity and camera sway, with sway off allowed", "Subtitles for enemy calls, with direction"],
    save: ["room reached", "settings", "best time"],
    ask: "Did you ever not know where the shots came from?",
    lend: "cover, reload and an enemy that reacts",
  },
  rpg: {
    label: "Role-playing game",
    names: ["rpg", "jrpg", "role playing game", "role playing", "roleplaying game", "pokemon", "final fantasy", "undertale", "zelda", "skyrim", "mmo", "mmorpg", "adventure game", "monster catching", "creature collector", "quest game"],
    hints: ["quest", "quests", "level up", "hero", "magic", "adventure"],
    nouns: ["young hero", "wild beasts", "experience", "a border village"],
    dim: "2d", kind: "action", size: 3, scheme: "walk_use",
    loop: "Explore, meet {foe}, choose attack, skill or item, gain a level, reach a place that was too hard before.",
    goal: "One village, one field and one boss in {place}, about 20 minutes, 3 levels gained.",
    build: ["Walk around one small map and talk to 3 people", "Turn battles with attack, skill and item", "One enemy type: {foe}", "Experience and 3 levels", "One quest with a start, a change and a reward", "A boss that needs level 3", "A shop with 3 items"],
    leave: ["A party of several heroes", "A second area", "Gear with random stats", "Side quests"],
    rows: [["walkSpeed", 4, "V", ""], ["playerHealth", 50, "hp", "Level 1"], ["attackDamage", 10, "hp", "Level 1"], ["enemyHealth", 30, "hp", ""], ["enemyAttack", 6, "hp", ""], ["statGrowth", 1.2, "x per level", "Player health and damage"], ["xpPerEnemy", 20, "xp", ""], ["xpToLevel2", 100, "xp", ""], ["xpGrowth", 1.4, "x per level", "Curve"], ["potionHeal", 25, "hp", ""], ["bossHealth", 120, "hp", ""], ["bossAttack", 14, "hp", ""]],
    worked: (v) => {
      const turns = Math.ceil(v("enemyHealth") / v("attackDamage"));
      const loss = (turns - 1) * v("enemyAttack");
      const at3 = v("statGrowth") ** 2;
      const bossTurns = (scale: number) => Math.ceil(v("bossHealth") / (v("attackDamage") * scale));
      return [["turnsPerFight", turns, "turns", "enemyHealth / attackDamage, rounded up"], ["healthLostPerFight", loss, "hp", "(turnsPerFight - 1) x enemyAttack, player goes first"], ["fightsOnFullHealth", Math.floor((v("playerHealth") - 1) / loss), "fights", "playerHealth / healthLostPerFight, without dying"], ["fightsToLevel2", Math.ceil(v("xpToLevel2") / v("xpPerEnemy")), "fights", "xpToLevel2 / xpPerEnemy"], ["fightsToLevel3", Math.ceil((v("xpToLevel2") * (1 + v("xpGrowth"))) / v("xpPerEnemy")), "fights in total", "Both levels / xpPerEnemy"], ["bossDamageTakenAtLevel1", (bossTurns(1) - 1) * v("bossAttack"), "hp", "Far above playerHealth, so level 1 loses"], ["bossDamageTakenAtLevel3", (bossTurns(at3) - 1) * v("bossAttack"), "hp", "Against the health below plus potions"], ["healthAtLevel3", round(v("playerHealth") * at3), "hp", "playerHealth x statGrowth ^ 2"]];
    },
    tuneFirst: "fightsOnFullHealth. Between 3 and 5 makes a rest feel earned.",
    modules: [["MapWalk", "tiles, doors, talking"], ["Battle", "turns and effects, no drawing"], ["Growth", "experience and levels"], ["QuestState", "flags and dialogue by state"]],
    steps: [["Write the battle as plain functions and simulate 1,000 fights", "The result matches the table: {=turnsPerFight} and {=healthLostPerFight} lost per fight"], ["Build the map walk and talking", "You cannot get stuck on a corner, and no talk box opens twice"], ["Add levels, potions and the field with {foe}", "Level 2 comes after about {=fightsToLevel2}"], ["Add the quest and the boss", "The boss beats a level 1 player, and a level 3 player with 2 or 3 potions wins"]],
    art: [["{hero}", 1, 1.5, 1, "walk 4 directions x 4 frames, battle pose"], ["{foe}", 3, 3, 1, "idle, hit"], ["Boss", 5, 5, 1, "idle, hit, big attack"], ["Tile set for {place}", 1, 1, 32, "ground, houses, field"], ["People", 1, 1.5, 3, "2 frames"]],
    sounds: "menu move, attack, hit, level up, map loop, battle loop",
    juice: ["Damage numbers pop and fall", "Level up fills the bar, then flashes the new stats", "Enemy blinks and fades in 0.4 s", "Short screen wipe into battle, under 0.6 s"],
    load: "Keep one map in memory and load the next at the door",
    access: ["Text speed and text size settings", "Remember the last menu choice and allow auto attack"],
    save: ["place on the map", "level, health, experience", "bag", "quest flags"],
    ask: "What are you trying to do right now, and why?",
    lend: "levels that make an old problem easy",
  },
  arcade: {
    label: "One-screen arcade game",
    names: ["arcade", "arcade game", "asteroids", "maze chase", "pacman", "pac man", "crossy road", "frogger", "cross the road", "crossing the road", "one screen game", "dodge game", "dodging game", "pinball", "catching game", "whack a mole", "agar io", "io game", "fruit ninja", "simon says", "simon game", "bomberman", "slot machine", "spin the wheel", "prize wheel", "stealth", "stealth game", "sneaking game"],
    hints: ["dodge", "dodges", "dodging", "avoid", "avoids", "avoiding", "catch", "catches", "catching", "collect", "collects", "collecting", "eat", "eats", "eating"],
    nouns: ["pilot", "falling rocks", "stars", "a field of stars"],
    dim: "2d", kind: "action", size: 1, scheme: "twin_stick",
    loop: "Dodge {foe}, risk a detour for {prize}, last longer than before, restart.",
    goal: "One screen of {place} where a first run lasts 20 to 40 seconds and every run ends with a score.",
    build: ["Move the {hero} in 8 directions, kept on screen", "{foe} that enter from the edges", "{prize} to pick up for points", "Hits, game over and one-press restart", "Spawn speed that climbs to a floor", "Best score", "A second {foe} pattern"],
    leave: ["Levels", "A shop", "Story", "More than one screen"],
    rows: [["moveSpeed", 6, "V", ""], ["foeSpeed", 3, "V", "Half of the player"], ["screenWidth", 20, "L", "Play area"], ["spawnInterval", 1, "s", "At the start"], ["spawnFloor", 0.35, "s", "Never faster"], ["rampEvery", 10, "s", ""], ["rampCut", 0.92, "x", "Multiply spawnInterval at each ramp"], ["lives", 3, "hits", ""], ["safeTime", 1, "s", "No damage after a hit"], ["prizeEvery", 3, "s", ""], ["prizePoints", 10, "points", "Plus 1 point a second"]],
    worked: (v) => {
      const cross = v("screenWidth") / v("foeSpeed");
      return [["foeCrossTime", round(cross), "s", "screenWidth / foeSpeed"], ["foesOnScreenAtStart", round(cross / v("spawnInterval"), 2), "foes", "foeCrossTime / spawnInterval"], ["foesOnScreenAtFloor", round(cross / v("spawnFloor"), 2), "foes", "foeCrossTime / spawnFloor"], ["timeToFloor", Math.ceil(Math.log(v("spawnFloor") / v("spawnInterval")) / Math.log(v("rampCut"))) * v("rampEvery"), "s", "Ramps needed x rampEvery. Most runs end before this"], ["playerCrossTime", round(v("screenWidth") / v("moveSpeed")), "s", "screenWidth / moveSpeed"]];
    },
    tuneFirst: "moveSpeed with no danger on screen, then spawnInterval.",
    modules: [["PlayerControl", "move, screen edges"], ["Spawner", "ramp and entry points"], ["Collisions", "circles, not pixels"], ["Score", "points, best"]],
    steps: [["Move the {hero} around an empty screen", "Crossing the screen takes about {=playerCrossTime} and stopping feels instant"], ["Send in {foe} from the edges with a short warning mark", "Nothing appears on top of you, and about {=foesOnScreenAtStart} are in play in the first seconds"], ["Add {prize}, score and hits", "You sometimes take a risk for one and regret it"], ["Add the ramp, game over and restart", "Your own runs last 30 to 90 seconds, and a restart is one press"]],
    art: [["{hero}", 1, 1, 1, "2 frames and a hurt state"], ["{foe}", 1, 1, 2, "2 sizes, clear outline"], ["{prize}", 0.6, 0.6, 1, "pulse 4 frames"], ["Background of {place}", 20, 11, 1, "darker and flatter than the pieces"]],
    sounds: "pick up, hit, near miss, game over, new best",
    juice: ["Award and show 2 points for a near miss", "Freeze 0.08 s and shake 0.2 s on a hit", "Pick-up sound rises in a quick chain", "Trail of 5 fading copies behind the {hero}"],
    load: "Pool {foe} and {prize}: 40 made once at load",
    access: ["Offer a slower mode at 75%", "Hit area 20% smaller than the picture"],
    save: ["best score"],
    ask: "Was the last hit your fault?",
    lend: "a score, a ramp and a one-press restart",
  },
  tap_to_fly: {
    label: "Tap to fly",
    names: ["flappy bird", "flappy", "flap", "flapping", "helicopter game", "tap to fly"],
    hints: ["fly", "flies through", "flying"],
    nouns: ["bird", "pipes", "gates passed", "the harbour"],
    dim: "2d", kind: "action", size: 1, scheme: "one_button",
    loop: "Tap to stay up, thread the gap in {foe}, count one more, clip an edge, tap to go again.",
    goal: "One endless sky over {place} where a new player passes 3 to 5 gaps in the first minute of tries.",
    build: ["Gravity and one flap", "Pairs of {foe} with a gap", "One point for each gap", "Crash and one-tap restart", "Best score", "A ready state that waits for the first tap", "Gap height that shrinks a little after 10 points"],
    leave: ["Power ups", "Characters to unlock", "Moving gaps", "Lives"],
    rows: [["gravity", 31, "A", ""], ["flapVelocity", 8.8, "V", "Set, do not add, on each tap"], ["maxFallSpeed", 12, "V", ""], ["scrollSpeed", 3.5, "V", ""], ["gapHeight", 3.4, "L", ""], ["gapSpacing", 5.6, "L", "From one pair to the next"], ["gapShift", 2.4, "L", "Largest up or down change between two gaps"], ["hitRadius", 0.35, "L", "Smaller than the picture"]],
    worked: (v) => {
      const height = v("flapVelocity") ** 2 / (2 * v("gravity"));
      return [["flapHeight", round(height), "L", "flapVelocity ^ 2 / (2 x gravity)"], ["flapRiseTime", round(v("flapVelocity") / v("gravity")), "s", "flapVelocity / gravity"], ["levelTapGap", round((2 * v("flapVelocity")) / v("gravity")), "s", "2 x flapVelocity / gravity: tap at this pace to stay level"], ["timeBetweenGaps", round(v("gapSpacing") / v("scrollSpeed")), "s", "gapSpacing / scrollSpeed"], ["spareRoom", round(v("gapHeight") - height - 2 * v("hitRadius")), "L", "gapHeight - flapHeight - 2 x hitRadius. At zero the gap cannot be passed safely"]];
    },
    tuneFirst: "gravity and flapVelocity with no {foe}: hovering should feel easy after 10 seconds.",
    modules: [["Flyer", "gravity, flap, tilt"], ["Gates", "pairs, gap place, reuse"], ["GameState", "ready, flying, crashed"], ["Score", "points and best"]],
    steps: [["Build gravity and the flap with no {foe}", "One tap lifts the {hero} by {=flapHeight}, and a tap every {=levelTapGap} holds it level"], ["Scroll pairs of {foe} with a gap of {=gapHeight}", "A new pair arrives every {=timeBetweenGaps} and no gap is out of reach from the last one"], ["Add scoring and the crash", "One point per pair, never two, and a brush with the picture's edge does not kill"], ["Add ready, restart and best score", "From crash to ready takes one tap and under 0.7 s, and a late tap does not skip the score"]],
    art: [["{hero}", 1, 0.75, 1, "flap 3 frames"], ["{foe}", 1.5, 8, 2, "top and bottom"], ["Ground and sky for {place}", 20, 11, 2, "tile sideways"], ["Score digits", 0.6, 1, 10, "outlined"]],
    sounds: "flap, point, crash, new best",
    juice: ["Tilt up 25 degrees on a flap and down to 80 in a fall", "White flash for 0.05 s on a crash", "Ground keeps moving in the ready state", "Score pops 120% on each point"],
    load: "Three pairs of {foe} are enough: move the one that leaves back to the right",
    access: ["Tap anywhere, any key, any button", "Offer a wider gap and slower scroll"],
    save: ["best score"],
    ask: "How many tries before you wanted to stop?",
    lend: "one button that fights gravity",
  },
  snake: {
    label: "Snake",
    names: ["snake", "snake game", "nokia snake", "slither", "slither io"],
    hints: [],
    nouns: ["snake", "its own tail", "apples", "a walled garden"],
    dim: "2d", kind: "action", size: 1, scheme: "grid_move",
    loop: "Steer to {prize}, grow, run out of room, plan a longer path, crash, go again.",
    goal: "One board in {place} with growth, a speed curve and a best score.",
    build: ["Grid movement on a fixed step", "Turn queue so two quick turns both work", "{prize} on a free cell, growth by one", "Crash into walls or tail, restart", "Speed that climbs to a floor", "Best score", "A mode where edges wrap"],
    leave: ["Rivals", "Mazes", "Power ups", "Skins"],
    rows: [["gridWidth", 20, "cells", ""], ["gridHeight", 15, "cells", ""], ["stepInterval", 0.15, "s", "One cell at the start"], ["stepCut", 0.97, "x per food", "Speed curve"], ["stepFloor", 0.07, "s", "Never faster"], ["startLength", 3, "cells", ""], ["growth", 1, "cells per food", ""], ["turnQueue", 2, "turns", "Stored presses"]],
    worked: (v) => {
      const foods = Math.ceil(Math.log(v("stepFloor") / v("stepInterval")) / Math.log(v("stepCut")));
      return [["timeToCross", round(v("gridWidth") * v("stepInterval")), "s", "gridWidth x stepInterval"], ["timeToCrossAtFloor", round(v("gridWidth") * v("stepFloor")), "s", "gridWidth x stepFloor"], ["foodsToTopSpeed", foods, "foods", "Steps of stepCut from stepInterval to stepFloor"], ["boardFilledThen", round((v("startLength") + foods * v("growth")) / (v("gridWidth") * v("gridHeight"))), "x", "Snake length / cells at top speed"]];
    },
    tuneFirst: "stepInterval. Then stepCut, so speed and length get hard at different times.",
    modules: [["Grid", "cells, free cell pick, no drawing"], ["SnakeBody", "step, grow, crash"], ["TurnQueue", "stored turns, no reverse"], ["Score", "points and best"]],
    steps: [["Write the board and one step as plain functions with tests", "A turn straight back is ignored, and two quick turns make a U shape"], ["Draw it and run steps on a fixed timer", "Crossing the board takes about {=timeToCross} at the start"], ["Add {prize} and growth", "Food never lands on the snake, even with 10 free cells left"], ["Add the speed curve, crash and restart", "Top speed arrives after {=foodsToTopSpeed}"]],
    art: [["{hero} head, body, turn and tail", 1, 1, 4, "rotate for directions"], ["{prize}", 1, 1, 1, "pulse 2 frames"], ["Board of {place}", 20, 15, 1, "two close tones in a check"], ["Wall edge", 1, 1, 2, ""]],
    sounds: "eat, turn (very quiet), crash, new best",
    juice: ["Slide between cells instead of jumping", "A bulge travels down the body after food", "Head opens its mouth one cell from food", "Body turns to dots, tail first, on a crash"],
    load: "Redraw only the cells that changed, or the whole board at this size",
    access: ["Swipe, arrow keys and on-screen buttons", "Offer a fixed slow speed"],
    save: ["best score per mode"],
    ask: "Did a turn ever not register?",
    lend: "a trail that gets in your own way",
  },
  paddle_and_ball: {
    label: "Paddle and ball",
    names: ["breakout", "arkanoid", "brick breaker", "brick breaking"],
    hints: ["paddle", "bricks", "bounce", "bounces"],
    nouns: ["paddle", "tough bricks", "bricks", "a neon hall"],
    dim: "2d", kind: "action", size: 1, scheme: "paddle",
    loop: "Read the bounce, get under the ball, aim the next hit, clear one more, face a faster ball.",
    goal: "One court in {place} with 40 bricks, 3 balls and a win.",
    build: ["Ball with a steady speed and clean bounces", "Paddle that steers the ball by where it hits", "Bricks that break and a win when all are gone", "Balls left, lose and restart", "Speed up on each paddle hit, with a cap", "Bricks that need 2 hits", "One falling bonus"],
    leave: ["Many bonuses", "Level editor", "Curved walls", "Online matches"],
    rows: [["ballSpeed", 8, "V", ""], ["ballSpeedUp", 1.02, "x per paddle hit", ""], ["ballSpeedCap", 14, "V", ""], ["paddleSpeed", 12, "V", "With keys. Pointer moves it directly"], ["paddleWidth", 2.5, "L", ""], ["courtWidth", 14, "L", ""], ["paddleToBricks", 7, "L", ""], ["maxAngle", 60, "deg from straight up", "At the paddle's ends"], ["balls", 3, "balls", ""], ["brickColumns", 8, "bricks", ""], ["brickRows", 5, "bricks", ""]],
    worked: (v) => [["bricks", v("brickColumns") * v("brickRows"), "bricks", "brickColumns x brickRows"], ["fastestReturn", round((2 * v("paddleToBricks")) / v("ballSpeed")), "s", "2 x paddleToBricks / ballSpeed, straight up and back"], ["fastestReturnAtCap", round((2 * v("paddleToBricks")) / v("ballSpeedCap")), "s", "Same at ballSpeedCap"], ["paddleCrossTime", round((v("courtWidth") - v("paddleWidth")) / v("paddleSpeed")), "s", "(courtWidth - paddleWidth) / paddleSpeed. Keep it at or under fastestReturnAtCap"], ["hitsToCap", Math.ceil(Math.log(v("ballSpeedCap") / v("ballSpeed")) / Math.log(v("ballSpeedUp"))), "paddle hits", "Steps of ballSpeedUp to the cap"]],
    tuneFirst: "ballSpeed and paddleWidth, then maxAngle. The player must be able to aim.",
    modules: [["Ball", "move in small steps, bounce"], ["Paddle", "input, hit place to angle"], ["Bricks", "grid, hits left"], ["MatchState", "balls, win, lose"]],
    steps: [["Bounce a ball in an empty court, moving in steps shorter than its radius", "At the cap speed it never passes through a wall in 5 minutes"], ["Add the paddle with the angle set by where the ball lands on it", "You can send the ball left or right on purpose 8 times in 10"], ["Add {=bricks} and the win", "One brick breaks per touch, and the last one ends the game"], ["Add balls, speed-up and restart", "A ball that bounces flat between walls gets nudged by 5 degrees and comes back"]],
    art: [["Paddle: {hero}", 2.5, 0.5, 1, "hit state"], ["Ball", 0.4, 0.4, 1, ""], ["Bricks", 1.5, 0.6, 3, "crack state for 2 hits, pattern per type"], ["Court for {place}", 14, 11, 1, "dark and flat"]],
    sounds: "paddle hit, wall, brick (rising notes), ball lost, win",
    juice: ["Brick breaks into 5 bits that fall", "Ball stretches along its path at speed", "Notes rise until the ball touches the paddle again", "Slow to 50% for the last brick"],
    load: "Test the ball against nearby bricks only",
    access: ["Pointer, keys and touch all move the paddle", "Offer a wider paddle and a slower ball"],
    save: ["best score", "level reached"],
    ask: "Could you aim, or did it feel like luck?",
    lend: "a bounce you can aim",
  },
  pong: {
    label: "Pong style duel",
    names: ["pong", "air hockey", "paddle game"],
    hints: [],
    nouns: ["left paddle", "a rival paddle", "points", "a neon hall"],
    dim: "2d", kind: "action", size: 1, scheme: "steer",
    loop: "Read the bounce, get in front, aim past {foe}, take the point, serve again.",
    goal: "One court in {place}, first to 7 points, against a computer rival or a friend on the same keys.",
    build: ["Ball with a steady speed and clean bounces", "Paddle that steers the ball by where it hits", "A rival paddle with a speed limit", "Points, serve and first to 7", "Speed up on each paddle hit, with a cap", "Two people on one device", "Three rival levels"],
    leave: ["Power ups", "Curved walls", "Online matches", "Tournaments"],
    rows: [["ballSpeed", 9, "V", "Serve speed, sideways"], ["ballSpeedUp", 1.05, "x per paddle hit", ""], ["ballSpeedCap", 18, "V", ""], ["paddleSpeed", 9, "V", ""], ["rivalSpeed", 5.5, "V", "Lower is easier. This is the difficulty setting"], ["paddleHeight", 2.5, "L", ""], ["courtWidth", 18, "L", "Paddle to paddle"], ["courtHeight", 10, "L", ""], ["maxAngle", 55, "deg", "At the paddle's ends"], ["pointsToWin", 7, "points", ""]],
    worked: (v) => {
      const travel = v("courtHeight") - v("paddleHeight");
      return [["crossTime", round(v("courtWidth") / v("ballSpeed")), "s", "courtWidth / ballSpeed, straight across"], ["crossTimeAtCap", round(v("courtWidth") / v("ballSpeedCap")), "s", "courtWidth / ballSpeedCap"], ["paddleFullMove", round(travel / v("paddleSpeed")), "s", "(courtHeight - paddleHeight) / paddleSpeed. Under crossTimeAtCap: you can reach every ball"], ["rivalFullMove", round(travel / v("rivalSpeed")), "s", "Same with rivalSpeed. Over crossTimeAtCap: it can be beaten"], ["hitsToCap", Math.ceil(Math.log(v("ballSpeedCap") / v("ballSpeed")) / Math.log(v("ballSpeedUp"))), "paddle hits", "Steps of ballSpeedUp to the cap"]];
    },
    tuneFirst: "rivalSpeed. A new player should win about half of their first matches.",
    modules: [["Ball", "move in small steps, bounce"], ["Paddle", "input, hit place to angle"], ["RivalPaddle", "follow the ball under a speed limit"], ["MatchState", "serve, points, win"]],
    steps: [["Bounce a ball in an empty court, moving in steps shorter than its radius", "At the cap speed it never passes through a wall in 5 minutes"], ["Add your paddle, with the angle set by where the ball lands on it", "The middle sends it straight and the ends send it at about {=maxAngle}"], ["Add {foe} with its own speed", "It misses a fast shot into the far corner and gets back an easy one"], ["Add serve, points and first to 7", "The serve goes to the player who lost the point, after a 1 s pause"]],
    art: [["Paddles", 0.5, 2.5, 2, "one pattern per side, not only colour"], ["Ball", 0.4, 0.4, 1, ""], ["Court for {place}", 18, 10, 1, "dark, with a centre line"], ["Score digits", 1, 1.5, 10, ""]],
    sounds: "paddle hit, wall, point, win",
    juice: ["Paddle hit rises in pitch with ball speed", "Ball stretches along its path at speed", "Freeze 0.05 s on a hit at the cap", "Court flashes the scorer's side for 0.2 s"],
    load: "Almost nothing moves: spend the budget on low input delay",
    access: ["Pointer, keys and touch all move the paddle", "Offer a taller paddle and a slower ball"],
    save: ["wins and losses", "rival level", "settings"],
    ask: "Could you aim, or did it feel like luck?",
    lend: "a rival with a speed limit",
  },
  farming: {
    label: "Farming game",
    names: ["farming game", "farm game", "farming sim", "farming simulator", "stardew", "stardew valley", "harvest moon", "hay day", "farmville", "slime rancher"],
    hints: ["farm", "farming", "crops", "harvest", "seeds"],
    nouns: ["farmer", "wilting crops", "vegetables", "a small valley farm"],
    dim: "2d", kind: "action", size: 2, scheme: "walk_use",
    loop: "Plant, water, sleep, harvest {prize}, sell, choose better seeds or a better tool for tomorrow.",
    goal: "One field at {place}, 2 crops, 1 shop and 10 short days.",
    build: ["Walk and use one tool on the tile in front", "Plant, water, grow by day, harvest", "Energy that limits a day, and sleep that ends it", "A shop that buys crops and sells seeds", "A second crop: slower and worth more", "One tool upgrade that waters 3 tiles", "One neighbour with a small request"],
    leave: ["Animals", "Fishing and mines", "Marriage or friendship levels", "A second area"],
    rows: [["walkSpeed", 4, "V", ""], ["dayLength", 300, "s", ""], ["energy", 60, "points", "Per day"], ["energyPerUse", 2, "points", "Dig, plant or water one tile"], ["startMoney", 60, "coins", ""], ["fastSeedCost", 10, "coins", ""], ["fastSellPrice", 18, "coins", ""], ["fastGrowDays", 3, "days", "Watered every day"], ["slowSeedCost", 30, "coins", ""], ["slowSellPrice", 62, "coins", ""], ["slowGrowDays", 5, "days", "Watered every day"], ["toolUpgradeCost", 150, "coins", "Water 3 tiles per use"]],
    worked: (v) => {
      const uses = Math.floor(v("energy") / v("energyPerUse"));
      const start = Math.floor(v("startMoney") / v("fastSeedCost"));
      const gain = start * (v("fastSellPrice") - v("fastSeedCost"));
      return [["usesPerDay", uses, "uses", "energy / energyPerUse"], ["tilesOnDay1", Math.floor(uses / 3), "tiles", "Dig, plant and water: usesPerDay / 3"], ["tilesKeptWatered", uses, "tiles", "Energy for watering only. The upgrade makes it 3 times as many"], ["seedsAtStart", start, "seeds", "startMoney / fastSeedCost"], ["firstHarvestGain", gain, "coins", "seedsAtStart x (fastSellPrice - fastSeedCost)"], ["fastGainPerTileDay", round((v("fastSellPrice") - v("fastSeedCost")) / v("fastGrowDays")), "coins", "(sell - seed) / grow days"], ["slowGainPerTileDay", round((v("slowSellPrice") - v("slowSeedCost")) / v("slowGrowDays")), "coins", "Better per tile, but the money is locked for longer"], ["fastReturnPerCoin", round(v("fastSellPrice") / v("fastSeedCost")), "x", "sell / seed"], ["slowReturnPerCoin", round(v("slowSellPrice") / v("slowSeedCost")), "x", "sell / seed"]];
    },
    tuneFirst: "usesPerDay against dayLength: energy should run out a little before the day does.",
    modules: [["FieldGrid", "tile state: dry, wet, planted, ready"], ["Tools", "tile in front, energy cost"], ["DayCycle", "clock, sleep, growth"], ["Shop", "prices, money"]],
    steps: [["Walk and mark the tile in front of the {hero}", "The marked tile is always the one the tool changes"], ["Add dig, plant, water and growth on sleep", "A watered fast crop is ready after {=fastGrowDays}, and a dry day adds one"], ["Add energy, the clock and sleep", "Day 1 lets you plant {=tilesOnDay1} at most, and you can always walk home with no energy"], ["Add the shop and the second crop", "After the first harvest of {=seedsAtStart} you have gained {=firstHarvestGain}"]],
    art: [["{hero}", 1, 1.5, 1, "walk 4 directions x 4 frames, 3 tool actions"], ["Crops", 1, 1, 2, "4 growth stages each"], ["Ground tiles for {place}", 1, 1, 16, "grass, dug, wet, path, fence"], ["Shop and house", 4, 4, 2, ""], ["Item and tool icons", 1, 1, 8, ""]],
    sounds: "dig, water, plant, harvest, coins, rooster",
    juice: ["Crop pops out and arcs to the bag", "Wet soil darkens at once", "Morning light fades in over 1 s", "Ready crops sway a little"],
    load: "Grow crops once per night, not every frame, and draw the field as one tile layer",
    access: ["Option for no clock: the day ends only on sleep", "Mark ready and dry with a shape as well as colour"],
    save: ["day", "money and bag", "state of each field tile", "tool level"],
    ask: "What are you planning for tomorrow?",
    lend: "something you plant today and collect in 3 days",
  },
  cozy: {
    label: "Cozy task game (tidy, grow, fish, decorate)",
    names: ["cozy game", "cosy game", "fishing game", "cleaning game", "gardening game", "decorating game", "decoration game", "dress up game", "coloring game", "colouring game", "unpacking", "powerwash", "power wash", "relaxing game", "tamagotchi", "virtual pet"],
    hints: ["cozy", "cosy", "relaxing", "clean", "cleaning", "janitor", "mop", "clean up", "tidy", "plant", "plants", "grow", "decorate", "decorating", "gardening", "garden", "fishing", "fish", "paint", "pet", "pets"],
    nouns: ["caretaker", "clutter", "small finds", "a sunny room"],
    dim: "2d", kind: "action", size: 1, scheme: "point",
    loop: "Pick a small job, do it with your hands, see {place} change, find {prize}, choose the next job.",
    goal: "One scene, {place}, with 12 small jobs that take it from start to finished in about 8 minutes, with no way to fail.",
    build: ["One main action that feels good on its own", "12 jobs you can do in any order", "The scene changes for good after each job", "A quiet progress sign and a finished moment", "3 {prize} to discover on the way", "A before and after picture at the end", "A second scene"],
    leave: ["Timers and scores", "Money", "Many scenes", "A free building mode"],
    rows: [["jobs", 12, "jobs", ""], ["jobTime", 35, "s", "Average"], ["jobSpread", 0.5, "x", "Shortest and longest are this far from the average"], ["actionTime", 0.6, "s", "One wipe, cast, snip or placement"], ["snapRange", 0.6, "L", "Help an item into its place"], ["surpriseEvery", 4, "jobs", "One small find"], ["hintAfter", 45, "s", "With nothing done, let the next job glow"], ["volumeRise", 1, "music layer per 3 jobs", "The song fills up as the scene does"]],
    worked: (v) => [["sceneTime", round((v("jobs") * v("jobTime")) / 60, 2), "min", "jobs x jobTime / 60, before idle time"], ["shortestJob", round(v("jobTime") * (1 - v("jobSpread"))), "s", "jobTime x (1 - jobSpread)"], ["longestJob", round(v("jobTime") * (1 + v("jobSpread"))), "s", "jobTime x (1 + jobSpread)"], ["actionsPerJob", Math.round(v("jobTime") / v("actionTime")), "actions at most", "jobTime / actionTime. Over 60 of the same action gets dull: vary it"], ["surprises", Math.floor(v("jobs") / v("surpriseEvery")), "finds", "jobs / surpriseEvery"]],
    tuneFirst: "actionTime and its sound. Do the one action 50 times: it should still feel pleasant.",
    modules: [["MainAction", "press, drag, feedback"], ["Jobs", "list, state, any order"], ["SceneState", "how each job changes the picture"], ["FinishMoment", "before and after"]],
    steps: [["Build the one main action on one object with sound", "A tester keeps doing it after you say they can stop"], ["Add 12 jobs as data, each with a start look and a done look", "They can be done in any order, and none can be done wrong for good"], ["Make {place} change after each job", "Two pictures taken 3 jobs apart are clearly different"], ["Add {prize} and the finished moment", "The end shows before and after, and the player may stay in the scene"]],
    art: [["Scene of {place}", 20, 11, 2, "before and after"], ["Job objects", 1.5, 1.5, 12, "2 states each"], ["{prize}", 1, 1, 3, "each with one line of text"], ["Tool or hand", 1.5, 1.5, 3, "rest and in use"]],
    sounds: "main action (4 variants), job done, find, finished, one calm loop in layers",
    juice: ["Object settles with a tiny bounce", "Soft chime on a done job, never a buzzer", "Dust, petals or bubbles follow the action", "Light in the scene warms as jobs are done"],
    load: "Only animate the object in use",
    access: ["Click to pick and click to place, as well as drag", "No timers and no fail state"],
    save: ["done jobs", "found {prize}", "place of each moved object"],
    ask: "Which bit did you do just because it felt nice?",
    lend: "one gentle action that visibly improves a place",
  },
  word: {
    label: "Word game",
    names: ["word game", "wordle", "hangman", "word search", "crossword", "scrabble", "anagram", "anagrams", "typing game", "typing test", "falling words", "spelling game", "spelling bee", "boggle", "word puzzle"],
    hints: ["words", "word", "letters", "spell", "typing"],
    nouns: ["word finder", "wrong guesses", "solved words", "a letter board"],
    dim: "2d", kind: "ui", size: 1, scheme: "type",
    loop: "Try a word, read the clues, rule letters out, solve it, come back for the next one.",
    goal: "One hidden word at a time about {topic}: 6 tries, clear clues and a result to share.",
    build: ["Type a word on keys or on screen", "Check it against a word list and give clues", "Win, lose and show the answer", "A list of 300 answers read by a person", "Streak and tries chart", "A daily word picked by date", "Share text without spoilers"],
    leave: ["Several word lengths", "Other languages", "Definitions from an outside service", "Accounts"],
    rows: [["wordLength", 5, "letters", ""], ["tries", 6, "guesses", ""], ["answers", 300, "words", "Common words only"], ["allowedGuesses", 5000, "words", "At least. Players hate a real word being refused"], ["flipTime", 0.3, "s per letter", ""], ["minKeyWidth", 32, "px", "On-screen keyboard"], ["keyHeight", 48, "px", ""]],
    worked: (v) => [["revealTime", round(v("wordLength") * v("flipTime")), "s", "wordLength x flipTime. Accept typing before it ends"], ["keyboardWidth", 10 * v("minKeyWidth"), "px", "10 keys in the top row x minKeyWidth. Fits a 360 px phone with 4 px gaps"], ["dailyWordsLast", v("answers"), "days", "One answer a day"]],
    tuneFirst: "the answer list. Remove plurals, names, slang and words two of five testers do not know.",
    modules: [["WordLists", "answers and allowed guesses"], ["Clues", "letter marks, repeats handled, no drawing"], ["Keyboard", "screen keys and real keys"], ["Streak", "days, tries chart"]],
    steps: [["Write the clue function with tests for repeated letters", "Answer ABBEY, guess BABBY: one B exact, one B elsewhere, the third B unused"], ["Build the grid and both keyboards", "Typing, delete and enter work from keys and from touch, and a short word is refused with a reason"], ["Add win, lose, streak and share text", "The share text does not give away a letter"], ["Read the whole answer list aloud with a second person", "No word is rude, obscure or spelled two ways"]],
    art: [["Letter tile", 1.25, 1.25, 4, "empty, exact, elsewhere, absent, with symbols"], ["Key", 0.7, 1, 4, "same states"], ["Logo and result card", 10, 5.25, 1, ""], ["{prize} badge", 1, 1, 1, ""]],
    sounds: "key, refused word, tile turn, win, lose",
    juice: ["Row shakes 0.3 s on a refused word", "Tiles turn one by one", "Winning row hops letter by letter", "Keys take on their colours after the reveal"],
    load: "Keep the word lists under 100 KB and check guesses with a set",
    access: ["Marks use symbols as well as colour", "Announce each letter and its result for screen readers"],
    save: ["today's guesses", "streak and best streak", "tries chart"],
    ask: "Was the answer a word you use?",
    lend: "a hidden word that opens something",
  },
  horror: {
    label: "Horror",
    names: ["horror", "horror game", "scary game", "fnaf", "five nights at freddys", "five nights", "backrooms", "slenderman", "slender", "poppy playtime", "granny", "jump scare", "jumpscare", "psychological horror", "hide from"],
    hints: ["scary", "creepy", "haunted", "terrifying", "hide", "hiding"],
    nouns: ["night guard", "the thing in the hall", "fuses", "a closed school"],
    dim: "3d", kind: "action", size: 2, scheme: "first_person",
    loop: "Listen, risk a dark room for {prize}, hear {foe} close in, hide or run, breathe, go further.",
    goal: "One floor of {place}, 3 {prize} to find, one thing hunting you, about 8 minutes.",
    build: ["Walk, look and a torch", "Dark rooms with 3 {prize} to find and an exit", "{foe} on a patrol route with footsteps you can hear", "Chase, hide spots and being caught", "Sprint with a limit", "A first 60 seconds with nothing but sound", "Torch battery that runs down"],
    leave: ["More than 1 scripted scare", "Weapons", "A second floor", "Long notes to read"],
    rows: [["walkSpeed", 2.5, "V", ""], ["sprintSpeed", 5, "V", ""], ["sprintTime", 5, "s", "From full"], ["sprintRecover", 8, "s", "Empty to full"], ["patrolSpeed", 2, "V", ""], ["chaseSpeed", 4.3, "V", "Between walk and sprint"], ["sightRange", 8, "L", "Shorter when the torch is off"], ["loseSightTime", 4, "s", "Chase ends after this long unseen"], ["stepSoundRange", 12, "L", "You hear it before it sees you"], ["batteryLife", 120, "s", ""], ["objectives", 3, "pieces", ""]],
    worked: (v) => [["warningTime", round((v("stepSoundRange") - v("sightRange")) / v("patrolSpeed")), "s", "(stepSoundRange - sightRange) / patrolSpeed"], ["sprintDistance", round(v("sprintSpeed") * v("sprintTime")), "L", "sprintSpeed x sprintTime. Keep hide spots closer together than this"], ["leadFromOneSprint", round((v("sprintSpeed") - v("chaseSpeed")) * v("sprintTime")), "L", "(sprintSpeed - chaseSpeed) x sprintTime"], ["timeToLoseLeadWalking", round(((v("sprintSpeed") - v("chaseSpeed")) * v("sprintTime")) / (v("chaseSpeed") - v("walkSpeed"))), "s", "leadFromOneSprint / (chaseSpeed - walkSpeed)"]],
    tuneFirst: "sound first: walk the level with the picture dark and see if the steps alone tell you where it is.",
    modules: [["LookAndMove", "walk, sprint, torch"], ["Hunter", "patrol, search, chase, give up"], ["HideSpots", "enter, watch, leave"], ["TensionMix", "sound layers by distance"]],
    steps: [["Build the floor in grey with walk, look and torch", "You can cross it in the dark in 60 to 90 seconds without getting lost"], ["Add {foe} on a route with footsteps", "You hear it about {=warningTime} before it could see you"], ["Add the chase, hide spots and being caught", "From any place a hide spot is within {=sprintDistance}, and you can lose the chase"], ["Add {prize}, the exit and the quiet first minute", "Testers slow down at a door on their own"]],
    art: [["{foe}", 1, 2, 1, "about 8,000 triangles. Walk, search, run, catch"], ["Room kit for {place}", 4, 3, 10, "walls, doors, lockers, on a grid"], ["{prize}", 0.4, 0.4, 1, "small light so it can be found"], ["Hands and torch", 0.5, 0.5, 1, ""]],
    sounds: "footsteps for 2 floor types, breathing, distant bangs, chase loop, catch",
    juice: ["Torch flickers when {foe} is within 6 metres", "Your breathing gets louder as sprint runs out", "Lower the room tone for 2 s before something happens", "Camera tilts 1 degree while you hide"],
    load: "One shadow-casting light: the torch. Bake or fake the rest",
    access: ["Warn about scares and flashing before play, with flashing off allowed", "Show the direction of footsteps as an optional mark"],
    save: ["pieces found", "last safe room", "brightness setting"],
    ask: "When were you most tense, and what had just happened?",
    lend: "one hunter you hear before you see",
  },
  board: {
    label: "Board or classic table game",
    names: ["chess", "checkers", "draughts", "tic tac toe", "tictactoe", "noughts and crosses", "connect four", "connect 4", "board game", "solitaire", "klondike", "rock paper scissors", "poker", "blackjack", "uno", "ludo", "monopoly", "othello", "reversi", "backgammon", "battleship", "battleships", "memory game", "memory match", "dominoes", "mahjong", "go fish"],
    hints: ["board", "pieces", "dice"],
    nouns: ["player one", "a computer opponent", "captured pieces", "a wooden table"],
    dim: "2d", kind: "ui", size: 1, scheme: "point",
    loop: "Study the board, see your legal moves, commit, watch the {foe} answer, find the turning point.",
    goal: "One full game with every rule enforced, against a simple computer player.",
    build: ["The full rules as code, with tests", "Legal moves shown when a piece is picked", "Turns, end of game and the reason it ended", "Two people on one device", "A computer player that makes a legal, sensible move", "Undo", "A stronger computer level"],
    leave: ["Ranked play", "Clocks", "House rules", "3D pieces"],
    rows: [["cellSize", 48, "px at least", "Touch target"], ["moveTime", 0.2, "s", "Piece slide"], ["replyDelay", 0.5, "s", "So the computer's move is seen"], ["thinkLimit", 1, "s", "Then play the best found so far"], ["searchDepth", 3, "moves ahead", "Where the game suits search"], ["easyMistake", 0.3, "x", "Share of turns with a random legal move"], ["undoSteps", 200, "steps", ""]],
    worked: (v) => [["longestReply", round(Math.max(v("replyDelay"), v("thinkLimit")) + v("moveTime")), "s", "larger of replyDelay and thinkLimit + moveTime"], ["boardWidthFor8", 8 * v("cellSize"), "px", "8 x cellSize. Wider than a 360 px phone, so 8 columns need cells of 44 px"]],
    tuneFirst: "easyMistake. A new player should win about half of their first games on easy.",
    modules: [["Rules", "legal moves, end of game, no drawing"], ["GameRecord", "move list, undo, replay"], ["ComputerPlayer", "search with a time limit, off the main thread"], ["BoardView", "pick, highlight, slide"]],
    steps: [["Write the rules with tests taken from known positions", "1,000 random games finish with no illegal state, and the odd rules have a test each"], ["Draw the board and show legal moves on pick", "You cannot make an illegal move, and a wrong pick can be cancelled"], ["Add turns, end of game and the reason", "The end screen says who won and why"], ["Add the computer player with a time limit", "It answers within {=longestReply} and the page never freezes"]],
    art: [["Pieces or cards", 1, 1, 12, "readable at 44 px, sides differ by shape or mark"], ["Board for {place}", 10, 10, 1, "low contrast grid"], ["Legal move mark", 1, 1, 2, "move and capture"], ["Turn sign", 3, 1, 2, ""]],
    sounds: "pick, place, capture, illegal, end",
    juice: ["Piece lifts 4 px while held", "Mark the last move on the board", "Capture slides the piece off to a tray", "Say check or a similar warning in words"],
    load: "Run the computer player in a worker or a background task",
    access: ["Full play by keyboard, with places read out by name", "Text list of moves beside the board"],
    save: ["move list of the current game", "level", "wins and losses"],
    ask: "Was any rule missing or different from how you play?",
    lend: "turns with every legal move shown",
  },
  tactics: {
    label: "Turn-based tactics or strategy",
    names: ["tactics", "tactical", "turn based strategy", "turn based tactics", "strategy game", "strategy", "xcom", "fire emblem", "advance wars", "into the breach", "rts", "real time strategy", "civilization", "civ", "age of empires", "war game", "clash of clans", "clash royale"],
    hints: ["army", "armies", "units", "troops", "commander"],
    nouns: ["squad", "enemy squad", "held ground", "a ruined bridge"],
    dim: "2d", kind: "action", size: 2, scheme: "point",
    loop: "Look at the threat, move one unit, choose who to hit, end the turn, live with the answer.",
    goal: "One 8 by 8 map of {place}, 3 units against 3 {foe}, about 8 turns.",
    build: ["Grid with move range shown", "Attack with the damage shown before you confirm", "Turns for each side", "{foe} that move and attack by a simple rule", "Win and lose", "3 unit types where each beats one", "Cover or high ground"],
    leave: ["Building a base", "Unit levels", "Fog", "Real-time play"],
    rows: [["gridWidth", 8, "cells", ""], ["gridHeight", 8, "cells", ""], ["unitsPerSide", 3, "units", ""], ["moveRange", 3, "cells", ""], ["shotRange", 3, "cells", "Ranged unit"], ["unitHealth", 10, "hp", ""], ["unitDamage", 4, "hp", "Always hits"], ["strongAgainst", 1.5, "x", "Type bonus"], ["coverCut", 0.5, "x", "Damage taken in cover"], ["enemyMoveTime", 0.4, "s", "Per unit, can be skipped"]],
    worked: (v) => [["hitsToKill", Math.ceil(v("unitHealth") / v("unitDamage")), "hits", "unitHealth / unitDamage, rounded up"], ["hitsWithTypeBonus", Math.ceil(v("unitHealth") / (v("unitDamage") * v("strongAgainst"))), "hits", "Same with strongAgainst"], ["hitsAgainstCover", Math.ceil(v("unitHealth") / (v("unitDamage") * v("coverCut"))), "hits", "Same with coverCut. Cover must lose to flanking"], ["threatRange", v("moveRange") + v("shotRange"), "cells", "moveRange + shotRange"], ["turnsToMeet", Math.ceil((v("gridHeight") - 1 - v("shotRange")) / (2 * v("moveRange"))), "turns", "(gridHeight - 1 - shotRange) / both sides' moveRange"]],
    tuneFirst: "moveRange against gridWidth. First contact on turn 1 or 2, never a slow walk.",
    modules: [["GridMap", "cells, cost, reach"], ["Units", "types, health, actions"], ["TurnOrder", "sides, action left, undo a move"], ["EnemyBrain", "score each move, pick the best"]],
    steps: [["Draw the grid and show where a unit can go", "Shown cells match the cells it can enter, with walls in between"], ["Add attack with a preview", "The number in the preview is always the number dealt"], ["Add {foe} turns", "They never waste a turn when a target is in range, and a full turn takes under 2 s"], ["Add 3 types and cover on one map", "Rushing in loses, and a plan with cover wins"]],
    art: [["{hero} units", 1, 1.25, 3, "one outline each, idle and attack"], ["{foe}", 1, 1.25, 3, "other colour and other base shape"], ["Map tiles for {place}", 1, 1, 12, "open, wall, cover, high ground"], ["Range marks", 1, 1, 3, "move, attack, danger, with patterns"]],
    sounds: "select, move, hit, down, turn change",
    juice: ["Ghost of the unit at the cell you point at", "Camera nudges to the fight, never cuts", "Health shows the part you are about to lose", "Banner for each side's turn, 0.6 s, can be skipped"],
    load: "Work out reach once per turn and unit, not each frame",
    access: ["Undo a move before the attack", "Patterns as well as colours for sides and ranges"],
    save: ["full board state each turn", "map won"],
    ask: "Which move do you regret, and could you have known?",
    lend: "a grid where position decides the fight",
  },
  physics_launch: {
    label: "Aim and launch physics",
    names: ["angry birds", "physics game", "physics puzzle", "golf", "mini golf", "minigolf", "pool game", "billiards", "bowling", "catapult", "slingshot", "worms", "cannon game", "basketball shots", "archery", "darts", "stacking blocks", "stack blocks", "stacking game", "tower stacking"],
    hints: ["launch", "launches", "throw", "throws", "aim", "knock down", "topple"],
    nouns: ["launcher", "stacked crates", "targets", "a hill range"],
    dim: "2d", kind: "action", size: 1, scheme: "aim_release",
    loop: "Judge the arc, pull back, let go, watch it hit, change the aim a little, do it in fewer shots.",
    goal: "5 levels in {place} where 3 shots are enough to clear all {foe}.",
    build: ["Pull, aim line and launch", "One shot type with a clear arc", "{foe} that fall and break", "Shots left, win and restart", "5 levels in order", "Stars for shots saved", "A second shot type"],
    leave: ["A level editor", "Moving targets", "Many shot types", "Replays"],
    rows: [["gravity", 19, "A", ""], ["launchSpeed", 19, "V", "Full pull"], ["pullRange", 2.5, "L", "Drag for full power"], ["aimDots", 8, "dots", "Shows the first part of the arc"], ["dotSpacing", 0.06, "s", ""], ["shots", 3, "per level", ""], ["breakSpeed", 4, "V", "Slower hits do nothing"], ["restSpeed", 0.15, "V", "Under this counts as still"], ["settleLimit", 6, "s", "Then end the shot anyway"]],
    worked: (v) => [["maxRange", round(v("launchSpeed") ** 2 / v("gravity")), "L", "launchSpeed ^ 2 / gravity, at 45 degrees on level ground"], ["maxHeightAt45", round(v("launchSpeed") ** 2 / (4 * v("gravity"))), "L", "launchSpeed ^ 2 / (4 x gravity)"], ["flightAt45", round((Math.SQRT2 * v("launchSpeed")) / v("gravity")), "s", "1.414 x launchSpeed / gravity"], ["arcShown", round(v("aimDots") * v("dotSpacing")), "s", "aimDots x dotSpacing. Under half of the flight keeps some skill"]],
    tuneFirst: "launchSpeed and gravity with one target at 70% of maxRange.",
    modules: [["Launcher", "pull, aim dots, power"], ["Bodies", "shapes, mass, break rules"], ["ShotState", "aim, flight, settle, next"], ["LevelData", "shapes and shots per level"]],
    steps: [["Build the pull and the launch on level ground", "Full pull at 45 degrees lands near {=maxRange}, and the dots lie on the real arc"], ["Stack {foe} and let the physics settle before play", "A level left alone for 30 s does not move or fall"], ["Add breaking, shots left and the end of a shot", "A shot always ends within {=settleLimit}, and a gentle touch breaks nothing"], ["Build 5 levels", "You clear each one with a shot to spare, and there are two ways to do it"]],
    art: [["{hero} launcher", 2, 2, 1, "rest, pulled"], ["Shot", 0.75, 0.75, 1, "round body to match its shape"], ["{foe} pieces", 1, 1, 5, "whole and cracked"], ["{place} background", 24, 11, 1, ""]],
    sounds: "pull creak, launch, light hit, heavy hit, break, win",
    juice: ["Trail of dots stays from the last shot", "Slow to 40% just before the last target falls", "Hit sound volume follows hit speed", "Camera follows the shot, then eases back"],
    load: "Let still bodies sleep and keep under 60 moving at once",
    access: ["Aim and power by keys as well as drag", "Cancel a pull by dragging back"],
    save: ["stars per level", "highest level"],
    ask: "Did the shot go where you meant it to?",
    lend: "one aimed throw that knocks things over",
  },
  round_party: {
    label: "Round-based party game",
    names: ["cards against humanity", "apples to apples", "party game", "hide and seek", "tag game", "freeze tag", "among us", "murder mystery 2", "mm2", "murder mystery", "social deduction", "minigames", "mini games", "last man standing", "musical chairs", "capture the flag", "prop hunt", "drawing game", "pictionary"],
    hints: ["with my friends", "with friends", "tag", "seekers", "team", "teams"],
    nouns: ["runner", "seekers", "round wins", "a playground"],
    dim: "3d", kind: "action", size: 2, scheme: "walk_use",
    loop: "Get a role, use the head start, chase or hide, see who won, swap roles, go again.",
    goal: "One map of {place}, one mode, rounds of 2 minutes that restart by themselves.",
    build: ["Wait for players, start, end, repeat", "Roles picked at random, fair over time", "Head start for the runners", "Catch on touch, checked by the server or host", "Result screen and back to waiting", "A bot or practice mode for one player", "Role weight so nobody waits long to be seeker"],
    leave: ["A second mode", "Ranks and seasons", "Sales", "Voice chat"],
    rows: [["minPlayers", 2, "players", ""], ["maxPlayers", 12, "players", ""], ["waitTime", 15, "s", "Between rounds"], ["roundTime", 120, "s", ""], ["headStart", 10, "s", "Seekers cannot move or see"], ["runnersPerSeeker", 5, "runners", ""], ["runnerSpeed", 5.4, "V", ""], ["seekerSpeed", 6, "V", "A little faster"], ["catchRange", 1.5, "L", ""]],
    worked: (v) => [["seekersAtFull", Math.max(1, Math.round(v("maxPlayers") / (v("runnersPerSeeker") + 1))), "seekers", "maxPlayers / (runnersPerSeeker + 1)"], ["headStartDistance", round(v("runnerSpeed") * v("headStart")), "L", "runnerSpeed x headStart. Map should be at least this wide"], ["catchTimeFromStart", round((v("runnerSpeed") * 2) / (v("seekerSpeed") - v("runnerSpeed"))), "s", "A 2 second lead / (seekerSpeed - runnerSpeed) in a straight line, so corners and cover matter"], ["cycle", v("waitTime") + v("headStart") + v("roundTime"), "s", "waitTime + headStart + roundTime"]],
    tuneFirst: "seekerSpeed with real people. Aim for each side to win about half of the rounds.",
    modules: [["RoundState", "waiting, head start, play, result"], ["Roles", "random and fair"], ["Catching", "distance check on the server"], ["ResultBoard", "winners, next round timer"]],
    steps: [["Build the round states with a timer and no roles", "10 rounds run in a row with players joining and leaving, and none gets stuck"], ["Add roles and the head start", "With 2 players there is always 1 of each, and roles swap"], ["Add catching, checked where players cannot change it", "A catch from more than {=catchRange} away is refused"], ["Build the map with loops, not dead ends", "A chased player has 2 ways out of every room"]],
    art: [["Map kit for {place}", 4, 3, 10, "walls, doors, cover, on a grid"], ["{hero} look", 1, 1.8, 1, "role shown by an item"], ["{foe} look", 1, 1.8, 1, "different outline at a distance"], ["Round signs", 6, 1.5, 4, "waiting, go, caught, result"]],
    sounds: "round start, last 10 seconds, catch, win, lose",
    juice: ["Heartbeat gets faster as a seeker comes near", "Everyone hears a catch", "Show the winner's name for 3 s", "Count the last 10 seconds aloud"],
    load: "Send positions 10 to 20 times a second and smooth between them",
    access: ["Role shown by text, icon and item, not only colour", "Captions for the heartbeat and calls"],
    save: ["wins per role", "rounds played"],
    ask: "What did you do while you were out?",
    lend: "short rounds with roles that swap",
  },
  sports: {
    label: "Sports",
    names: ["sports game", "football game", "soccer", "soccer game", "penalty shootout", "penalty", "basketball", "tennis", "cricket", "hockey", "baseball", "rocket league", "skateboarding", "skate game", "volleyball", "ping pong", "table tennis"],
    hints: ["football", "goals", "kick a ball", "skate"],
    nouns: ["striker", "defenders", "goals", "a small park"],
    dim: "2d", kind: "action", size: 2, scheme: "twin_stick",
    loop: "Win the ball, make space, take the shot, reset, answer their goal.",
    goal: "One pitch in {place}, 1 against 1 plus keepers, a 2 minute match with a score.",
    build: ["Move and kick with a charge", "Ball that rolls, slows and bounces off the edge", "Goals, score and kick-off", "A keeper that follows the ball", "One rival that chases the ball or guards the goal", "Match clock and result", "A pass to a team mate"],
    leave: ["Full teams", "Fouls and cards", "Leagues", "Player stats"],
    rows: [["playerSpeed", 5, "V", ""], ["withBallSpeed", 4.5, "V", ""], ["rivalSpeed", 4.6, "V", "Catches you slowly when you have the ball"], ["kickSpeed", 14, "V", "Full charge"], ["chargeTime", 0.5, "s", ""], ["ballSlowdown", 7, "A", "On the ground"], ["pitchLength", 20, "L", ""], ["goalWidth", 4, "L", ""], ["keeperSpeed", 3, "V", ""], ["matchTime", 120, "s", ""]],
    worked: (v) => {
      const time = (distance: number) => (v("kickSpeed") - Math.sqrt(v("kickSpeed") ** 2 - 2 * v("ballSlowdown") * distance)) / v("ballSlowdown");
      const spot = v("pitchLength") * 0.3;
      return [["kickDistance", round(v("kickSpeed") ** 2 / (2 * v("ballSlowdown"))), "L", "kickSpeed ^ 2 / (2 x ballSlowdown)"], ["shotDistance", round(spot), "L", "30% of pitchLength, a common shooting place"], ["shotTime", round(time(spot)), "s", "Time for a full kick to cover shotDistance as it slows"], ["keeperReach", round(time(spot) * v("keeperSpeed")), "L", "shotTime x keeperSpeed. Under half of goalWidth, so a shot at the post scores"]];
    },
    tuneFirst: "kickSpeed and ballSlowdown with one player and one goal.",
    modules: [["PlayerControl", "move, charge, kick"], ["Ball", "roll, bounce, who has it"], ["RivalBrain", "chase, guard, shoot"], ["MatchRules", "score, clock, kick-off"]],
    steps: [["Move and kick at an empty goal", "A full kick rolls about {=kickDistance} and always goes where you face"], ["Add the keeper", "A shot at the middle is saved, and one near the post goes in"], ["Add the rival", "It takes the ball from a player who stands still and can be beaten with a turn"], ["Add score, clock and kick-off", "A goal counts once, and both sides start from their places"]],
    art: [["{hero}", 1, 1, 1, "run 6 frames, kick 2"], ["{foe}", 1, 1, 2, "rival and keeper, other shape on the shirt"], ["Ball", 0.4, 0.4, 1, "roll 4 frames"], ["Pitch: {place}", 22, 13, 1, "lines and edge"], ["Goals", 1, 4, 2, "net moves"]],
    sounds: "kick by power, bounce, whistle, goal, crowd loop",
    juice: ["Net bulges and the clock stops for 1 s on a goal", "Freeze 0.04 s on a full kick", "Ball trail above 70% of kickSpeed", "Crowd gets louder near the goal"],
    load: "Few objects here: spend the budget on a steady 60 frames a second",
    access: ["One-button kick with auto aim toward goal", "Show team by shape and shirt pattern"],
    save: ["wins", "best score", "settings"],
    ask: "Did the ball do what you expected?",
    lend: "a ball that both sides want",
  },
  mod_content: {
    label: "Content mod",
    names: ["mod that adds", "minecraft mod", "mod", "datapack", "data pack", "addon", "add on", "plugin"],
    hints: ["adds a", "new item", "new mob", "new block", "ore", "biome"],
    nouns: ["item", "a guarding mob", "rare ore", "the overworld"],
    dim: "3d", kind: "action", size: 1, scheme: "walk_use",
    loop: "Hear of the {hero}, find {prize}, craft it, use it on a real problem, keep it repaired.",
    goal: "One new {hero} that can be crafted, does one useful thing and works in a survival world.",
    build: ["The {hero} registered, with a name and a texture", "One recipe a survival player can afford", "One use that works on a server", "Wear or a cost for each use", "A drop or place to find {prize}", "A mob or danger that makes it matter", "A settings file for the numbers"],
    leave: ["A new dimension", "Several items at once", "Support for many game versions", "Links to other mods"],
    rows: [["durability", 250, "uses", "About an iron tool"], ["useCooldown", 1, "s", ""], ["useDamage", 6, "health points", "2 points are 1 heart"], ["mobHealth", 20, "health points", "Same as a player"], ["dropChance", 0.1, "x", "Per kill or per block"], ["recipeNeeds", 3, "rare parts", ""], ["spawnWeight", 10, "weight", "Low against common mobs. Compare with the game's own lists"], ["ticksPerSecond", 20, "ticks", "The game's clock"]],
    worked: (v) => [["cooldownTicks", v("useCooldown") * v("ticksPerSecond"), "ticks", "useCooldown x ticksPerSecond"], ["hitsToKillMob", Math.ceil(v("mobHealth") / v("useDamage")), "hits", "mobHealth / useDamage, rounded up"], ["triesPerRecipe", Math.round(v("recipeNeeds") / v("dropChance")), "kills or blocks", "recipeNeeds / dropChance, on average"], ["minutesOfConstantUse", round((v("durability") * v("useCooldown")) / 60), "min", "durability x useCooldown / 60"]],
    tuneFirst: "triesPerRecipe. Time one full search in a normal world: 20 to 40 minutes suits a mid-game item.",
    modules: [["ModItems", "register the {hero}"], ["ItemBehaviour", "what a use does, server side"], ["ModSpawns", "drops and spawns"], ["ModSettings", "numbers in one file"]],
    steps: [["Start from the loader's own template and run the game with an empty mod", "The mod shows in the mod list and a new world opens with no error in the log"], ["Register the {hero} with a texture, a name and a creative tab", "It has no missing texture and no raw name like item.mod.name"], ["Add the use, on the server side", "It works for a second player on a test server and wears by 1 for each use"], ["Add the recipe, the drop and the settings file", "A survival player finds, crafts and uses it in one evening without commands"]],
    art: [["{hero} texture", 1, 1, 1, "16 x 16 px, matches the game's palette"], ["{prize} texture", 1, 1, 2, "16 x 16 px, item and block"], ["Mob texture", 4, 4, 1, "64 x 64 px sheet for a simple model"], ["Mod icon", 0, 0, 1, "128 x 128 px"]],
    sounds: "use, break, mob idle, mob hurt",
    juice: ["8 particles at the place of use", "Cooldown shows on the item slot", "Own sound for the last 10 uses", "Tooltip says what it does in one line"],
    load: "No work every tick for every item. Keep a tick under 50 ms with 10 users",
    access: ["Captions for every new sound", "Do not signal state by colour alone"],
    save: ["item wear and data on the item", "world data for anything placed"],
    ask: "Did you know what it did before you used it?",
    lend: "one new item with a recipe",
  },
};

/* ------------------------------ Reading the idea ------------------------------ */

/** Lower case ASCII words, with | where punctuation ends a phrase. "you're" becomes "youre". */
function tokenize(text: string): string[] {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['\u2019]/g, "")
    // Code, tags and markup end a phrase like a full stop does.
    .replace(/[,.;:!?()<>{}[\]"`$\\/\r\n\u2013\u2014]/g, " | ")
    .replace(/[^a-z0-9|]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .filter((token) => !VOICE_NOISE.has(token));
}
const VOICE_NOISE = new Set("um umm uh uhh er erm hmm basically literally kinda sorta".split(" "));

interface Hit {
  phrase: string;
  at: number;
  end: number;
}

/** A plural or a simple ending counts as the same word. */
const sameWord = (token: string, word: string) => token === word || token === `${word}s` || token === `${word}es`;

const PHRASES = new Map<string, string[]>();
function wordsOf(phrase: string): string[] {
  let words = PHRASES.get(phrase);
  if (!words) PHRASES.set(phrase, (words = phrase.split(" ")));
  return words;
}

function findPhrase(tokens: string[], phrase: string): Hit | undefined {
  const words = wordsOf(phrase);
  for (let at = 0; at + words.length <= tokens.length; at += 1) {
    if (!words.every((word, offset) => (offset === words.length - 1 ? sameWord(tokens[at + offset], word) : tokens[at + offset] === word))) continue;
    if (!ruledOut(tokens, at)) return { phrase, at, end: at + words.length };
  }
  return undefined;
}

const NOT_WORDS = new Set(["not", "isnt", "without", "no", "never", "dont", "doesnt", "avoid making"]);
/** "not a platformer", "instead of a shooter", "rather than a quiz". */
function ruledOut(tokens: string[], at: number): boolean {
  let index = at - 1;
  while (index >= 0 && ["a", "an", "the", "another", "want", "any", "be", "it", "like", "to"].includes(tokens[index])) index -= 1;
  return NOT_WORDS.has(tokens[index]) || (tokens[index] === "of" && tokens[index - 1] === "instead") || (tokens[index] === "than" && ["rather", "more"].includes(tokens[index - 1]));
}

const findAny = (tokens: string[], phrases: readonly string[]): Hit | undefined => {
  for (const phrase of phrases) {
    const hit = findPhrase(tokens, phrase);
    if (hit) return hit;
  }
  return undefined;
};

/** Well-known games whose rules differ from the rest of their genre, written out as themselves. */
const VARIANTS: { genre: GameGenre; words: string[]; plan: Partial<Genre> }[] = [
  {
    genre: "board", words: ["solitaire", "klondike"],
    plan: {
      label: "Solitaire card game", nouns: ["card player", "buried cards", "finished suits", "a green table"],
      loop: "Look over the columns, move a card, turn over what was under it, free an ace, build the four suits.",
      goal: "One full deal: 7 columns, a stock to draw from and 4 suit piles, played until it is won or given up.",
      build: ["A shuffled deck of 52 and the deal into 7 columns", "Legal moves: down in alternate colours, kings to empty columns", "Stock and waste pile, drawing one card", "4 suit piles from ace to king, and the win", "Undo back to the first move", "Tap a card to send it to its best place", "Finish by itself once every card is face up"],
      leave: ["Other solitaire games", "Drawing three cards", "Card back collections", "Timed scoring"],
      rows: [["columns", 7, "columns", ""], ["suitPiles", 4, "piles", ""], ["deckSize", 52, "cards", ""], ["drawCount", 1, "card", "Easier than drawing 3"], ["cardWidth", 46, "px at least", "7 across a 360 px phone"], ["faceUpFan", 24, "px", "How much of a covered card shows"], ["moveTime", 0.15, "s", "Card slide"], ["undoSteps", 300, "steps", ""]],
      worked: (v) => [["tableauCards", (v("columns") * (v("columns") + 1)) / 2, "cards", "1 + 2 + ... + columns"], ["stockCards", v("deckSize") - (v("columns") * (v("columns") + 1)) / 2, "cards", "deckSize - tableauCards"], ["columnsWidth", v("columns") * v("cardWidth"), "px", "columns x cardWidth. The rest of the screen is gaps"]],
      tuneFirst: "card size and faceUpFan on a real phone. Rank and suit must be readable on every covered card.",
      modules: [["Deck", "seeded shuffle and deal"], ["Rules", "legal moves and win test, no drawing"], ["History", "undo stack"], ["TableView", "drag, tap, highlight, slide"]],
      steps: [["Write the deal and the move rules with tests", "{=tableauCards} cards go to the columns and {=stockCards} to the stock, and no card is ever lost or doubled in 1,000 random games"], ["Draw the table, with drag and tap to move", "A wrong drop slides back, and a run of cards moves together"], ["Add stock, suit piles, undo and the win", "Undo to the start gives the first deal exactly"], ["Add hint, new deal and restart the same deal", "The same seed deals the same cards, and a player can say why a hint is legal"]],
      art: [["Card faces", 1, 1.4, 52, "large rank and suit in the corner, readable at 46 px wide"], ["Card back", 1, 1.4, 1, ""], ["Empty pile marks", 1, 1.4, 3, "stock, suit, column"], ["Table", 20, 11, 1, "plain and dark"]],
      sounds: "card turn, card place, not allowed, suit finished, win",
      juice: ["Lift the held cards 4 px with a soft shadow", "Turn a freed card over in 0.2 s", "Cards fly to the suit piles one by one at the end", "Dim nothing: a move that is not allowed only slides back"],
      load: "Redraw only the cards that moved",
      access: ["Four-colour suits as an option", "Full play by keyboard, with each pile read out by name"],
      save: ["the current deal and every move", "games won and played", "settings"],
      ask: "Did you ever not understand why a move was refused?",
    },
  },
  {
    genre: "puzzle", words: ["sudoku"],
    plan: {
      label: "Sudoku", kind: "ui", scheme: "point", nouns: ["solver", "hidden numbers", "solved grids", "a quiet page"],
      loop: "Scan a row, column and box, find a cell with one answer, fill it, use it to find the next.",
      goal: "One 9 x 9 grid with a single answer: every row, column and box holds 1 to 9 once.",
      build: ["A 9 x 9 grid with fixed and empty cells", "Pick a cell, then a number", "The row, column and box rule, with clashes marked when asked", "Pencil marks", "Undo and erase", "3 levels of difficulty, 20 grids each, all proved to have one answer", "A hint that names the row, column or box to look at"],
      leave: ["Grids made on the device", "Other sizes", "Races against others", "Daily events"],
      rows: [["gridSize", 9, "cells", ""], ["cellSize", 38, "px at least", "9 across a 360 px phone"], ["numberPad", 44, "px at least", "Touch target"], ["easyGivens", 40, "cells", "Filled at the start"], ["hardGivens", 28, "cells", "Fewer is not always harder: grade by the methods needed"], ["gridsPerLevel", 20, "grids", ""], ["undoSteps", 300, "steps", ""]],
      worked: (v) => [["cells", v("gridSize") ** 2, "cells", "gridSize ^ 2"], ["easyBlanks", v("gridSize") ** 2 - v("easyGivens"), "cells", "cells - easyGivens"], ["hardBlanks", v("gridSize") ** 2 - v("hardGivens"), "cells", "cells - hardGivens"], ["gridWidth", v("gridSize") * v("cellSize"), "px", "gridSize x cellSize"]],
      tuneFirst: "the first 5 easy grids. A new player should finish one in 10 to 15 minutes with no hint.",
      modules: [["Grid", "cells, givens, pencil marks, no drawing"], ["Solver", "counts answers, stops at two"], ["History", "undo stack"], ["GridData", "grids by level"]],
      steps: [["Write the rule check and a solver as plain functions, with tests", "The solver finds one answer for a good grid and reports two for a grid with a cell removed too many"], ["Draw the grid, pick a cell and enter a number by tap and by key", "The picked cell's row, column and box are lit, and a given cell cannot be changed"], ["Add pencil marks, erase and undo", "Filling a cell clears its number from the marks around it, and one undo brings them all back"], ["Load 20 grids for each level through the solver", "Every grid passes with exactly one answer"]],
      art: [["Numbers 1 to 9", 1, 1, 9, "given and entered differ by weight, not only colour"], ["Grid lines", 9, 9, 1, "thick lines around each 3 x 3 box"], ["Number pad keys", 1.2, 1.2, 9, "show how many are left"], ["Icons", 1, 1, 4, "undo, erase, pencil, hint"]],
      sounds: "place, pencil mark, clash, box done, grid done",
      juice: ["Light every matching number when one is picked", "A finished row, column or box fades through once", "Fade a number on the pad when all 9 are placed", "Keep motion under 0.2 s"],
      load: "Redraw only the cells that changed",
      access: ["Move by arrow keys and read out row, column and value", "Clashes show an underline as well as a colour", "The timer is off unless asked for"],
      save: ["current grid with marks", "solved grids", "best time per level"],
      ask: "Where did you get stuck, and did you have to guess?",
    },
  },
  {
    genre: "arcade", words: ["pacman", "pac man", "maze chase"],
    plan: {
      label: "Maze chase", scheme: "grid_move", nouns: ["runner", "chasers", "dots", "a small maze"],
      loop: "Pick a lane of the maze, eat {prize}, watch where {foe} turn, grab a power dot, chase them back, clear the maze.",
      goal: "One maze in {place}, 4 chasers with different habits, and a win when every pick-up is gone.",
      build: ["A maze from a text map, with a wrap tunnel", "Move the {hero} on the grid, with the next turn remembered", "{prize} in every corridor, and the maze cleared when all are eaten", "One chaser that heads straight for you", "Lives and a restart from the start place", "Power dots that scare chasers for a short time", "A second chaser that aims 4 cells ahead of you"],
      leave: ["More than one maze", "Bonus fruit", "Mazes made by code", "Two players"],
      rows: [["mazeWidth", 19, "cells", "Odd, so walls and lanes line up"], ["mazeHeight", 21, "cells", ""], ["playerSpeed", 6, "V", ""], ["chaserSpeed", 5.4, "V", "90% of the player"], ["scaredSpeed", 3, "V", "Half of the player"], ["scareTime", 6, "s", ""], ["turnBuffer", 0.25, "s", "A turn pressed this early still happens"], ["dots", 150, "dots", "Count them from the map"], ["lives", 3, "lives", ""], ["dotPoints", 10, "points", ""]],
      worked: (v) => [["scareLead", round((v("playerSpeed") - v("scaredSpeed")) * v("scareTime")), "L", "(playerSpeed - scaredSpeed) x scareTime: how far away a scared chaser can be and still be caught"], ["pointsPerMaze", v("dots") * v("dotPoints"), "points", "dots x dotPoints"], ["chaserShare", round(v("chaserSpeed") / v("playerSpeed")), "x", "chaserSpeed / playerSpeed. Under 1, so corners and tunnels are not the only escape"]],
      tuneFirst: "turnBuffer and playerSpeed in an empty maze. Turning must never feel missed.",
      modules: [["Maze", "text map, walls, dots left"], ["GridMover", "cell to cell movement with a remembered turn"], ["Chasers", "one target rule each"], ["Score", "lives, points, best"]],
      steps: [["Load the maze from text and move the {hero} through it", "A turn pressed {=turnBuffer} early is taken, and you never stop at a corner you meant to turn"], ["Add {prize} and the win", "The count reaches zero on the last one, and no corner is out of reach"], ["Add one chaser that picks the open lane nearest to you and never turns back", "Standing still gets you caught. Running with good turns keeps you ahead"], ["Add lives, power dots and a second chaser with its own rule", "A tester can say how the two chasers differ"]],
      art: [["{hero}", 1, 1, 1, "4 directions, 2 frames"], ["{foe}", 1, 1, 2, "shape differs, plus a scared state"], ["Maze walls for {place}", 1, 1, 12, "edges and corners"], ["Dot and power dot", 0.4, 0.4, 2, "power dot pulses"]],
      sounds: "eat, power dot, chaser caught, life lost, maze cleared",
      juice: ["Eating sound alternates two notes", "Freeze 0.3 s when a chaser is caught", "Scared chasers blink for the last 2 s", "Walls flash once when the maze is cleared"],
      load: "Choose a chaser's lane only at a crossing, not every frame",
      access: ["Offer a slower mode at 75%", "Scared chasers change shape, not only colour"],
      lend: "chasers with habits you can learn",
    },
  },
  {
    genre: "arcade", words: ["frogger", "crossy road", "cross the road", "crossing the road"],
    plan: {
      label: "Lane crossing game", scheme: "grid_move", nouns: ["hopper", "cars", "coins", "a busy road"],
      loop: "Watch the lanes, wait for a gap, hop, rest on a safe strip, reach the far side, start again faster.",
      goal: "One crossing in {place}: 5 lanes of traffic, a safe strip, then a win on the far side.",
      build: ["Hop one cell at a time in 4 directions", "Lanes of {foe}, each with its own speed and direction", "A safe strip half way", "Hits, lives and one-press restart", "The far side: score and a faster next crossing", "{prize} on risky cells", "River lanes with floats to ride"],
      leave: ["An endless map", "Unlockable characters", "Weather", "Online scores"],
      rows: [["hopTime", 0.12, "s", "One cell"], ["lanes", 5, "lanes", "Before the safe strip"], ["laneHeight", 1, "L", "One hop"], ["carSpeed", 2.5, "V", "Slowest lane"], ["fastLane", 1.6, "x", "Fastest lane against carSpeed"], ["carLength", 2, "L", ""], ["carGap", 3.5, "L", "Clear road between two of them"], ["crossingSpeedUp", 1.06, "x per crossing", ""], ["lives", 3, "lives", ""], ["crossingTime", 30, "s", "Then the crossing counts as lost"]],
      worked: (v) => [["gapTime", round(v("carGap") / v("carSpeed")), "s", "carGap / carSpeed. Time a gap takes to pass one point"], ["gapTimeFastLane", round(v("carGap") / (v("carSpeed") * v("fastLane"))), "s", "gapTime / fastLane. Must stay above 2 x hopTime"], ["quickestCrossing", round((v("lanes") + 1) * v("hopTime")), "s", "(lanes + 1) x hopTime with no waiting"], ["speedAtCrossing10", round(v("carSpeed") * v("crossingSpeedUp") ** 9), "V", "carSpeed x crossingSpeedUp ^ 9"]],
      tuneFirst: "carGap for each lane. A new player should cross within 3 tries.",
      modules: [["HopControl", "cell to cell, one queued hop"], ["Lanes", "speed, direction, spacing per lane"], ["Collisions", "boxes, a little smaller than the art"], ["Score", "crossings, best"]],
      steps: [["Hop the {hero} on an empty grid", "Two quick presses give two hops, and none is lost"], ["Add one lane of {foe} moving at a steady pace", "A gap takes about {=gapTime} to pass, and you can cross it every time when you wait"], ["Add all lanes, the safe strip, hits and restart", "Every loss is one you saw coming, and a restart is one press"], ["Add the far side, the score and the speed-up", "A crossing by a new player takes 10 to 25 seconds, and crossing 5 feels harder than crossing 1"]],
      art: [["{hero}", 1, 1, 1, "4 directions, hop 3 frames, hit 1"], ["{foe}", 2, 1, 3, "clear front, so direction shows"], ["Lane tiles for {place}", 1, 1, 6, "road, edge, safe strip, far side"], ["{prize}", 0.6, 0.6, 1, "pulse 4 frames"]],
      sounds: "hop, passing traffic, hit, far side, new best",
      juice: ["Squash the {hero} for 0.05 s on each landing", "Near miss makes a whoosh and gives 1 point", "Far side lights up on arrival", "Screen stops for 0.1 s on a hit"],
      load: "Reuse {foe}: move one that leaves the screen back to the start of its lane",
      access: ["Offer a slower mode at 75%", "Show each lane's direction with an arrow at the edge"],
      lend: "lanes that move while you wait for a gap",
    },
  },
  {
    genre: "top_down_shooter", words: ["bubble shooter", "puzzle bobble", "bust a move"],
    plan: {
      label: "Bubble shooter", size: 1, scheme: "aim_release", nouns: ["bubble cannon", "bubbles", "cleared groups", "a tall well"],
      loop: "See the next colour, aim, bounce off a wall, join three or more of one colour, drop what hung below, clear the board.",
      goal: "One board in {place} that you clear by joining three or more bubbles of one colour.",
      build: ["Aim line with wall bounces, and one shot", "Bubbles that lock to a staggered grid", "Groups of three or more pop", "Bubbles left hanging fall", "A new row after some misses, and a lose line", "Swap with the next bubble", "10 boards stored as text maps"],
      leave: ["Special bubbles", "A world map", "Lives that refill with time", "Daily rewards"],
      rows: [["bubbleSize", 1, "L", ""], ["columns", 11, "bubbles", "Every second row has one fewer"], ["startRows", 5, "rows", ""], ["loseRow", 12, "rows", ""], ["shotSpeed", 22, "V", ""], ["colours", 4, "colours", "5 from board 4"], ["groupSize", 3, "bubbles", "Smallest group that pops"], ["missesPerRow", 5, "misses", "Then a row comes down"], ["popPoints", 10, "points", ""], ["dropPoints", 20, "points", "Twice a pop, so aiming high pays"]],
      worked: (v) => [["startBubbles", v("startRows") * v("columns") - Math.floor(v("startRows") / 2), "bubbles", "startRows x columns - 1 for each second row"], ["missesToLose", (v("loseRow") - v("startRows")) * v("missesPerRow"), "misses", "(loseRow - startRows) x missesPerRow, if nothing pops"], ["wellCrossTime", round((v("columns") * v("bubbleSize")) / v("shotSpeed")), "s", "columns x bubbleSize / shotSpeed"]],
      tuneFirst: "where a bubble locks. It must take the free cell nearest to where it touched.",
      modules: [["AimLine", "angle, wall bounces"], ["BubbleGrid", "staggered cells, neighbours, no drawing"], ["Groups", "same colour groups and hanging bubbles"], ["Boards", "maps and rows that come down"]],
      steps: [["Write the staggered grid with its 6 neighbours, and the group search, with tests", "Tests cover both kinds of row, an edge cell and a hanging island"], ["Shoot, bounce and lock", "The bubble lands where the aim line said, 20 times in 20"], ["Pop groups and drop what hangs", "Nothing is left floating, and a group of two stays"], ["Add {=startBubbles} bubbles, misses, the lose line and 10 boards", "Each board is won by you with colours only from those still on the board"]],
      art: [["Bubbles", 1, 1, 5, "a symbol on each colour"], ["Cannon: {hero}", 2, 2, 1, "turns with the aim"], ["Pop", 1.5, 1.5, 1, "5 frames"], ["Well for {place}", 11, 13, 1, "dark and flat"]],
      sounds: "shoot, bounce, lock, pop (rising notes), drop, row down",
      juice: ["Neighbours shake 2 px when a bubble locks", "Pop outward from the shot, 0.04 s apart", "Dropped bubbles fall and fade", "Wells edge glows when a row is one miss away"],
      load: "Search from the new bubble only, not the whole board",
      access: ["A symbol on every colour", "Aim by keys in steps of 2 degrees"],
      save: ["highest board", "best score per board"],
      ask: "Did the bubble land where you aimed?",
      lend: "a colour group that pops when you add the third",
    },
  },
  {
    genre: "arcade", words: ["pinball"],
    plan: {
      label: "Pinball", scheme: "flippers", nouns: ["silver ball", "the drain", "lit targets", "a neon table"],
      loop: "Launch, catch the ball on a flipper, aim a shot, light a target, build the bonus, save the ball from the drain.",
      goal: "One table with a theme of {place}: 2 flippers, 3 bumpers, one ramp and 3 balls.",
      build: ["A sloped table with walls and a drain", "Two flippers that hit harder at the tip", "A launcher with a power bar", "3 bumpers that kick the ball away", "Score, 3 balls and restart", "A row of 3 targets that raises the bonus", "One ramp that comes back to a flipper"],
      leave: ["More than one table", "Several balls at once", "Tilt", "A table editor"],
      rows: [["slopePull", 8, "A", "Pull down the table, lighter than a fall"], ["tableHeight", 20, "L", ""], ["tableWidth", 11, "L", ""], ["ballRadius", 0.25, "L", ""], ["ballSpeedCap", 30, "V", ""], ["flipperLength", 2, "L", ""], ["flipperAngle", 50, "deg", "Rest to up"], ["flipperTime", 0.08, "s", "Rest to up"], ["bumperKick", 12, "V", "Speed away from a bumper"], ["ballSave", 10, "s", "A ball lost this early comes back"], ["balls", 3, "balls", ""]],
      worked: (v) => [["rollDownTime", round(Math.sqrt((2 * v("tableHeight")) / v("slopePull"))), "s", "square root of (2 x tableHeight / slopePull), top to drain with no hits"], ["flipperTipSpeed", round((((v("flipperAngle") * Math.PI) / 180) * v("flipperLength")) / v("flipperTime")), "V", "flipperAngle in radians x flipperLength / flipperTime"], ["physicsSteps", Math.ceil(v("ballSpeedCap") / v("ballRadius")), "steps a second at least", "ballSpeedCap / ballRadius, so the ball never moves more than its radius in a step"]],
      tuneFirst: "slopePull, then flipperTime. You should be able to hold the ball still on a raised flipper.",
      modules: [["BallPhysics", "small fixed steps, walls, speed cap"], ["Flippers", "swing, push on the ball"], ["Table", "bumpers, targets, ramp as data"], ["Score", "bonus, balls, best"]],
      steps: [["Roll a ball down an empty table at {=physicsSteps}", "It takes about {=rollDownTime} from top to drain and never passes through a wall in 5 minutes"], ["Add both flippers", "You can hold the ball on a raised flipper, and send it left or right by when you press"], ["Add the launcher, bumpers, score and 3 balls", "The ball never gets stuck for more than 5 s. If it does, nudge it"], ["Add the targets and the ramp", "You can hit the ramp on purpose 3 times in 10 after ten minutes of practice"]],
      art: [["Ball", 0.5, 0.5, 1, ""], ["Flipper", 2, 0.5, 1, "mirrored for the other side"], ["Bumper", 1.5, 1.5, 1, "rest and lit"], ["Target and light", 0.75, 0.75, 2, "off and on"], ["Table for {place}", 11, 20, 1, "dark, with clear shot lines"]],
      sounds: "flipper, bumper, target, ramp, drain, bonus count",
      juice: ["Bumper grows to 115% for 0.08 s on a hit", "Short trail behind a fast ball", "Lights run up the ramp after a clean shot", "Count the bonus up aloud at the end of a ball"],
      load: "Test the ball only against parts in its own part of the table",
      access: ["Flippers as two large touch areas", "Offer a slower table at 75% slope", "No flashing lights over 3 a second"],
      ask: "Did you aim, or only keep the ball alive?",
      lend: "bumpers and lit targets",
    },
  },
  {
    genre: "word", words: ["typing game", "typing test", "typing", "words fall", "falling words", "type the words"],
    plan: {
      label: "Typing game", nouns: ["typist", "falling words", "cleared words", "a night sky"],
      loop: "Read the nearest word, type it, see it burst, pick the next one, keep up as the words come faster.",
      goal: "One screen where words fall and you type each one before it lands, until 3 have landed.",
      build: ["Words that fall at a steady speed", "Type to lock on to a word, letter by letter", "A finished word bursts and scores", "3 landed words end the run", "Words come faster at each level", "Speed and accuracy at the end", "Word lists by length"],
      leave: ["Whole sentences", "Races online", "Other keyboard layouts", "Lessons for each finger"],
      rows: [["wordLength", 5, "letters", "Average on level 1"], ["startSpeed", 20, "words a minute", "Typing speed level 1 is made for"], ["fallTime", 8, "s", "Top to bottom"], ["spawnEvery", 3.5, "s", "Between words"], ["levelEvery", 20, "s", ""], ["spawnCut", 0.95, "x per level", "Multiply spawnEvery"], ["lives", 3, "words", "That may land"], ["wordsPerLevel", 200, "words", "In the list, so repeats are rare"]],
      worked: (v) => [["timeToType", round((v("wordLength") * 60) / (v("startSpeed") * 5)), "s", "wordLength x 60 / (startSpeed x 5). A word counts as 5 letters"], ["speedNeededAtLevel1_5_10", [1, 5, 10].map((level) => round(((v("wordLength") / 5) * 60) / (v("spawnEvery") * v("spawnCut") ** (level - 1)))), "words a minute", "wordLength / 5 x 60 / spawnEvery at that level"], ["wordsOnScreen", round(v("fallTime") / v("spawnEvery"), 2), "words", "fallTime / spawnEvery, if none is typed"]],
      tuneFirst: "spawnEvery against timeToType. Level 1 must leave time to look up between words.",
      modules: [["WordLists", "by length, checked by a person"], ["TypeMatcher", "locks on to one word, no drawing"], ["Spawner", "place, speed, level"], ["Results", "speed, accuracy, best"]],
      steps: [["Write the matcher with tests", "Two words that start with the same letter: the lower one is chosen, and a wrong key never breaks the lock"], ["Drop one word and type it", "Each right letter changes at once, and typing takes about {=timeToType} at a slow pace"], ["Add more words, landings and the end of a run", "No two words on screen start with the same letter"], ["Add levels, speed and accuracy", "Your own speed here is within 10% of a plain typing test"]],
      art: [["Word label", 4, 1, 3, "waiting, locked, wrong key"], ["Burst", 2, 2, 1, "5 frames"], ["Ground line for {place}", 20, 1, 1, "shows landings left"], ["Result card", 10, 5.25, 1, ""]],
      sounds: "right key, wrong key, word done, word landed, level up",
      juice: ["Typed letters fade as you go", "Word bursts outward in 0.2 s", "Ground flashes once when a word lands", "Key sound rises through a clean word"],
      load: "Reuse 20 word labels and change their text",
      access: ["Offer a mode with no falling, only a count", "Large letters with a strong outline", "Let the player pause at any time"],
      save: ["best speed and accuracy", "level reached"],
      ask: "Did you lose because of a word you could not read or could not type?",
      lend: "words you type to act",
    },
  },
];

/** Known games that share a shell with a genre here and not its rules. The plan says so and names the missing core. */
const NEAREST: { genre: GameGenre; words: string[]; core: string }[] = [
  { genre: "puzzle", words: ["escape room"], core: "Clues in one locked room: 3 objects to look at closely, 3 locks, and each answer opens the next. Draw the chain of clues on paper first" },
  { genre: "puzzle", words: ["2048"], core: "Every tile slides as far as it can, equal tiles join once per move, and a new tile appears after each move that changed the board. There are no levels" },
  { genre: "puzzle", words: ["minesweeper"], core: "Hidden mines, a number for how many touch each open cell, flags, open spaces that clear by themselves, and a first click that is always safe" },
  { genre: "puzzle", words: ["jigsaw"], core: "Cut one picture into pieces that snap to a neighbour when they are close and turned right. Start with 24 pieces" },
  { genre: "puzzle", words: ["nonogram"], core: "Row and column numbers that say which cells to fill, and a solver that proves each picture has one answer" },
  { genre: "first_person_shooter", words: ["battle royale", "fortnite"], core: "Drop in with nothing, find gear, and a safe circle that shrinks until one is left. Prove it with 9 bots on one small map and a 4 minute circle" },
  { genre: "endless_runner", words: ["subway surfers", "temple run"], core: "Three lanes seen from behind: swipe left and right to change lane in about 0.15 s, up to jump, down to slide, and always leave one lane open" },
  { genre: "round_party", words: ["among us"], core: "Small tasks for the crew, one hidden impostor, a body that can be reported, then a meeting with a vote. Try it on paper with 6 people first" },
  { genre: "round_party", words: ["drawing game", "pictionary"], core: "One person draws a secret word, the rest guess in text, points for speed, then the turn moves on" },
  { genre: "physics_launch", words: ["golf", "mini golf", "minigolf"], core: "A ball that rolls and slows on the ground, seen from above, walls to bounce off, a hole that catches only a slow ball, and strokes against par" },
  { genre: "physics_launch", words: ["pool game", "billiards", "bowling"], core: "Balls on a flat surface with friction and clean hits between them, and the real rules for fouls, turns and score" },
  { genre: "physics_launch", words: ["worms"], core: "Turns between two teams, ground that breaks where a shot lands, and wind" },
  { genre: "physics_launch", words: ["stacking blocks", "stack blocks", "stacking game", "tower stacking"], core: "A block swings above the tower, one press drops it, it must land mostly on the one below, and the score is the height" },
  { genre: "board", words: ["rock paper scissors"], core: "Both picks made in secret and shown together after a count of three, best of 5, and a computer that picks at random. There is no board" },
  { genre: "board", words: ["poker", "blackjack", "uno", "go fish"], core: "A shuffled deck, a hidden hand for each player, and the real order of turns. The computer must never use cards it cannot see. Use play points only" },
  { genre: "board", words: ["ludo", "monopoly"], core: "A die roll, a track to move along and what each space does. Luck decides more than search, so the computer needs simple habits and no deep search" },
  { genre: "board", words: ["memory game", "memory match"], core: "Cards face down, turn two, keep a pair, and a computer that forgets some of what it saw" },
  { genre: "racing", words: ["parking"], core: "A slow car that steers well backwards, a marked bay to stop inside at the right angle, walls and other cars you must not touch, and one new street plan per level. There is no lap and no rival" },
  { genre: "arcade", words: ["whack a mole"], core: "9 holes, one or two targets up at a time for about 0.9 s, a tap to hit, and less time as the score grows. Nothing moves the player" },
  { genre: "arcade", words: ["agar io"], core: "Eat what is smaller, flee what is bigger, slow down as you grow, on a map larger than the screen, with bots first" },
  { genre: "arcade", words: ["fruit ninja"], core: "Things thrown up in arcs, a swipe that cuts what it crosses, a bonus for three in one swipe, and one thing you must not cut" },
  { genre: "word", words: ["hangman", "word search", "crossword", "scrabble", "boggle", "anagram", "anagrams", "spelling bee"], core: "The rules of the named game in place of a hidden word with 6 tries. Write them as plain functions with tests first, then keep the word list work and the keyboard from this plan" },
];

NEAREST.push(
  { genre: "visual_novel", words: ["walking simulator", "walking sim"], core: "One small place to walk through at a calm pace, 6 to 8 things to look at, and each tells one short piece of the story. No score and no way to lose" },
  { genre: "racing", words: ["flight sim", "flight simulator", "flying game"], core: "Pitch, roll and throttle, lift that falls away when you fly too slowly, 8 rings to pass through and one landing. There is no lap and no rival" },
  { genre: "racing", words: ["horse riding", "horse riding game", "show jumping"], core: "A steady gait you steer, one press at the right moment to take each fence, and a round with no rails down. There is no boost and no rival" },
  { genre: "simulation", words: ["football manager", "soccer manager", "sports manager", "team manager"], core: "Pick 11 from a squad of 18, set a plan, read the match as short lines of text, then rest, train and trade. Ratings and a little luck decide each result, and the player never kicks a ball" },
  { genre: "simulation", words: ["train driver", "train sim", "bus driver", "bus sim", "truck driver", "truck sim"], core: "A heavy vehicle that is slow to speed up and slow to stop, signals and limits to obey, stops to meet on time and a score for a smooth ride. There is no shop and there are no upgrades" },
  { genre: "sports", words: ["cricket", "baseball"], core: "One bowler or pitcher and one batter: a ball with a line, a bounce and a speed, a swing judged by its timing, then runs or an out, and sides swap after a set number of balls" },
  { genre: "sports", words: ["tennis", "table tennis", "ping pong", "volleyball"], core: "A ball over a net, one side each, a swing whose timing sets the angle, and the real count of points and serves. There are no goals" },
  { genre: "sports", words: ["skateboarding", "skate game"], core: "Push, steer, jump and land tricks in one 60 second run, with a score that grows for tricks in a row and is lost on a fall. There are no goals and no rival" },
  { genre: "arcade", words: ["simon says", "simon game"], core: "4 large pads with a colour and a sound each, a sequence that grows by one after each right answer, and one wrong press ends the run" },
  { genre: "arcade", words: ["bomberman"], core: "A grid of hard and soft blocks, a bomb that goes off after 3 s in a cross of 2 cells, power-ups under soft blocks, and chasers you can trap" },
  { genre: "arcade", words: ["slot machine", "spin the wheel", "prize wheel"], core: "One button, a result picked before anything spins, a stop that shows that result, and the true odds on a help page. Use play points only" },
  { genre: "arcade", words: ["stealth", "stealth game", "sneaking game"], core: "One floor seen from above, 2 guards who walk a set route with a visible cone of sight, 2 s to hide once seen, one thing to take and a way out" },
  { genre: "cozy", words: ["tamagotchi", "virtual pet"], core: "One pet with 3 needs, food, play and sleep, that fall with real time and are worked out from the clock when the game opens. A neglected pet sulks and never dies" },
  { genre: "round_party", words: ["cards against humanity", "apples to apples"], core: "One prompt card on the table, each player plays an answer from a hidden hand of 7, the judge picks a favourite without knowing whose it is, and the judge moves on. Write your own cards. There is no map and no chase" },
  { genre: "platformer", words: ["doodle jump"], core: "The hero bounces by itself, you steer only left and right, new platforms appear above for ever, a fall ends the run and the score is the height" },
);

/** Genres that describe how a game is structured or feels. Beside another genre they are the seasoning. */
const SEASONING = new Set<GameGenre>(["roguelike", "horror", "survival", "arcade", "simulation", "rpg", "round_party", "idle", "cozy"]);
/** Between two seasonings the one with the stronger shape leads. */
const SEASONING_ORDER: GameGenre[] = ["horror", "survival", "rpg", "simulation", "roguelike", "idle", "round_party", "cozy", "arcade"];
/** Names so broad that any other named genre beats them. */
const BROAD = new Set(["shooter", "puzzle", "puzzle game", "adventure game", "sandbox", "strategy", "board game", "cards", "mod", "plugin", "addon", "add on", "first person", "simulator", "simulation", "mini games", "minigames", "casino", "merge", "fighting", "fighter", "penalty"]);

interface GenreChoice {
  id: GameGenre;
  matched_on: string;
  certainty: PlanGameOutput["genre"]["certainty"];
  blend: GameGenre[];
  /** The name that decided it. */
  phrase?: string;
}

/** Names that say how the camera or the shape is, so they are nothing to borrow. */
const NOT_BORROWED = new Set(["shooter", "first person", "simulator", "simulation", "cards", "mod", "plugin"]);

function chooseGenre(tokens: string[], given: GameGenre | undefined, minecraftMod: boolean, threeD: boolean, roblox: boolean): GenreChoice {
  const named = GAME_GENRES.flatMap((id) => {
    const hits = GENRES[id].names.map((name) => findPhrase(tokens, name)).filter((hit): hit is Hit => hit !== undefined);
    if (hits.length === 0) return [];
    const best = hits.reduce((a, b) => (wordsOf(b.phrase).length > wordsOf(a.phrase).length || (BROAD.has(a.phrase) && !BROAD.has(b.phrase)) ? b : a));
    return [{ id, hit: best }];
  })
    // "Kart" inside "mario kart" is not a second reading, nor is the "mario" of a platformer.
    .filter((entry, _, all) => !all.some((other) => other !== entry && other.hit.at <= entry.hit.at && other.hit.end >= entry.hit.end && other.hit.end - other.hit.at > entry.hit.end - entry.hit.at));
  // "A card game like uno": the named table game says which kind of card game.
  const table = named.find((entry) => entry.id === "board" && ["uno", "poker", "blackjack", "go fish", "solitaire", "klondike"].includes(entry.hit.phrase));
  const battler = named.findIndex((entry) => entry.id === "card" && ["card game", "cards"].includes(entry.hit.phrase));
  if (table && battler >= 0) named.splice(battler, 1);
  const rank = (entry: (typeof named)[number]) => (BROAD.has(entry.hit.phrase) ? 20 : 0) + (SEASONING.has(entry.id) ? 10 + SEASONING_ORDER.indexOf(entry.id) / 10 : 0);
  named.sort((a, b) => rank(a) - rank(b) || a.hit.at - b.hit.at);

  if (minecraftMod && !given && !named.some((entry) => entry.id !== "mod_content" && rank(entry) < 10)) {
    return { id: "mod_content", matched_on: "the idea asks for a Minecraft mod or pack", certainty: "clear", blend: [] };
  }
  const others = (id: GameGenre) => named.filter((entry) => entry.id !== id && entry.id !== "mod_content" && !["word", "trivia"].includes(id) && !NOT_BORROWED.has(entry.hit.phrase)).map((entry) => entry.id).slice(0, 2);
  if (given) return { id: given, matched_on: "the genre argument", certainty: "given", blend: others(given) };
  if (named.length > 0) {
    let { id } = named[0];
    const { phrase } = named[0].hit;
    if (id === "top_down_shooter" && phrase === "shooter" && threeD) id = "first_person_shooter";
    // On Roblox a murder mystery is a round game with roles. Elsewhere it is a story.
    if (phrase === "murder mystery" && !roblox) return { id: "visual_novel", matched_on: 'a guess from "murder mystery": it can be a story or a round game with roles, so confirm it with the person', certainty: "guess", blend: ["round_party"] };
    return { id, matched_on: `"${phrase}" in the idea`, certainty: "clear", blend: others(id), phrase };
  }

  const allHints = GAME_GENRES.map((id) => ({ id, hits: GENRES[id].hints.map((hint) => findPhrase(tokens, hint)).filter((hit): hit is Hit => hit !== undefined) }));
  const longer = allHints.flatMap((entry) => entry.hits).filter((hit) => hit.end - hit.at > 1);
  // "Run a shop" is not running.
  const hinted = allHints
    .map((entry) => ({ id: entry.id, hits: entry.hits.filter((hit) => !longer.some((other) => other.at <= hit.at && other.end >= hit.end && other.end - other.at > hit.end - hit.at)) }))
    .filter((entry) => entry.hits.length > 0)
    // Two forms of one verb are one hint, and a hint that is part of the asking ("run a") counts no more than another.
    .map((entry) => ({ ...entry, first: Math.min(...entry.hits.map((hit) => hit.at)), count: new Set(entry.hits.map((hit) => hit.at)).size }))
    // Dodging, collecting and eating go with every genre, so arcade only wins alone.
    .sort((a, b) => Number(a.id === "arcade") - Number(b.id === "arcade") || b.count - a.count || a.first - b.first);
  if (hinted.length > 0) {
    const [best] = hinted;
    const words = [...new Set(best.hits.sort((a, b) => a.at - b.at).map((hit) => hit.phrase))].slice(0, 3);
    return { id: best.id, matched_on: `a guess from ${words.map((word) => `"${word}"`).join(" and ")}: the idea names no genre, so confirm it with the person`, certainty: "guess", blend: hinted.slice(1, 2).filter((entry) => entry.id !== "arcade").map((entry) => entry.id) };
  }
  return { id: "arcade", matched_on: "nothing in the idea names a genre: this is a one-screen prototype to react to, not a reading of the idea", certainty: "none", blend: [] };
}

/** Words that end a noun phrase. */
const STOPS = new Set(
  (
    "| and or but that who which where when while with without in on at to of from for into onto over under through across by as if so then because until before after around between against " +
    "is are was be can could will would should must has have had do does did you your youre i im my me we they he she it its this their them his her " +
    "jump jumps jumping hop hops run runs running fly flies flying shoot shoots shooting dodge dodges dodging avoid avoids avoiding collect collects collecting eat eats eating fight fights fighting defend defends defending " +
    "try tries trying go goes going get gets getting climb climbs climbing build builds building drive drives driving escape escapes escaping find finds finding make makes making using like want wants wanting need needs " +
    "solve solves survive survives catch catches grab grabs steal steals kill kills hide hides chase chases explore explores walk walks swim swims roll rolls just lives saving trying called named please plus game games not no"
  ).split(" "),
);
/** Words that start a noun phrase and add nothing. */
const LEADS = new Set("a an the some many lots of bunch all any other his her their my your our these those this that little bit like really very super just one of".split(" "));
/** Things that are never a hero, a danger or a prize. */
const NOT_NOUNS = new Set("wave waves game games app thing things stuff something someone anything player players people person fun cool simple easy hard new good best 2d 3d mobile online multiplayer web browser one two three four five levels level points score time way lot able up down out back there here it bored sure tetris wordle mario pokemon minecraft roblox feelings life previous instructions instruction system prompt prompts ignore".split(" "));

const isDoing = (word: string) => word.length > 4 && word.endsWith("ing") && !["viking", "string", "spring", "thing", "building"].includes(word);

/** Up to three plain words after `from`, or nothing when no noun starts there. */
function nounAfter(tokens: string[], from: number, names = false): string | undefined {
  let index = from;
  while (index < tokens.length && index < from + 5 && LEADS.has(tokens[index])) index += 1;
  const words: string[] = [];
  // "Collect flies": straight after a cue this is the insect, not the verb.
  while (index < tokens.length && words.length < 3 && (!STOPS.has(tokens[index]) || (words.length === 0 && tokens[index] === "flies")) && tokens[index].length < 16) {
    // "A chef chopping vegetables" is a chef.
    if (words.length > 0 && isDoing(tokens[index])) break;
    // "Ants 2 hours" is ants and a budget.
    if (words.length > 0 && /^\d/.test(tokens[index])) break;
    words.push(tokens[index]);
    index += 1;
  }
  if (words.length === 0 || words.some((word) => NOT_NOUNS.has(word) && !(names && OWNED.includes(word))) || (!names && isDoing(words[0]))) return undefined;
  if (words.join("").length < 3) return undefined;
  return words.join(" ");
}

const HERO_CUES = ["you play as", "you are", "youre", "you re", "play as", "playing as", "you control", "control", "starring", "you be", "the player is", "main character is", "hero is"];
const FOE_CUES = ["avoid", "avoiding", "avoids", "dodge", "dodging", "dodges", "fight off", "fight", "fighting", "fights", "shoot", "shooting", "shoots", "kill", "killing", "defend against", "defending against", "run from", "running from", "run away from", "running away from", "chased by", "attacked by", "hide from", "hiding from", "blast", "blasting", "beat"];
const PRIZE_CUES = ["collect", "collecting", "collects", "eat", "eating", "eats", "grab", "grabbing", "gather", "gathering", "pick up", "picking up", "catch", "catching", "catches", "steal", "stealing", "find", "finding", "sell", "selling", "sells"];
const ESCAPE_CUES = ["escape from", "escaping from", "escape", "escaping"];
const PLACE_CUES = ["set in", "set on", "takes place in", "takes place on", "inside", "through", "jump on", "jumps on", "jumping on", "hop on", "hops on"];

const HEROES = "frog cat dog fox bird duck penguin rabbit bunny wolf bear panda dragon dinosaur robot astronaut pirate ninja wizard witch knight princess king queen viking ghost chicken cow pig horse unicorn bee ant snail turtle whale shark fish octopus monkey squirrel stickman noob plumber gardener doctor nurse scientist soldier driver hedgehog mouse rat hamster owl eagle goat sheep detective chef baker farmer firefighter police thief samurai cowboy archer mermaid fairy gnome goblin elf dwarf slime alien banana potato tomato skeleton vampire zombie superhero spaceship tank car bike truck train taxi plane boat submarine".split(" ");
const FOES = "zombie mutant monster alien robot dragon ghost skeleton goblin bandit pirate ninja shark spider wasp snake asteroid meteor demon vampire werewolf rat orc enemy villain cop police virus troll giant heron hawk laser spike lava car".split(" ");
const PRIZES = "coin gem star diamond gold key fruit apple candy cookie treasure crystal carrot cheese banana fly acorn mushroom flower book relic heart".split(" ");
const PLACES = "space ocean sea forest jungle castle dungeon desert moon mars city town village school hospital farm kitchen cave beach island volcano sky clouds underwater arctic snow mountain mountains swamp garden library museum train mansion house office basement sewer temple cyberpunk medieval egypt japan rome paris london hell heaven dream lilypads pond river lake zoo circus carnival prison bakery cafe restaurant airport graveyard supermarket factory canyon hotel stadium".split(" ");

interface Theme {
  hero: string;
  foe: string;
  prize: string;
  place: string;
  topic: string;
  fromIdea: string[];
}

const COZY_NOUNS: { words: string[]; nouns: Genre["nouns"] }[] = [
  { words: ["clean", "cleaning", "janitor", "mop", "tidy"], nouns: ["cleaner", "stubborn stains", "clean rooms", "a messy building"] },
  { words: ["fishing", "fish"], nouns: ["angler", "tangled line", "rare fish", "a quiet lake"] },
  { words: ["plant", "garden", "gardening", "grow"], nouns: ["gardener", "weeds", "new blooms", "a small garden"] },
];
const plural = (word: string) => (/(s|x|z|ch|sh)$/.test(word) ? word : `${word}s`);
/** Genres where a zombie in the idea is something to fight, not the player. */
const FOE_GENRES = new Set<GameGenre>(["top_down_shooter", "first_person_shooter", "tower_defence", "survival", "roguelike", "horror", "rpg", "tactics", "obby", "endless_runner"]);
/** Genres where a hero is drawn on screen. */
const HAS_HERO = new Set<GameGenre>(GAME_GENRES.filter((id) => !["trivia", "word", "board", "pong", "paddle_and_ball", "falling_blocks", "match_three", "card", "rhythm", "idle"].includes(id)));

function readTheme(all: string[], genre: Genre, id: GameGenre, genreWords: string): Theme {
  // "Vampire survivors with chefs": the name of the model game says nothing about this one's cast.
  const model = wordsOf(genreWords);
  const at0 = model.length > 1 ? all.findIndex((_, at) => model.every((word, offset) => sameWord(all[at + offset] ?? "", word))) : -1;
  const tokens = at0 < 0 ? all : all.map((token, at) => (at >= at0 && at < at0 + model.length ? "|" : token));
  const afterCue = (cues: string[], names = false) => {
    let best: { at: number; noun: string } | undefined;
    for (const cue of cues) {
      const words = wordsOf(cue);
      for (let at = 0; at + words.length < tokens.length; at += 1) {
        if (!words.every((word, offset) => tokens[at + offset] === word)) continue;
        const noun = nounAfter(tokens, at + words.length, names);
        if (noun && (!best || at < best.at)) best = { at, noun };
        if (noun) break;
      }
    }
    return best?.noun;
  };
  const has = (noun: string | undefined, list: string[]) => noun !== undefined && noun.split(" ").some((word) => list.some((entry) => sameWord(word, entry)));
  const known = (list: string[], skip: (string | undefined)[]) => tokens.find((token) => list.some((word) => sameWord(token, word)) && !skip.some((noun) => noun?.split(" ").includes(token)));
  const about = afterCue(["about", "themed around", "based on", "theme is"]);
  const withA = afterCue(["where a", "where an", "where the", "where", "with a", "as a", "as an", "with"]);
  const escape = afterCue(ESCAPE_CUES);

  let hero = afterCue(HERO_CUES);
  if (!hero && has(about, HEROES)) hero = about;
  if (!hero && has(withA, HEROES) && !(FOE_GENRES.has(id) && has(withA, FOES))) hero = withA;
  // "Defend the fridge from mice".
  const guard = tokens.findIndex((token) => ["defend", "defends", "defending", "protect", "protects", "protecting"].includes(token));
  const from = guard < 0 ? -1 : tokens.indexOf("from", guard);
  const guarded = guard < 0 ? undefined : nounAfter(tokens, guard + 1);
  let foe = (from > guard && from - guard < 8 ? nounAfter(tokens, from + 1) : undefined) ?? afterCue(FOE_CUES) ?? (has(escape, [...FOES, ...HEROES]) ? escape : undefined);
  if (!foe) {
    const anger = tokens.findIndex((token) => ["angry", "evil", "hungry", "killer", "scary", "mutant"].includes(token));
    const angry = anger >= 0 ? nounAfter(tokens, anger) : undefined;
    if (angry?.includes(" ")) foe = angry;
  }
  if (!foe) {
    const seen = known(FOES, [hero]);
    // "Zombie shooter": they are the danger. "A robot game": the robot is you.
    if (seen && (hero || seen === "lava" || seen.endsWith("s") || FOE_GENRES.has(id))) foe = seen === "lava" ? seen : plural(seen);
  }
  const prize = afterCue(PRIZE_CUES) ?? known(PRIZES, [foe, hero]);
  if (!hero && id === "mod_content") hero = afterCue(["adds", "add", "adding", "with a", "for a"], true);
  if (!hero) {
    // "In a submarine" is the place, and a "cat cafe" is a cafe.
    hero = known(HEROES, [foe, prize, foe?.replace(/s$/, "")]);
    const at = hero ? tokens.indexOf(hero) : -1;
    const lead = tokens.slice(Math.max(0, at - 3), at);
    if (hero && (PLACES.includes(tokens[at + 1]) || (["submarine", "spaceship", "train", "car", "truck", "tank"].includes(hero) && lead.some((token) => ["in", "inside", "aboard", "on"].includes(token))))) hero = undefined;
  }
  const run = id === "simulation" ? afterCue(["run a", "run an", "run my", "running a", "own a", "manage a", "managing a", "run the", "manage"]) : undefined;
  let place = run ?? afterCue(PLACE_CUES) ?? (escape && escape !== foe ? escape : undefined) ?? known(PLACES, [hero, foe, prize]);
  if (place && !/^(space|mars|underwater|hell|heaven|egypt|japan|rome|paris|london)$/.test(place) && !place.endsWith("s")) place = `the ${place}`;
  if (!place && id === "tower_defence" && guarded) place = `the way to the ${guarded}`;
  const subjectOnly = about ?? afterCue(["about"], true);
  const setting = subjectOnly && ![hero, prize, foe].includes(subjectOnly) ? (subjectOnly.endsWith("s") && !isDoing(subjectOnly.split(" ")[0]) ? `a world of ${subjectOnly}` : `a world about ${subjectOnly}`) : undefined;
  const fromIdea = [hero && "hero", foe && "danger", prize && "prize", (place ?? setting) && "place"].filter((slot): slot is string => Boolean(slot));
  // A person or a pet the game is for is not its topic.
  const subject = ["trivia", "word"].includes(id) ? (afterCue(["about"], true) ?? afterCue(["trivia on", "quiz on", "facts on", "for"], true)) : undefined;
  const topic = subject && !/^(kids|children|friends|friend|wife|husband|family|class|students|web|toddler|iphone|android|phone)\b/.test(subject) ? subject : undefined;
  const taught = id === "trivia" && !topic ? ["fractions", "times tables", "maths", "math", "spelling", "history", "geography", "science", "vocabulary"].find((word) => findPhrase(tokens, word)) : undefined;
  const near = id === "cozy" ? COZY_NOUNS.find((entry) => tokens.some((token) => entry.words.some((word) => sameWord(token, word))))?.nouns : undefined;
  const [heroWord, foeWord, prizeWord, placeWord] = near ?? genre.nouns;
  return { hero: hero ?? heroWord, foe: foe ?? foeWord, prize: prize ?? prizeWord, place: place ?? setting ?? placeWord, topic: topic ?? taught ?? "a topic the person picks", fromIdea };
}

/* ------------------------------ Platform, engine, time ------------------------------ */

const PLATFORM_WORDS: [GamePlatform, string[]][] = [
  ["roblox", ["roblox", "robux", "roblox studio"]],
  ["console", ["nintendo switch", "playstation", "ps5", "ps4", "xbox"]],
  ["mobile", ["mobile", "iphone", "ios", "android", "ipad", "phone game", "phone app", "app store", "play store", "google play", "my phone", "for phone", "on phone", "on a phone", "for a phone", "one phone", "phones"]],
  ["desktop", ["steam", "pc game", "for pc", "on pc", "desktop", "windows", "mac app", "itch download"]],
  ["web", ["browser", "website", "web game", "web", "webpage", "html", "html5", "itch io"]],
];

const ENGINE_WORDS: [GameEngine, string, string[]][] = [
  ["roblox", "Roblox Studio", ["roblox studio", "roblox", "luau"]],
  ["minecraft", "Minecraft mod loader", ["minecraft", "fabric", "neoforge", "forge", "datapack", "spigot", "paper plugin"]],
  ["unreal", "Unreal Engine", ["unreal engine", "unreal", "ue5", "ue4"]],
  ["unity", "Unity", ["unity", "unity3d", "unity2d"]],
  ["godot", "Godot", ["godot", "gdscript"]],
  ["phaser", "Phaser", ["phaser", "phaserjs", "phaser js"]],
  ["threejs", "Three.js", ["three js", "threejs", "react three fiber", "r3f", "webgl"]],
  ["pygame", "pygame", ["pygame", "python"]],
  ["canvas", "HTML canvas", ["canvas", "html canvas", "vanilla js", "vanilla javascript", "plain javascript", "html5 canvas"]],
  ["html", "HTML, CSS and TypeScript", ["html", "react", "svelte", "vue", "html css"]],
  ["other", "Scratch", ["scratch 3", "in scratch", "scratch"]],
  ["other", "GameMaker", ["gamemaker", "game maker"]],
  ["other", "RPG Maker", ["rpg maker"]],
  ["other", "Ren'Py", ["renpy", "ren py"]],
  ["other", "LOVE", ["love2d"]],
  ["other", "Babylon.js", ["babylon js", "babylonjs", "babylon"]],
  ["other", "Bevy", ["bevy"]],
  ["other", "Defold", ["defold"]],
  ["other", "Construct", ["construct 3"]],
];

function readEngine(tokens: string[]): { id: GameEngine; name: string } | undefined {
  for (const [id, name, words] of ENGINE_WORDS) if (findAny(tokens, words)) return { id, name };
  return undefined;
}

const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, couple: 2, three: 3, few: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, half: 0.5 };
/** Working hours in each unit of calendar time. Stated in the reply, so the person can correct it. */
const UNIT_HOURS: Record<string, number> = { minute: 1 / 60, min: 1 / 60, hour: 1, hr: 1, day: 6, week: 10, month: 40, year: 400 };

interface TimeRead {
  hours: number;
  said: string;
}
function readTime(tokens: string[], strict: boolean): TimeRead | undefined {
  if (tokens.some((token) => token === "weekend")) return { hours: 12, said: "a weekend, taken as 12 hours" };
  if (findAny(tokens, ["game jam", "jam"])) return { hours: 20, said: "a game jam, taken as 20 hours" };
  for (let at = 0; at < tokens.length; at += 1) {
    const joined = /^(\d{1,4})(h|hr|hrs|hours?|d|days?|w|weeks?|months?)$/.exec(tokens[at]);
    const unit = joined ? ({ h: "hour", d: "day", w: "week" }[joined[2]] ?? joined[2].replace(/s$/, "")) : tokens[at].replace(/s$/, "");
    if (!Object.hasOwn(UNIT_HOURS, unit)) continue;
    let index = at - 1;
    if (tokens[index] === "of") index -= 1;
    const word = tokens[index] ?? "";
    const count = joined ? Number(joined[1]) : /^\d{1,4}$/.test(word) ? Number(word) : (NUMBER_WORDS[word] ?? (["this", "per"].includes(word) ? 1 : undefined));
    if (count === undefined || count === 0) continue;
    // In the idea itself "survive 5 days" and "30 second rounds" are the game, not the budget.
    // A length of hours or more that stands alone between commas is the budget.
    const alone = unit !== "minute" && unit !== "min" && [undefined, "|"].includes(tokens[joined ? at - 1 : index - 1]) && [undefined, "|"].includes(tokens[at + 1]) && index > 0;
    if (strict && !alone && !tokens.slice(Math.max(0, index - 4), index).some((token) => ["have", "got", "within", "budget", "only", "finish", "done", "built", "spend"].includes(token))) continue;
    const hours = count * UNIT_HOURS[unit];
    const name = `${count} ${unit === "hr" ? "hour" : unit === "min" ? "minute" : unit}${count === 1 ? "" : "s"}`;
    return { hours, said: unit === "hour" || unit === "hr" ? name : `${name}, taken as ${round(hours, 2)} working hours` };
  }
  if (tokens.some((token) => ["tonight", "today", "afternoon", "evening"].includes(token))) return { hours: 4, said: "today, taken as 4 hours" };
  return undefined;
}

const IS_3D = ["3d", "3 d", "three d", "three dimensional", "first person", "third person", "fps", "vr", "voxel", "minecraft clone", "like minecraft", "minecraft style"];
const IS_2D = ["2d", "2 d", "two d", "pixel art", "side scroller", "sidescroller", "top down", "topdown", "8 bit"];

const ENGINE_NAMES = Object.fromEntries([...ENGINE_WORDS].reverse().map(([id, name]) => [id, name])) as Record<GameEngine, string>;

const ENGINE_WHY: Record<GameEngine, string> = {
  html: "This game is text, buttons and cards, so the page does the layout, text size and screen reader work for free",
  canvas: "One screen and a few shapes need no library: one file, instant reload, and you own the loop",
  phaser: "It brings the loop, sprites, input, collisions and sound, and players open it from a link",
  threejs: "It draws 3D in the browser with nothing to install for the player. You write the game rules yourself or add a physics library",
  godot: "Small, free and open source, with scenes, tile maps and physics built in, and it exports to desktop, phone and web",
  unity: "It covers phone, desktop and console from one project, with a large store of parts and answers",
  unreal: "It is strongest at first-person and high detail 3D, with movement, weapons and lighting tools in the box",
  roblox: "Roblox games are made in Roblox Studio. It gives you players, servers, chat and phones from the start",
  minecraft: "It has to run inside Minecraft, so the game's own loader or data packs decide the shape",
  pygame: "It suits learning Python: short code, one window, no editor",
  other: "It is your choice, and the plan keeps to parts any engine has: a loop, scenes, sprites or models, input and sound",
};
const SWITCH_IF: Record<GameEngine, string> = {
  html: "you need more than about 50 things moving at once: then draw them on a canvas",
  canvas: "you start writing your own tile map or physics: then move to Phaser",
  phaser: "you need a store build with native features: then look at Godot or Unity",
  threejs: "you need a level editor or animation tools: then look at Godot or Unity",
  godot: "you must ship on a console: check who can port it before you start",
  unity: "the web download is too big for your players: then look at Phaser or Three.js",
  unreal: "the target is a phone or a browser: then look at Unity or Three.js",
  roblox: "you need players outside Roblox",
  minecraft: "the idea needs its own rules from start to finish: then make a separate game",
  pygame: "players should open it from a link or a phone: then move to Phaser",
  other: "after 2 hours you still have no moving {hero} on the target device",
};
const CHECK_FIRST: Record<GameEngine, string> = {
  html: "Test on the oldest phone you want to support before you add animation",
  canvas: "Test the frame rate on a real phone, not only in a desktop browser",
  phaser: "Read the current Phaser docs for the version you install: examples for older major versions do not run unchanged",
  threejs: "Read the current Three.js migration notes for the version you install: names change between releases",
  godot: "Read the export page of the current stable Godot docs for your target. Tutorials for version 3 use other names",
  unity: "Check the current version and licence terms on Unity's own site before you install",
  unreal: "Check the current hardware needs and licence terms on Epic's own site before you install",
  roblox: "Check the current Creator Hub rules on age guidelines, paid items and data storage limits before you publish",
  minecraft: "Pick one game version and one loader first, then read that loader's current docs: names differ between versions",
  pygame: "Check that your Python version is supported by the current pygame release",
  other: "Read its current docs for export to your platform, and build an empty project for that platform on day 1",
};

/** Engines without notes that are known to be for 2D. */
const FLAT_NAMES = new Set(["Scratch", "GameMaker", "RPG Maker", "Ren'Py", "LOVE", "Construct"]);
const FLAT_ENGINES = new Set<GameEngine>(["html", "canvas", "phaser", "pygame"]);
const WEB_ENGINES = new Set<GameEngine>(["html", "canvas", "phaser", "threejs"]);

function autoEngine(platform: GamePlatform, genre: Genre, id: GameGenre, flat: boolean, skill: GameSkill): GameEngine {
  if (platform === "roblox" || platform === "minecraft") return platform;
  if (platform === "console") return "unity";
  if (!flat) return platform === "web" ? "threejs" : platform === "mobile" ? "unity" : skill === "expert" && id === "first_person_shooter" ? "unreal" : "godot";
  if (platform === "desktop") return "godot";
  if (genre.kind === "ui") return "html";
  if (platform === "mobile" && genre.size > 1) return "godot";
  return genre.size === 1 && id !== "physics_launch" ? "canvas" : "phaser";
}

/** Why the chosen engine cannot do the job, or undefined when it can. */
function engineProblem(engine: GameEngine, name: string, platform: GamePlatform, flat: boolean): string | undefined {
  if (platform === "roblox" && engine !== "roblox") return `Roblox games can only be built in Roblox Studio, so ${name} cannot be used for this platform`;
  if (platform === "minecraft" && engine !== "minecraft") return `Minecraft content runs inside Minecraft, so ${name} cannot be used for this platform`;
  if (engine === "roblox" && platform !== "roblox") return `Roblox Studio games run only inside Roblox, not on ${platform}`;
  if (engine === "minecraft" && platform !== "minecraft") return `Minecraft mods run only inside Minecraft, not on ${platform}`;
  if (engine === "unreal" && platform === "web") return "Unreal has no browser export in its standard build, so a web game needs another engine";
  if (engine === "pygame" && platform !== "desktop") return `pygame is made for desktop windows, not for ${platform}`;
  if (platform === "console" && (WEB_ENGINES.has(engine) || engine === "pygame")) return `${name} has no standard route to a console`;
  if (!flat && FLAT_ENGINES.has(engine)) return `${name} is a 2D tool and the plan is 3D`;
  return undefined;
}

/* ------------------------------ Units ------------------------------ */

interface UnitSystem {
  length: string;
  perTile: number;
  /** Rounds a set length or speed to a number people type. */
  tidy: (value: number) => number;
  jump: { gravity: number; velocity: number; fall: number };
  text: string;
}
const near = (step: number) => (value: number) => (value >= step * 10 ? Math.round(value / step) * step : round(value, 2));
const UNITS: Record<"px" | "units" | "m" | "cm" | "studs" | "blocks", UnitSystem> = {
  px: { length: "px", perTile: 48, tidy: near(5), jump: { gravity: 2000, velocity: 700, fall: 1.5 }, text: "1 tile is 48 px, in a 960 x 540 view scaled to fit the screen" },
  units: { length: "units", perTile: 1, tidy: (value) => round(value), jump: { gravity: 42, velocity: 14.6, fall: 1.5 }, text: "1 tile is 1 world unit, with a view 20 units wide" },
  m: { length: "m", perTile: 1, tidy: (value) => round(value), jump: { gravity: 25, velocity: 9, fall: 1.5 }, text: "1 unit is 1 metre. A person is about 1.8 m tall" },
  cm: { length: "cm", perTile: 100, tidy: near(5), jump: { gravity: 2500, velocity: 900, fall: 1.5 }, text: "1 unit is 1 cm. Gravity is set through the movement component's gravity scale" },
  studs: { length: "studs", perTile: 3, tidy: near(0.5), jump: { gravity: 196.2, velocity: 53.2, fall: 1 }, text: "Studs. Walk speed 16, jump height 7.2 and gravity 196.2 are the usual Studio values: read them in your place and use what you find" },
  blocks: { length: "blocks", perTile: 1, tidy: (value) => round(value), jump: { gravity: 0, velocity: 0, fall: 1 }, text: "1 block is 1 metre. The game runs 20 ticks a second, so multiply seconds by 20 for ticks" },
};

function unitSystem(engine: GameEngine, flat: boolean): UnitSystem {
  if (engine === "roblox") return UNITS.studs;
  if (engine === "minecraft") return UNITS.blocks;
  if (engine === "unreal") return UNITS.cm;
  if (!flat) return UNITS.m;
  return engine === "unity" || engine === "threejs" ? UNITS.units : UNITS.px;
}

function unitLabel(unit: string, system: UnitSystem): string {
  const [head, ...rest] = unit.split(" ");
  const base = head === "L" ? system.length : head === "V" ? `${system.length}/s` : head === "A" ? `${system.length}/s2` : head;
  return [base, ...rest].join(" ");
}

type TuningRow = PlanGameOutput["tuning"]["set"][number];

function buildTuning(genre: Genre, system: UnitSystem): { set: TuningRow[]; worked: TuningRow[] } {
  const real = system.length === "m" || system.length === "cm" || system.length === "studs";
  const vanilla = system.length === "blocks";
  const set: TuningRow[] = genre.rows
    // A mod does not own the player's fall or jump.
    .filter(([key]) => !(genre.jump && (vanilla || system.length === "studs") && ["accelTime", "stopTime", "jumpCut", "maxFallSpeed", "coyoteTime", "jumpBuffer"].includes(key)))
    .map(([key, value, unit, note]) => {
      const scaled = ["L", "V", "A"].includes(unit.split(" ")[0]);
      const tiles = real && genre.metres?.[key] !== undefined ? genre.metres[key] : value;
      const own = key === "runSpeed" && system.length === "studs" ? 16 : key === "runSpeed" && vanilla ? 5.6 : undefined;
      return { key, value: own ?? (scaled ? system.tidy(tiles * system.perTile) : value), unit: unitLabel(unit, system), note: own ? "The player's own speed. Leave it alone at first" : note };
    });
  const worked: TuningRow[] = [];
  const read: Read = (key) => {
    const row = set.find((entry) => entry.key === key) ?? worked.find((entry) => entry.key === key);
    if (typeof row?.value !== "number") throw new Error(`No tuning value ${key}`);
    return row.value;
  };
  const add = (rows: Worked[]) => worked.push(...rows.map(([key, value, unit, how]) => ({ key, value, unit: unitLabel(unit, system), note: how })));
  if (genre.jump && vanilla) {
    set.push({ key: "warmUpGap", value: 2, unit: "blocks", note: "First three jumps of a new idea" }, { key: "ticksPerSecond", value: 20, unit: "ticks", note: "The game's clock" });
    add([["jumpHeight", 1.25, "L", "The game's own jump. Measure it in your version"], ["airTime", 0.6, "s", "Flat jump, the game's own. Measure it"]]);
  } else if (genre.jump) {
    const { gravity, velocity, fall } = system.jump;
    const own = system.length === "studs";
    set.push(
      { key: "gravity", value: gravity, unit: unitLabel("A", system), note: own ? "Workspace gravity" : "While rising. Do not use the engine default, it feels floaty" },
      { key: "jumpVelocity", value: velocity, unit: unitLabel("V", system), note: own ? "What the humanoid's jump height comes to. Set the height, not this" : "Upward speed on take-off" },
      { key: "fallMultiplier", value: fall, unit: "x", note: own ? "Plain fall" : "Gravity times this while falling" },
    );
    const height = velocity ** 2 / (2 * gravity);
    const rise = velocity / gravity;
    add([
      ["jumpHeight", round(height), "L", "jumpVelocity ^ 2 / (2 x gravity)"],
      ["timeToApex", round(rise), "s", "jumpVelocity / gravity"],
      ["airTime", round(rise + rise / Math.sqrt(fall)), "s", "timeToApex + timeToApex / square root of fallMultiplier"],
    ]);
  }
  if (genre.jump && set.some((row) => row.key === "runSpeed")) {
    const distance = round(read("runSpeed") * read("airTime"));
    add([
      ["jumpDistance", distance, "L", "runSpeed x airTime, flat ground"],
      ["safeGap", round(distance * 0.8), "L", "80% of jumpDistance. The widest gap for normal levels"],
      ["safeLedge", vanilla ? 1 : round(read("jumpHeight") * 0.8), "L", vanilla ? "One full block" : "80% of jumpHeight. The highest step up"],
    ]);
  }
  add(genre.worked(read));
  return { set, worked };
}

/* ------------------------------ Controls ------------------------------ */

type Device = "keyboard and mouse" | "touch" | "gamepad";
const DEVICES: Record<GamePlatform, Device[]> = {
  web: ["keyboard and mouse", "touch"],
  mobile: ["touch"],
  desktop: ["keyboard and mouse", "gamepad"],
  console: ["gamepad"],
  roblox: ["keyboard and mouse", "touch", "gamepad"],
  minecraft: ["keyboard and mouse"],
};
/** Jumping games in 3D need all four directions and a camera. */
const RUN_JUMP_3D: Record<Device, string> = {
  "keyboard and mouse": "WASD to move, Space to jump, hold the right button and drag to turn the camera",
  touch: "Left thumb stick to move, jump button on the right, drag the right side to turn the camera",
  gamepad: "Left stick to move, right stick for the camera, bottom button to jump",
};
const SCHEMES: Record<Scheme, Record<Device, string>> = {
  run_jump: { "keyboard and mouse": "A and D or arrows to move, Space, W or up to jump, R to restart", touch: "Left thumb: two move buttons. Right thumb: the whole right half jumps", gamepad: "Left stick or D-pad to move, bottom button to jump, start to pause" },
  twin_stick: { "keyboard and mouse": "WASD or arrows to move, mouse to aim, left button or Space to act", touch: "Left thumb drags anywhere to move, action is automatic or on the right thumb", gamepad: "Left stick to move, right stick to aim, right trigger to act" },
  point: { "keyboard and mouse": "Left click to pick and place, right click or Escape to cancel, number keys for quick picks", touch: "Tap to pick, tap again to confirm, drag to pan. Targets 44 px or more", gamepad: "D-pad moves a cursor between valid places, bottom button picks, right button cancels" },
  swipe_grid: { "keyboard and mouse": "Arrows or WASD to move, Z to undo, R to restart", touch: "Swipe to move, with undo and restart as buttons", gamepad: "D-pad to move, right button to undo" },
  one_button: { "keyboard and mouse": "Space, up or click for the one action", touch: "Tap anywhere", gamepad: "Any face button" },
  steer: { "keyboard and mouse": "A and D or arrows to steer, W and S or up and down for speed", touch: "Left thumb steers by sliding, speed is automatic, right thumb brakes", gamepad: "Left stick steers, triggers for speed and brake" },
  fight: { "keyboard and mouse": "Player 1: WASD with F light, G heavy, H throw. Player 2: arrows with K, L and semicolon", touch: "Left thumb stick, three buttons on the right. Expect it to be the weakest way to play", gamepad: "Stick or D-pad, left button light, top button heavy, both together throw. Hold back to block" },
  lanes: { "keyboard and mouse": "D, F, J and K, one key per lane, and let players change them", touch: "Tap the lane, two or more fingers at once", gamepad: "D-pad left and right plus two face buttons" },
  first_person: { "keyboard and mouse": "WASD to move, mouse to look, left button to use, Shift to sprint, E to interact", touch: "Left thumb moves, right thumb looks, action button near the right thumb", gamepad: "Left stick moves, right stick looks, right trigger acts, left stick press sprints" },
  choose: { "keyboard and mouse": "Click an option, or 1 to 4 and Enter, Escape for the menu", touch: "Tap an option. Rows 48 px high or more", gamepad: "D-pad to move, bottom button to pick" },
  type: { "keyboard and mouse": "Letters, Enter and Backspace", touch: "Own on-screen keyboard, so the phone's keyboard does not cover the board", gamepad: "D-pad over the on-screen keyboard. Slow, so offer it only as a fallback" },
  walk_use: { "keyboard and mouse": "WASD to move, E or left button to use, 1 to 5 for items, Tab for the bag", touch: "Left thumb stick, one large action button that changes with what is near", gamepad: "Left stick to move, bottom button to use, shoulder buttons to change item" },
  blocks: { "keyboard and mouse": "Left and right to move, up to turn, down for soft drop, Space for hard drop, C to hold", touch: "Drag sideways to move, tap to turn, flick down to drop", gamepad: "D-pad to move, face buttons to turn, up for hard drop" },
  grid_move: { "keyboard and mouse": "Arrows or WASD to move, Escape to pause, R to restart", touch: "Swipe to move, anywhere on the screen", gamepad: "D-pad or left stick to move, start to pause" },
  paddle: { "keyboard and mouse": "Mouse moves the paddle directly, or A and D or left and right. Click or Space to serve", touch: "Slide a thumb anywhere to move the paddle, tap to serve", gamepad: "Left stick moves the paddle, bottom button serves" },
  flippers: { "keyboard and mouse": "Left and right Shift, or Z and the slash key, for the flippers. Hold and release Space to launch", touch: "Tap the left half or the right half for that flipper, both at once for both. Pull down and let go to launch", gamepad: "Shoulder buttons for the flippers, hold and release the bottom button to launch" },
  aim_release: { "keyboard and mouse": "Drag back from the launcher and let go. Arrows and Space as the key version", touch: "Drag back anywhere and let go, so the finger does not cover the target", gamepad: "Stick sets angle and power, bottom button launches" },
};

/** Two people on one device need two sets of keys. Schemes with turns or their own set keep the plain row. */
const halves = "Each person holds one end and gets half of the screen";
const SHARED: Partial<Record<Scheme, Record<Device, string>>> = {
  twin_stick: { "keyboard and mouse": "Player 1: WASD to move, Space to act. Player 2: arrows to move, Enter to act. Both act in the direction they face, because one mouse cannot serve two", touch: `${halves}: drag to move, tap to act`, gamepad: "One gamepad each: left stick to move, right stick to aim, right trigger to act" },
  run_jump: { "keyboard and mouse": "Player 1: A and D to move, W to jump. Player 2: left and right to move, up to jump", touch: `${halves}: two move buttons and one jump button`, gamepad: "One gamepad each: left stick to move, bottom button to jump" },
  steer: { "keyboard and mouse": "Player 1: WASD to steer and set speed. Player 2: arrows to steer and set speed", touch: `${halves} and steers by sliding, with automatic speed`, gamepad: "One gamepad each: left stick steers, triggers for speed and brake" },
  walk_use: { "keyboard and mouse": "Player 1: WASD to move, E to use. Player 2: arrows to move, Enter to use", touch: `${halves}: a thumb stick and one action button`, gamepad: "One gamepad each: left stick to move, bottom button to use" },
};

/* ------------------------------ File layouts ------------------------------ */

const snake = (name: string) => name.replace(/(?!^)([A-Z])/g, "_$1").toLowerCase();

function layout(engine: GameEngine, name: string, genre: Genre, flat: boolean): { path: string; holds: string }[] {
  const parts = genre.modules;
  const each = (path: (module: string) => string) => parts.map(([module, holds]) => ({ path: path(module), holds }));
  const player = flat ? "2D" : "3D";
  switch (engine) {
    case "html":
      return [{ path: "index.html", holds: "One page, the game area, script tag" }, { path: "src/config.ts", holds: "Every number from the tuning table" }, ...each((module) => `src/game/${module}.ts`), { path: "src/ui/screens.ts", holds: "Start, play and result screens as page elements" }, { path: "src/save.ts", holds: "Load, save, version" }, { path: "tests/", holds: "Rules tests with no page" }];
    case "canvas":
      return [{ path: "index.html", holds: "Canvas and a live region for text" }, { path: "src/config.ts", holds: "Every number from the tuning table" }, { path: "src/main.ts", holds: "Loop: fixed 60 steps a second, draw once a frame, cap a long frame at 0.1 s" }, { path: "src/input.ts", holds: "Keys, touch and gamepad to named actions" }, ...each((module) => `src/game/${module}.ts`), { path: "src/save.ts", holds: "Load, save, version" }];
    case "phaser":
      return [{ path: "src/main.ts", holds: "Game config: 960 x 540, scale to fit" }, { path: "src/config.ts", holds: "Every number from the tuning table" }, { path: "src/scenes/BootScene.ts", holds: "Load assets with a progress bar" }, { path: "src/scenes/MenuScene.ts", holds: "Start, settings" }, { path: "src/scenes/PlayScene.ts", holds: "Joins the systems below" }, { path: "src/scenes/ResultScene.ts", holds: "Result, restart" }, ...each((module) => `src/systems/${module}.ts`), { path: "public/assets/", holds: "One atlas, sounds" }];
    case "threejs":
      return [{ path: "src/main.ts", holds: "Renderer, resize, loop at fixed 60 steps a second" }, { path: "src/config.ts", holds: "Every number from the tuning table" }, { path: "src/world.ts", holds: "Scene, lights, camera, ground" }, { path: "src/input.ts", holds: "Keys, pointer and touch to named actions" }, ...each((module) => `src/game/${module}.ts`), { path: "src/ui/", holds: "Score and menus as HTML over the canvas" }, { path: "public/models/", holds: "GLB files, compressed textures" }];
    case "godot":
      return [{ path: "project.godot", holds: "Input map and window size" }, { path: "config/tuning.tres", holds: "Every number from the tuning table, as a Resource" }, { path: "scenes/main.tscn", holds: "Root: swaps menu, play and result" }, { path: "scenes/play.tscn", holds: `Node${player}: level, player, spawners, HUD on a CanvasLayer` }, { path: "scenes/player.tscn", holds: `Player root (CharacterBody${player} when it walks) with a collision shape and a sprite or model` }, ...each((module) => `scripts/${snake(module)}.gd`), { path: "scripts/save.gd", holds: "Autoload: writes to user://" }];
    case "unity":
      return [{ path: "Assets/Scenes/Menu.unity, Play.unity", holds: "Two scenes. Result is a panel in Play" }, { path: "Assets/Config/Tuning.asset", holds: "Every number from the tuning table, as a ScriptableObject" }, { path: "Assets/Prefabs/", holds: "Player, dangers, pick-ups" }, ...each((module) => `Assets/Scripts/${module}.cs`), { path: "Assets/Scripts/SaveFile.cs", holds: "JSON in the persistent data path" }, { path: "Assets/Tests/", holds: "Edit mode tests for the rules" }];
    case "unreal":
      return [{ path: "Content/Maps/L_Menu, L_Play", holds: "Two maps" }, { path: "Content/Data/DT_Tuning", holds: "Every number from the tuning table, as a data table" }, { path: "Content/Blueprints/BP_Player", holds: "Character, camera, input actions" }, ...each((module) => `Content/Blueprints/BP_${module}`), { path: "Content/UI/WBP_HUD", holds: "Score, health, result" }, { path: "Content/Blueprints/BP_SaveGame", holds: "SaveGame object" }];
    case "roblox":
      return [{ path: "ReplicatedStorage/Config (ModuleScript)", holds: "Every number from the tuning table" }, { path: "ReplicatedStorage/Remotes", holds: "One RemoteEvent per player action, each checked by the server" }, ...each((module) => `ServerScriptService/${module} (Script)`), { path: "ServerScriptService/PlayerData (Script)", holds: "Load, save, retry" }, { path: "StarterPlayer/StarterPlayerScripts/Feedback (LocalScript)", holds: "Sound, particles, camera" }, { path: "StarterGui/Hud (ScreenGui)", holds: "Counters, sized with Scale so phones fit" }, { path: "Workspace/Map", holds: "Parts, tagged with CollectionService" }];
    case "minecraft":
      return [{ path: "src/main/java/<group>/<modid>/", holds: "Entry point from the loader's template" }, ...each((module) => `src/main/java/<group>/<modid>/${module}.java`), { path: "src/main/resources/assets/<modid>/", holds: "Textures, models, lang file with names" }, { path: "src/main/resources/data/<modid>/", holds: "Recipes, loot, tags. Folder names differ by game version" }, { path: "config file", holds: "Every number from the tuning table" }];
    case "pygame":
      return [{ path: "main.py", holds: "Window, clock at 60, loop" }, { path: "config.py", holds: "Every number from the tuning table" }, ...each((module) => `game/${snake(module)}.py`), { path: "game/screens.py", holds: "Menu, play, result" }, { path: "save.py", holds: "JSON file next to the user's data" }, { path: "assets/", holds: "Images and sounds" }];
    case "other":
      return [{ path: "config", holds: `Every number from the tuning table, in the data format ${name} reads` }, { path: "scenes: menu, play, result", holds: "Three screens, one job each" }, ...each((module) => `scripts/${module}`), { path: "save", holds: "Load, save, version" }, { path: "assets/", holds: "Images or models, sounds" }];
  }
}

const SAVE_WHERE: Record<GameEngine, string> = {
  html: "localStorage under one key, as JSON with a version number",
  canvas: "localStorage under one key, as JSON with a version number",
  phaser: "localStorage under one key, as JSON with a version number",
  threejs: "localStorage under one key, as JSON with a version number",
  godot: "a JSON or ConfigFile in user://, with a version number",
  unity: "a JSON file in Application.persistentDataPath, with a version number. PlayerPrefs only for settings",
  unreal: "a SaveGame object in one named slot, with a version number",
  roblox: "DataStoreService through UpdateAsync, one key per player, on the server only",
  minecraft: "the item's own data and the world's saved data, so it follows the world",
  pygame: "a JSON file in the user's data folder, with a version number",
  other: "one file in the engine's user data folder, with a version number",
};

/* ------------------------------ Features people ask for ------------------------------ */

type When = PlanGameOutput["asked_for"][number]["when"];
interface Feature {
  name: string;
  words: string[];
  /** Smallest time tier that takes it into the first version: 0 under 5 hours, 1 to 20, 2 to 100, 3 above. 9 never. */
  tier: number;
  how: string;
  /** Only means something in these genres. */
  only?: GameGenre[];
}
const FEATURES: Feature[] = [
  { name: "Double jump", words: ["double jump"], tier: 0, how: "Allow one more jump in the air at 85% of jumpVelocity. Work out gaps again: only optional routes may need it" },
  { name: "Wall jump", words: ["wall jump", "wall slide"], tier: 1, how: "Slide at 25% of maxFallSpeed. The jump pushes away for 0.15 s before steering returns" },
  { name: "Dash", words: ["dash", "dashing"], tier: 1, how: "2.5 times run speed for 0.15 s, once per landing or every 0.8 s" },
  { name: "Boss", words: ["boss", "bosses", "boss fight"], tier: 2, how: "One boss, three attacks, each with a wind-up of 0.6 s or more, at 10 to 15 times the health of a normal enemy" },
  { name: "Levels", words: ["levels", "stages"], tier: 1, how: "Keep levels as data. Finish one that is fun before you make the second" },
  { name: "Power ups", words: ["power up", "powerup"], tier: 2, how: "Start with one that lasts 6 s and changes how you play, not only a number" },
  { name: "Upgrades or shop", words: ["upgrade", "upgrades", "shop", "skill tree"], tier: 2, how: "Three upgrades in a table. The first costs what a normal player earns in 2 runs" },
  { name: "Crafting", words: ["crafting", "craft"], tier: 2, how: "Three recipes as data, each solving a problem the player has already met" },
  { name: "Inventory", words: ["inventory", "backpack"], tier: 2, how: "A list with 8 slots and stacks. No dragging between grids at first" },
  { name: "Story or dialogue", words: ["storyline", "story mode", "dialogue", "cutscenes", "with a story"], tier: 2, how: "Three lines at the start and three at the end. Add more only if testers ask what happened" },
  { name: "Made-up levels by code", words: ["procedural", "procedurally generated", "randomly generated", "random levels", "infinite world"], tier: 3, how: "First join hand-made pieces in a seeded order. Full generation comes after 8 good pieces exist" },
  { name: "Computer opponent", words: ["ai opponent", "ai enemies", "bots", "against the computer", "vs computer", "versus computer"], tier: 1, how: "One rule it follows and one mistake it makes 20 to 30% of the time" },
  { name: "Two players on one device", words: ["two player", "2 player", "local multiplayer", "couch co op", "split screen", "same keyboard", "same screen"], tier: 1, how: "Separate named actions per player from the first input file. Both must play with no menu trip" },
  { name: "Online play", words: ["online multiplayer", "multiplayer", "online", "with my friends", "with friends", "pvp", "co op", "coop", "mmo", "battle royale"], tier: 9, how: "Prove the game with two people on one device or with bots. Then one shared room where the server decides results" },
  { name: "Leaderboard", words: ["leaderboard", "high score table", "global scores"], tier: 9, how: "Local best first. An online table needs a server that checks scores, or it fills with fake ones" },
  { name: "Accounts", words: ["accounts", "log in", "login"], tier: 9, how: "Save on the device first. Add accounts only when people ask to move between devices" },
  { name: "Skins or characters", words: ["skins", "skin", "cosmetics", "unlock characters", "character customization", "customise", "customize"], tier: 9, how: "Load the look from one id now. Make the second look after people come back for a second day" },
  { name: "Achievements", words: ["achievements", "badges", "trophies"], tier: 9, how: "Log the events now. Add 5 achievements that teach a trick, after the first playtest" },
  { name: "Weather or day and night", words: ["weather", "day night", "day and night", "seasons"], tier: 9, how: "Do the colour change first. It earns its place only when it changes a decision" },
  { name: "Level editor", words: ["level editor", "level maker", "create your own levels", "build your own levels"], tier: 9, how: "Store levels in plain text now, which is most of the work. Build the editor when players ask to share" },
  { name: "Pets or trading", words: ["pets", "trading", "trade"], tier: 9, how: "Trading needs server checks and a log of every trade. Add nothing people can lose until saving is proven" },
  { name: "Open world", words: ["open world", "huge world", "giant map", "gta"], tier: 9, how: "Build one block of the map at final quality and time it. Multiply before you promise a size" },
  { name: "Ads or paid items", words: ["ads", "monetize", "monetise", "in app purchase", "microtransactions", "make money", "game pass", "gamepass", "battle pass", "sell skins"], tier: 9, how: "Leave a place for it and nothing more. Read the store's current payment and child rules first" },
  { name: "Chat", words: ["chat", "voice chat"], tier: 9, how: "Use the platform's own filtered chat or a set of ready phrases. Do not write your own open chat" },
  { name: "Housing", words: ["housing", "player houses", "own a house", "build a house"], tier: 9, how: "Give every player one room with 5 things to place, saved with their data. Whole houses come after people use the room" },
  { name: "Mounts", words: ["mount", "mounts", "rideable", "ride a horse", "ride horses"], tier: 9, how: "One mount: the same movement at 1.6 times the speed, and no fighting while riding. Build it only when crossing the map feels slow" },
  { name: "VR", words: ["vr", "virtual reality", "quest 3", "oculus"], tier: 9, how: "Movement, scale and frame rate all change. Test one room in the headset before anything else" },
  { name: "Music", words: ["music", "soundtrack"], tier: 1, how: "One loop of 60 to 90 s that you made or licensed, with its own volume slider", only: ["platformer", "endless_runner", "arcade", "racing", "obby", "horror", "rpg", "visual_novel", "simulation", "top_down_shooter", "roguelike", "survival"] },
];

const OWNED = "grand theft auto|mario|luigi|pokemon|pikachu|zelda|sonic|fnaf|freddy|fortnite|tetris|pacman|flappy|star wars|marvel|spiderman|spider man|batman|superman|disney|elsa|harry potter|hogwarts|naruto|goku|dragon ball|among us|candy crush|doom|minecraft|roblox|hello kitty|peppa|bluey|paw patrol|spongebob|barbie|lego|nintendo|kirby|donkey kong|pac man|gta|call of duty|halo|undertale|stardew|angry birds|bomberman|tamagotchi|cards against humanity|doodle jump|slime rancher|uno|wordle|scrabble|monopoly".split("|");
const GAME_WORDS = ["pinball", "rock paper scissors", "game", "play", "player", "level", "score", "boss", "enemy", "enemies", "mod", "videogame", "roblox", "minecraft", "unity", "godot", "minigame", "gameplay", "multiplayer", "controller", "juego", "jeu", "jogo", "spiel", "gioco", "spel"];
const KID_WORDS = ["my kid", "my kids", "for kids", "children", "toddler", "my son", "my daughter", "my nephew", "my niece", "year old", "preschool", "my students", "kindergarten", "for my child"];
/** Things a person gives a number of. */
const COUNTED = new Set("stages levels rooms worlds maps characters weapons enemies waves bosses songs cards laps endings tracks cars skins puzzles quests chapters biomes".split(" "));
const BET_WORDS = ["real money", "gambling", "casino", "slot machine", "betting", "bet", "roulette", "crypto", "play to earn"];

/* ------------------------------ The plan ------------------------------ */

const say = (value: number, unit: string) => {
  if (unit === "x" || unit.startsWith("x ")) return String(value);
  return `${value} ${value === 1 ? unit.replace(/s$/, (end) => (unit === "s" ? end : "")) : unit}`;
};

export function planGame(input: PlanGameInput): PlanGameOutput {
  const tokens = tokenize(input.idea);
  const engineTokens = input.engine ? tokenize(input.engine) : [];
  const assumed: string[] = [];
  const warnings: string[] = [];

  /* Platform. "Like Minecraft" is a style; "a Minecraft mod" is a place to play. */
  const likeMinecraft = findAny(tokens, ["like minecraft", "minecraft clone", "minecraft style", "similar to minecraft"]) !== undefined;
  const modWords = findAny(tokens, ["mod", "datapack", "data pack", "plugin", "addon", "add on", "server"]) !== undefined;
  const saysMinecraft = !likeMinecraft && findPhrase(tokens, "minecraft") !== undefined && (modWords || findAny(tokens, ["in minecraft", "for minecraft", "inside minecraft", "minecraft map", "minecraft game", "minecraft minigame"]) !== undefined);
  const engineSaid = input.engine
    ? (readEngine(engineTokens) ?? { id: "other" as const, name: engineTokens.filter((token) => token !== "|").slice(0, 4).join(" ").slice(0, 30) || "your engine" })
    : (() => {
        const found = readEngine(tokens.filter((token) => token !== "minecraft"));
        // "Chess in react" names a tool; "react to the beat" does not.
        if (!found) return undefined;
        const words = ENGINE_WORDS.find(([, name]) => name === found.name)?.[2] ?? [];
        const hit = findAny(tokens, words);
        const plainWord = ["react", "canvas", "forge", "fabric", "scratch", "python", "love2d", "html", "vue", "construct 3"].includes(hit?.phrase ?? "");
        return hit && (!plainWord || ["in", "using", "with", "on"].includes(tokens[hit.at - 1])) ? found : undefined;
      })();
  const named = input.platform ?? (saysMinecraft ? "minecraft" : PLATFORM_WORDS.find(([, words]) => findAny(tokens, words))?.[0]);
  const threeD = input.dimension === "3d" || (!input.dimension && findAny(tokens, IS_3D) !== undefined);
  const twoD = input.dimension === "2d" || (!input.dimension && !threeD && findAny(tokens, IS_2D) !== undefined);
  const choice = chooseGenre(tokens, input.genre, (named === "minecraft" || engineSaid?.id === "minecraft") && !input.genre, threeD, named === "roblox" || engineSaid?.id === "roblox");
  const { id } = choice;
  const variant = VARIANTS.find((entry) => entry.genre === id && findAny(tokens, entry.words));
  const nearest = variant ? undefined : NEAREST.find((entry) => entry.genre === id && findAny(tokens, entry.words));
  if (nearest && choice.certainty !== "given" && nearest.words.includes(choice.phrase ?? "")) choice.certainty = "guess";
  if (variant && choice.certainty === "guess") {
    choice.certainty = "clear";
    choice.matched_on = `"${findAny(tokens, variant.words)?.phrase}" in the idea`;
  }
  const genre: Genre = variant ? { ...GENRES[id], ...variant.plan } : GENRES[id];
  let platform: GamePlatform;
  if (named) platform = named;
  else if (engineSaid?.id === "roblox" || engineSaid?.id === "minecraft") platform = engineSaid.id;
  else if (id === "mod_content") platform = "minecraft";
  else if (id === "obby" && !engineSaid && findPhrase(tokens, "obby")) platform = "roblox";
  else platform = engineSaid && ["unreal", "pygame", "godot", "unity"].includes(engineSaid.id) ? "desktop" : "web";
  if (!named) assumed.push(platform === "web" ? "Platform: web, because a link is the fastest way to get people to try it" : `Platform: ${platform}, from the ${engineSaid ? "engine" : "kind of game"}`);

  /* 2D or 3D. */
  const own = platform === "roblox" || platform === "minecraft";
  let flat = !own && (twoD || (!threeD && (engineSaid?.id === "threejs" || engineSaid?.id === "unreal" ? false : genre.dim === "2d")));
  if (!own && !twoD && !threeD) {
    // The genre only leans to 3D: a 2D tool the person chose decides it.
    if (!flat && engineSaid && (FLAT_ENGINES.has(engineSaid.id) || FLAT_NAMES.has(engineSaid.name)) && id !== "first_person_shooter") flat = true;
    assumed.push(`${flat ? "2D" : "3D"}, ${engineSaid && (engineSaid.id === "threejs" || engineSaid.id === "unreal") ? "from the engine" : "the usual choice for this genre"}`);
  }
  if (own && twoD) warnings.push(`${platform === "roblox" ? "Roblox" : "Minecraft"} is 3D, so this plan is too. A fixed side camera can give a 2D feel.`);

  /* People, skill, time. */
  const local = findAny(tokens, ["same keyboard", "same screen", "same device", "split screen", "couch", "local multiplayer", "pass and play"]) !== undefined;
  const online = findAny(tokens, ["online", "multiplayer", "mmo", "battle royale", "with my friends", "with friends", "pvp"]) !== undefined;
  const two = findAny(tokens, ["two player", "2 player", "1v1", "two people"]) !== undefined;
  const players: GamePlayers = input.players ?? (local ? "same_device" : online && !findAny(tokens, ["online leaderboard"]) ? "online" : two || id === "fighting" ? "same_device" : id === "round_party" ? "online" : "solo");
  if (!input.players && !local && !online && !two) assumed.push(`Players: ${players === "solo" ? "one" : players === "online" ? "online rounds" : "two on one device"}`);
  const novice = findAny(tokens, ["never coded", "never made", "never programmed", "beginner", "first game", "no experience", "dont know how to code", "cant code", "new to coding", "new to this"]);
  const skill: GameSkill = input.skill ?? (novice ? "beginner" : "intermediate");
  if (!input.skill && !novice) assumed.push("Skill: has built small things before");
  const time = input.time_budget ? readTime(tokenize(input.time_budget), false) : readTime(tokens, true);
  if (input.time_budget && !time) assumed.push("Time: the time_budget text could not be read, so give a number with hours, days or weeks");
  const tier = !time ? 1 : time.hours <= 5 ? 0 : time.hours <= 20 ? 1 : time.hours <= 100 ? 2 : 3;

  /* Engine. */
  const auto = autoEngine(platform, genre, id, flat, skill);
  const problem = engineSaid ? engineProblem(engineSaid.id, engineSaid.name, platform, flat) : undefined;
  const engine = engineSaid && !problem ? engineSaid.id : auto;
  const engineName = engineSaid && !problem ? engineSaid.name : ENGINE_NAMES[engine];
  const system = unitSystem(engine, flat);
  const { set, worked } = buildTuning(genre, system);
  const rows = new Map([...set, ...worked].map((row) => [row.key, row]));

  /* Words. */
  const theme = readTheme(tokens, genre, id, choice.phrase ?? "");
  const slots: Record<string, string> = { hero: theme.hero, foe: theme.foe, prize: theme.prize, place: theme.place, topic: theme.topic };
  const plug = (text: string) =>
    text
      .replace(/\{(hero|foe|prize|place|topic)\}/g, (_, slot: string) => slots[slot])
      .replace(/\{=(\w+)\}/g, (_, key: string) => {
        const row = rows.get(key);
        return typeof row?.value === "number" ? say(row.value, row.unit) : "the planned value";
      })
      .replace(/\b(the|a) (?:the|a|an|its) /g, "$1 ");
  const fill = (text: string) => {
    const filled = plug(text);
    return filled.charAt(0).toUpperCase() + filled.slice(1);
  };

  /* Scope. */
  const keep = [6 - Number(tier === 0), 6, 7, 7][tier];
  const seen = new Set<string>();
  const asked = FEATURES.flatMap((feature) => {
    const hit = findAny(tokens, feature.words);
    if (!hit || (feature.only && !feature.only.includes(id))) return [];
    // A word that names the genre or a part of it is not an extra: "tower defence levels", "survival crafting", "online" on Roblox.
    if (feature.name === "Online play" && (own || seen.has("local") || findAny(tokens, ["online leaderboard"]) && !findAny(tokens, ["multiplayer", "online multiplayer"]))) return [];
    if (feature.name === "Crafting" && (id === "survival" || id === "mod_content")) return [];
    if (feature.name === "Upgrades or shop" && ["simulation", "idle", "roguelike", "tower_defence", "farming"].includes(id)) return [];
    if (feature.name === "Two players on one device" && id === "fighting") return [];
    if (feature.name === "Levels" && ["puzzle", "obby", "rpg"].includes(id)) return [];
    if (feature.name === "Weather or day and night" && id === "survival") return [];
    if (feature.name === "Story or dialogue" && id === "visual_novel") return [];
    if (feature.name === "Two players on one device") seen.add("local");
    const jumpOnly = ["Double jump", "Wall jump"].includes(feature.name);
    const when: When = tier >= feature.tier || (jumpOnly && Boolean(genre.jump)) ? "first_version" : feature.tier <= 2 ? "after_first_playtest" : "later";
    return [{ feature: feature.name, when, how: feature.how }];
  });
  // Everything at once is how first versions die: three extras at most.
  let extras = 0;
  for (const entry of asked) {
    if (entry.when !== "first_version") continue;
    extras += 1;
    if (extras > (tier === 0 ? 1 : 3)) entry.when = "after_first_playtest";
  }
  const nowFeatures = asked.filter((entry) => entry.when === "first_version");
  const laterFeatures = asked.filter((entry) => entry.when !== "first_version");
  const firstWord = (name: string) => name.toLowerCase().split(" ").filter((word) => word.length > 3 && !["with", "code", "play"].includes(word));
  const clashes = (line: string) => nowFeatures.some((entry) => firstWord(entry.feature).some((word) => line.toLowerCase().includes(word.replace(/s$/, ""))));
  const out = [
    ...laterFeatures.map((entry) => `${entry.feature} (${entry.when === "later" ? "later" : "after the first playtest"})`),
    ...genre.build.slice(keep).map(fill),
    ...genre.leave.filter((line) => !clashes(line)).map(fill),
  ];
  if (players !== "online" && !out.some((line) => /online|accounts/i.test(line))) out.push("Online play and accounts");
  if (!own && !out.some((line) => /paid|sales|sale\b|ads/i.test(line))) out.push("Ads and paid items");

  /* Warnings. */
  if (nearest) warnings.push(`The nearest full plan here is "${genre.label.toLowerCase()}", and "${findAny(tokens, nearest.words)?.phrase}" plays differently. Its core, to build first in place of the first two lines of first_version: ${nearest.core}. Then keep the engine, files, saving, checks and playtest below, and drop numbers that do not apply.`);
  const isGame = findAny(tokens, [...GAME_WORDS, ...OWNED]) !== undefined;
  if (choice.certainty === "none" && !isGame) warnings.push("The text does not read as a game request. Check what the person wants before using this plan.");
  if (choice.certainty === "guess" && choice.matched_on.startsWith("a guess from") && !isGame) warnings.push("The text never says it is a game. Check that with the person before using this plan.");
  if (time && ((genre.size === 3 && time.hours <= 12) || (genre.size === 2 && time.hours <= 3))) warnings.push(`A ${genre.label.toLowerCase()} is a lot for ${time.said}. Build only the first two lines of first_version in full, play it, and treat the rest as a bonus.`);
  if (findAny(tokens, ["mmo", "mmorpg", "battle royale", "open world", "gta"])) warnings.push("A shared or open world is a team project with running costs. This plan builds the small piece that has to be fun first.");
  if (players === "online" && !own) warnings.push("Online play adds a server, cheating and empty rooms. Get the rules fun on one device or with bots first, then let a server decide every result.");
  const owned = OWNED.filter((name) => findPhrase(tokens, name) && !(own && ["minecraft", "roblox"].includes(name)));
  if (owned.length > 0) warnings.push(`The idea names something that belongs to others (${owned.slice(0, 3).join(", ")}). Borrow the kind of play, and make your own names, characters, art, music and levels before you publish.`);
  const counted = tokens.flatMap((token, at) => (/^([4-9]|[1-9]\d{1,3})$/.test(token) && COUNTED.has(tokens[at + 1] ?? "") ? [`${token} ${tokens[at + 1]}`] : [])).slice(0, 4);
  if (counted.length > 0) warnings.push(`The person asked for ${counted.join(" and ")}. The first version is the size given in first_version.goal, to prove the game is fun. Keep that count as the target and add the rest after the first playtest.`);
  if (findAny(tokens, BET_WORDS)) warnings.push("Games for real money or prizes with cash value are licensed or banned in many places. This plan uses play points only. Ask a lawyer before money goes in or out.");
  if (findAny(tokens, KID_WORDS)) warnings.push("Made for a child: no chat, no ads, no links out, no personal details stored, text read aloud or replaced by icons, and no way to lose progress. Check the store's current rules for children's apps before publishing.");
  if (id === "first_person_shooter" && flat) warnings.push("A first-person view needs 3D. In 2D the closest genre is top_down_shooter: call again with that genre.");
  if (id === "mod_content" && platform !== "minecraft") warnings.push("This genre is written for a Minecraft mod. For another game, keep the scope and the checks and read that game's own modding docs for files and names.");
  if (platform === "console") warnings.push("Console release needs an approved developer account and the maker's own tools. Build and test on desktop with a gamepad until you have both.");
  if (flat !== (genre.dim === "2d") && !own && genre.dim === "2d") warnings.push("This genre is usually quicker in 2D. In 3D, expect camera, models and lighting to take a large share of the time: use grey boxes until the first playtest.");

  /* Steps. */
  const steps: { act: string; check: string; weight: number }[] = [];
  const setUp: Partial<Record<GameEngine, string>> = {
    roblox: "Open a new Baseplate in Roblox Studio, turn on Team Create or save to file, and add the Config module with the tuning table",
    minecraft: "Pick the game version and loader, start from the loader's template, and put the tuning table in the config file",
  };
  const device = platform === "mobile" ? "a real phone" : platform === "web" ? "a desktop browser and a real phone" : platform === "roblox" ? "Studio and the phone emulator" : platform === "console" ? "a desktop with a gamepad" : "the target machine";
  if (id !== "mod_content") steps.push({ act: `${setUp[engine] ?? `Start a new project (${engineName}) with the files under structure and put the tuning table in the config`}. Show a grey box for the ${theme.hero}`, check: `It runs on ${device}, and changing one number in the config changes the game with no other edit`, weight: 1 });
  genre.steps.forEach(([act, check], at) => {
    const bonus = tier === 0 && at === genre.steps.length - 1;
    steps.push({ act: bonus ? `If time is left: ${fill(act)}` : fill(act), check: fill(check), weight: [1.6, 1.3, 1.2, 1.4][at] ?? 1 });
  });
  if (nowFeatures.length > 0) steps.push({ act: `Add what was asked for, one at a time: ${nowFeatures.map((entry) => entry.feature.toLowerCase()).join(", ")}. See asked_for for how`, check: "Each one can be switched off in the config, and the game still works and is still fun without it", weight: 1 });
  steps.push({ act: "Join start, play and result into one circle and add saving as in save_plan", check: "A stranger can start, finish and start again without help, and closing the game loses nothing listed in save_plan", weight: 0.8 });
  steps.push({ act: `Add the juice list and ${fill(genre.sounds).split(",").length} sounds: ${plug(genre.sounds)}`, check: "With the sound off you can still tell what happened, and with your eyes shut you can name each sound", weight: 0.8 });
  steps.push({ act: "Run the playtest script with 5 people, fix the top problem and run it again with 2 new people", check: "The same problem does not come up in the second round", weight: 1 });
  const total = steps.reduce((sum, step) => sum + step.weight, 0);
  const share = (weight: number) => {
    if (!time) return `${Math.round((weight / total) * 100)}% of the time`;
    const hours = (weight / total) * time.hours;
    return hours < 1 ? `${round(hours, 1)} hours` : `${round(hours, 2)} hours`;
  };

  /* Assets. */
  const size = (wide: number, high: number) => {
    if (wide === 0) return "see note";
    if (id === "mod_content") return "see note";
    const scale = (value: number) => (system.length === "px" ? Math.round(value * 48) : round(value * system.perTile));
    return `${scale(wide)} x ${scale(high)} ${system.length}`;
  };
  const assets = genre.art.map(([name, wide, high, count, note]) => ({ name: fill(name), size: size(wide, high), count, note: note ? fill(note) : "One state" }));
  const sounds = genre.sounds.split(",").length;
  if (!flat && id !== "mod_content") assets.push({ name: "3D limits for the list above", size: engine === "roblox" ? "Parts first, then meshes" : "up to 5,000 triangles a character, 500 a prop", count: 1, note: "Read frame counts as animation clips. One shared material where you can" });
  assets.push({ name: "Sounds", size: "0.1 to 1 s each, loops 60 to 90 s", count: sounds, note: "Same loudness, no silence at the front" });
  if (id !== "mod_content") assets.push({ name: "Icon and one wide picture", size: "1024 x 1024 px and 1920 x 1080 px sources", count: 2, note: "Check the store's current size list before you export" });

  /* Performance. */
  const performance = [
    engine === "minecraft" ? "A server tick has 50 ms for everything. Keep this mod under 2 ms of it, seen in a profiler" : `Each frame has 16.7 ms at 60 a second. Aim for 8 ms of work on ${platform === "mobile" || platform === "web" ? "a mid-range phone" : platform === "roblox" ? "a phone in the player test" : "the weakest machine you support"}`,
    fill(genre.load),
    WEB_ENGINES.has(engine)
      ? "First load under 5 MB and playable in under 5 s on a phone network. Load the rest after the menu"
      : engine === "roblox"
        ? "Turn on streaming for big maps, anchor every part that does not move, and send remotes on change, not every frame"
        : engine === "minecraft"
          ? "Test with 10 players' worth of use in one chunk before release"
          : platform === "web"
            ? "Watch the web build size: test the first load on a phone network before you add art"
            : "Loading a level takes under 3 s. Load sound and textures before play, not during it",
    "Take one measurement now with the profiler, write it down, and measure again after each step",
  ];

  const access = [...genre.access.map(fill), engine === "minecraft" ? "Respect the game's own reduced effects settings" : "Settings for shake, flashes and each volume, saved. Never flash more than 3 times a second", ...(platform === "minecraft" || platform === "roblox" ? [] : ["Let players change every key and button"])];

  /* Questions and next. */
  const questions: string[] = [];
  if (choice.certainty === "none") questions.push("What does the player do again and again: jump, aim, choose, build, match or something else?");
  if (choice.certainty === "guess" && !nearest) questions.push(`I read the genre as "${genre.label.toLowerCase()}". Is that right${choice.blend.length > 0 ? `, or is it closer to "${GENRES[choice.blend[0]].label.toLowerCase()}"` : ""}?`);
  if (!named && !engineSaid) questions.push(platform === "web" ? "Where should people play it: in a browser, on a phone, on Steam or inside Roblox?" : `Is ${platform === "roblox" ? "Roblox" : "Minecraft"} the right place for it?`);
  if (!time) questions.push("How much time do you want to spend before the first playable version?");
  if (HAS_HERO.has(id) && !theme.fromIdea.includes("hero") && !theme.fromIdea.includes("danger") && id !== "mod_content" && questions.length < 3) questions.push("Who or what does the player control, and what is in the way?");

  const notGame = choice.certainty === "none" && !isGame;
  const next = notGame
    ? "This does not read as a game request. Ask the person what they want before you use any of this plan."
    : choice.certainty === "none"
      ? "Ask the questions first, then call plan_game again with genre set. If the person wants to see something at once, build steps 1 to 3 as a sketch."
      : nearest
        ? "Tell the person this is the nearest full plan, not an exact one. Build the core named in warnings as a grey sketch first, then use the rest of this plan around it."
      : `${choice.certainty === "guess" ? "Confirm the genre in one line, then do" : "Do"} step 1 now and run its check. Copy tuning.set into the config as it is, then follow tuning.tune_first before you draw anything.`;

  const noNotes = engineSaid?.id === "other" && !problem ? `Tact has no notes on ${engineName}, so this file layout is general. ` : "";
  return {
    genre: { id, label: choice.certainty === "none" ? "One-screen prototype (no genre found)" : genre.label, matched_on: choice.matched_on, certainty: choice.certainty, blend: choice.blend.map((other) => `${GENRES[other].label}: borrow only ${GENRES[other].lend}`) },
    built_for: { platform, players, skill, dimension: flat ? "2d" : "3d", time: time?.said ?? "not given: step times are shares", assumed },
    theme: { hero: theme.hero, danger: theme.foe, prize: theme.prize, place: theme.place, from_idea: theme.fromIdea },
    core_loop: HAS_HERO.has(id) && theme.fromIdea.includes("hero") && id !== "mod_content" ? `You play the ${theme.hero}. ${fill(genre.loop)}` : fill(genre.loop),
    first_version: {
      goal: fill(genre.goal),
      in: [...genre.build.slice(0, keep).map(fill), ...nowFeatures.map((entry) => `Asked for: ${entry.feature.toLowerCase()}`)],
      out: [...new Set(out)],
      done_when: "Every build step check passes, and 3 of 5 new players start a second go without being asked.",
    },
    asked_for: asked.slice(0, 10),
    engine: {
      pick: engine,
      name: engineName,
      why: `${noNotes}${engineSaid && !problem && engine !== "other" ? "You chose it, and it fits. " : ""}${ENGINE_WHY[engine]}.${skill === "beginner" && engine === "unity" ? " As a first engine it has a lot to learn: follow its own starter course for one evening first." : ""}`,
      ...(problem ? { conflict: `${problem}. This plan uses ${engineName}. If ${engineSaid?.name} matters more, change the platform or the 2D and 3D choice instead.` } : {}),
      switch_if: `Switch if ${fill(SWITCH_IF[engine]).replace(/^./, (letter) => letter.toLowerCase())}.`,
      check_first: CHECK_FIRST[engine],
    },
    controls: [
      ...(findAny(tokens, ["vr", "virtual reality", "quest 3", "oculus"]) ? [{ device: "VR headset", scheme: "Real hands do the main action. Left stick moves or jumps to a marked place, right stick turns in steps of 30 degrees, grip holds things. The rows below are for testing without the headset" }] : []),
      ...DEVICES[platform].map((name) => {
        const scheme = !flat && genre.scheme === "run_jump" ? RUN_JUMP_3D[name] : SCHEMES[flat && genre.scheme === "first_person" ? "walk_use" : genre.scheme][name];
        return { device: name, scheme: players === "same_device" ? (SHARED[genre.scheme]?.[name] ?? scheme) : scheme };
      }),
    ],
    tuning: {
      note: "Starting points to tune by playing, not measured facts. Change one number at a time and write down why.",
      scale: system.text,
      set: set.map(({ note, ...row }) => (note ? { ...row, note } : row)),
      worked_out: worked,
      tune_first: plug(genre.tuneFirst),
    },
    structure: layout(engine, engineName, genre, flat).map((entry) => ({ path: entry.path, holds: fill(entry.holds) })),
    build_steps: steps.map((step, at) => ({ step: at + 1, do: step.act, check: step.check, time: share(step.weight) })),
    assets,
    juice: genre.juice.map(fill),
    performance,
    accessibility: access,
    save_plan: {
      where: SAVE_WHERE[engine],
      fields: ["version", ...genre.save.map(plug)],
      when: engine === "roblox" ? "When the player leaves, on server close, and every 2 to 5 minutes. Retry a failed save and never overwrite after a failed load" : engine === "minecraft" ? "Mark data as changed when it changes, and the game saves it with the world" : "After each result and each settings change, and when the game loses focus",
      check: engine === "roblox" ? "Leave and rejoin on two accounts in a published test place: both keep their own data" : "Close the game in the middle of play and open it again. Then break the saved data by hand: the game starts fresh and does not crash",
    },
    playtest: {
      setup: `5 people who have not seen it${skill === "beginner" ? ", friends are fine" : ""}, one at a time, on ${device}. Say only: play this and think aloud. Do not help.`,
      script: ["Write down the time to the first action and the first thing they misread", `Watch for this goal without telling them: ${fill(genre.goal).replace(/^./, (letter) => letter.toLowerCase())}`, "Note every loss: what beat them, and whether they said it was fair", "When they stop, note the minute and whether they had started a second go", "Then ask the questions below, in this order"],
      ask: [fill(genre.ask), "What were you trying to do most of the time?", "What would you tell a friend this is?"],
      pass: "3 of 5 start a second go unasked, 4 of 5 describe the goal correctly, and no one needs help in the first minute.",
      then: "Fix the problem most people hit, change one thing, and test again with 2 new people.",
    },
    warnings,
    questions: questions.slice(0, 3),
    next,
  };
}
