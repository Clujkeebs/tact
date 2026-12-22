import type controls from "@/data/action-studies.json";

export function ActionStudy({study}:{study:(typeof controls)[number]}) {
  return <figure className="card space-y-5 p-5">
    <figcaption>
      <h2 className="text-h3">Where the actions sit</h2>
      <p className="mt-2 text-sm text-muted">Each bar shows a sample link or button’s width and horizontal position within its screen. Rows are spaced for comparison.</p>
    </figcaption>
    {study.actions.map(action => <div key={action.label}>
      <p className="mb-2 font-medium">{action.label}</p>
      {[action.desktop,action.phone].map(([x,,width,height],i)=>{
        const screen = i ? 390 : 1300;
        return <div key={screen} className="mt-3">
          <div className="flex flex-wrap justify-between gap-x-2 text-sm">
            <span>{i ? "Phone" : "Desktop"} · {screen}px</span>
            <span className="tabular-nums">{width} × {height}px</span>
          </div>
          <div aria-hidden="true" className="relative mt-1 h-3 overflow-hidden rounded-full bg-line">
            <div className="absolute inset-y-0 rounded-full bg-accent"
              style={{left:x/screen*100+"%",width:width/screen*100+"%"}}/>
          </div>
          <span className="sr-only">Left edge {x} pixels from screen start.</span>
        </div>;
      })}
    </div>)}
    <p className="text-sm text-muted">Rounded CSS measurements from a limited static view. Button behavior and checkout remain untested.</p>
  </figure>;
}
