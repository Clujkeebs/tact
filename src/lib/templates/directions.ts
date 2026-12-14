import { artPlate, esc, glyph, hash, marquee, mini, MINI_KINDS, photo, windowMock } from "./parts";
import type { DirectionId, PageDoc } from "./types";

/**
 * Art directions. A direction is not a colour scheme: it owns the page's
 * composition (how the hero is built, what graphic leads it, how features and
 * steps are laid out) and its motion. Two pages with the same words in two
 * directions share no layout.
 */

export interface HeroBody {
  h: string;
  rest: string;
}

export interface Direction {
  label: string;
  blurb: string;
  css: string;
  /** The hero. `body.h` is the eyebrow and headline, `body.rest` the lede and actions, both already rendered. */
  hero: (doc: PageDoc, body: HeroBody) => string;
  features: (doc: PageDoc) => string;
  steps: (doc: PageDoc) => string;
  /** The strip of short highlights under the hero. */
  band: (doc: PageDoc) => string;
}

const h2 = (text: string) => `<h2>${esc(text)}</h2>`;
const h3 = (text: string) => `<h3>${esc(text)}</h3>`;
const titles = (doc: PageDoc) => doc.content.features.slice(0, 6).map((item) => item.title);

/* ---------------------------------------------------------------- Editorial */

const editorial: Direction = {
  label: "Editorial",
  blurb: "Oversized type, ruled rows and a geometric plate that keeps turning.",
  css: `body{font-size:1.05rem}
h1,h2,h3{font-weight:500;letter-spacing:-0.03em}
h2{font-size:clamp(2.2rem,5.4vw,4.4rem);line-height:1;margin-top:1.2rem;max-width:18ch}
h3{font-size:1.6rem}
.nav{backdrop-filter:none;background:var(--bg)}
.eyebrow{letter-spacing:0;text-transform:none;font-size:.95rem;font-weight:500;color:var(--text)}
.eyebrow::before{content:"";display:inline-block;width:2.2rem;height:1px;background:var(--text);vertical-align:middle;margin-right:.7rem}
.ed-hero{padding:clamp(2.5rem,6vw,5rem) 0 0}
.ed-hero h1{font-size:clamp(3rem,10.5vw,9.5rem);line-height:.92;max-width:none;margin-top:1.4rem;animation:ed-rise 1s cubic-bezier(.2,.7,.1,1) both}
@keyframes ed-rise{from{opacity:0;transform:translateY(.35em)}}
.ed-meta{display:grid;gap:2rem;margin-top:clamp(2rem,5vw,4rem);padding-top:1.6rem;border-top:1px solid var(--text)}
@media(min-width:820px){.ed-meta{grid-template-columns:auto 1fr;gap:clamp(2rem,8vw,8rem);align-items:start}}
.ed-meta .lede{font-size:1.3rem;color:var(--text);max-width:34rem;margin-top:0}
.ed-seal{width:8.5rem;height:8.5rem;animation:ed-spin 28s linear infinite}
.ed-seal text{font-family:var(--font-body);font-size:10.5px;letter-spacing:.22em;fill:var(--text);text-transform:uppercase}
@keyframes ed-spin{to{transform:rotate(360deg)}}
.ed-plate{margin-top:clamp(2.5rem,6vw,5rem);height:clamp(14rem,36vw,30rem);border-block:1px solid var(--text)}
.ed-band{border-bottom:1px solid var(--text);padding:1.1rem 0;font-family:var(--font-heading);font-size:clamp(1.3rem,2.6vw,2.1rem)}
.section+.section{border-top:1px solid var(--text)}
.ed-rows{margin-top:3rem;border-top:1px solid var(--text)}
.ed-row{display:grid;gap:.6rem 2rem;padding:1.8rem 0;border-bottom:1px solid var(--border);align-items:baseline;transition:padding-left .35s cubic-bezier(.2,.7,.1,1)}
.ed-row:hover{padding-left:1rem}
.ed-row h3{font-size:clamp(1.5rem,3vw,2.3rem)}
.ed-row .no{font-family:var(--font-heading);font-size:1rem;color:var(--accent)}
@media(min-width:820px){.ed-row{grid-template-columns:5rem 1.1fr 1fr}}
.ed-steps{display:grid;gap:2.5rem;margin-top:3rem}
@media(min-width:820px){.ed-steps{grid-template-columns:repeat(3,1fr);gap:0}.ed-steps>div{padding:0 2rem;border-left:1px solid var(--border)}.ed-steps>div:first-child{padding-left:0;border-left:0}}
.ed-steps .big{font-family:var(--font-heading);font-size:clamp(5rem,11vw,9rem);line-height:.8;color:transparent;-webkit-text-stroke:1.5px var(--text);display:block;margin-bottom:2.2rem;padding-bottom:.1em}
.card{background:transparent;border-radius:0;border-width:1px 0 0;border-color:var(--text);padding:1.6rem 0 0}
.tier.on{box-shadow:none;border-top-width:5px;border-color:var(--accent)}
.quote blockquote{font-style:italic;font-size:clamp(1.8rem,4.2vw,3.4rem);max-width:none;text-align:left}
.quote figcaption{text-align:left}
.final{background:var(--text);color:var(--bg);text-align:left}
.final h2{font-size:clamp(2.4rem,7vw,6rem);line-height:.95}
.final .lede,.final .note{color:color-mix(in srgb,var(--bg) 72%,var(--text));margin-inline:0}
.final .form{justify-content:flex-start}
.final .form input{background:transparent;border-color:color-mix(in srgb,var(--bg) 45%,transparent);color:var(--bg)}
.final .form input::placeholder{color:color-mix(in srgb,var(--bg) 60%,transparent)}
.media{border-radius:0;border:1px solid var(--text)}`,
  hero: (doc, body) => {
    const ring = `${doc.brand.name} · ${doc.brand.tagline} · `;
    return `<section class="ed-hero" id="top"><div class="wrap">${body.h}<div class="ed-meta"><svg class="ed-seal" viewBox="0 0 140 140" aria-hidden="true"><defs><path id="ed-c" d="M70 70m-54 0a54 54 0 1 1 108 0a54 54 0 1 1-108 0"/></defs><text><textPath href="#ed-c" textLength="335">${esc(ring.repeat(3).slice(0, 62))}</textPath></text><circle cx="70" cy="70" r="14" fill="var(--accent)"/></svg><div>${body.rest}</div></div></div><div class="ed-plate">${photo(doc, "hero", artPlate(doc, 0, 12, 3), { eager: true })}</div></section>`;
  },
  band: (doc) => `<div class="ed-band" role="group" aria-label="Highlights">${marquee(titles(doc), "—")}</div>`,
  features: (doc) =>
    `<section class="section" id="features"><div class="wrap"><p class="eyebrow">Why ${esc(doc.brand.name)}</p>${h2(doc.brand.tagline)}<div class="ed-rows">${doc.content.features
      .map((item, i) => `<article class="ed-row"><span class="no">${String(i + 1).padStart(2, "0")}</span>${h3(item.title)}<p class="muted">${esc(item.body)}</p></article>`)
      .join("")}</div></div></section>`,
  steps: (doc) =>
    `<section class="section" id="how"><div class="wrap"><p class="eyebrow">How it works</p>${h2("Three steps to get started")}<div class="ed-steps">${doc.content.steps
      .map((item, i) => `<div><span class="big" aria-hidden="true">${i + 1}</span>${h3(item.title)}<p class="muted" style="margin-top:.6rem">${esc(item.body)}</p></div>`)
      .join("")}</div></div></section>`,
};

/* ------------------------------------------------------------------ Kinetic */

