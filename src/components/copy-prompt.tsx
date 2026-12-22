import { CopyButton } from "./copy-button";

/**
 * Copies a ready-to-paste agent instruction. It is the shared copy button with
 * a fixed label, so it reports a blocked clipboard the same way and keeps the
 * same 40px target. `label` names what the prompt is for, for a screen reader.
 */
export function CopyPrompt({ text, label }: { text: string; label: string }) {
  return <CopyButton value={text} label="Copy agent prompt" context={`for ${label}`} className="self-start" />;
}
