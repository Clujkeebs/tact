import { adjustForContrast, contrastRatio } from "../wcag";

export const sample = Object.freeze({ label: "Review order", text: "#999999", surface: "#FFFFFF", height: 32 });
export function candidate() {
  return { ...sample, text: adjustForContrast(sample.text, sample.surface).color, height: 48 };
}

// Only fixed inputs and these two checks. No source loader, shell, or remote execution.
export function inspectSample(revised: boolean) {
  const input = revised ? candidate() : sample;
  const ratio = contrastRatio(input.text, input.surface);
  return {
    fixture: "button.json", revision: revised ? "candidate" : "original",
    checks: [
      { name: "Normal text contrast", expected: "4.5:1 minimum", observed: ratio.toFixed(2) + ":1", passed: ratio >= 4.5 },
      { name: "Target height", expected: "44 px design target", observed: input.height + " px", passed: input.height >= 44 },
    ],
  };
}