const kinetic: Direction = {
  label: "Kinetic",
  blurb: "Drifting light, an orbiting hero and a bento grid of moving graphics.",
  css: `h1,h2,h3{letter-spacing:-0.035em}
h2{font-size:clamp(2rem,4.6vw,3.6rem)}
.nav{border-bottom-color:transparent}
.btn{border-radius:999px}
.btn-primary{box-shadow:0 0 0 1px color-mix(in srgb,var(--accent) 60%,transparent),0 12px 40px -8px color-mix(in srgb,var(--accent) 70%,transparent);transition:transform .2s,box-shadow .2s}
.btn-primary:hover{transform:translateY(-2px);box-shadow:0 0 0 1px var(--accent),0 18px 50px -8px var(--accent)}
.ki-hero{overflow-x:clip;position:relative;padding:clamp(4rem,9vw,7rem) 0 0;text-align:center;isolation:isolate}
.ki-aura{position:absolute;inset:-10% -10% 0;z-index:-1;overflow:hidden;pointer-events:none}
.ki-aura i{position:absolute;width:46vw;height:46vw;max-width:44rem;max-height:44rem;border-radius:50%;filter:blur(90px);opacity:.5;animation:ki-drift 16s ease-in-out infinite alternate}
.ki-aura i:nth-child(1){background:var(--accent);left:5%;top:-12%}
.ki-aura i:nth-child(2){background:var(--secondary);right:0;top:8%;animation-duration:21s;animation-direction:alternate-reverse}
.ki-aura i:nth-child(3){background:color-mix(in srgb,var(--accent) 55%,var(--secondary));left:36%;top:38%;opacity:.3;animation-duration:26s}
@keyframes ki-drift{from{transform:translate(-8%,-6%) scale(1)}to{transform:translate(12%,10%) scale(1.25)}}
.ki-aura::after{content:"";position:absolute;inset:0;background-image:linear-gradient(var(--border) 1px,transparent 1px),linear-gradient(90deg,var(--border) 1px,transparent 1px);background-size:64px 64px;mask-image:radial-gradient(ellipse 70% 60% at 50% 30%,#000 20%,transparent 75%);-webkit-mask-image:radial-gradient(ellipse 70% 60% at 50% 30%,#000 20%,transparent 75%);opacity:.7}
.ki-hero .eyebrow{display:inline-flex;align-items:center;gap:.55rem;border:1px solid var(--border);border-radius:999px;padding:.4rem .95rem;background:color-mix(in srgb,var(--surface) 70%,transparent);backdrop-filter:blur(8px);letter-spacing:.02em;text-transform:none;font-size:.88rem;color:var(--text)}
.ki-hero .eyebrow::before{content:"";width:.5rem;height:.5rem;border-radius:50%;background:var(--accent);box-shadow:0 0 0 4px color-mix(in srgb,var(--accent) 25%,transparent);animation:tact-twinkle 2s ease-in-out infinite}
.ki-hero h1{font-size:clamp(2.8rem,8vw,6.8rem);line-height:.98;max-width:15ch;margin:1.6rem auto 0;background:linear-gradient(180deg,var(--text) 35%,color-mix(in srgb,var(--text) 45%,var(--accent)));-webkit-background-clip:text;background-clip:text;color:transparent;animation:ki-in 1.1s cubic-bezier(.2,.7,.1,1) both}
@keyframes ki-in{from{opacity:0;transform:translateY(1.5rem) scale(.97);filter:blur(12px)}}
.ki-hero .lede{margin:1.8rem auto 0;font-size:1.25rem}
.ki-hero .actions,.ki-hero .form{justify-content:center}
.ki-stage{position:relative;margin:clamp(3rem,7vw,5rem) auto 0;width:min(1040px,100% - 3rem);perspective:1600px}
.ki-stage .win{transform:rotateX(14deg);transform-origin:50% 100%;animation:ki-tilt 1.6s cubic-bezier(.2,.7,.1,1) .2s both;background:color-mix(in srgb,var(--surface) 82%,transparent);backdrop-filter:blur(14px);box-shadow:0 0 0 1px color-mix(in srgb,var(--accent) 30%,transparent),0 -30px 120px -20px color-mix(in srgb,var(--accent) 55%,transparent)}
@keyframes ki-tilt{from{opacity:0;transform:rotateX(34deg) translateY(4rem)}to{opacity:1;transform:rotateX(14deg)}}
.ki-stage::after{content:"";position:absolute;inset:auto 0 0;height:45%;background:linear-gradient(transparent,var(--bg));pointer-events:none}
.ki-band{padding:1.6rem 0;border-block:1px solid var(--border);color:var(--muted);font-size:1.05rem;mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent);-webkit-mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent)}
.section+.section{border-top:0}
.center-head{text-align:center}.center-head h2{margin-top:.8rem}
.bento{display:grid;gap:1rem;margin-top:3rem}
@media(min-width:820px){.bento{grid-template-columns:repeat(6,1fr)}.bento>*{grid-column:span 2}.bento>*:nth-child(6n+1),.bento>*:nth-child(6n+5){grid-column:span 4}.bento>*:nth-child(6n+2),.bento>*:nth-child(6n+4){grid-column:span 2}.bento>*:nth-child(6n+3),.bento>*:nth-child(6n){grid-column:span 2}.bento>*:nth-child(6n+3){grid-column:span 3}.bento>*:nth-child(6n+4){grid-column:span 3}.bento>*:nth-child(6n+5){grid-column:span 2}.bento>*:nth-child(6n){grid-column:span 4}}
.cell{position:relative;border:1px solid var(--border);border-radius:var(--r-card);padding:1.6rem;background:linear-gradient(160deg,color-mix(in srgb,var(--surface) 90%,transparent),color-mix(in srgb,var(--accent) 7%,var(--surface)));overflow:hidden;display:flex;flex-direction:column;gap:.5rem;min-height:15rem;transition:border-color .3s,transform .3s}
.cell:hover{border-color:color-mix(in srgb,var(--accent) 60%,var(--border));transform:translateY(-3px)}
.cell::before{content:"";position:absolute;inset:0;background:radial-gradient(30rem circle at 100% 0,color-mix(in srgb,var(--accent) 16%,transparent),transparent 55%);pointer-events:none}
.cell .mini{margin-top:auto;height:6rem}.cell .mini-ring{width:6rem}
.cell p{max-width:34rem}
.ki-steps{display:grid;gap:1rem;margin-top:3rem;counter-reset:s}
@media(min-width:820px){.ki-steps{grid-template-columns:repeat(3,1fr)}}
.ki-steps>div{position:relative;padding:1.6rem;border-radius:var(--r-card);border:1px solid var(--border);background:var(--surface)}
.ki-steps>div::before{counter-increment:s;content:counter(s);display:grid;place-items:center;width:2.6rem;height:2.6rem;border-radius:50%;background:var(--accent);color:var(--accent-text);font-family:var(--font-heading);font-weight:700;margin-bottom:1.2rem;box-shadow:0 0 0 6px color-mix(in srgb,var(--accent) 18%,transparent)}
@media(min-width:820px){.ki-steps>div:not(:last-child)::after{content:"";position:absolute;top:2.9rem;left:5rem;right:-1.1rem;height:2px;background:linear-gradient(90deg,var(--accent),transparent);background-size:200% 100%;animation:ki-flow 2.4s linear infinite}}
@keyframes ki-flow{from{background-position:100% 0}to{background-position:-100% 0}}
.card{background:color-mix(in srgb,var(--surface) 85%,transparent);backdrop-filter:blur(10px)}
.tier.on{background:linear-gradient(180deg,color-mix(in srgb,var(--accent) 16%,var(--surface)),var(--surface));box-shadow:0 0 0 1px var(--accent),0 30px 80px -30px var(--accent)}
.final{position:relative;overflow:hidden;background:var(--surface);border-radius:clamp(1.5rem,4vw,3rem);margin:0 clamp(.75rem,2vw,1.5rem) clamp(.75rem,2vw,1.5rem)}
.ki-aura{inset:0}
.final::before{content:"";position:absolute;inset:auto -10% -60% -10%;height:120%;background:radial-gradient(closest-side,color-mix(in srgb,var(--accent) 45%,transparent),transparent);animation:ki-drift 12s ease-in-out infinite alternate;pointer-events:none}
.final>*{position:relative}
.media{background:linear-gradient(140deg,color-mix(in srgb,var(--accent) 30%,var(--surface)),var(--surface))}`,
  hero: (doc, body) =>
    `<section class="ki-hero" id="top"><div class="ki-aura" aria-hidden="true"><i></i><i></i><i></i></div><div class="wrap">${body.h}${body.rest}</div><div class="ki-stage">${windowMock(doc)}</div></section>`,
  band: (doc) => `<div class="ki-band" role="group" aria-label="Highlights">${marquee(titles(doc))}</div>`,
  features: (doc) => {
    const seed = hash(doc.brand.name);
    return `<section class="section" id="features"><div class="wrap"><div class="center-head"><p class="eyebrow">Why ${esc(doc.brand.name)}</p>${h2(doc.brand.tagline)}</div><div class="bento">${doc.content.features
      .map((item, i) => `<article class="cell">${h3(item.title)}<p class="muted">${esc(item.body)}</p>${mini(MINI_KINDS[(i + seed) % MINI_KINDS.length], seed + i)}</article>`)
      .join("")}</div></div></section>`;
  },
  steps: (doc) =>
    `<section class="section" id="how"><div class="wrap"><div class="center-head"><p class="eyebrow">How it works</p>${h2("Three steps to get started")}</div><div class="ki-steps">${doc.content.steps
      .map((item) => `<div>${h3(item.title)}<p class="muted" style="margin-top:.5rem">${esc(item.body)}</p></div>`)
      .join("")}</div></div></section>`,
};

/* ------------------------------------------------------------------ Product */

