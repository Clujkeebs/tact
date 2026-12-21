import type { Reference } from "@/lib/design-references";

// Original diagrams of reading order. No capture, embedded site, or brand asset.
export function ReferenceSketch({ pattern }: Pick<Extract<Reference, {rights:"original-notes-only"}>, "pattern">) {
  const tone = { story:"#ffc49c", tiles:"#9ee0d5", objects:"#ffc570", feature:"#bbc2ff", search:"#9bd5ff", languages:"#eddcba", index:"#d3eda5", canvas:"#d7b7ef", columns:"#accfef", headlines:"#f6b5aa" }[pattern];
  const bar = (x:number,y:number,w:number,h=5) => <rect x={x} y={y} width={w} height={h} rx={2} />;
  const copy = (x:number,y:number,w:number) => <g opacity=".5">{bar(x,y,w)}{bar(x,y+10,w*.72)}</g>;
  const image = (x:number,y:number,w:number,h:number) => <g>
    <rect x={x} y={y} width={w} height={h} rx="4" opacity=".13" />
    <circle cx={x+w*.64} cy={y+h*.43} r={Math.min(w,h)*.29} opacity=".68" />
    <path d={`M${x+3} ${y+h-3} l${w*.44} ${-h*.69} l${w*.31} ${h*.69} Z`} />
  </g>;
  return <svg viewBox="0 0 360 196" className="block w-full" style={{background:tone}} fill="#222328" aria-hidden="true">
    {bar(22,17,29,9)}{bar(211,19,30)}{bar(252,19,36)}{bar(302,15,35,13)}
    {pattern === "story" && <>{bar(89,49,182,13)}{copy(115,71,130)}{image(65,99,230,82)}</>}
    {pattern === "tiles" && <>{bar(22,46,127,14)}{[22,130,238].map(x=><g key={x}>{image(x,74,99,68)}{copy(x,152,92)}</g>)}</>}
    {pattern === "objects" && <>{[52,166,272].map((x,i)=><g key={x}>{bar(x,51,32,102-i*9)}{bar(x-13,166,58)}</g>)}</>}
    {pattern === "feature" && <>{image(173,46,163,125)}{bar(22,76,125,17)}{copy(22,105,122)}{bar(22,138,58,15)}</>}
    {pattern === "search" && <>{bar(41,51,157,16)}<rect x="41" y="81" width="273" height="31" rx="4" fill="none" stroke="currentColor" style={{color:"#222328"}} strokeWidth="3"/>{bar(281,81,33,31)}{copy(41,138,122)}{copy(190,138,121)}</>}
    {pattern === "languages" && <><circle cx="180" cy="91" r="43" opacity=".22"/>{[60,222].map(x=><g key={x}>{copy(x,53,75)}{copy(x,86,75)}{copy(x,119,75)}</g>)}{bar(105,151,150,17)}</>}
    {pattern === "index" && <>{bar(22,49,159,14)}{[82,116,150].map(y=><g key={y}>{bar(22,y,69,10)}{copy(140,y,185)}</g>)}</>}
    {pattern === "columns" && <>
      {bar(22,44,146,63)}
      <g fill={tone}>{bar(33,59,94)}{bar(46,71,76)}{bar(46,83,42)}</g>
      {bar(188,51,99,10)}{copy(188,73,124)}
      {[22,132,242].map(x => <g key={x}>{bar(x,126,62,9)}{copy(x,147,87)}</g>)}
    </>}
    {pattern === "headlines" && <>
      {image(22,43,164,85)}{bar(22,140,165,10)}{copy(22,160,134)}
      {[45,93,141].map(y => <g key={y}>{image(204,y,49,35)}{bar(263,y+2,74,7)}{copy(263,y+16,69)}</g>)}
    </>}
    {pattern === "canvas" && <>{bar(21,48,13,38)}<path d="M59 186L130 99 229 124 326 44 M80 44L164 82 220 168 M305 173L190 78" fill="none" stroke="#222328" strokeWidth="7" opacity=".34"/><circle cx="216" cy="121" r="14"/></>}
  </svg>;
}
