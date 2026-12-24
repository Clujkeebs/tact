import type { Candidate } from "../../scripts/screen-review";
import approvals from "../data/reviewed-screens.json";
import type { Reference } from "./design-references";

// Published images are independent of website captures. Never infer a second
// viewport or a responsive layout from the pixel dimensions of a PNG.
export const appScreens: Extract<Reference,{rights:"licensed-screen"}>[] = [
  {
    slug:"wordpress-admin", canonical:"wordpress.org", source:"https://wordpress.org/",
    name:"WordPress 7.0", industry:"Publishing", screen:"Dashboard after installation",
    checked:"2026-05-21", rights:"licensed-screen", aliases:[], pattern:"tiles",
    evidence:{method:"published", assets:"original-png", width:2400,height:1600,
      file:"wordpress", author:"WordPress Foundation · uploaded by Schuer", license:"GPL-2.0-or-later",
      proof:"https://commons.wikimedia.org/wiki/File:WordPress_7.0_Dashboard.png?oldid=1267223002"},
    observed:{
      layout:"A dark navigation rail anchors two columns. Site health leads the left column while Quick Draft puts a writable form beside it.",
      type:"Bold widget headings separate the panels. Small blue text marks linked counts and items inside each one.",
      mobile:"No phone view supplied. Test whether drafting or checking site health should come first on a narrow screen.",
    },
    proposal:{
      adapt:"Pair a status summary with the smallest useful action. Let people save a draft without leaving the overview.",
      cost:"A busy dashboard can bury unfinished work. Test whether a returning author can find their draft and distinguish saving from publishing.",
      flow:["Read site health","Save a draft","Find it again"],
    },
  },
  {
    slug:"audacity-timeline", canonical:"audacityteam.org", source:"https://www.audacityteam.org/",
    name:"Audacity 4.0", industry:"Audio", screen:"Editing aligned tracks",
    checked:"2026-09-03", rights:"licensed-screen", aliases:[], pattern:"canvas",
    evidence:{method:"published", assets:"original-png", width:1387,height:679,
      file:"audacity",author:"Zurel",license:"GPL-2.0-or-later",
      proof:"https://commons.wikimedia.org/wiki/File:Audacity_version_4.0.png?oldid=1293097786"},
    observed:{
      layout:"Track controls line up with colored waveforms under a shared time ruler. A vertical playhead crosses the tracks and label lane.",
      type:"A dark numeric time display contrasts with small track names and evenly spaced ruler labels.",
      mobile:"No phone view supplied. Test how much timeline remains usable with one track inspector open.",
    },
    proposal:{
      adapt:"Keep a common position marker across lanes and place each lane's controls beside its content.",
      cost:"Persistent controls consume horizontal space. Test whether zooming keeps the selected moment visible and track identity clear.",
      flow:["Identify track","Locate a moment","Check alignment"],
    },
  },
  {
    slug:"dbeaver-schema", canonical:"dbeaver.io", source:"https://dbeaver.io/",
    name:"DBeaver 22.0.0", industry:"Developer tools", screen:"Inspecting a database table",
    checked:"2022-03-19", rights:"licensed-screen", aliases:[], pattern:"columns",
    evidence:{method:"published", assets:"original-png", width:1440,height:839,
      file:"dbeaver",author:"© DBeaver developers · VulcanSphere",license:"Apache-2.0",
      proof:"https://commons.wikimedia.org/wiki/File:DBeaver_22.0.0_screenshot.png?oldid=872961810"},
    observed:{
      layout:"A database tree and a projects panel share the left edge. The table inspector pairs a property list with a grid of column names and data types.",
      type:"Compact labels repeat across tabs and rows. Blue selection marks the active object against the dark workspace.",
      mobile:"No phone view supplied. Test whether a drill-down can retain the selected table and a clear way back.",
    },
    proposal:{
      adapt:"Keep the selected resource visible while switching between summary and detail. Align each field with its type.",
      cost:"Nested panes make similar names easy to confuse. Test whether people can identify the parent object after switching tabs.",
      flow:["Choose a table","Inspect columns","Confirm field types"],
    },
  },
  {
    slug:"jupyter-notebook",canonical:"jupyter.org",source:"https://jupyter.org/",
    name:"Jupyter Notebook",industry:"Data science",screen:"Code cells and inline results",
    checked:"2019-05-15",rights:"licensed-screen",aliases:[],pattern:"canvas",
    evidence:{method:"published",assets:"original-png",width:3044,height:2024,
      file:"jupyter",author:"Andrey Yakimchik",license:"CC BY 4.0",
      proof:"https://commons.wikimedia.org/wiki/File:Jupyter_Notebook.png?oldid=1265510209"},
    observed:{
      layout:"A toolbar sits above a vertical sequence of cells. A gutter pairs each numbered input with its result, including a matrix directly below the expression.",
      type:"Monospaced values line up in columns. Colored prompts distinguish input from output while explanatory text uses a different face.",
      mobile:"No phone view supplied. Check that long output can scroll without moving the entire notebook.",
    },
    proposal:{
      adapt:"Keep the result beside the input that produced it. Use a shared run identifier and mark results stale after edits.",
      cost:"Adjacent results feel current even after changes. Edit an earlier input and check whether a reader can spot which results need a rerun.",
      flow:["Change an input","Run one cell","Match its output"],
    },
  },
  {
    slug:"dolphin-files",canonical:"kde.org",source:"https://apps.kde.org/dolphin/",
    name:"Dolphin 25.04.0",industry:"File management",screen:"Navigating the home folder",
    checked:"2025-04-21",rights:"licensed-screen",aliases:[],pattern:"tiles",
    evidence:{method:"published",assets:"original-webp",width:1009,height:638,
      file:"dolphin",author:"KDE and contributors · VulcanSphere",license:"GPL-2.0-or-later",
      proof:"https://commons.wikimedia.org/wiki/File:Dolphin_25.04.0_screenshot_%28light_mode%29.webp?oldid=1208167018"},
    observed:{
      layout:"A narrow sidebar groups places, recent items and devices. The highlighted Home location repeats above a four-column grid of labeled folders.",
      type:"Small section labels break up the left rail. Centered folder names sit below large icons with distinct pictograms.",
      mobile:"No phone view supplied. Check whether location remains clear when the shortcut rail is hidden.",
    },
    proposal:{
      adapt:"Repeat the active location in the content header and use a visible name alongside each destination icon.",
      cost:"Oversized icons limit scanning in large folders. Test a dense list alternative with long names and keyboard selection.",
      flow:["Pick a location","Identify a folder","Return home"],
    },
  },
  {
    slug:"gimp-brush",canonical:"gimp.org",source:"https://www.gimp.org/",
    name:"GIMP 3",industry:"Image editing",screen:"Configuring a brush beside the canvas",
    checked:"2025-03-18",rights:"licensed-screen",aliases:[],pattern:"canvas",
    evidence:{method:"published",assets:"original-png",width:1619,height:1011,
      file:"gimp",author:"GIMP creators · HappilyUnknown",license:"GPL-3.0-or-later",
      proof:"https://commons.wikimedia.org/wiki/File:GIMP-3.png?oldid=1290287339"},
    observed:{
      layout:"A compact tool strip flanks the canvas on the left. The right docks keep a color field, layers and paintbrush settings visible at once.",
      type:"Short labels and numeric values sit inside stacked controls. Dock headings give each control group a name.",
      mobile:"No phone view supplied. Test a collapsible tool sheet that leaves the selected area visible.",
    },
    proposal:{
      adapt:"Separate choosing a tool from adjusting it. Show the active tool name above its settings and preserve the working area.",
      cost:"Multiple docks compete for canvas space. Test changing brush size and returning to the same point without losing zoom or selection.",
      flow:["Choose a brush","Adjust size","Check the canvas"],
    },
  },
  {
    slug:"octave-workspace",canonical:"octave.org",source:"https://octave.org/",
    name:"GNU Octave 11.1.0",industry:"Scientific computing",screen:"From command history to a plot",
    checked:"2026-07-16",rights:"licensed-screen",aliases:[],pattern:"columns",
    evidence:{method:"published",assets:"original-png",width:1920,height:1080,
      file:"octave",author:"Michael L. Umbricht",license:"GPL-3.0-or-later",
      proof:"https://commons.wikimedia.org/wiki/File:Octave-11.1.0.png?oldid=1309185821"},
    observed:{
      layout:"Files, variables and command history form three stacked panes beside the console. A separate figure window overlaps the lower right of the command area.",
      type:"Fixed-width commands contrast with smaller table headings. Variable names, dimensions and values occupy aligned columns.",
      mobile:"No phone view supplied. Test moving between a plot and its source without losing the selected command.",
    },
    proposal:{
      adapt:"Give people a direct path from a chart back to the inputs and command history that explain it.",
      cost:"A floating result can cover its own source. Check whether a smaller window still lets a reviewer compare a plot with its parameters.",
      flow:["Locate a command","Inspect variables","Compare the plot"],
    },
  },
  {
    slug:"kdenlive-workspace",canonical:"kdenlive.org",source:"https://kdenlive.org/",
    name:"Kdenlive 21.08",industry:"Video editing",screen:"Empty project workspace",
    checked:"2021-12-17",rights:"licensed-screen",aliases:[],pattern:"canvas",
    evidence:{method:"published",assets:"original-png",width:1920,height:1027,
      file:"kdenlive",author:"KDE, Kdenlive Project · Mylo pinto rizvi",license:"CC BY-SA 4.0",
      proof:"https://commons.wikimedia.org/wiki/File:Kdenlive_21.08.png?oldid=1107015089"},
    observed:{
      layout:"A project bin and effects list sit left of the preview. A mixer occupies the right edge while empty tracks span the bottom of the workspace.",
      type:"Small panel titles and compact track identifiers reserve space for media. The effects list uses indented text to show groups.",
      mobile:"No phone view supplied. Check whether switching between media selection and timeline preserves the playhead.",
    },
    proposal:{
      adapt:"Keep the timeline anchored while tools change above it. Give an empty media bin one obvious import action.",
      cost:"Several empty panes can hide where to begin. Ask a first-time user to locate import and place the first clip without coaching.",
      flow:["Find the media bin","Add one clip","Locate the preview"],
    },
  },
];

// Only checked-in approvals enter the runtime. CI verifies the complete
// review fingerprint, media and credit against the independent intake gate.
export const approvedScreens = approvals.map(({record})=>record as Candidate);
for (const r of approvedScreens) {
  const {slug,canonical,name,industry,screen,source,checked,observed,proposal,pattern,
    width,height,author,license,proof} = r;
  appScreens.push({
    slug,canonical,name,industry,screen,source,checked,observed,proposal,pattern,
    aliases:[],rights:"licensed-screen",
    evidence:{method:"published",assets:"original-png",file:slug,catalog:r.catalog,width,height,author,license,proof},
  });
}