const product: Direction = {
  label: "Product",
  blurb: "The product on stage: a working window, floating notes and alternating feature scenes.",
  css: `h1,h2,h3{letter-spacing:-0.025em}
.eyebrow{letter-spacing:0;text-transform:none;font-size:.9rem;color:var(--accent);font-weight:600}
.btn{transition:transform .2s,box-shadow .2s}
.btn-primary{box-shadow:0 1px 0 color-mix(in srgb,#fff 30%,transparent) inset,0 10px 24px -10px var(--accent)}
.btn:hover{transform:translateY(-1px)}
.pr-hero{position:relative;padding:clamp(3.5rem,8vw,6.5rem) 0 clamp(3rem,7vw,5.5rem);overflow:hidden}
.pr-hero::before{content:"";position:absolute;inset:0;background:radial-gradient(60rem 30rem at 85% 0,color-mix(in srgb,var(--accent) 13%,transparent),transparent 70%),radial-gradient(40rem 26rem at 0 100%,color-mix(in srgb,var(--secondary) 12%,transparent),transparent 70%);pointer-events:none}
.pr-hero .wrap{position:relative;display:grid;gap:3rem;align-items:center}
@media(min-width:960px){.pr-hero .wrap{grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);gap:4rem}}
.pr-hero h1{font-size:clamp(2.5rem,5.4vw,4.4rem);margin-top:1rem}
.pr-stage{position:relative;animation:pr-up .9s cubic-bezier(.2,.7,.1,1) both}
@keyframes pr-up{from{opacity:0;transform:translateY(2rem)}}
.pr-note{position:absolute;display:flex;align-items:center;gap:.6rem;padding:.65rem .9rem;border-radius:14px;background:var(--bg);border:1px solid var(--border);box-shadow:0 18px 40px -18px color-mix(in srgb,var(--text) 45%,transparent);font-size:.85rem;font-weight:600;max-width:15rem;animation:pr-bob 6s ease-in-out infinite}
.pr-note i{display:grid;place-items:center;width:1.8rem;height:1.8rem;border-radius:50%;background:var(--accent);color:var(--accent-text);flex:none}
.pr-note .glyph{width:1rem;height:1rem}
.pr-note.a{left:-1.2rem;bottom:14%}.pr-note.b{right:-1rem;top:16%;animation-delay:-3s}
@media(max-width:700px){.pr-note{display:none}}
@keyframes pr-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
.pr-band{padding:1.4rem 0;border-block:1px solid var(--border);background:var(--surface)}
.pr-band ul{display:flex;flex-wrap:wrap;gap:.6rem 2rem;justify-content:center;list-style:none;padding:0;font-size:.95rem;color:var(--muted)}
.pr-band li{display:flex;align-items:center;gap:.5rem}
.pr-band .glyph{width:1.1rem;height:1.1rem;color:var(--accent)}
.section+.section{border-top:0}
.scenes{display:grid;gap:clamp(3rem,7vw,6rem);margin-top:clamp(3rem,6vw,5rem)}
.scene{display:grid;gap:2rem;align-items:center}
@media(min-width:860px){.scene{grid-template-columns:1fr 1fr;gap:5rem}.scene:nth-child(even) .scene-art{order:2}}
.scene-art{border-radius:calc(var(--r-card) + 8px);padding:2rem;background:linear-gradient(150deg,color-mix(in srgb,var(--accent) 12%,var(--surface)),var(--surface));border:1px solid var(--border);min-height:15rem;display:grid;place-items:center}
.scene-art>div{width:100%;max-width:22rem;background:var(--bg);border:1px solid var(--border);border-radius:var(--r-card);padding:1.2rem;box-shadow:0 24px 50px -28px color-mix(in srgb,var(--text) 50%,transparent)}
.scene-art em{display:flex;align-items:center;gap:.5rem;font-style:normal;font-size:.85rem;font-weight:600;margin-bottom:1rem}
.scene-art .glyph{width:1.1rem;height:1.1rem;color:var(--accent)}
.scene h3{font-size:clamp(1.5rem,2.6vw,2rem)}
.scene .ico{display:grid;place-items:center;width:2.8rem;height:2.8rem;border-radius:var(--r-control);background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent);margin-bottom:1.2rem}
.more{display:grid;gap:1.25rem;margin-top:clamp(3rem,6vw,5rem)}
@media(min-width:720px){.more{grid-template-columns:repeat(3,1fr)}}
.more .ico{display:grid;place-items:center;width:2.4rem;height:2.4rem;border-radius:var(--r-control);background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent);margin-bottom:1rem}
.pr-steps{position:relative;display:grid;gap:2rem;margin-top:3rem}
@media(min-width:820px){.pr-steps{grid-template-columns:repeat(3,1fr)}.pr-steps::before{content:"";position:absolute;top:1.35rem;left:1.4rem;right:20%;height:2px;background:repeating-linear-gradient(90deg,var(--border) 0 8px,transparent 8px 16px)}}
.pr-steps b{position:relative;display:grid;place-items:center;width:2.8rem;height:2.8rem;border-radius:50%;background:var(--bg);border:2px solid var(--accent);color:var(--accent);font-family:var(--font-heading);margin-bottom:1.2rem}
.card{box-shadow:0 1px 2px color-mix(in srgb,var(--text) 5%,transparent),0 16px 36px -24px color-mix(in srgb,var(--text) 30%,transparent)}
.tier.on{transform:translateY(-8px);box-shadow:0 0 0 2px var(--accent),0 30px 60px -30px var(--accent)}
.final{background:linear-gradient(160deg,color-mix(in srgb,var(--accent) 14%,var(--surface)),var(--surface))}`,
  hero: (doc, body) => {
    const [a, b] = doc.content.steps;
    return `<section class="pr-hero" id="top"><div class="wrap"><div>${body.h}${body.rest}</div><div class="pr-stage">${windowMock(doc)}${
      a ? `<p class="pr-note a" aria-hidden="true"><i>${glyph("check done", 4)}</i>${esc(a.title)}</p>` : ""
    }${b ? `<p class="pr-note b" aria-hidden="true"><i>${glyph(b.title, 0)}</i>${esc(b.title)}</p>` : ""}</div></div></section>`;
  },
  band: (doc) =>
    `<div class="pr-band"><div class="wrap"><ul aria-label="Highlights">${doc.content.features
      .slice(0, 6)
      .map((item, i) => `<li>${glyph(item.title, i)}${esc(item.title)}</li>`)
      .join("")}</ul></div></div>`,
  features: (doc) => {
    const seed = hash(doc.brand.name);
    const lead = doc.content.features.slice(0, 3);
    const rest = doc.content.features.slice(3);
    return `<section class="section" id="features"><div class="wrap"><p class="eyebrow">Why ${esc(doc.brand.name)}</p>${h2(doc.brand.tagline)}<div class="scenes">${lead
      .map(
        (item, i) =>
          `<article class="scene"><div class="scene-art" aria-hidden="true"><div><em>${glyph(item.title, i)}${esc(item.title)}</em>${mini(MINI_KINDS[(i * 2 + seed) % MINI_KINDS.length], seed + i)}</div></div><div><div class="ico" aria-hidden="true">${glyph(item.title, i)}</div>${h3(item.title)}<p class="muted" style="margin-top:.7rem;font-size:1.1rem">${esc(item.body)}</p></div></article>`,
      )
      .join("")}</div>${
      rest.length
        ? `<div class="more">${rest.map((item, i) => `<article class="card"><div class="ico" aria-hidden="true">${glyph(item.title, i + 3)}</div>${h3(item.title)}<p class="muted" style="margin-top:.5rem">${esc(item.body)}</p></article>`).join("")}</div>`
        : ""
    }</div></section>`;
  },
  steps: (doc) =>
    `<section class="section" id="how" style="background:var(--surface)"><div class="wrap"><p class="eyebrow">How it works</p>${h2("Three steps to get started")}<div class="pr-steps">${doc.content.steps
      .map((item, i) => `<div><b aria-hidden="true">${i + 1}</b>${h3(item.title)}<p class="muted" style="margin-top:.5rem">${esc(item.body)}</p></div>`)
      .join("")}</div></div></section>`,
};

/* ------------------------------------------------------------------- Poster */

