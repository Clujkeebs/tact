import type { PageDoc } from "../templates/types";
import { contrastRatio } from "../wcag";

/**
 * WCAG AA problems in a page's colours. The server returns these with every
 * patch and Studio recomputes them for whatever document it shows, so the
 * person sees the warning even when the agent made the change.
 */
export function contrastWarnings(doc: PageDoc): string[] {
  const r = doc.style.roles;
  const textRatio = contrastRatio(r.text, r.background);
  const buttonRatio = contrastRatio(r.accentText, r.accent);
  const warnings: string[] = [];
  if (textRatio < 4.5) warnings.push(`Body text contrast is ${textRatio.toFixed(2)}:1; WCAG AA needs 4.5:1.`);
  if (buttonRatio < 4.5) warnings.push(`Button text contrast is ${buttonRatio.toFixed(2)}:1; WCAG AA needs 4.5:1.`);
  return warnings;
}
