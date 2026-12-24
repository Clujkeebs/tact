"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { demoImage, panels, sizes, type Panel, type View } from "@/lib/commerce-studies";

const steps:Panel[]=["basket","payment","errors"];
const views:View[]=["desktop","tablet","phone"];
const choice="min-h-11 rounded-control border border-line px-3 py-2 text-sm hover:border-accent aria-pressed:bg-ink aria-pressed:text-background";

export function CommerceViewer({checkout,initialView,initialPanel}:{checkout:boolean;initialView?:View;initialPanel?:Panel}) {
  const [view,setView]=useState<View>(initialView??"desktop");
  const [panel,setPanel]=useState<Panel>(checkout?initialPanel??"basket":"pricing");
  const [failed,setFailed]=useState("");
  const [width,height]=sizes[view];
  const file=demoImage(panel,view);
  return <figure className="card mb-6 overflow-hidden">
    <div className="flex flex-wrap justify-between gap-3 p-3">
      {checkout && <div className="flex flex-wrap gap-1" role="group" aria-label="Checkout state">
        {steps.map(step=><button key={step} className={choice} aria-pressed={step===panel} onClick={()=>setPanel(step)}>{panels[step].label}</button>)}
      </div>}
      <div role="group" aria-label="Capture size" className="flex flex-wrap gap-1">
        {views.map(size=><button key={size} className={choice+" capitalize"} aria-pressed={size===view} onClick={()=>setView(size)}>{size}</button>)}
      </div>
    </div>
    <p aria-live="polite" className="px-4 pb-3 text-sm"><strong>{width} × {height}</strong> · {panels[panel].note}</p>
    {failed===file?<p className="p-6" role="alert">Image unavailable. Choose another size or open the official demo below.</p>:
      <a href={file} target="_blank" rel="noopener noreferrer" className="block bg-surface p-2">
        <Image key={file} unoptimized loading="eager" src={file} width={width} height={height} onError={()=>setFailed(file)}
          className="mx-auto h-auto max-h-[70svh] w-auto max-w-full object-contain"
          alt={"Bootstrap demo · "+panels[panel].label+" · "+view+" · Open full size"}/>
      </a>}
    <figcaption className="p-4 text-sm leading-relaxed">
      <p>Official example · Offline Chromium capture · 24 December 2026 · Sample data only. Open the image for full size.</p>
      <p>The Bootstrap Authors · <a className="underline" href="/commerce/NOTICE.txt">MIT and CC BY 3.0 · Credits</a></p>
      <Link className="inline-flex min-h-11 items-center text-accent underline" href={"/references/bootstrap-"+(checkout?"pricing":"checkout")+"?device="+view}>
        {checkout?"Compare plan layouts":"Inspect the checkout demo"}
      </Link>
    </figcaption>
  </figure>;
}