const poster: Direction = {
  label: "Poster",
  blurb: "Heavy outlines, hard shadows, a spinning sticker and a tilted ticker.",
  css: `:root{--ink:var(--text)}
h1,h2,h3{font-weight:800;letter-spacing:-0.035em}
h2{font-size:clamp(2.2rem,5.2vw,4.2rem);line-height:.98}
h3{font-size:1.5rem}
.nav{background:var(--bg);backdrop-filter:none;border-bottom:3px solid var(--ink)}
.btn{border:3px solid var(--ink);border-radius:var(--r-control);box-shadow:5px 5px 0 var(--ink);transition:transform .15s,box-shadow .15s;font-weight:700}
.btn:hover{transform:translate(3px,3px);box-shadow:2px 2px 0 var(--ink);filter:none}
.btn-ghost{background:var(--bg)}
.nav .btn{box-shadow:3px 3px 0 var(--ink)}
.eyebrow{display:inline-block;background:var(--ink);color:var(--bg);padding:.3rem .7rem;letter-spacing:.04em;font-size:.8rem;transform:rotate(-2deg)}
.po-hero{padding:clamp(3rem,7vw,5.5rem) 0 clamp(3.5rem,8vw,6rem)}
.po-hero .wrap{display:grid;gap:3rem;align-items:center}
@media(min-width:900px){.po-hero .wrap{grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr)}}
.po-hero h1{font-size:clamp(2.8rem,7.4vw,6.2rem);line-height:.94;margin-top:1.4rem;max-width:none}
.po-hero .lede{color:var(--text);font-size:1.25rem;margin-top:1.8rem}
.po-art{position:relative;aspect-ratio:1;max-width:30rem;width:100%;margin-inline:auto}
.po-art .block{position:absolute;border:3px solid var(--ink);box-shadow:8px 8px 0 var(--ink)}
.po-art .b1{inset:6% 22% 22% 4%;background:var(--accent);transform:rotate(-5deg);animation:po-sway 7s ease-in-out infinite alternate;overflow:hidden}
.po-art .b2{inset:38% 2% 4% 40%;background:var(--surface);transform:rotate(4deg);animation:po-sway 9s ease-in-out infinite alternate-reverse;padding:1rem;display:grid;align-content:center}
.po-art .b1 span{position:absolute;inset:0;display:grid;place-items:center;font-family:var(--font-heading);font-weight:800;font-size:clamp(8rem,22vw,15rem);line-height:1;color:var(--accent-text)}
@keyframes po-sway{from{translate:0 0}to{translate:0 -12px}}
.po-star{position:absolute;right:0;top:0;width:36%;animation:ed-spin 18s linear infinite}
@keyframes ed-spin{to{transform:rotate(360deg)}}
.po-star polygon{fill:var(--secondary);stroke:var(--ink);stroke-width:3}
.po-star text{font-family:var(--font-heading);font-weight:800;font-size:17px;fill:var(--ink);text-anchor:middle}
.po-bandwrap{overflow:hidden;padding:1.2rem 0}
.po-band{background:var(--accent);color:var(--accent-text);border-block:3px solid var(--ink);padding:.9rem 0;font-family:var(--font-heading);font-weight:800;font-size:clamp(1.2rem,2.4vw,1.8rem);transform:rotate(-1.4deg);margin:0 -2rem}
.po-band .marquee li span{color:var(--accent-text)}
.section+.section{border-top:3px solid var(--ink)}
.po-grid{display:grid;gap:1.6rem;margin-top:3rem}
@media(min-width:720px){.po-grid{grid-template-columns:repeat(2,1fr)}}
@media(min-width:1040px){.po-grid{grid-template-columns:repeat(3,1fr)}}
.card,.po-card{background:var(--surface);border:3px solid var(--ink);border-radius:var(--r-card);box-shadow:7px 7px 0 var(--ink);padding:1.6rem;transition:transform .15s,box-shadow .15s}
.po-card:hover{transform:translate(-3px,-3px);box-shadow:10px 10px 0 var(--ink)}
.po-card:nth-child(3n+2){background:color-mix(in srgb,var(--accent) 22%,var(--surface))}
.po-card:nth-child(3n){background:color-mix(in srgb,var(--secondary) 22%,var(--surface))}
.po-card .ico{display:grid;place-items:center;width:3rem;height:3rem;border:3px solid var(--ink);border-radius:50%;background:var(--bg);margin-bottom:1.2rem}
.po-steps{display:grid;gap:1.6rem;margin-top:3rem}
@media(min-width:820px){.po-steps{grid-template-columns:repeat(3,1fr)}.po-steps>div:nth-child(2){margin-top:2.5rem}.po-steps>div:nth-child(3){margin-top:5rem}}
.po-steps b{display:grid;place-items:center;width:4.2rem;height:4.2rem;background:var(--accent);color:var(--accent-text);border:3px solid var(--ink);box-shadow:5px 5px 0 var(--ink);font-family:var(--font-heading);font-size:2rem;margin-bottom:1.4rem;transform:rotate(-4deg)}
.tier.on{background:var(--accent);color:var(--accent-text);box-shadow:10px 10px 0 var(--ink);border-color:var(--ink)}
.tier.on .muted,.tier.on .price small,.tier.on .eyebrow{color:inherit}
.tier.on .eyebrow{background:var(--ink);color:var(--bg)}
.tier.on .ticks li::before{color:inherit}
.tier.on .btn{background:var(--bg);color:var(--text)}
details{border-bottom:3px solid var(--ink)}
.form input{border:3px solid var(--ink);box-shadow:5px 5px 0 var(--ink)}
.final{background:var(--accent);color:var(--accent-text)}
.final .lede,.final .note{color:inherit}
.final .btn-primary{background:var(--ink);color:var(--bg)}
.final .form input{background:var(--bg);color:var(--text)}
.media{border:3px solid var(--ink);box-shadow:7px 7px 0 var(--ink)}
.footer{border-top:3px solid var(--ink)}
.win{border:3px solid var(--ink);box-shadow:10px 10px 0 var(--ink)}.win-bar{border-bottom:3px solid var(--ink)}`,
  hero: (doc, body) => {
    const pts = Array.from({ length: 24 }, (_, i) => {
      const r = i % 2 ? 37 : 49;
      const a = (i * Math.PI) / 12;
      return `${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`;
    }).join(" ");
    const word = doc.content.cta.split(/\s+/).slice(0, 2);
    return `<section class="po-hero" id="top"><div class="wrap"><div>${body.h}${body.rest}</div><div class="po-art" aria-hidden="true"><div class="block b1"><span>${esc(doc.brand.name.slice(0, 1).toUpperCase())}</span></div><div class="block b2">${mini("bars", hash(doc.brand.name))}</div><svg class="po-star" viewBox="0 0 100 100"><polygon points="${pts}"/><text x="50" y="${word.length > 1 ? 47 : 56}">${esc(word[0] ?? "")}</text>${word[1] ? `<text x="50" y="65">${esc(word[1])}</text>` : ""}</svg></div></div></section>`;
  },
  band: (doc) => `<div class="po-bandwrap"><div class="po-band" role="group" aria-label="Highlights">${marquee(titles(doc), "★")}</div></div>`,
  features: (doc) =>
    `<section class="section" id="features"><div class="wrap"><p class="eyebrow">Why ${esc(doc.brand.name)}</p><h2 style="margin-top:1rem">${esc(doc.brand.tagline)}</h2><div class="po-grid">${doc.content.features
      .map((item, i) => `<article class="po-card"><div class="ico" aria-hidden="true">${glyph(item.title, i)}</div>${h3(item.title)}<p style="margin-top:.5rem">${esc(item.body)}</p></article>`)
      .join("")}</div></div></section>`,
  steps: (doc) =>
    `<section class="section" id="how"><div class="wrap"><p class="eyebrow">How it works</p><h2 style="margin-top:1rem">Three steps to get started</h2><div class="po-steps">${doc.content.steps
      .map((item, i) => `<div><b aria-hidden="true">${i + 1}</b>${h3(item.title)}<p style="margin-top:.5rem">${esc(item.body)}</p></div>`)
      .join("")}</div></div></section>`,
};

/* ------------------------------------------------------------------ Organic */

const wave = (flip = false) =>
  `<svg class="wave${flip ? " flip" : ""}" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40c180 50 320 50 520 10s380-50 560-10 260 40 360 10v40H0z"/></svg>`;

