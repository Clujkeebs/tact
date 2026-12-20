"use client";

import { useEffect } from "react";

const KEY = "tact-prompt-handoff";

// Full document navigation is necessary to load the optimizer's microphone
// permissions. Carry an edited request in the same tab, never in the URL.
export function OpenOptimizer() {
  return (
    <a href="/prompts#optimizer" className="btn-primary" onClick={event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const input = document.getElementById("home-task");
      if (!(input instanceof HTMLTextAreaElement)) return;
      try {
        sessionStorage.setItem(KEY, JSON.stringify({ request: input.value, expires: Date.now() + 60_000 }));
      } catch { /* Storage disabled. The optimizer still opens. */ }
    }}>Try the optimizer <span aria-hidden="true">→</span></a>
  );
}

export function usePromptHandoff(receive: (request: string) => void) {
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const value = sessionStorage.getItem(KEY);
        if (!value) return;
        sessionStorage.removeItem(KEY);
        const { request, expires } = JSON.parse(value);
        if (location.hash === "#optimizer" && expires > Date.now() && typeof request === "string") {
          receive(request.slice(0, 2000));
        }
      } catch { /* Use the editable example when storage is unavailable. */ }
    });
    return () => cancelAnimationFrame(frame);
  }, [receive]);
}
