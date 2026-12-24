"use client";
import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from "react";

// The build checks the bytes. Omit a card if delivery fails for this browser,
// including before hydration. A different image must never stand in for it.
export function ScreenGrid({ children, phone, tablet, shuffled }: { children: ReactNode; tablet?:boolean; phone: boolean; shuffled: boolean }) {
  const [failed, setFailed] = useState<number[]>([]);
  const grid = useRef<HTMLDivElement>(null);
  const cards = Children.toArray(children);
  const count = cards.length - failed.length;
  const inspect = useCallback((target: EventTarget | null) => {
    if (!(target instanceof HTMLImageElement) || !target.complete) return;
    if (target.naturalWidth === Number(target.getAttribute("width")) && target.naturalHeight === Number(target.getAttribute("height"))) return;
    const id = target.closest("[data-frame]")?.getAttribute("data-frame");
    if (id) setFailed(prev => prev.includes(Number(id)) ? prev : [...prev, Number(id)]);
  }, []);
  useEffect(() => { grid.current?.querySelectorAll("img").forEach(inspect); }, [inspect]);
  return <>
    <p role="status" className="mb-4 text-sm text-muted">
      {shuffled && "Shuffled · "}{count} {count === 1 ? "screen" : "screens"} · {phone?"390 × 844":tablet?"820 × 1180":"Desktop"}
      {failed.length > 0 && " · Some screenshots could not load. Refresh to retry."}
    </p>
    <div ref={grid} onLoadCapture={event=>inspect(event.target)} onErrorCapture={event=>inspect(event.target)}
      className={phone?"grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4":"grid gap-5 md:grid-cols-2"}>
      {cards.map((card,i) => failed.includes(i) ? null :
        <div key={i} data-frame={i} className="min-w-0">{card}</div>)}
    </div>
  </>;
}