const organic: Direction = {
  label: "Organic",
  blurb: "Soft shapes that breathe, arched frames and wave-cut sections.",
  css: `h1,h2,h3{letter-spacing:-0.02em;font-weight:500}
h2{font-size:clamp(2rem,4.4vw,3.4rem)}
.lede{font-size:1.2rem}
.btn{border-radius:999px;padding-inline:1.7rem}
.nav{border-bottom:0}
.eyebrow{letter-spacing:.02em;text-transform:none;font-size:.95rem;color:var(--accent);font-weight:600}
.or-hero{position:relative;padding:clamp(3.5rem,8vw,6rem) 0 clamp(2rem,5vw,4rem);overflow:hidden;isolation:isolate}
.or-blob{position:absolute;z-index:-1;border-radius:42% 58% 63% 37%/41% 44% 56% 59%;animation:or-morph 14s ease-in-out infinite alternate}
.or-blob.one{width:34rem;height:34rem;right:-8rem;top:-10rem;background:color-mix(in srgb,var(--accent) 20%,var(--bg))}
.or-blob.two{width:22rem;height:22rem;left:-7rem;bottom:-6rem;background:color-mix(in srgb,var(--secondary) 22%,var(--bg));animation-duration:18s;animation-direction:alternate-reverse}
@keyframes or-morph{0%{border-radius:42% 58% 63% 37%/41% 44% 56% 59%;transform:rotate(0)}50%{border-radius:62% 38% 41% 59%/55% 36% 64% 45%}100%{border-radius:36% 64% 52% 48%/60% 55% 45% 40%;transform:rotate(18deg)}}
.or-hero .wrap{display:grid;gap:3rem;align-items:center}
@media(min-width:900px){.or-hero .wrap{grid-template-columns:minmax(0,1fr) minmax(0,.9fr);gap:4rem}}
.or-hero h1{font-size:clamp(2.6rem,6vw,4.9rem);margin-top:1rem;line-height:1.04}
.or-frames{display:grid;grid-template-columns:1.15fr .85fr;gap:1rem;align-items:end}
.or-frames>div{overflow:hidden;background:var(--surface);animation:or-float 7s ease-in-out infinite alternate}
.or-frames .arch{border-radius:999px 999px 1.5rem 1.5rem;aspect-ratio:3/4.3}
.or-frames .round{border-radius:50%;aspect-ratio:1;animation-delay:-2.5s}
.or-frames .lozenge{border-radius:1.5rem 1.5rem 999px 999px;aspect-ratio:3/3.6;animation-delay:-4.5s}
.or-frames .col{display:grid;gap:1rem;background:none;overflow:visible;animation:none}
@keyframes or-float{from{transform:translateY(8px)}to{transform:translateY(-8px)}}
.wave{display:block;width:100%;height:clamp(2.2rem,5vw,5rem);margin-bottom:-1px}
.wave path{fill:var(--surface)}
.wave.flip{transform:scaleY(-1);margin:-1px 0 0}
.or-band{background:var(--surface);padding:1.2rem 0 2.2rem}
.or-band ul{display:flex;flex-wrap:wrap;gap:.7rem;justify-content:center;list-style:none;padding:0}
.or-band li{padding:.55rem 1.15rem;border-radius:999px;background:var(--bg);font-size:.95rem;display:flex;align-items:center;gap:.5rem}
.or-band li::before{content:"";width:.5rem;height:.5rem;border-radius:50%;background:var(--accent)}
.section+.section{border-top:0}
.or-grid{display:grid;gap:1.4rem;margin-top:3rem}
@media(min-width:760px){.or-grid{grid-template-columns:repeat(2,1fr)}.or-grid>*:nth-child(even){transform:translateY(2.2rem)}}
@media(min-width:1080px){.or-grid{grid-template-columns:repeat(3,1fr)}.or-grid>*:nth-child(even){transform:none}.or-grid>*:nth-child(3n+2){transform:translateY(2.2rem)}}
.or-card{padding:2rem;border-radius:2.2rem;background:var(--surface);transition:border-radius .5s ease,background .3s}
.or-card:hover{border-radius:3.4rem 2rem 3.4rem 2rem;background:color-mix(in srgb,var(--accent) 12%,var(--surface))}
.or-card .ico{display:grid;place-items:center;width:3.4rem;height:3.4rem;border-radius:50% 50% 50% 22%;background:var(--accent);color:var(--accent-text);margin-bottom:1.4rem}
.or-steps{display:grid;gap:2.5rem;margin-top:3rem;text-align:center}
@media(min-width:820px){.or-steps{grid-template-columns:repeat(3,1fr)}}
.or-steps b{display:grid;place-items:center;margin:0 auto 1.4rem;width:6.5rem;height:6.5rem;font-family:var(--font-heading);font-size:2.4rem;font-weight:500;color:var(--accent);background:color-mix(in srgb,var(--accent) 14%,var(--bg));border-radius:42% 58% 63% 37%/41% 44% 56% 59%;animation:or-morph 9s ease-in-out infinite alternate}
.or-steps>div:nth-child(2) b{animation-delay:-3s}.or-steps>div:nth-child(3) b{animation-delay:-6s}
.card{border:0;border-radius:2rem;padding:2rem}
.tier.on{box-shadow:none;background:var(--accent);color:var(--accent-text)}
.tier.on .muted,.tier.on .price small,.tier.on .eyebrow,.tier.on .ticks li::before{color:inherit}
.tier.on .btn{background:var(--bg);color:var(--text)}
.form input{border-radius:999px;padding-inline:1.3rem}
.final{background:var(--surface);border-radius:3rem 3rem 0 0}
.media{border:0;border-radius:999px 999px 1.5rem 1.5rem;overflow:hidden}
.win{border-radius:2rem}`,
  hero: (doc, body) =>
    `<section class="or-hero" id="top"><i class="or-blob one" aria-hidden="true"></i><i class="or-blob two" aria-hidden="true"></i><div class="wrap"><div>${body.h}${body.rest}</div><div class="or-frames"><div class="arch">${photo(doc, "detail", artPlate(doc, 1, 3, 4, `${doc.brand.name} photograph`), { eager: true })}</div><div class="col" aria-hidden="true"><div class="round">${artPlate(doc, 2, 2, 2)}</div><div class="lozenge">${artPlate(doc, 3, 2, 3)}</div></div></div></div></section>${wave()}`,
  band: (doc) =>
    `<div class="or-band"><div class="wrap"><ul aria-label="Highlights">${titles(doc)
      .map((item) => `<li>${esc(item)}</li>`)
      .join("")}</ul></div></div>${wave(true)}`,
  features: (doc) =>
    `<section class="section" id="features"><div class="wrap"><div class="center"><p class="eyebrow">Why ${esc(doc.brand.name)}</p>${h2(doc.brand.tagline)}</div><div class="or-grid">${doc.content.features
      .map((item, i) => `<article class="or-card"><div class="ico" aria-hidden="true">${glyph(item.title, i)}</div>${h3(item.title)}<p class="muted" style="margin-top:.6rem">${esc(item.body)}</p></article>`)
      .join("")}</div></div></section>`,
  steps: (doc) =>
    `<section class="section" id="how"><div class="wrap"><div class="center"><p class="eyebrow">How it works</p>${h2("Three steps to get started")}</div><div class="or-steps">${doc.content.steps
      .map((item, i) => `<div><b aria-hidden="true">${i + 1}</b>${h3(item.title)}<p class="muted" style="margin-top:.5rem">${esc(item.body)}</p></div>`)
      .join("")}</div></div></section>`,
};

/* ---------------------------------------------------------------- Blueprint */

function schematic(doc: PageDoc): string {
  const steps = doc.content.steps.slice(0, 3);
  const short = (text: string) => (text.length > 22 ? `${text.slice(0, 21)}…` : text);
  const boxes = [
    { x: 24, y: 40 },
    { x: 236, y: 150 },
    { x: 24, y: 262 },
  ];
  const label = (i: number) => `<g transform="translate(${boxes[i].x} ${boxes[i].y})"><rect class="node" width="220" height="64" rx="6"/><circle cx="22" cy="32" r="9" class="pin"/><text x="22" y="36" class="pin-n">${i + 1}</text><text x="42" y="37" class="lbl">${esc(short(steps[i]?.title ?? `Step ${i + 1}`))}</text></g>`;
  return `<svg class="bp-fig" viewBox="0 0 480 360" role="img" aria-label="Diagram of how ${esc(doc.brand.name)} works"><g class="dim"><path d="M24 20h432M24 14v12M456 14v12"/><text x="240" y="14">${esc(doc.brand.name.toUpperCase())}  ·  FIG. 1</text></g><path id="bp-wire" class="wire" d="M244 72H346V150M346 214V294H244"/><circle r="5" class="dot"><animateMotion dur="5s" repeatCount="indefinite"><mpath href="#bp-wire"/></animateMotion></circle>${label(0)}${label(1)}${label(2)}<g class="cross"><path d="M410 300h30M425 285v30"/><circle cx="425" cy="300" r="8"/></g></svg>`;
}

