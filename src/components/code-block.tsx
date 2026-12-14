import { CopyButton } from "./copy-button";

export function CodeBlock({
  code,
  title,
  language,
  className = "",
}: {
  code: string;
  title?: string;
  language?: string;
  className?: string;
}) {
  return (
    <div className={`min-w-0 overflow-hidden rounded-card border border-line/40 bg-background/60 ${className}`}>
      <div className="flex items-center justify-between gap-3 border-b border-line/30 py-1.5 pl-4 pr-1.5">
        <span className="min-w-0 text-[13px] font-medium leading-snug text-muted">
          {title ?? language ?? "Code"}
        </span>
        <CopyButton value={code} />
      </div>
      <pre tabIndex={0} className="max-h-[520px] overflow-auto p-4 font-mono text-[12px] leading-relaxed text-ink/85">
        <code>{code}</code>
      </pre>
    </div>
  );
}
