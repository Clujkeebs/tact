import type { Reference } from "@/lib/design-references";

// Original editorial compositions. The colours and type are interpretations.
// No external images, installed fonts, logos or traced screenshots.
type Theme = [string,string,string,string,string];
const themes: Record<string, Theme> = {
  "sfmoma": ["search","efe5f7","222253","6262b3","Shows"],
  "metopera": ["index","f9e8b8","0e2848","f18647","Opera"],
  "frick": ["fold","efe5f7","222253","6262b3","Visit"],
  "madmuseum": ["tiles","1b2138","f1eeee","9acea7","Design"],
  "nelson-atkins": ["fold","1a3428","d9edbe","88bb4a","Gallery"],
  "desertmuseum": ["index","1a3428","d9edbe","88bb4a","Today"],
  "lifeandscience": ["fold","fbe6cd","411123","a83510","Play"],
  "nczoo": ["fold","1a3428","d9edbe","88bb4a","Explore"],
  "cmu": ["search","192142","f7edd1","9c92ef","Labs"],
  "rice": ["folio","1b2138","f1eeee","9acea7","Study"],
  "ucla": ["index","f1ece3","2e2238","ac3566","Stories"],
  "mayoclinic": ["fold","f9e8b8","0e2848","f18647","Library"],
  "stjude": ["index","1a3428","d9edbe","88bb4a","Care"],
  "sheppardpratt": ["index","efe5f7","222253","6262b3","Services"],
  "greenwichhospital": ["index","f3f8ff","152848","476be4","Access"],
  "upenn": ["search","f9e8b8","0e2848","f18647","Focus"],
  "tufts": ["index","1a3428","d9edbe","88bb4a","Study"],
  "merck": ["fold","f9e8b8","0e2848","f18647","Search"],
  "asce": ["fold","f9e8b8","0e2848","f18647","Members"],
  "wcs": ["folio","1b2138","f1eeee","9acea7","Wildlife"],
  "911memorial": ["index","efe5f7","222253","6262b3","Reflect"],
  "childrensmuseum": ["fold","f1ece3","2e2238","ac3566","Today"],
  "fwmuseum": ["index","f3f8ff","152848","476be4","Calendar"],
  "hiller": ["fold","192142","f7edd1","9c92ef","Flight"],
  "uvic": ["index","f3f8ff","152848","476be4","Shortcuts"],
  "bcit": ["search","1a3428","d9edbe","88bb4a","Programs"],
  "sait": ["index","1a3428","d9edbe","88bb4a","Hours"],
  "micron": ["fold","efe5f7","222253","6262b3","Tools"],
  "dclibrary": ["fold","f9e8b8","0e2848","f18647","Books"],
  "toledolibrary": ["index","f1ece3","2e2238","ac3566","Programs"],
  "adena": ["index","0f3632","d9ffe5","e1b558","Services"],
  "silvercross": ["search","f3f8ff","152848","476be4","Find"],
  "salemhealth": ["index","f9e8b8","0e2848","f18647","Support"],
  "cottagehealth": ["fold","fbe6cd","411123","a83510","Region"],
  "bayhealth": ["index","f1ece3","2e2238","ac3566","Alerts"],
  "rit": ["fold","1b2138","f1eeee","9acea7","Audience"],
  "seattleu": ["folio","f1ece3","2e2238","ac3566","Welcome"],
  "ucsf": ["search","271736","fcf5e6","e99770","Discover"],
  "sciencehistory": ["fold","f3f8ff","152848","476be4","Listen"],
  "ifpindia": ["search","271736","fcf5e6","e99770","Projects"],
  "asme": ["index","0f3632","d9ffe5","e1b558","Programs"],
  "nti": ["fold","192142","f7edd1","9c92ef","Years"],
  "forumforthefuture": ["fold","efe5f7","222253","6262b3","About"],
  "uvm": ["index","fbe6cd","411123","a83510","Tours"],
  "udel": ["search","f1ece3","2e2238","ac3566","Majors"],
  "rochester": ["fold","efe5f7","222253","6262b3","Degrees"],
  "uoregon": ["index","f9e8b8","0e2848","f18647","Programs"],
  "iastate": ["fold","1a3428","d9edbe","88bb4a","Enroll"],
  "dbrl": ["folio","422420","fee7de","ee8055","Branches"],
  "slcl": ["index","f9e8b8","0e2848","f18647","Events"],
  "3m": ["fold","f9e8b8","0e2848","f18647","Region"],
  "cellsignal": ["folio","271736","fcf5e6","e99770","History"],
  "l3harris": ["folio","f9e8b8","0e2848","f18647","Feature"],
  "gatech": ["fold","422420","fee7de","ee8055","Maps"],
  "jhu": ["search","f1ece3","2e2238","ac3566","Research"],
  "pitt": ["fold","1b2138","f1eeee","9acea7","Campus"],
  "emory": ["fold","1a3428","d9edbe","88bb4a","Options"],
  "bassett": ["search","f3f8ff","152848","476be4","Offices"],
  "conwayregional": ["index","271736","fcf5e6","e99770","Requests"],
  "nremt": ["fold","1a3428","d9edbe","88bb4a","Registry"],
  "beebehealthcare": ["index","422420","fee7de","ee8055","Locations"],
  "arcus": ["index","422420","fee7de","ee8055","Events"],
  "thersa": ["fold","fbe6cd","411123","a83510","Journal"],
  "orlandparklibrary": ["fold","f9e8b8","0e2848","f18647","Read"],
  "buffalo": ["folio","0f3632","d9ffe5","e1b558","Campus"],
  "transy": ["fold","1a3428","d9edbe","88bb4a","Tour"],
  "ttu": ["fold","f3f8ff","152848","476be4","Lead"],
  "greensboroscience": ["fold","422420","fee7de","ee8055","Science"],
  "lasm": ["index","271736","fcf5e6","e99770","Exhibits"],
  "schielemuseum": ["index","422420","fee7de","ee8055","Events"],
  "aei": ["fold","1a3428","d9edbe","88bb4a","Policy"],
  "chausa": ["index","271736","fcf5e6","e99770","Members"],
  "communitymedical": ["index","f1ece3","2e2238","ac3566","Care"],
  "calpoly": ["fold","efe5f7","222253","6262b3","Doing"],
  "ucsc": ["fold","efe5f7","222253","6262b3","Study"],
  "nd": ["fold","efe5f7","222253","6262b3","Year"],
  "concordiacollege": ["fold","152331","f5f4ec","4dc5cd","Apply"],
  "northpark": ["index","0f3632","d9ffe5","e1b558","Inquire"],
  "carthage": ["fold","0f3632","d9ffe5","e1b558","Tools"],
  "carroll": ["index","fbe6cd","411123","a83510","Search"],
  "parkridgelibrary": ["index","f1ece3","2e2238","ac3566","Library"],
  "evpl": ["index","f9e8b8","0e2848","f18647","Today"],
  "pageafterpage": ["index","1a3428","d9edbe","88bb4a","Branch"],
  "sinclair": ["fold","f9e8b8","0e2848","f18647","Dates"],
  "bakeru": ["fold","1a3428","d9edbe","88bb4a","Options"],
  "ashland": ["index","422420","fee7de","ee8055","Routes"],
  "mcneese": ["fold","422420","fee7de","ee8055","Life"],
  "findlay": ["fold","271736","fcf5e6","e99770","Visit"],
  "saddleback": ["index","f9e8b8","0e2848","f18647","Campus"],
  "nwtc": ["fold","0f3632","d9ffe5","e1b558","Costs"],
  "lorainpubliclibrary": ["index","152331","f5f4ec","4dc5cd","Help"],
  "lislelibrary": ["orbit","0f3632","d9ffe5","e1b558","Arrivals"],
  "hopechc": ["folio","f1ece3","2e2238","ac3566","Contact"],
  "sjhsyr": ["search","fbe6cd","411123","a83510","Doctors"],
  "beloit": ["index","f1ece3","2e2238","ac3566","Pathways"],
  "maine": ["fold","1a3428","d9edbe","88bb4a","Degrees"],
  "coloradocollege": ["fold","efe5f7","222253","6262b3","Explore"],
  "thechildrensmuseumct": ["search","152331","f5f4ec","4dc5cd","Venues"],
  "moaf": ["tiles","fbe6cd","411123","a83510","Finance"],
  "baldwinlib": ["index","422420","fee7de","ee8055","Hours"],
  "douglascollege": ["fold","f9e8b8","0e2848","f18647","Start"],
  "fanshawec": ["index","1a3428","d9edbe","88bb4a","Catalog"],
  "norquest": ["search","422420","fee7de","ee8055","Find"],
  "vcc": ["index","f9e8b8","0e2848","f18647","Courses"],
  "oldscollege": ["fold","fbe6cd","411123","a83510","Future"],
  "wesleyan": ["fold","422420","fee7de","ee8055","Subjects"],
  "guthrie": ["index","152331","f5f4ec","4dc5cd","Book"],
  "grc": ["search","152331","f5f4ec","4dc5cd","Meetings"],
  "ucmerced": ["index","271736","fcf5e6","e99770","Discover"],
  "astate": ["fold","0f3632","d9ffe5","e1b558","Join"],
  "purchase": ["fold","271736","fcf5e6","e99770","Figures"],
  "hmc": ["index","152331","f5f4ec","4dc5cd","Resources"],
  "khcpl": ["fold","f1ece3","2e2238","ac3566","Open"],
  nokia: ["dial","102061","eaefff","43dbee","Signals"],
  roche: ["orbit","e6f3ff","0a315d","2576ce","Stories"],
  fieldmuseum: ["fold","f6d467","252426","14736c","Discover"],
  lacma: ["tiles","35234c","f8ebe5","f79b76","Events"],
  unilever: ["index","eaefff","142569","3869d1","Brands"],
  hopkinsmedicine: ["search","e7f4fa","123553","367fc2","Patients"],
  mountsinai: ["map","122a4e","f6f8ff","72cfe7","Clinics"],
  nashville: ["tiles","13253e","f4f7ff","f9bd4c","Services"],
  cornell: ["folio","f8f1ea","382824","a13225","News"],
  moma: ["tiles","f7f6ef","16161a","ef4325","Exhibit"],
  redcross: ["fold","fff7eb","391c1a","dc2626","Help"],
  wwf: ["orbit","12291f","f4f7e4","b2ed79","Nature"],
  caltech: ["dial","202335","fdecd3","ff9148","Research"],
  esa: ["orbit","0c233b","f0faff","66c7db","Launch"],
  mcgill: ["index","ffeee5","381922","c63345","Apply"],
  harvard: ["folio","fcf1df","321a1f","af243e","Annual"],
  berkeley: ["tiles","112d4b","fff5da","f8bc4e","Campus"],
  usa: ["search","edf5fc","132c50","2266b1","Services"],
  fda: ["index","112842","e5f8ff","49c4e3","Find"],
  sba: ["fold","eaf0fc","102953","b6323a","Start"],
  archives: ["search","efe4ce","222637","7e4120","Records"],
  energy: ["orbit","102940","effdf4","57dd99","Power"],
  weather: ["map","11274b","f9fcff","83caff","Forecast"],
  apple:["fold","f5f4f2","15161b","859edd","Unfold"],
  amazon:["tiles","162439","fff7ed","ffa143","The news"],
  "teenage-engineering":["dial","dddcd5","20201f","ff5215","Sound"],
  nasa:["orbit","0b142d","ffffff","f37b4b","Orbit"],
  "gov-uk":["search","174b98","ffffff","f5d452","Services"],
  wikipedia:["folio","faf8ed","181916","607ca8","Library"],
  w3c:["index","e6f0fa","182b49","0a63ca","Standards"],
  openstreetmap:["map","f2ecd2","0a442c","218663","Explore"],
  nhs:["search","f2f7fc","074477","1075bf","Care"],
  met:["folio","ae1929","fff4de","eb925f","On view"],
  "github-docs":["index","232329","ffffff","b091fe","Docs"],
  python:["tiles","244666","ffffff","ffda66","Learn"],
  ikea:["tiles","f6e359","112c4a","2873ac","At home"],
  bbc:["folio","f9f6ef","141414","bc252a","Today"],
  raspberrypi:["dial","f3f0ee","242124","d22b66","Compute"],
  fairphone:["fold","f9f5e8","0b423c","56bd89","Repair"],
  asml:["orbit","0b3572","ffffff","62c7ef","Precision"],
  nzxt:["dial","23162d","f3e5ff","aa6dfa","Build"],
  ouraring:["orbit","eee4cc","2e2925","326de4","Rhythm"],
  superpower:["tiles","ffede3","381b17","f6764b","Vitality"],
  drinkag1:["index","18362d","eef3cc","cede64","Inside"],
  humantouch:["folio","143d34","fff2d8","c09062","Rest"],
  speak:["orbit","1945dc","ffffff","6ef0cd","Speak up"],
  oreilly:["index","f4f1e6","101e2c","156ec5","Study"],
  hellotalk:["tiles","e8e2ff","301853","8e56ef","Hello"],
  drawabox:["fold","ffad55","241e18","faefe3","Sketch"],
  kanadojo:["folio","f1ece4","322342","db6658","Practice"],
  rains:["fold","b9c7c7","111c20","486282","Rainfall"],
  allbirds:["folio","fffaed","212d2c","d29152","Outdoors"],
  tentree:["tiles","d4d4ae","113423","51865e","Forest"],
  dedcool:["index","faf2ac","171617","dd7a57","Scent"],
  davidprotein:["fold","141318","fcf3de","ceba90","Fuel"],
  pentagram:["tiles","eeeeeb","111111","dd412e","Work"],
  ogilvy:["folio","ce3027","fff3d8","5e171d","Ideas"],
  joshwcomeau:["orbit","17192a","fffefe","e7539f","Curiosity"],
  wearecollins:["folio","edd3bc","241813","8e5138","Practice"],
  kagi:["search","ffcf65","19263a","ef7526","Find"],
  trustpilot:["index","e2f8f0","0e3735","22bb85","Reviews"],
  liverpoolfc:["folio","85152e","ffecd4","ca9944","History"],
};

