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
];