const blueprint: Direction = {
  label: "Blueprint",
  blurb: "Grid paper, drawn diagrams with a moving signal, and spec-sheet features.",
  css: `:root{--mono:ui-monospace,"SF Mono","JetBrains Mono",Menlo,Consolas,monospace}
body{background-image:linear-gradient(color-mix(in srgb,var(--border) 28%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--border) 28%,transparent) 1px,transparent 1px);background-size:32px 32px;background-position:center top}
h1,h2,h3{letter-spacing:-0.025em}
.nav{backdrop-filter:blur(6px)}
.btn{border-radius:var(--r-control);font-family:var(--mono);font-size:.9rem;letter-spacing:-.01em}
.btn-ghost{border-style:dashed;border-color:var(--muted)}
.eyebrow{font-family:var(--mono);letter-spacing:.02em;text-transform:none;font-size:.82rem;color:var(--accent);font-weight:500}
.eyebrow::before{content:"// "}
.bp-hero{padding:clamp(3.5rem,8vw,6rem) 0}
.bp-hero .wrap{display:grid;gap:3rem;align-items:center}
@media(min-width:940px){.bp-hero .wrap{grid-template-columns:minmax(0,1fr) minmax(0,.95fr);gap:4rem}}
.bp-hero h1{font-size:clamp(2.4rem,5.6vw,4.6rem);margin-top:1rem}
.bp-rule{display:flex;align-items:center;gap:.8rem;margin-top:1.6rem;font-family:var(--mono);font-size:.75rem;color:var(--muted);max-width:26rem}
.bp-rule::before,.bp-rule::after{content:"";flex:1;height:1px;background:var(--muted)}
.bp-fig{width:100%;height:auto;background:color-mix(in srgb,var(--surface) 80%,transparent);border:1px dashed var(--muted);border-radius:var(--r-card)}
.bp-fig .dim path,.bp-fig .cross path,.bp-fig .cross circle{fill:none;stroke:var(--muted);stroke-width:1}
.bp-fig text{font-family:var(--mono);font-size:10px;fill:var(--muted);text-anchor:middle}
.bp-fig .node{fill:var(--bg);stroke:var(--text);stroke-width:1.5}
.bp-fig .pin{fill:var(--accent)}
.bp-fig .pin-n{fill:var(--accent-text);font-size:10px;font-weight:700}
.bp-fig .lbl{fill:var(--text);font-size:12.5px;text-anchor:start;font-family:var(--font-body);font-weight:600}
.bp-fig .wire{fill:none;stroke:var(--accent);stroke-width:1.75;stroke-dasharray:6 6;animation:bp-dash 1.2s linear infinite}
.bp-fig .dot{fill:var(--accent)}
@keyframes bp-dash{to{stroke-dashoffset:-12}}
.bp-band{border-block:1px dashed var(--muted);padding:.9rem 0;font-family:var(--mono);font-size:.85rem;color:var(--muted);background:var(--bg)}
.section+.section{border-top:1px dashed var(--muted)}
.spec{margin-top:3rem;border:1px solid var(--text);background:var(--bg)}
.spec article{display:grid;gap:.4rem 2rem;padding:1.4rem 1.5rem;border-bottom:1px dashed var(--muted);align-items:start;position:relative;transition:background .25s}
.spec article:last-child{border-bottom:0}
.spec article:hover{background:color-mix(in srgb,var(--accent) 8%,var(--bg))}
.spec .code{font-family:var(--mono);font-size:.8rem;color:var(--accent);display:flex;align-items:center;gap:.7rem}
.spec .glyph{width:1.2rem;height:1.2rem}
@media(min-width:820px){.spec article{grid-template-columns:8.5rem 1fr 1.3fr}}
.bp-steps{display:grid;gap:1.4rem;margin-top:3rem}
@media(min-width:820px){.bp-steps{grid-template-columns:repeat(3,1fr)}}
.tick,.card{position:relative;background:var(--bg);border:1px solid var(--text);border-radius:0;padding:1.6rem}
.tick::before,.tick::after,.card::before,.card::after{content:"";position:absolute;width:10px;height:10px;border:1px solid var(--accent)}
.tick::before,.card::before{top:-6px;left:-6px}.tick::after,.card::after{bottom:-6px;right:-6px}
.tick b{font-family:var(--mono);font-size:.8rem;color:var(--accent);display:block;margin-bottom:1rem}
.tier.on{box-shadow:6px 6px 0 var(--accent);border-color:var(--text)}
.price{font-family:var(--mono);letter-spacing:-.04em}
summary{font-family:var(--mono);font-size:.95rem}
.final{background:var(--bg);border:1px solid var(--text);width:min(1120px,100% - 3rem);margin:clamp(3rem,7vw,5rem) auto;position:relative}
.media{border-radius:0;border:1px dashed var(--muted)}
.win{border-radius:6px;border-color:var(--text);box-shadow:8px 8px 0 color-mix(in srgb,var(--accent) 35%,transparent)}`,
  hero: (doc, body) =>
    `<section class="bp-hero" id="top"><div class="wrap"><div>${body.h}<p class="bp-rule" aria-hidden="true">${esc(String(doc.content.headline.length))} ch · ${esc(doc.style.fonts.heading)}</p>${body.rest}</div>${schematic(doc)}</div></section>`,
  band: (doc) => `<div class="bp-band" role="group" aria-label="Highlights">${marquee(titles(doc), "+")}</div>`,
  features: (doc) => {
    const prefix = (doc.brand.name.replace(/[^A-Za-z]/g, "").slice(0, 2) || "TX").toUpperCase();
    return `<section class="section" id="features"><div class="wrap"><p class="eyebrow">Why ${esc(doc.brand.name)}</p>${h2(doc.brand.tagline)}<div class="spec">${doc.content.features
      .map((item, i) => `<article><span class="code">${glyph(item.title, i)}${esc(prefix)}-${String(i + 1).padStart(2, "0")}</span>${h3(item.title)}<p class="muted">${esc(item.body)}</p></article>`)
      .join("")}</div></div></section>`;
  },
  steps: (doc) =>
    `<section class="section" id="how"><div class="wrap"><p class="eyebrow">How it works</p>${h2("Three steps to get started")}<div class="bp-steps">${doc.content.steps
      .map((item, i) => `<div class="tick"><b aria-hidden="true">STEP ${String(i + 1).padStart(2, "0")} / 03</b>${h3(item.title)}<p class="muted" style="margin-top:.5rem">${esc(item.body)}</p></div>`)
      .join("")}</div></div></section>`,
};

/* ---------------------------------------------------------------- Cinematic */