export function ReferenceStudy({site}: {site: Reference}) {
  const notes = "reported" in site ? site.reported : site.observed;
  const fallback: Theme = [/search/i.test(notes.layout) ? "search" : /card|grid/i.test(notes.layout) ? "tiles" : "folio",
    "e6dfd2","242422","a05130", site.industry.slice(0,12)];
  const palette = "reported" in site && site.evidence.palette;
  const layout = notes.layout;
  const motif = /search/i.test(layout) ? "search" : /grid|card|tile/i.test(layout) ? "tiles"
    : /columns?|article|reading/i.test(layout) ? "folio" : /list|rows?|rail/i.test(layout) ? "index"
    : /split|panel/i.test(layout) ? "fold" : /center/i.test(layout) ? "orbit" : "dial";
  const name = site.canonical.split(".")[0];
  const caption = name.length <= 10 ? name : site.screen.split(" ").find(word => word.length >= 4 && word.length <= 10) ?? "Study";
  const study: Theme = palette ? [motif, ...palette, caption] : fallback;
  const [shape,bg,fg,hue,title] = Object.hasOwn(themes,site.slug) ? themes[site.slug] : study;
  const ink = "#" + fg, colour = "#" + hue;
  const serif = shape === "folio" || shape === "orbit";
  const id = "wash-" + site.slug;
  return <div className="relative isolate aspect-[2/1] overflow-hidden" style={{backgroundColor:"#"+bg,color:ink}}>
    <svg aria-hidden="true" viewBox="0 0 400 200" className="block h-full w-full" fill={ink}>
      <defs><linearGradient id={id} x2="85%" y2="100%"><stop stopColor={colour}/><stop offset="1" stopColor={ink}/></linearGradient></defs>
      <text x="20" y={shape==="search"?85:112} fontFamily={serif?"Georgia, serif":"Arial, sans-serif"} fontWeight={serif?400:700}
        fontSize={Math.min(54,305/title.length)} letterSpacing="-2">{title}</text>
      {shape==="fold" && <g transform="rotate(24 306 100)">
        {[0,1,2,3].map(i=><rect key={i} x={222+i*32} y={-8+i*2} width="88" height="216" rx="18" fill={"url(#"+id+")"} stroke={"#"+bg} strokeWidth="2"/>)}
      </g>}
      {shape==="orbit" && <>
        <circle cx="320" cy="96" r="76" fill={"url(#"+id+")"}/>
        <ellipse cx="320" cy="96" rx="120" ry="29" transform="rotate(-32 320 96)" fill="none" stroke={ink} strokeWidth="1.5"/>
        <circle cx="240" cy="167" r="5"/>
      </>}
      {shape==="tiles" && <g transform="translate(218 17)">
        <rect width="79" height="166" rx="7" fill={colour}/><circle cx="40" cy="49" r="28" fill={ink}/>
        <rect x="87" width="78" height="79" rx="7" fill={ink}/><path d="M87 79L165 0V79Z" fill={colour}/>
        <circle cx="126" cy="127" r="39" fill={"url(#"+id+")"}/>
      </g>}
      {shape==="dial" && <>
        <circle cx="300" cy="100" r="73" fill={"url(#"+id+")"}/>
        <circle cx="300" cy="100" r="53" fill={ink} stroke={"#"+bg} strokeWidth="2"/>
        <path d="M300 100l31 -35" stroke={colour} strokeWidth="6" strokeLinecap="round"/>
        <circle cx="371" cy="25" r="8" fill={colour}/>
      </>}
      {shape==="folio" && <g transform="translate(229 26) rotate(9 70 80)">
        <rect width="132" height="158" fill={ink}/><rect x="9" y="-7" width="132" height="158" fill={colour}/>
        <path d="M12 138L138 12v126Z" fill={"#"+bg}/><circle cx="78" cy="79" r="42"/>
      </g>}
      {shape==="search" && <>
        <rect x="20" y="100" width="360" height="42" rx="6" fill={"#"+bg} stroke={ink} strokeWidth="2"/>
        <rect x="331" y="101" width="48" height="40" rx="4" fill={colour}/>
        <path d="M345 121h20m-8-8 8 8-8 8" stroke={"#"+bg} strokeWidth="3" fill="none"/>
      </>}
      {shape==="index" && [0,1,2].map(i=><g key={i} transform={"translate(217 "+(32+50*i)+")"}>
        <rect width="165" height="40" rx="4" fill={i===1?colour:ink}/><circle cx="21" cy="20" r="9" fill={"#"+bg}/>
        <path d="M46 17h85m-85 7h52" stroke={"#"+bg} strokeWidth="3"/>
      </g>)}
      {shape==="map" && <g fill="none" stroke={colour} strokeWidth="3">
        <path d="M225 0l28 74 76 10 46 116M302 0l-23 126-66 74M400 23l-194 122M297 200l50-88 53-16"/>
        <circle cx="280" cy="80" r="13" fill={ink} strokeWidth="6"/>
      </g>}
    </svg>
    <span className="absolute bottom-3 left-5 text-xs font-medium">Style study</span>
  </div>;
}
