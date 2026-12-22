import { CopyButton } from "./copy-button";

/**
 * Code with a title row and a copy button. The frame, title row and code area
 * are the code-frame classes in globals.css, so a hand-built block can match.
 */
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
    <div className={`code-frame min-w-0 ${className}`}>
      <div className="code-frame-head">
        <span className="code-frame-title">{title ?? language ?? "Code"}</span>
        <CopyButton value={code} />
      </div>
      <pre tabIndex={0} className="code-frame-body max-h-[520px]">
        <code>{code}</code>
      </pre>
    </div>
  );
}