const cinematic: Direction = {
  label: "Cinematic",
  blurb: "A full-screen photograph that slowly settles, a centred title over it, and a picture that travels beside the story.",
  css: `h1,h2,h3{font-weight:500;letter-spacing:-0.02em}
h2{font-size:clamp(2rem,4.6vw,3.6rem);line-height:1.05}
body:has(.ci-hero) .nav{position:absolute;inset:0 0 auto;background:transparent;backdrop-filter:none;border-bottom-color:rgba(255,255,255,.2);color:#fff}
body:has(.ci-hero) .nav .links{color:rgba(255,255,255,.85)}
body:has(.ci-hero) .nav .links a:hover{color:#fff}
body:has(.ci-hero).ln2 .nav .wrap{background:rgba(20,17,15,.5);border-color:rgba(255,255,255,.22)}
body:has(.ci-hero) .nav .btn-primary{background:#fff;color:#111}body:has(.ci-hero) .nav .logo{color:#fff;--bg:#14110f}body:has(.ci-hero) .nav .logo.lt3{background:#fff;color:#111;--bg:#fff}
.ci-hero{position:relative;min-height:min(100svh,58rem);display:grid;align-items:end;color:#fff;overflow:hidden;isolation:isolate;background:#14110f}
.ci-bg{position:absolute;inset:0;z-index:-2;animation:ci-zoom 16s cubic-bezier(.2,.6,.2,1) both}
.ci-bg .plate{opacity:.55}
@keyframes ci-zoom{from{transform:scale(1.16)}to{transform:scale(1)}}
.ci-hero::before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,rgba(0,0,0,.55) 0,rgba(0,0,0,.18) 28%,rgba(0,0,0,.3) 55%,rgba(0,0,0,.82) 100%)}
.ci-in{padding:9rem 0 clamp(3.5rem,8vw,6rem);text-align:center}
.ci-in>*{animation:ci-up 1.1s cubic-bezier(.2,.7,.1,1) both}
.ci-in>:nth-child(2){animation-delay:.12s}.ci-in>:nth-child(3){animation-delay:.24s}.ci-in>:nth-child(4){animation-delay:.36s}.ci-in>:nth-child(5){animation-delay:.48s}
@keyframes ci-up{from{opacity:0;transform:translateY(2rem)}}
.ci-hero .eyebrow{color:rgba(255,255,255,.88)}
.ci-hero h1{font-size:clamp(2.8rem,7.4vw,6.4rem);line-height:1;max-width:16ch;margin:1.2rem auto 0;text-shadow:0 2px 40px rgba(0,0,0,.4)}
.ci-hero .lede{color:rgba(255,255,255,.9);margin:1.4rem auto 0;font-size:1.2rem}
.ci-hero .actions,.ci-hero .form{justify-content:center}
.ci-hero .btn-ghost{border-color:rgba(255,255,255,.6);color:#fff;background:rgba(255,255,255,.1);backdrop-filter:blur(8px)}
.ci-hero .note{color:rgba(255,255,255,.8)}
.ci-hero .form input{background:rgba(255,255,255,.16);border-color:rgba(255,255,255,.45);color:#fff;backdrop-filter:blur(8px)}
.ci-hero .form input::placeholder{color:rgba(255,255,255,.75)}
.ci-cue{position:absolute;left:50%;bottom:1.1rem;width:1px;height:2.4rem;background:rgba(255,255,255,.35);overflow:hidden}
.ci-cue::after{content:"";position:absolute;inset:0;background:#fff;animation:ci-cue 2.2s cubic-bezier(.6,0,.2,1) infinite}
@keyframes ci-cue{from{transform:translateY(-100%)}to{transform:translateY(100%)}}
.ci-band{border-bottom:1px solid var(--border)}
.ci-band ul{list-style:none;padding:0;display:flex;flex-wrap:wrap;justify-content:center}
.ci-band li{padding:1.3rem 1.6rem;font-family:var(--font-heading);font-size:1.1rem}
@media(min-width:720px){.ci-band li+li{border-left:1px solid var(--border)}}
@media(max-width:719px){.ci-band li{flex:1 1 100%;text-align:center;padding:.9rem 0}.ci-band li+li{border-top:1px solid var(--border)}}
.thumbs{display:none}
.section+.section{border-top:0}
.ci-story{display:grid;gap:3rem}
@media(min-width:900px){.ci-story{grid-template-columns:.9fr 1.1fr;gap:clamp(3rem,7vw,6rem);align-items:start}.ci-fig{position:sticky;top:2rem}}
.ci-fig{aspect-ratio:4/5;overflow:hidden;background:var(--surface);max-height:44rem;width:100%}
.ci-fig .ph{height:118%;animation:ci-par linear both;animation-timeline:view();animation-range:cover}
@keyframes ci-par{from{transform:translateY(-13%)}to{transform:translateY(0)}}
@supports not (animation-timeline:view()){.ci-fig .ph{height:100%;animation:none}}
.ci-rows{margin-top:2.5rem}
.ci-rows article{padding:1.7rem 0;border-top:1px solid var(--border);display:grid;gap:.5rem}
.ci-rows h3{font-size:1.5rem}
.ci-dark{background:var(--text);color:var(--bg)}
.ci-dark .eyebrow,.ci-dark .muted{color:color-mix(in srgb,var(--bg) 70%,var(--text))}
.ci-steps{display:grid;gap:2.5rem;margin-top:3.5rem}
@media(min-width:820px){.ci-steps{grid-template-columns:repeat(3,1fr);gap:3rem}}
.ci-steps b{display:block;font-family:var(--font-heading);font-weight:400;font-size:clamp(3.5rem,7vw,5.5rem);line-height:1;padding-bottom:1.2rem;margin-bottom:1.4rem;border-bottom:1px solid color-mix(in srgb,var(--bg) 35%,transparent)}
.card{border-radius:0}
.media{border-radius:0;border:0}
.final{background:var(--bg)}
.final h2{font-size:clamp(2.4rem,6vw,5rem);line-height:1}`,
  hero: (doc, body) =>
    `<section class="ci-hero" id="top"><div class="ci-bg">${photo(doc, "hero", artPlate(doc, 0, 8, 5, `${doc.brand.name} artwork`), { eager: true })}</div><div class="wrap ci-in">${body.h.replace("</p><h1>", "</p>\n<h1>")}${body.rest}</div><i class="ci-cue" aria-hidden="true"></i></section>`,
  band: (doc) =>
    `<div class="ci-band"><div class="wrap"><ul aria-label="Highlights">${titles(doc)
      .slice(0, 4)
      .map((item) => `<li>${esc(item)}</li>`)
      .join("")}</ul></div></div>`,
  features: (doc) =>
    `<section class="section" id="features"><div class="wrap ci-story"><figure class="ci-fig">${photo(doc, "detail", artPlate(doc, 5, 4, 5, `${doc.brand.name} artwork`))}</figure><div><p class="eyebrow">Why ${esc(doc.brand.name)}</p>${h2(doc.brand.tagline)}<div class="ci-rows">${doc.content.features
      .map((item) => `<article>${h3(item.title)}<p class="muted">${esc(item.body)}</p></article>`)
      .join("")}</div></div></div></section>`,
  steps: (doc) =>
    `<section class="section ci-dark" id="how"><div class="wrap"><p class="eyebrow">How it works</p>${h2("Three steps to get started")}<div class="ci-steps">${doc.content.steps
      .map((item, i) => `<div><b aria-hidden="true">${i + 1}</b>${h3(item.title)}<p class="muted" style="margin-top:.6rem">${esc(item.body)}</p></div>`)
      .join("")}</div></div></section>`,
};

/* ------------------------------------------------------------------ Atelier */

const atelier: Direction = {
  label: "Atelier",
  blurb: "A rounded photograph with a floating product card, soft cards and a wide picture banner.",
  css: `h1,h2,h3{letter-spacing:-0.03em}
h2{font-size:clamp(2rem,4.4vw,3.4rem);line-height:1.05}
.nav{border-bottom-color:transparent}
.btn{border-radius:999px}
.at-hero{padding:clamp(2.5rem,6vw,5rem) 0 clamp(3rem,7vw,5.5rem);overflow-x:clip}
.at-hero .wrap{display:grid;gap:3rem;align-items:center}
@media(min-width:900px){.at-hero .wrap{grid-template-columns:1fr 1fr;gap:clamp(3rem,7vw,6rem)}}
.at-hero .eyebrow{display:inline-block;background:color-mix(in srgb,var(--accent) 15%,transparent);color:var(--text);border-radius:999px;padding:.42rem .95rem;letter-spacing:0;text-transform:none;font-size:.88rem}
.at-hero h1{font-size:clamp(2.6rem,5.6vw,4.8rem);line-height:1.02;max-width:13ch;margin-top:1.3rem}
.at-copy>*{animation:at-in .9s cubic-bezier(.2,.7,.1,1) both}
.at-copy>:nth-child(2){animation-delay:.08s}.at-copy>:nth-child(3){animation-delay:.16s}.at-copy>:nth-child(4){animation-delay:.24s}.at-copy>:nth-child(5){animation-delay:.32s}
@keyframes at-in{from{opacity:0;transform:translateY(1.4rem)}}
.at-stage{position:relative}
.at-photo{aspect-ratio:4/5;max-height:44rem;width:100%;border-radius:clamp(1.5rem,3vw,2.5rem);overflow:hidden;background:var(--surface);animation:at-reveal 1.3s cubic-bezier(.2,.7,.1,1) both}
@keyframes at-reveal{from{clip-path:inset(14% round 2.5rem);opacity:0}to{clip-path:inset(0 round 2.5rem);opacity:1}}
.at-photo .ph,.at-photo .plate{animation:at-settle 1.8s cubic-bezier(.2,.7,.1,1) both}
@keyframes at-settle{from{transform:scale(1.18)}}
.at-card{position:absolute;left:1rem;bottom:1.5rem;display:grid;gap:.2rem;min-width:13rem;max-width:17rem;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:1.25rem;padding:1rem 1.2rem;box-shadow:0 28px 60px -22px rgba(0,0,0,.45);animation:at-pop .8s .6s cubic-bezier(.2,.7,.1,1) both,at-float 6s 1.4s ease-in-out infinite alternate}
@media(min-width:900px){.at-card{left:-2.5rem;bottom:2.5rem}}
.at-card b{font-family:var(--font-heading);font-size:1.05rem;line-height:1.2}
.at-card span{color:var(--muted);font-size:.86rem;line-height:1.4}
.at-card em{font-style:normal;font-weight:700;font-size:1.25rem;color:var(--text);margin-top:.3rem}
.at-chip{position:absolute;right:1rem;top:1.25rem;display:flex;align-items:center;gap:.5rem;background:color-mix(in srgb,var(--bg) 88%,transparent);color:var(--text);backdrop-filter:blur(10px);border-radius:999px;padding:.5rem .95rem;font-size:.85rem;font-weight:600;animation:at-pop .8s .8s cubic-bezier(.2,.7,.1,1) both,at-float 7s 1.6s ease-in-out infinite alternate-reverse}
.at-chip i{width:.55rem;height:.55rem;border-radius:50%;background:var(--accent);box-shadow:0 0 0 4px color-mix(in srgb,var(--accent) 25%,transparent)}
@keyframes at-pop{from{opacity:0;transform:translateY(1rem) scale(.94)}}
@keyframes at-float{to{translate:0 -.6rem}}
.at-band{padding:0 0 1rem}
.at-band ul{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:.6rem}
.at-band li{display:flex;align-items:center;gap:.5rem;background:var(--surface);border:1px solid var(--border);border-radius:999px;padding:.55rem 1rem;font-size:.93rem}
.at-band .glyph{width:1rem;height:1rem;color:var(--accent)}
.section+.section{border-top:0}
.at-grid{display:grid;gap:1rem;margin-top:3rem}
@media(min-width:760px){.at-grid{grid-template-columns:repeat(3,1fr)}}
.at-grid article{background:var(--surface);border-radius:1.6rem;padding:1.8rem;transition:transform .35s cubic-bezier(.2,.7,.1,1),box-shadow .35s}
.at-grid article:hover{transform:translateY(-6px);box-shadow:0 30px 60px -30px rgba(0,0,0,.35)}
.at-grid .ico{width:2.8rem;height:2.8rem;border-radius:.9rem;background:var(--bg);color:var(--accent);display:grid;place-items:center;margin-bottom:1.2rem}
.at-grid .glyph{width:1.3rem;height:1.3rem}
.at-wide{position:relative;margin-top:1rem;border-radius:clamp(1.5rem,3vw,2.5rem);overflow:hidden;aspect-ratio:21/9;min-height:17rem;width:100%;background:var(--surface);display:grid;align-items:end;isolation:isolate}
.at-wide .ph,.at-wide .plate{position:absolute;inset:0;z-index:-2;height:120%;animation:at-par linear both;animation-timeline:view();animation-range:cover}
@keyframes at-par{from{transform:translateY(-14%)}to{transform:translateY(0)}}
@supports not (animation-timeline:view()){.at-wide .ph,.at-wide .plate{height:100%;animation:none}}
.at-wide::before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,transparent 30%,rgba(0,0,0,.72))}
.at-wide p{color:#fff;font-family:var(--font-heading);font-size:clamp(1.5rem,3.4vw,2.6rem);line-height:1.1;letter-spacing:-0.02em;padding:clamp(1.25rem,3vw,2.5rem);max-width:22ch}
.at-steps{display:grid;gap:2rem;margin-top:3rem}
@media(min-width:820px){.at-steps{grid-template-columns:repeat(3,1fr)}}
.at-steps>div{position:relative;padding-top:4rem}
.at-steps b{position:absolute;top:0;left:0;width:3rem;height:3rem;border-radius:50%;display:grid;place-items:center;background:var(--accent);color:var(--accent-text);font-family:var(--font-heading)}
@media(min-width:820px){.at-steps>div:not(:last-child)::after{content:"";position:absolute;top:1.5rem;left:3.8rem;right:-1.2rem;border-top:2px dashed var(--border)}}
.card{border-radius:1.6rem}
.media{border-radius:1.6rem;border:0}
.thumbs{display:none}
.final{border-radius:clamp(1.5rem,4vw,3rem);margin:0 clamp(.75rem,2vw,1.5rem) clamp(.75rem,2vw,1.5rem)}`,
  hero: (doc, body) => {
    const c = doc.content;
    const chip = c.reassurance.split(/\s[·•|]\s/)[0];
    return `<section class="at-hero" id="top"><div class="wrap"><div class="at-copy">${body.h.replace("</p><h1>", "</p>\n<h1>")}${body.rest}</div><div class="at-stage"><div class="at-photo">${photo(doc, "detail", artPlate(doc, 1, 4, 5, `${doc.brand.name} artwork`), { eager: true })}</div>${
      c.product.name ? `<p class="at-card"><b>${esc(c.product.name)}</b><span>${esc(c.product.detail.split(/(?<=[.!?])\s/)[0])}</span>${c.product.price ? `<em>${esc(c.product.price)}</em>` : ""}</p>` : ""
    }${chip ? `<p class="at-chip"><i aria-hidden="true"></i>${esc(chip)}</p>` : ""}</div></div></section>`;
  },
  band: (doc) =>
    `<div class="at-band"><div class="wrap"><ul aria-label="Highlights">${titles(doc)
      .map((item, i) => `<li>${glyph(item, i)}${esc(item)}</li>`)
      .join("")}</ul></div></div>`,
  features: (doc) =>
    `<section class="section" id="features"><div class="wrap"><p class="eyebrow">Why ${esc(doc.brand.name)}</p>${h2(doc.brand.tagline)}<div class="at-grid">${doc.content.features
      .map((item, i) => `<article><div class="ico" aria-hidden="true">${glyph(item.title, i)}</div>${h3(item.title)}<p class="muted" style="margin-top:.5rem">${esc(item.body)}</p></article>`)
      .join("")}</div><div class="at-wide">${photo(doc, "hero", artPlate(doc, 6, 9, 4, `${doc.brand.name} artwork`))}<p>${esc(doc.content.closing)}</p></div></div></section>`,
  steps: (doc) =>
    `<section class="section" id="how"><div class="wrap"><p class="eyebrow">How it works</p>${h2("Three steps to get started")}<div class="at-steps">${doc.content.steps
      .map((item, i) => `<div><b aria-hidden="true">${i + 1}</b>${h3(item.title)}<p class="muted" style="margin-top:.5rem">${esc(item.body)}</p></div>`)
      .join("")}</div></div></section>`,
};

export const DIRECTIONS: Record<DirectionId, Direction> = { cinematic, atelier, editorial, kinetic, product, poster, organic, blueprint };

/* ------------------------------------------------------ Borrowed sections */

/**
 * A page keeps its direction's type, colour, hero and motion, but its feature
 * and step sections can come from any direction. That is what stops two pages
 * in one direction from being the same page with different words.
 */
export type SectionPart = "features" | "steps";

const ORDER = Object.keys(DIRECTIONS) as DirectionId[];

/** The class names each direction's section markup is built from. */
const SECTION_KEYS: Record<DirectionId, Record<SectionPart, RegExp>> = {
  editorial: { features: /\.ed-rows?\b/, steps: /\.ed-steps\b/ },
  kinetic: { features: /\.(bento|cell|center-head)\b/, steps: /\.(ki-steps|center-head)\b/ },
  product: { features: /\.(scenes?|scene-art|more)\b/, steps: /\.pr-steps\b/ },
  poster: { features: /\.po-(grid|card)\b/, steps: /\.po-steps\b/ },
  organic: { features: /\.or-(grid|card)\b/, steps: /\.or-steps\b/ },
  blueprint: { features: /\.spec\b/, steps: /\.(bp-steps|tick)\b/ },
  cinematic: { features: /\.ci-(story|fig|rows)\b/, steps: /\.ci-(steps|dark)\b/ },
  atelier: { features: /\.at-(grid|wide)\b/, steps: /\.at-steps\b/ },
};

const SECTION_ID: Record<SectionPart, string> = { features: "#features", steps: "#how" };

/** The direction a page borrows a section from; 0 keeps its own. */
export function sectionSource(own: DirectionId, offset: number): DirectionId {
  return ORDER[(ORDER.indexOf(own) + offset) % ORDER.length];
}

/** Prefix every selector in `css` so the rules only reach inside one section. */
function scope(css: string, id: string): string {
  let out = "";
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf("{", i);
    if (open < 0) break;
    const head = css.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (j < css.length && depth > 0) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}") depth--;
      j++;
    }
    const body = css.slice(open + 1, j - 1);
    if (head.startsWith("@media") || head.startsWith("@supports")) out += `${head}{${scope(body, id)}}`;
    else if (!head.startsWith("@"))
      out += `${head
        .split(",")
        .map((sel) => (sel.trim().startsWith(".") ? `${id} ${sel.trim()},${id}${sel.trim()}` : `${id} ${sel.trim()}`))
        .join(",")}{${body}}`;
    i = j;
  }
  return out;
}

const borrowedCss = new Map<string, string>();

/** The stylesheet a borrowed section needs, scoped to that section. */
export function sectionCss(from: DirectionId, part: SectionPart): string {
  const key = `${from}:${part}`;
  const cached = borrowedCss.get(key);
  if (cached !== undefined) return cached;
  const lines = DIRECTIONS[from].css.split("\n");
  const wanted = lines.filter((line) => !line.startsWith("@keyframes") && SECTION_KEYS[from][part].test(line));
  const text = wanted.join("\n");
  const frames = lines.filter((line) => {
    const name = /^@keyframes ([\w-]+)/.exec(line)?.[1];
    return name !== undefined && text.includes(name);
  });
  const id = SECTION_ID[part];
  const css = `${id}{--ink:var(--text);--mono:ui-monospace,"SF Mono",Menlo,Consolas,monospace}\n${scope(text, id)}\n${frames.join("\n")}`;
  borrowedCss.set(key, css);
  return css;
}
